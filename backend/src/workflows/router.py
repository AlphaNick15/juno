# ============================================================
# JUNO — Workflows FastAPI Router
# © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
# ============================================================
from __future__ import annotations

import uuid
from datetime import UTC, datetime

from fastapi import APIRouter, BackgroundTasks, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from src.common.pagination import PaginatedResponse, SuccessResponse
from src.database import get_db
from src.workflows.schemas import (
    CreateWorkflowRequest,
    ExecuteWorkflowRequest,
    ExecuteWorkflowResponse,
    FromTemplateRequest,
    TemplateSummary,
    UpdateWorkflowRequest,
    WorkflowResponse,
    WorkflowSummaryResponse,
)
from src.workflows.service import WorkflowService
from src.workflows.template_service import (
    extract_agent_slots,
    get_all_templates,
    get_template_by_id,
)

router = APIRouter(prefix="/workflows", tags=["Workflows"])


def get_svc(db: AsyncSession = Depends(get_db)) -> WorkflowService:
    return WorkflowService(db)


@router.get("", response_model=PaginatedResponse[WorkflowSummaryResponse])
async def list_workflows(
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    status_filter: str | None = Query(default=None, alias="status"),
    search: str | None = Query(default=None),
    svc: WorkflowService = Depends(get_svc),
) -> PaginatedResponse[WorkflowSummaryResponse]:
    workflows, total = await svc.list_workflows(page, limit, status_filter, search)
    summaries = [WorkflowSummaryResponse.from_workflow(w) for w in workflows]
    return PaginatedResponse.create(summaries, total, page, limit)


@router.get("/templates", response_model=SuccessResponse[list[TemplateSummary]])
async def list_templates() -> SuccessResponse[list[TemplateSummary]]:
    templates = get_all_templates()
    summaries = [
        TemplateSummary(
            id=t["id"],
            name=t["name"],
            description=t.get("description"),
            tags=t.get("tags", []),
            node_count=len(t.get("nodes", [])),
            agent_slots=extract_agent_slots(t["id"]),
        )
        for t in templates
    ]
    return SuccessResponse(data=summaries)


@router.get("/templates/{template_id}", response_model=SuccessResponse[dict])
async def get_template(template_id: str) -> SuccessResponse[dict]:
    """Return the full template definition — including nodes and edges —
    so the frontend canvas can deserialize and render it."""
    template = get_template_by_id(template_id)   # raises 404 if not found
    return SuccessResponse(data={
        "id":          template["id"],
        "name":        template["name"],
        "description": template.get("description", ""),
        "tags":        template.get("tags", []),
        "nodes":       template.get("nodes", []),
        "edges":       template.get("edges", []),
        "agent_slots": extract_agent_slots(template_id),
    })


@router.post("/from-template", response_model=SuccessResponse[WorkflowResponse], status_code=status.HTTP_201_CREATED)
async def create_from_template(
    req: FromTemplateRequest,
    svc: WorkflowService = Depends(get_svc),
) -> SuccessResponse[WorkflowResponse]:
    wf = await svc.create_from_template(req)
    return SuccessResponse(data=WorkflowResponse.model_validate(wf))


@router.post("", response_model=SuccessResponse[WorkflowResponse], status_code=status.HTTP_201_CREATED)
async def create_workflow(
    req: CreateWorkflowRequest,
    svc: WorkflowService = Depends(get_svc),
) -> SuccessResponse[WorkflowResponse]:
    wf = await svc.create_workflow(req)
    return SuccessResponse(data=WorkflowResponse.model_validate(wf))


@router.get("/{workflow_id}", response_model=SuccessResponse[WorkflowResponse])
async def get_workflow(
    workflow_id: uuid.UUID,
    svc: WorkflowService = Depends(get_svc),
) -> SuccessResponse[WorkflowResponse]:
    wf = await svc.get_workflow(workflow_id)
    return SuccessResponse(data=WorkflowResponse.model_validate(wf))


@router.put("/{workflow_id}", response_model=SuccessResponse[WorkflowResponse])
async def update_workflow(
    workflow_id: uuid.UUID,
    req: UpdateWorkflowRequest,
    svc: WorkflowService = Depends(get_svc),
) -> SuccessResponse[WorkflowResponse]:
    wf = await svc.update_workflow(workflow_id, req)
    return SuccessResponse(data=WorkflowResponse.model_validate(wf))


@router.delete("/{workflow_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_workflow(
    workflow_id: uuid.UUID,
    svc: WorkflowService = Depends(get_svc),
) -> None:
    await svc.delete_workflow(workflow_id)


async def _run_execution_background(
    execution_id: uuid.UUID,
    workflow_id: uuid.UUID,
    nodes: list[dict],
    edges: list[dict],
    input_data: dict,
    workflow_name: str,
) -> None:
    """Background task that opens its own DB session.

    IMPORTANT: must NOT use the request-scoped session — that session is
    committed and closed before/after the handler returns, making it
    unavailable to background tasks. A fresh session avoids that lifecycle issue.
    """
    from src.database import AsyncSessionLocal
    from src.runtime.orchestrator import RuntimeOrchestrator

    async with AsyncSessionLocal() as db:
        try:
            orchestrator = RuntimeOrchestrator(db)
            await orchestrator.run_workflow_background(
                execution_id, workflow_id, nodes, edges, input_data, workflow_name
            )
            await db.commit()
        except Exception:
            await db.rollback()
            raise


@router.post("/{workflow_id}/execute", response_model=SuccessResponse[ExecuteWorkflowResponse])
async def execute_workflow(
    workflow_id: uuid.UUID,
    req: ExecuteWorkflowRequest,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
) -> SuccessResponse[ExecuteWorkflowResponse]:
    """Trigger a workflow execution. Returns 202 immediately with execution_id.
    Subscribe to WS room 'execution:<id>' for real-time updates."""
    from src.runtime.orchestrator import RuntimeOrchestrator
    svc = WorkflowService(db)
    wf = await svc.get_workflow(workflow_id)

    # Create execution record and commit it immediately so it's
    # visible to the browser's next request (avoids race condition → 404).
    orchestrator = RuntimeOrchestrator(db)
    execution_id = await orchestrator.execute_workflow(
        workflow_id, wf.nodes or [], wf.edges or [], req.input
    )
    # Capture values now — wf object may not be available in background
    nodes = list(wf.nodes or [])
    edges = list(wf.edges or [])
    name  = wf.name

    # Background task uses its OWN fresh session (not the request session)
    background_tasks.add_task(
        _run_execution_background,
        execution_id,
        workflow_id,
        nodes,
        edges,
        req.input,
        name,
    )

    return SuccessResponse(data=ExecuteWorkflowResponse(
        execution_id=execution_id,
        workflow_id=workflow_id,
        started_at=datetime.now(UTC),
        websocket_room=f"execution:{execution_id}",
    ))


@router.get("/{workflow_id}/executions", response_model=SuccessResponse[list])
async def list_executions(
    workflow_id: uuid.UUID,
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
) -> SuccessResponse[list]:
    from sqlalchemy import select
    from src.runtime.models import Execution
    result = await db.execute(
        select(Execution)
        .where(Execution.workflow_id == workflow_id)
        .order_by(Execution.created_at.desc())
        .offset((page - 1) * limit)
        .limit(limit)
    )
    execs = result.scalars().all()
    return SuccessResponse(data=[
        {
            "id": str(e.id),
            "status": e.status,
            "started_at": e.started_at.isoformat() if e.started_at else None,
            "completed_at": e.completed_at.isoformat() if e.completed_at else None,
            "total_tokens": e.total_tokens,
            "estimated_cost_usd": float(e.estimated_cost_usd),
        }
        for e in execs
    ])
