# ============================================================
# JUNO — Agents FastAPI Router
# © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
# ============================================================
from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from src.agents.schemas import (
    AgentResponse,
    AgentSummaryResponse,
    CreateAgentRequest,
    StartAgentRequest,
    StartAgentResponse,
    UpdateAgentRequest,
)
from src.agents.service import AgentService
from src.common.pagination import PaginatedResponse, SuccessResponse
from src.database import get_db

router = APIRouter(prefix="/agents", tags=["Agents"])


def get_service(db: AsyncSession = Depends(get_db)) -> AgentService:
    return AgentService(db)


@router.get("", response_model=PaginatedResponse[AgentSummaryResponse])
async def list_agents(
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    status_filter: str | None = Query(default=None, alias="status"),
    search: str | None = Query(default=None),
    svc: AgentService = Depends(get_service),
) -> PaginatedResponse[AgentSummaryResponse]:
    agents, total = await svc.list_agents(page, limit, status_filter, search)
    summaries = [AgentSummaryResponse.model_validate(a) for a in agents]
    return PaginatedResponse.create(summaries, total, page, limit)


@router.post("", response_model=SuccessResponse[AgentResponse], status_code=status.HTTP_201_CREATED)
async def create_agent(
    req: CreateAgentRequest,
    svc: AgentService = Depends(get_service),
) -> SuccessResponse[AgentResponse]:
    agent = await svc.create_agent(req)
    return SuccessResponse(data=AgentResponse.model_validate(agent))


@router.get("/{agent_id}", response_model=SuccessResponse[AgentResponse])
async def get_agent(
    agent_id: uuid.UUID,
    svc: AgentService = Depends(get_service),
) -> SuccessResponse[AgentResponse]:
    agent = await svc.get_agent(agent_id)
    return SuccessResponse(data=AgentResponse.model_validate(agent))


@router.put("/{agent_id}", response_model=SuccessResponse[AgentResponse])
async def update_agent(
    agent_id: uuid.UUID,
    req: UpdateAgentRequest,
    svc: AgentService = Depends(get_service),
) -> SuccessResponse[AgentResponse]:
    agent = await svc.update_agent(agent_id, req)
    return SuccessResponse(data=AgentResponse.model_validate(agent))


@router.delete("/{agent_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_agent(
    agent_id: uuid.UUID,
    svc: AgentService = Depends(get_service),
) -> None:
    await svc.delete_agent(agent_id)


@router.post("/{agent_id}/start", response_model=SuccessResponse[StartAgentResponse])
async def start_agent(
    agent_id: uuid.UUID,
    req: StartAgentRequest,
) -> SuccessResponse[StartAgentResponse]:
    """Start a standalone agent run using its own session (no request-session leak)."""
    from src.database import AsyncSessionLocal
    from src.runtime.orchestrator import RuntimeOrchestrator

    async with AsyncSessionLocal() as db:
        orchestrator = RuntimeOrchestrator(db)
        execution_id = await orchestrator.run_standalone(agent_id, req.input)
        await db.commit()
    return SuccessResponse(data=StartAgentResponse(
        execution_id=execution_id, agent_id=agent_id
    ))


@router.post("/{agent_id}/stop", response_model=SuccessResponse[dict])
async def stop_agent(
    agent_id: uuid.UUID,
    svc: AgentService = Depends(get_service),
) -> SuccessResponse[dict]:
    await svc.set_status(agent_id, "idle")
    return SuccessResponse(data={"agent_id": str(agent_id), "status": "idle"})


@router.get("/{agent_id}/memory", response_model=SuccessResponse[dict])
async def get_agent_memory(
    agent_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
) -> SuccessResponse[dict]:
    from src.runtime.memory_service import MemoryService
    memory_svc = MemoryService(db)
    snapshots = await memory_svc.get_snapshots(agent_id)
    return SuccessResponse(data={"agent_id": str(agent_id), "snapshots": snapshots})


@router.delete("/{agent_id}/memory", response_model=SuccessResponse[dict])
async def clear_agent_memory(
    agent_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
) -> SuccessResponse[dict]:
    from src.runtime.memory_service import MemoryService
    memory_svc = MemoryService(db)
    count = await memory_svc.clear_snapshots(agent_id)
    return SuccessResponse(data={"agent_id": str(agent_id), "cleared_snapshots": count})
