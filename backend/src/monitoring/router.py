# ============================================================
# JUNO — Monitoring FastAPI Router
# © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
# ============================================================
from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.agents.models import Agent
from src.channels.models import AgentChannel
from src.common.pagination import SuccessResponse
from src.database import get_db
from src.runtime.models import Execution, ExecutionLog, ExecutionMessage
from src.workflows.models import Workflow

router = APIRouter(prefix="/monitoring", tags=["Monitoring"])


@router.get("/dashboard", response_model=SuccessResponse[dict])
async def get_dashboard(db: AsyncSession = Depends(get_db)) -> SuccessResponse[dict]:
    from datetime import UTC, datetime, timedelta
    today = datetime.now(UTC).replace(hour=0, minute=0, second=0, microsecond=0)

    # Agent counts
    agent_counts = {s: 0 for s in ("idle", "running", "error")}
    agent_rows = (await db.execute(
        select(Agent.status, func.count(Agent.id)).group_by(Agent.status)
    )).all()
    for row_status, cnt in agent_rows:
        if row_status in agent_counts:
            agent_counts[row_status] = cnt
    total_agents = sum(agent_counts.values())

    # Workflow counts
    total_wf = (await db.execute(select(func.count(Workflow.id)))).scalar_one()
    active_wf = (await db.execute(
        select(func.count(Workflow.id)).where(Workflow.status == "active")
    )).scalar_one()

    # Execution counts
    running = (await db.execute(
        select(func.count(Execution.id)).where(Execution.status == "running")
    )).scalar_one()
    completed_today = (await db.execute(
        select(func.count(Execution.id))
        .where(Execution.status == "completed")
        .where(Execution.completed_at >= today)
    )).scalar_one()
    failed_today = (await db.execute(
        select(func.count(Execution.id))
        .where(Execution.status == "failed")
        .where(Execution.completed_at >= today)
    )).scalar_one()

    # Channel counts
    channel_rows = (await db.execute(
        select(AgentChannel.channel_type, func.count(AgentChannel.id))
        .group_by(AgentChannel.channel_type)
    )).all()
    channel_counts: dict[str, int] = {}
    for ct, cnt in channel_rows:
        channel_counts[ct] = cnt

    # Cost today
    cost_today = (await db.execute(
        select(func.sum(Execution.estimated_cost_usd))
        .where(Execution.completed_at >= today)
    )).scalar_one() or 0.0

    # Recent executions
    recent = (await db.execute(
        select(Execution)
        .order_by(Execution.created_at.desc())
        .limit(10)
    )).scalars().all()

    # Resolve workflow and agent names in two batch queries
    wf_ids  = {e.workflow_id for e in recent if e.workflow_id}
    ag_ids  = {e.agent_id   for e in recent if e.agent_id}

    wf_names: dict[str, str] = {}
    ag_names: dict[str, str] = {}

    if wf_ids:
        rows = (await db.execute(
            select(Workflow.id, Workflow.name).where(Workflow.id.in_(wf_ids))
        )).all()
        wf_names = {str(r.id): r.name for r in rows}

    if ag_ids:
        rows = (await db.execute(
            select(Agent.id, Agent.name).where(Agent.id.in_(ag_ids))
        )).all()
        ag_names = {str(r.id): r.name for r in rows}

    return SuccessResponse(data={
        "agents": {
            "total": total_agents,
            "idle": agent_counts["idle"],
            "running": agent_counts["running"],
            "error": agent_counts["error"],
        },
        "workflows": {"total": total_wf, "active": active_wf},
        "executions": {
            "running": running,
            "completed_today": completed_today,
            "failed_today": failed_today,
        },
        "channels": channel_counts,
        "costs": {
            "total_today_usd": float(cost_today),
        },
        "recent_executions": [
            {
                "id": str(e.id),
                "status": e.status,
                "created_at": e.created_at.isoformat(),
                "estimated_cost_usd": float(e.estimated_cost_usd),
                "total_tokens": e.total_tokens or 0,
                "workflow_name": wf_names.get(str(e.workflow_id)) if e.workflow_id else None,
                "agent_name":   ag_names.get(str(e.agent_id))    if e.agent_id   else None,
                "duration_ms": (
                    int((e.completed_at - e.started_at).total_seconds() * 1000)
                    if e.completed_at and e.started_at else None
                ),
            }
            for e in recent
        ],
    })


@router.get("/executions/{execution_id}", response_model=SuccessResponse[dict])
async def get_execution(
    execution_id: uuid.UUID, db: AsyncSession = Depends(get_db)
) -> SuccessResponse[dict]:
    exec_row = await db.get(Execution, execution_id)
    if not exec_row:
        from src.common.exceptions import ExecutionNotFoundError
        raise ExecutionNotFoundError(f"Execution '{execution_id}' not found")
    return SuccessResponse(data={
        "id": str(exec_row.id),
        "workflow_id": str(exec_row.workflow_id) if exec_row.workflow_id else None,
        "status": exec_row.status,
        "input": exec_row.input,
        "output": exec_row.output,
        "started_at": exec_row.started_at.isoformat() if exec_row.started_at else None,
        "completed_at": exec_row.completed_at.isoformat() if exec_row.completed_at else None,
        "metrics": {
            "total_tokens": exec_row.total_tokens,
            "prompt_tokens": exec_row.prompt_tokens,
            "completion_tokens": exec_row.completion_tokens,
            "estimated_cost_usd": float(exec_row.estimated_cost_usd),
        },
        "error_message": exec_row.error_message,
    })


@router.get("/executions/{execution_id}/messages", response_model=SuccessResponse[list])
async def get_messages(
    execution_id: uuid.UUID, db: AsyncSession = Depends(get_db)
) -> SuccessResponse[list]:
    from src.agents.models import Agent

    rows = (await db.execute(
        select(ExecutionMessage)
        .where(ExecutionMessage.execution_id == execution_id)
        .order_by(ExecutionMessage.timestamp.asc())
    )).scalars().all()

    # Collect all referenced agent IDs and look up their names in one query
    agent_ids = {m.from_agent_id for m in rows if m.from_agent_id} | \
                {m.to_agent_id   for m in rows if m.to_agent_id}
    agent_names: dict[str, str] = {}
    if agent_ids:
        agent_rows = (await db.execute(
            select(Agent.id, Agent.name).where(Agent.id.in_(agent_ids))
        )).all()
        agent_names = {str(r.id): r.name for r in agent_rows}

    def agent_obj(agent_id: object) -> dict | None:
        if not agent_id:
            return None
        sid = str(agent_id)
        return {"id": sid, "name": agent_names.get(sid, "Agent")}

    return SuccessResponse(data=[
        {
            "id": str(m.id),
            # Return {id, name} objects — matches the WS execution:message event structure
            "fromAgent": agent_obj(m.from_agent_id),
            "toAgent":   agent_obj(m.to_agent_id),
            "channel": m.channel,
            "role": m.role,
            "content": m.content,
            "token_count": m.token_count,
            "timestamp": m.timestamp.isoformat(),
        }
        for m in rows
    ])


@router.get("/executions/{execution_id}/logs", response_model=SuccessResponse[list])
async def get_logs(
    execution_id: uuid.UUID,
    level: str | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
) -> SuccessResponse[list]:
    q = select(ExecutionLog).where(ExecutionLog.execution_id == execution_id)
    if level:
        q = q.where(ExecutionLog.level == level)
    q = q.order_by(ExecutionLog.timestamp.asc())
    rows = (await db.execute(q)).scalars().all()
    return SuccessResponse(data=[
        {
            "id": str(lg.id),
            "agent_id": str(lg.agent_id) if lg.agent_id else None,
            "level": lg.level,
            "message": lg.message,
            "metadata": lg.metadata_,
            "timestamp": lg.timestamp.isoformat(),
        }
        for lg in rows
    ])
