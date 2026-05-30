# ============================================================
# JUNO — Runtime Orchestrator
# Main entry point for all workflow and standalone agent executions.
# © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
# ============================================================
from __future__ import annotations

import uuid
from datetime import UTC, datetime
from typing import Any

import structlog
from sqlalchemy.ext.asyncio import AsyncSession

from src.agents.service import AgentService
from src.runtime.crew_builder import build_sequential_crew
from src.runtime.flow_builder import build_flow_from_workflow
from src.runtime.memory_service import MemoryService
from src.runtime.models import Execution, ExecutionLog, ExecutionMessage
from src.websocket.events import (
    emit_execution_completed,
    emit_execution_failed,
    emit_execution_started,
    emit_log,
    emit_message,
)

log = structlog.get_logger()


def _has_conditions_or_loops(edges: list[dict]) -> bool:
    return any(e.get("condition") or e.get("is_backward_edge") for e in edges)


class RuntimeOrchestrator:
    """Executes workflows and standalone agent runs via CrewAI."""

    def __init__(self, db: AsyncSession) -> None:
        self._db = db
        self._agent_svc = AgentService(db)
        self._memory_svc = MemoryService(db)

    # ── Public API ─────────────────────────────────────────────

    async def execute_workflow(
        self, workflow_id: uuid.UUID, nodes: list[dict], edges: list[dict], input_data: dict
    ) -> uuid.UUID:
        """Create an Execution record, commit immediately, return the ID.

        Committed BEFORE the HTTP response is sent to avoid race condition where
        the browser redirects and a new DB connection can't see the uncommitted row.
        """
        execution = Execution(
            workflow_id=workflow_id,
            status="pending",
            input=input_data,
            started_at=datetime.now(UTC),
        )
        self._db.add(execution)
        await self._db.flush()
        await self._db.commit()
        execution_id = execution.id
        log.info("Execution created and committed", execution_id=str(execution_id))
        return execution_id

    async def run_workflow_background(
        self,
        execution_id: uuid.UUID,
        workflow_id: uuid.UUID,
        nodes: list[dict],
        edges: list[dict],
        input_data: dict,
        workflow_name: str = "Workflow",
    ) -> None:
        """Run the actual CrewAI execution. Called from BackgroundTask with its own session."""
        start_time = datetime.now(UTC)

        exec_row = await self._db.get(Execution, execution_id)
        if exec_row:
            exec_row.status = "running"
            exec_row.started_at = start_time
            await self._db.flush()
            await self._db.commit()

        await emit_execution_started(str(execution_id), str(workflow_id), workflow_name)

        try:
            import asyncio as _asyncio
            _loop = _asyncio.get_running_loop()

            agent_nodes = [n for n in nodes if n["type"] == "agent"]
            agent_configs: dict[str, dict] = {}
            for node in agent_nodes:
                agent_id = node["config"].get("agentId")
                if agent_id:
                    config = await self._agent_svc.get_agent_for_runtime(uuid.UUID(agent_id))
                    agent_configs[agent_id] = config

            # Emit the user's input as the first message so the Messages panel
            # isn't blank while the workflow is running.
            user_query = input_data.get("query") or input_data.get("input") or str(input_data)
            await emit_message(
                str(execution_id),
                None,   # from_agent: None = user
                None,
                "internal",
                "user",
                user_query,
            )

            await self._log(
                execution_id, None, None, "info",
                f"Starting '{workflow_name}' — {len(agent_nodes)} agent(s): "
                f"{', '.join(c['name'] for c in agent_configs.values())}"
            )

            # ── Execute ─────────────────────────────────────────
            if _has_conditions_or_loops(edges):
                await self._log(execution_id, None, None, "info",
                                "Using CrewAI Flow (conditional/loop workflow)")
                usage_acc = {"total_tokens": 0, "prompt_tokens": 0, "completion_tokens": 0, "model": ""}
                flow = build_flow_from_workflow(
                    nodes, edges, agent_configs, str(execution_id), input_data, usage_acc,
                    loop=_loop,
                )
                result = await flow.kickoff_async()
                result_str = str(result)

                total_tokens  = usage_acc["total_tokens"]
                prompt_tokens = usage_acc["prompt_tokens"]
                compl_tokens  = usage_acc["completion_tokens"]

                from src.common.cost_calculator import calculate_cost
                cost_usd = calculate_cost(usage_acc.get("model") or "gpt-4o", prompt_tokens, compl_tokens)

                from src.websocket.events import emit_metrics
                await emit_metrics(
                    str(execution_id), None,
                    total_tokens, prompt_tokens, compl_tokens, round(cost_usd, 6),
                )

                output = {
                    "result": result_str,
                    "strategy": "flow",
                    "metrics": {
                        "total_tokens":       total_tokens,
                        "prompt_tokens":      prompt_tokens,
                        "completion_tokens":  compl_tokens,
                        "estimated_cost_usd": round(cost_usd, 6),
                    },
                }
                await self._log(execution_id, None, None, "info",
                                f"Flow completed — {total_tokens} tokens, ${cost_usd:.4f} USD")
            else:
                await self._log(execution_id, None, None, "info",
                                "Using CrewAI Crew (sequential workflow)")
                crew, cost_cb = build_sequential_crew(
                    nodes, agent_configs, str(execution_id), input_data, loop=_loop
                )

                # Log each agent as it starts
                for idx, node in enumerate(agent_nodes):
                    agent_id = node["config"].get("agentId", "")
                    agent_name = agent_configs.get(agent_id, {}).get("name", f"Agent {idx+1}")
                    model = agent_configs.get(agent_id, {}).get("model", "unknown")
                    await self._log(
                        execution_id, uuid.UUID(agent_id) if agent_id else None,
                        agent_name, "info",
                        f"Agent [{agent_name}] starting — model: {model}"
                    )

                result = await crew.kickoff_async(inputs=input_data)
                result_str = str(result)

                # Use CrewAI's native token tracker (_token_process on each agent)
                # This is more reliable than LangChain callbacks in async mode
                try:
                    usage = crew.calculate_usage_metrics()
                    total_tokens  = getattr(usage, "total_tokens",      0) or 0
                    prompt_tokens = getattr(usage, "prompt_tokens",     0) or 0
                    compl_tokens  = getattr(usage, "completion_tokens", 0) or 0
                except Exception:
                    total_tokens = prompt_tokens = compl_tokens = 0

                # Determine the model used (first agent's model)
                first_model = ""
                if agent_nodes:
                    first_id = agent_nodes[0]["config"].get("agentId", "")
                    first_model = agent_configs.get(first_id, {}).get("model", "gpt-4o")

                from src.common.cost_calculator import calculate_cost
                cost_usd = calculate_cost(first_model, prompt_tokens, compl_tokens)

                # Emit live metrics update
                from src.websocket.events import emit_metrics
                await emit_metrics(
                    str(execution_id), None,
                    total_tokens, prompt_tokens, compl_tokens,
                    round(cost_usd, 6),
                )

                output = {
                    "result": result_str,
                    "strategy": "crew",
                    "metrics": {
                        "total_tokens":       total_tokens,
                        "prompt_tokens":      prompt_tokens,
                        "completion_tokens":  compl_tokens,
                        "estimated_cost_usd": round(cost_usd, 6),
                    },
                }

                await self._log(execution_id, None, None, "info",
                                f"Crew completed — {total_tokens} tokens, ${cost_usd:.4f} USD")

            # ── Persist per-agent messages ──────────────────────
            await self._persist_agent_messages(
                execution_id, agent_nodes, agent_configs, result_str
            )

            # ── Update execution record ─────────────────────────
            duration_ms = int((datetime.now(UTC) - start_time).total_seconds() * 1000)
            if exec_row:
                exec_row.status = "completed"
                exec_row.output = output
                exec_row.completed_at = datetime.now(UTC)
                exec_row.total_tokens = total_tokens
                exec_row.prompt_tokens = prompt_tokens
                exec_row.completion_tokens = compl_tokens
                exec_row.estimated_cost_usd = cost_usd
                await self._db.flush()
                await self._db.commit()

            await self._log(execution_id, None, None, "info",
                            f"✅ Execution completed in {duration_ms}ms")

            metrics = {
                "totalTokens": total_tokens,
                "promptTokens": exec_row.prompt_tokens if exec_row else 0,
                "completionTokens": exec_row.completion_tokens if exec_row else 0,
                "estimatedCostUsd": cost_usd,
            }
            await emit_execution_completed(str(execution_id), output, metrics, duration_ms)
            log.info("Execution completed", execution_id=str(execution_id), duration_ms=duration_ms)

        except Exception as exc:
            log.exception("Execution failed", execution_id=str(execution_id))
            error_msg = str(exc)[:1000]
            if exec_row:
                exec_row.status = "failed"
                exec_row.error_message = error_msg
                exec_row.completed_at = datetime.now(UTC)
                await self._db.flush()
                await self._db.commit()
            await self._log(execution_id, None, None, "error", f"❌ Execution failed: {error_msg}")
            await emit_execution_failed(str(execution_id), error_msg)

    async def run_standalone(
        self, agent_id: uuid.UUID, message: str, channel: str = "internal"
    ) -> uuid.UUID:
        """Run a single agent turn (used by Mock Channel / WhatsApp)."""
        agent_config = await self._agent_svc.get_agent_for_runtime(agent_id)

        execution = Execution(
            agent_id=agent_id,
            status="running",
            input={"message": message},
            started_at=datetime.now(UTC),
        )
        self._db.add(execution)
        await self._db.flush()
        await self._db.commit()
        execution_id = execution.id

        await emit_execution_started(str(execution_id), "", agent_config["name"])

        # Show user's message in the Messages panel immediately
        await emit_message(
            str(execution_id),
            None,   # from_agent: None = user
            {"id": str(agent_id), "name": agent_config["name"]},
            channel,
            "user",
            message,
        )

        try:
            import asyncio as _asyncio
            _loop = _asyncio.get_running_loop()

            fake_nodes = [{
                "id": str(agent_id), "type": "agent",
                "label": agent_config["name"],
                "config": {"agentId": str(agent_id)},
            }]
            crew, cost_cb = build_sequential_crew(
                fake_nodes,
                {str(agent_id): agent_config},
                str(execution_id),
                {"query": message},
                loop=_loop,
            )

            await self._log(execution_id, agent_id, agent_config["name"], "info",
                            f"Agent [{agent_config['name']}] processing message...")

            result = await crew.kickoff_async(inputs={"query": message})
            response_text = str(result)

            # Persist the conversation
            user_msg = ExecutionMessage(
                execution_id=execution_id,
                channel=channel,
                role="user",
                content=message,
            )
            self._db.add(user_msg)

            agent_msg = ExecutionMessage(
                execution_id=execution_id,
                from_agent_id=agent_id,
                channel=channel,
                role="assistant",
                content=response_text[:10000],
                token_count=cost_cb.summary.get("total_tokens"),
            )
            self._db.add(agent_msg)

            total_tokens = cost_cb.summary.get("total_tokens", 0)
            cost_usd = cost_cb.summary.get("estimated_cost_usd", 0.0)

            execution.status = "completed"
            execution.output = {"response": response_text, "metrics": cost_cb.summary}
            execution.completed_at = datetime.now(UTC)
            execution.total_tokens = total_tokens
            execution.estimated_cost_usd = cost_usd
            await self._db.flush()
            await self._db.commit()

            await self._log(execution_id, agent_id, agent_config["name"], "info",
                            f"Completed — {total_tokens} tokens, ${cost_usd:.4f}")

            await emit_message(
                str(execution_id),
                {"id": str(agent_id), "name": agent_config["name"]},
                None, channel, "assistant", response_text
            )
            duration_ms = int((datetime.now(UTC) - execution.started_at).total_seconds() * 1000)
            await emit_execution_completed(
                str(execution_id),
                {"response": response_text},
                cost_cb.summary,
                duration_ms,
            )

            return execution_id

        except Exception as exc:
            log.exception("Standalone run failed", agent_id=str(agent_id))
            execution.status = "failed"
            execution.error_message = str(exc)[:1000]
            execution.completed_at = datetime.now(UTC)
            await self._db.flush()
            await self._db.commit()
            await emit_execution_failed(str(execution_id), str(exc))
            raise

    # ── Private helpers ─────────────────────────────────────────

    async def _log(
        self,
        execution_id: uuid.UUID,
        agent_id: uuid.UUID | None,
        agent_name: str | None,
        level: str,
        message: str,
        metadata: dict | None = None,
    ) -> None:
        """Emit a Socket.IO log event AND commit to execution_logs table immediately.

        IMPORTANT: Must commit (not just flush) so that the monitoring API's
        separate DB connection can see the entry during polling — flush() only
        makes it visible within the same transaction.
        """
        # 1. Emit WS event immediately (real-time)
        await emit_log(
            str(execution_id), str(agent_id) if agent_id else None,
            agent_name, level, message, metadata
        )
        # 2. Persist + commit so polls see it immediately
        entry = ExecutionLog(
            execution_id=execution_id,
            agent_id=agent_id,
            level=level,
            message=message,
            metadata_=metadata,
        )
        self._db.add(entry)
        try:
            await self._db.flush()
            await self._db.commit()  # commit immediately — not at the end
        except Exception:
            pass  # don't let log writes crash the execution

    async def _persist_agent_messages(
        self,
        execution_id: uuid.UUID,
        agent_nodes: list[dict],
        agent_configs: dict[str, dict],
        final_result: str,
    ) -> None:
        """Persist one ExecutionMessage per agent to the DB (for historical view).

        NOTE: WS emit_message() is already called from crew_builder's task_callback
        in real-time. This method only handles DB persistence so the history page
        works for users who load the execution after it completes.
        """
        for idx, node in enumerate(agent_nodes):
            agent_id_str = node["config"].get("agentId", "")
            config = agent_configs.get(agent_id_str, {})
            agent_name = config.get("name", f"Agent {idx+1}")

            content = final_result[:10000] if idx == len(agent_nodes) - 1 else \
                      f"[{agent_name}] completed its task and passed output to the next agent."

            to_agent_id_str = ""
            if idx + 1 < len(agent_nodes):
                to_agent_id_str = agent_nodes[idx + 1]["config"].get("agentId", "")

            msg = ExecutionMessage(
                execution_id=execution_id,
                from_agent_id=uuid.UUID(agent_id_str) if agent_id_str else None,
                to_agent_id=uuid.UUID(to_agent_id_str) if to_agent_id_str else None,
                channel="internal",
                role="assistant",
                content=content,
            )
            self._db.add(msg)

        try:
            await self._db.flush()
            await self._db.commit()
        except Exception as exc:
            log.warning("Failed to persist agent messages", error=str(exc))
