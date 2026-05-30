# ============================================================
# JUNO — CrewAI Flow Builder (conditional + feedback loop workflows)
# Dynamically constructs a CrewAI Flow class from a workflow definition.
# © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
# ============================================================
from __future__ import annotations

import asyncio
import json
import re
from typing import Any

import structlog
from crewai import Crew, Process, Task
from crewai.flow.flow import Flow, listen, router, start
from pydantic import BaseModel

from src.runtime.agent_factory import build_crewai_agent
from src.runtime.cost_tracker import CostTrackingCallback

log = structlog.get_logger()


def _extract_metadata_from_output(output: str) -> dict:
    """Extract structured key→value metadata from an agent's free-text output.

    Agents are instructed to embed their decisions as structured data.
    This function tries three strategies in priority order:

    1. ```json { ... } ``` code block — most explicit, highest priority
    2. Bare JSON object anywhere in the text
    3. Key: value patterns for known metadata fields (score, category, etc.)

    Returned keys are lower-cased so conditions like
    ``state.metadata.score >= 7`` work regardless of the agent's casing.
    """
    # ── Strategy 1: ```json { ... } ``` code block ──────────────
    json_block = re.search(r'```json\s*(\{[^`]+\})\s*```', output, re.DOTALL | re.IGNORECASE)
    if json_block:
        try:
            data = json.loads(json_block.group(1))
            if isinstance(data, dict):
                return {k.lower(): v for k, v in data.items()}
        except (json.JSONDecodeError, ValueError):
            pass

    # ── Strategy 2: bare JSON object ────────────────────────────
    json_obj = re.search(r'\{[^{}]+\}', output, re.DOTALL)
    if json_obj:
        try:
            data = json.loads(json_obj.group(0))
            if isinstance(data, dict) and any(
                k.lower() in ('score', 'rating', 'category', 'status', 'label', 'priority', 'passed')
                for k in data
            ):
                return {k.lower(): v for k, v in data.items()}
        except (json.JSONDecodeError, ValueError):
            pass

    # ── Strategy 3: key: value patterns ─────────────────────────
    metadata: dict = {}
    numeric_fields = ('score', 'rating', 'confidence', 'quality')
    text_fields    = ('category', 'status', 'label', 'priority', 'type')

    for field in numeric_fields:
        m = re.search(rf'\b{field}\s*[:=]\s*([\d.]+)', output, re.IGNORECASE)
        if m:
            try:
                val = float(m.group(1))
                metadata[field] = int(val) if val == int(val) else val
            except ValueError:
                pass

    for field in text_fields:
        m = re.search(rf'\b{field}\s*[:=]\s*[\'"]?(\w+)[\'"]?', output, re.IGNORECASE)
        if m:
            metadata[field] = m.group(1).lower()

    return metadata


class WorkflowFlowState(BaseModel):
    """Shared state object passed between all flow steps."""
    input_data: dict = {}
    agent_outputs: dict[str, str] = {}  # node_id → output text
    metadata: dict[str, Any] = {}       # for conditions: score, category, loop_count
    execution_id: str = ""
    error: str | None = None


async def _run_agent_node_async(
    node: dict,
    agent_configs: dict[str, dict],
    state: WorkflowFlowState,
    execution_id: str,
    usage_acc: dict | None = None,
    loop: "asyncio.AbstractEventLoop | None" = None,
) -> str:
    """Run a single agent node asynchronously.

    Uses asyncio.to_thread so the blocking crew.kickoff() call does NOT
    stall the FastAPI event loop during LLM inference.
    """
    agent_id = node["config"]["agentId"]
    config = agent_configs.get(agent_id)
    if not config:
        raise ValueError(f"Agent config not found for ID: {agent_id}")

    # Capture the running loop if not provided — needed for thread-safe WS emission
    _loop = loop or asyncio.get_running_loop()
    cost_cb = CostTrackingCallback(
        execution_id=execution_id,
        agent_id=agent_id,
        agent_name=config["name"],
        model=config["model"],
        loop=_loop,
    )
    crewai_agent = build_crewai_agent(config, execution_id, cost_cb)

    prior_outputs = "\n\n".join(
        f"[{nid}]: {out}" for nid, out in state.agent_outputs.items()
    )
    task_input = (
        f"Original input: {state.input_data}\n\n"
        + (f"Prior outputs:\n{prior_outputs}\n\n" if prior_outputs else "")
        + f"Current metadata: {state.metadata}"
    )

    task = Task(
        description=task_input,
        expected_output="A clear, well-structured response completing your role.",
        agent=crewai_agent,
    )
    crew = Crew(agents=[crewai_agent], tasks=[task], process=Process.sequential, verbose=False)

    # Run the blocking crew.kickoff() in a thread pool so we don't block the event loop
    result = await asyncio.to_thread(crew.kickoff)

    if usage_acc is not None:
        try:
            usage = crew.calculate_usage_metrics()
            usage_acc["total_tokens"]      += getattr(usage, "total_tokens",      0) or 0
            usage_acc["prompt_tokens"]     += getattr(usage, "prompt_tokens",     0) or 0
            usage_acc["completion_tokens"] += getattr(usage, "completion_tokens", 0) or 0
            usage_acc.setdefault("model", config["model"])
        except Exception:
            log.warning("Flow node usage metrics unavailable", agent_id=agent_id)

    return str(result)


def build_flow_from_workflow(
    workflow_nodes: list[dict],
    workflow_edges: list[dict],
    agent_configs: dict[str, dict],
    execution_id: str,
    input_data: dict,
    usage_acc: dict | None = None,
    loop: "asyncio.AbstractEventLoop | None" = None,
) -> Flow:
    """Build and return an instantiated CrewAI Flow for the given workflow.

    Handles:
    - Sequential execution (fallback for non-conditional workflows)
    - Conditional routing via edge conditions
    - Feedback loops via backward edges
    """
    node_map = {n["id"]: n for n in workflow_nodes}
    edge_map: dict[str, list[dict]] = {}
    for edge in workflow_edges:
        edge_map.setdefault(edge["source"], []).append(edge)

    # Identify entry node (node with no incoming edges)
    all_targets = {e["target"] for e in workflow_edges}
    entry_nodes = [n for n in workflow_nodes if n["id"] not in all_targets and n["type"] in ("trigger", "agent")]
    entry_node = entry_nodes[0] if entry_nodes else workflow_nodes[0]

    # Capture in closure
    _edges = workflow_edges
    _agent_cfgs = agent_configs
    _exec_id = execution_id
    _input = input_data
    _entry_id = entry_node["id"]
    _usage_acc = usage_acc
    _loop = loop  # main event loop for thread-safe WS emission

    class DynamicWorkflowFlow(Flow[WorkflowFlowState]):
        """Dynamically constructed flow — use build_flow_from_workflow(), not directly."""

        @start()
        async def run_entry(self) -> None:
            self.state.execution_id = _exec_id
            self.state.input_data = _input
            entry = node_map.get(_entry_id)
            if entry and entry["type"] == "agent":
                output = await _run_agent_node_async(entry, _agent_cfgs, self.state, _exec_id, _usage_acc, _loop)
                self.state.agent_outputs[_entry_id] = output

        @router(run_entry)
        def route_from_entry(self) -> str:
            return self._evaluate_edges(_entry_id)

        def _evaluate_edges(self, from_node_id: str) -> str:
            """Return the target node_id for routing, or 'done' if at end."""
            outgoing = edge_map.get(from_node_id, [])
            if not outgoing:
                return "done"

            for edge in outgoing:
                condition = edge.get("condition")
                if condition:
                    try:
                        if self._eval_condition(condition):
                            return edge["target"]
                    except Exception as e:
                        log.warning("Condition eval failed — skipping conditional edge",
                                    condition=condition, error=str(e))
                else:
                    # Unconditional edge — always take it
                    return edge["target"]

            # No condition matched and no unconditional edge — we're done
            return "done"

        def _eval_condition(self, expression: str) -> bool:
            """Evaluate a condition expression against the flow state.

            Translates JS-style expressions to Python before eval.
            Returns False (rather than raising) when a metadata key is missing
            so the flow falls through to the next unconditional edge instead of
            crashing the execution.
            """
            py_expr = (
                expression
                .replace("state.metadata.", "metadata_")
                .replace("===", "==")
                .replace("!==", "!=")
                .replace("&&", "and")
                .replace("||", "or")
                .replace("true", "True")
                .replace("false", "False")
            )
            safe_locals = {
                f"metadata_{k}": v for k, v in self.state.metadata.items()
            }
            try:
                return bool(eval(py_expr, {"__builtins__": {}}, safe_locals))  # noqa: S307
            except (KeyError, NameError):
                # Missing metadata key — condition not satisfied yet
                return False

        async def _run_node_async(self, node_id: str) -> None:
            """Execute a single agent node, respecting the loop guard."""
            node = node_map.get(node_id)
            if not node or node["type"] != "agent":
                return

            max_iter = node.get("config", {}).get("maxLoopIterations", 3)
            loop_count = self.state.metadata.get("loop_count", 0)
            if loop_count >= max_iter:
                log.warning("Loop guard triggered — stopping feedback loop",
                            node_id=node_id, loop_count=loop_count)
                return

            output = await _run_agent_node_async(node, _agent_cfgs, self.state, _exec_id, _usage_acc, _loop)
            self.state.agent_outputs[node_id] = output

            # Extract structured metadata from agent output so conditions like
            # state.metadata.score >= 7 work without manual state writes.
            extracted = _extract_metadata_from_output(output)
            if extracted:
                self.state.metadata.update(extracted)
                log.info("Metadata extracted from agent output",
                         node_id=node_id, keys=list(extracted.keys()))

            # Increment loop counter if this node is a target of a backward edge
            is_on_loop = any(
                e.get("is_backward_edge") and e["target"] == node_id
                for e in _edges
            )
            if is_on_loop:
                self.state.metadata["loop_count"] = loop_count + 1

        @listen(route_from_entry)
        async def handle_node(self, node_id: str) -> str:
            """Traverse ALL remaining nodes until 'done'.

            FIX: The original version only executed ONE intermediate hop.
            When handle_node returned a non-'done' node ID, nothing was
            listening to that value, so all subsequent nodes were silently
            skipped. The while-loop below ensures every node in the path
            is executed regardless of chain length.
            """
            current = node_id
            while current and current != "done":
                await self._run_node_async(current)
                current = self._evaluate_edges(current)
            return "done"

        @listen("done")
        def finalize(self) -> dict:
            return {
                "outputs": self.state.agent_outputs,
                "metadata": self.state.metadata,
                "final_output": list(self.state.agent_outputs.values())[-1]
                if self.state.agent_outputs else "",
            }

    return DynamicWorkflowFlow()
