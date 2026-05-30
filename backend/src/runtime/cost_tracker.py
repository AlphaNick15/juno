# ============================================================
# JUNO — LangChain Cost Tracking Callback
# Hooks into every LLM call to track tokens and emit WS events.
#
# IMPORTANT — why BaseCallbackHandler (sync) not AsyncCallbackHandler:
# CrewAI's kickoff_async() runs the crew in a thread-pool executor.
# When LangChain calls AsyncCallbackHandler methods from that thread,
# it spins up a NEW event loop in the worker thread and awaits them
# there — completely separate from the FastAPI event loop. Any
# sio.emit() call in those async methods fires into the orphan loop
# and never reaches the browser.
#
# Using BaseCallbackHandler (sync) + run_coroutine_threadsafe() schedules
# every sio.emit onto the MAIN event loop that was captured before the
# crew was dispatched, so events actually reach the frontend in real time.
# © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
# ============================================================
from __future__ import annotations

import asyncio
from typing import Any

import structlog
from langchain_core.callbacks.base import BaseCallbackHandler
from langchain_core.outputs import LLMResult

from src.common.cost_calculator import calculate_cost, get_provider
from src.websocket.events import emit_log, emit_message, emit_metrics
from src.websocket.server import sio

log = structlog.get_logger()


class CostTrackingCallback(BaseCallbackHandler):
    """Sync LangChain callback that streams tokens and cost to the frontend.

    Pass the running event loop at construction time so every sio.emit()
    is scheduled on that loop via run_coroutine_threadsafe, regardless of
    which thread the callback fires from.
    """

    def __init__(
        self,
        execution_id: str,
        agent_id: str | None,
        agent_name: str | None,
        model: str,
        loop: asyncio.AbstractEventLoop | None = None,
    ) -> None:
        super().__init__()
        self.execution_id  = execution_id
        self.agent_id      = agent_id
        self.agent_name    = agent_name
        self.model         = model
        self._loop         = loop

        self.total_prompt_tokens     = 0
        self.total_completion_tokens = 0
        self.total_cost_usd          = 0.0
        self._streaming_tokens: list[str] = []

    # ── Internal helper ─────────────────────────────────────────
    def _emit(self, coro: object) -> None:
        """Schedule a coroutine on the main event loop from any thread."""
        if self._loop and self._loop.is_running():
            asyncio.run_coroutine_threadsafe(coro, self._loop)  # type: ignore[arg-type]

    # ── LLM lifecycle ────────────────────────────────────────────
    def on_llm_start(
        self, serialized: dict[str, Any], prompts: list[str], **kwargs: Any
    ) -> None:
        self._streaming_tokens = []
        self._emit(emit_log(
            execution_id=self.execution_id,
            agent_id=self.agent_id,
            agent_name=self.agent_name,
            level="info",
            message=f"[{self.agent_name or 'Agent'}] thinking…",
        ))

    def on_llm_new_token(self, token: str, **kwargs: Any) -> None:
        """Stream each token to the frontend as it's generated."""
        self._streaming_tokens.append(token)
        accumulated = "".join(self._streaming_tokens)
        self._emit(sio.emit(
            "execution:token",
            {
                "executionId": self.execution_id,
                "agentId":     self.agent_id,
                "agentName":   self.agent_name,
                "token":       token,
                "accumulated": accumulated,
            },
            room=f"execution:{self.execution_id}",
        ))

    def on_llm_end(self, response: LLMResult, **kwargs: Any) -> None:
        llm_out = response.llm_output or {}

        usage = (
            llm_out.get("token_usage")
            or llm_out.get("usage")
            or llm_out.get("usage_metadata")
            or {}
        )
        if not usage and response.generations:
            for gen_list in response.generations:
                for gen in gen_list:
                    meta = getattr(gen, "generation_info", {}) or {}
                    if "usage_metadata" in meta:
                        usage = meta["usage_metadata"]
                        break
                    if "usage" in meta:
                        usage = meta["usage"]
                        break

        prompt = (
            usage.get("prompt_tokens")
            or usage.get("input_tokens")
            or usage.get("prompt_token_count")
            or 0
        )
        completion = (
            usage.get("completion_tokens")
            or usage.get("output_tokens")
            or usage.get("candidates_token_count")
            or 0
        )

        self.total_prompt_tokens     += prompt
        self.total_completion_tokens += completion
        turn_cost = calculate_cost(self.model, prompt, completion)
        self.total_cost_usd          += turn_cost

        # Emit live cost/token metrics immediately after each LLM call
        self._emit(emit_metrics(
            execution_id=self.execution_id,
            agent_id=self.agent_id,
            total_tokens=self.total_prompt_tokens + self.total_completion_tokens,
            prompt_tokens=self.total_prompt_tokens,
            completion_tokens=self.total_completion_tokens,
            estimated_cost_usd=round(self.total_cost_usd, 6),
            provider=get_provider(self.model),
        ))

        # Emit the agent's full response as a real-time message so the
        # Messages timeline shows each agent's output as it completes.
        if self._streaming_tokens:
            content = "".join(self._streaming_tokens)
            self._emit(emit_message(
                execution_id=self.execution_id,
                from_agent={"id": self.agent_id or "", "name": self.agent_name or "Agent"},
                to_agent=None,
                channel="internal",
                role="assistant",
                content=content,
            ))
            self._streaming_tokens = []

    # ── Tool lifecycle ────────────────────────────────────────────
    def on_tool_start(
        self, serialized: dict[str, Any], input_str: str, **kwargs: Any
    ) -> None:
        tool_name = serialized.get("name", "unknown_tool")
        self._emit(emit_log(
            execution_id=self.execution_id,
            agent_id=self.agent_id,
            agent_name=self.agent_name,
            level="info",
            message=f"🔧 Tool call: {tool_name}({input_str[:200]})",
            metadata={"tool": tool_name, "input": input_str[:500]},
        ))

    def on_tool_end(self, output: str, **kwargs: Any) -> None:
        self._emit(emit_log(
            execution_id=self.execution_id,
            agent_id=self.agent_id,
            agent_name=self.agent_name,
            level="debug",
            message=f"✓ Tool result: {output[:300]}",
            metadata={"output": output[:1000]},
        ))

    def on_tool_error(self, error: Exception, **kwargs: Any) -> None:
        self._emit(emit_log(
            execution_id=self.execution_id,
            agent_id=self.agent_id,
            agent_name=self.agent_name,
            level="error",
            message=f"Tool error: {error}",
        ))

    # ── Summary (used by orchestrator after kickoff) ─────────────
    @property
    def summary(self) -> dict:
        return {
            "total_tokens":       self.total_prompt_tokens + self.total_completion_tokens,
            "prompt_tokens":      self.total_prompt_tokens,
            "completion_tokens":  self.total_completion_tokens,
            "estimated_cost_usd": round(self.total_cost_usd, 6),
        }
