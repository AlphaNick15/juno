# ============================================================
# JUNO — CrewAI Crew Builder (sequential workflows)
# Converts a linear workflow definition into a crewai.Crew.
# © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
# ============================================================
from __future__ import annotations

import structlog
from crewai import Crew, Process, Task

from src.runtime.agent_factory import build_crewai_agent
from src.runtime.cost_tracker import CostTrackingCallback
from src.websocket.events import emit_log, emit_message

log = structlog.get_logger()


def build_sequential_crew(
    workflow_nodes: list[dict],
    agent_configs: dict[str, dict],
    execution_id: str,
    input_data: dict,
    loop: "asyncio.AbstractEventLoop | None" = None,
) -> tuple[Crew, CostTrackingCallback]:
    """Build a CrewAI Crew for a simple sequential workflow (no conditions, no loops).

    Args:
        workflow_nodes: Ordered agent node defs from the workflow graph
        agent_configs:  Map of agentId → agent config dict
        execution_id:   Used for WebSocket room identification
        input_data:     User-supplied input dict

    Returns:
        (Crew instance ready to kickoff, shared CostTrackingCallback)
    """
    agent_nodes = [n for n in workflow_nodes if n["type"] == "agent"]

    if not agent_nodes:
        raise ValueError("No agent nodes found in workflow")

    # Use the first agent's model for cost tracking (we accumulate across all turns)
    first_agent_id = agent_nodes[0]["config"]["agentId"]
    first_config = agent_configs[first_agent_id]

    cost_callback = CostTrackingCallback(
        execution_id=execution_id,
        agent_id=first_agent_id,
        agent_name=first_config["name"],
        model=first_config["model"],
        loop=loop,
    )

    agents = []
    tasks = []
    context_agents: list = []  # for task context chaining

    for idx, node in enumerate(agent_nodes):
        agent_id = node["config"]["agentId"]
        config = agent_configs.get(agent_id)
        if not config:
            raise ValueError(f"Agent config not found for ID: {agent_id}")

        # Each agent gets its own callback so costs are attributed correctly
        node_callback = CostTrackingCallback(
            execution_id=execution_id,
            agent_id=agent_id,
            agent_name=config["name"],
            model=config["model"],
            loop=loop,
        )

        crewai_agent = build_crewai_agent(config, execution_id, node_callback)
        agents.append(crewai_agent)

        # Build task description from input or prior output
        if idx == 0:
            task_desc = (
                f"Process the following input and complete your assigned role.\n\n"
                f"Input: {input_data.get('query') or input_data.get('input') or str(input_data)}"
            )
            task = Task(
                description=task_desc,
                expected_output="A comprehensive, accurate response to the input.",
                agent=crewai_agent,
            )
        else:
            task = Task(
                description=(
                    "Based on the previous agent's output, complete your assigned role. "
                    "Refer to the context from earlier steps."
                ),
                expected_output="A high-quality output continuing from the previous step.",
                agent=crewai_agent,
                context=list(tasks),  # receive all prior task outputs as context
            )

        tasks.append(task)

        import asyncio

    # Track which task index we're on (incremented in task_callback)
    _task_idx = [0]

    def _schedule(coro: object) -> None:
        """Schedule a coroutine on the captured main event loop from any thread.

        CrewAI's kickoff_async() runs the crew in a thread-pool executor.
        Calling asyncio.get_event_loop() or ensure_future() from that thread
        returns/uses a different loop than the FastAPI event loop, so
        sio.emit() calls would fire into an orphan loop and never reach
        the browser.  run_coroutine_threadsafe() is the correct primitive
        for cross-thread scheduling onto a specific running loop.
        """
        if loop and loop.is_running():
            asyncio.run_coroutine_threadsafe(coro, loop)  # type: ignore[arg-type]

    # step_callback — fires after each agent action (tool call / thought)
    def _step_callback(step_output: object) -> None:
        try:
            msg = str(step_output)[:400]
            _schedule(emit_log(
                execution_id=execution_id,
                agent_id=None, agent_name=None,
                level="debug",
                message=f"↳ {msg}",
            ))
        except Exception:
            pass

    # task_callback — fires when each Task completes (one per agent in sequential crew)
    # This is where we emit REAL-TIME MESSAGES to the message timeline.
    def _task_callback(task_output: object) -> None:
        try:
            idx = _task_idx[0]
            _task_idx[0] += 1

            content = str(task_output) if task_output else ""

            # Identify which agent just completed
            from_agent_id = ""
            from_agent_name = f"Agent {idx + 1}"
            if idx < len(agent_nodes):
                from_agent_id = agent_nodes[idx]["config"].get("agentId", "")
                cfg = agent_configs.get(from_agent_id, {})
                from_agent_name = cfg.get("name", from_agent_name)

            # Identify the next agent (recipient)
            to_agent_id = ""
            to_agent_name = ""
            if idx + 1 < len(agent_nodes):
                to_agent_id = agent_nodes[idx + 1]["config"].get("agentId", "")
                to_agent_name = agent_configs.get(to_agent_id, {}).get("name", "")

            # 1. Emit log entry
            _schedule(emit_log(
                execution_id=execution_id,
                agent_id=from_agent_id or None,
                agent_name=from_agent_name,
                level="info",
                message=f"✓ [{from_agent_name}] completed task",
            ))

            # 2. Emit message event — appears in the Message Timeline panel in real time
            _schedule(emit_message(
                execution_id=execution_id,
                from_agent={"id": from_agent_id, "name": from_agent_name},
                to_agent={"id": to_agent_id, "name": to_agent_name} if to_agent_id else None,
                channel="internal",
                role="assistant",
                content=content[:3000],
            ))
        except Exception:
            pass

    crew = Crew(
        agents=agents,
        tasks=tasks,
        process=Process.sequential,
        verbose=True,
        step_callback=_step_callback,
        task_callback=_task_callback,
        memory=any(
            agent_configs.get(n["config"]["agentId"], {})
            .get("memory_config", {})
            .get("enabled", False)
            for n in agent_nodes
        ),
    )

    log.info(
        "Built sequential crew",
        execution_id=execution_id,
        num_agents=len(agents),
        num_tasks=len(tasks),
    )

    return crew, cost_callback
