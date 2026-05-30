# ============================================================
# JUNO — Workflow Service
# © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
# ============================================================
from __future__ import annotations

import uuid
from datetime import UTC, datetime

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.common.exceptions import WorkflowNotFoundError
from src.workflows.models import Workflow
from src.workflows.schemas import (
    CreateWorkflowRequest,
    FromTemplateRequest,
    UpdateWorkflowRequest,
)
from src.workflows.template_service import extract_agent_slots, instantiate_template


class WorkflowService:
    def __init__(self, db: AsyncSession) -> None:
        self._db = db

    async def list_workflows(
        self,
        page: int = 1,
        limit: int = 20,
        status: str | None = None,
        search: str | None = None,
    ) -> tuple[list[Workflow], int]:
        q = select(Workflow)
        cq = select(func.count(Workflow.id))
        if status:
            q = q.where(Workflow.status == status)
            cq = cq.where(Workflow.status == status)
        if search:
            like = f"%{search}%"
            q = q.where(Workflow.name.ilike(like))
            cq = cq.where(Workflow.name.ilike(like))
        total = (await self._db.execute(cq)).scalar_one()
        q = q.order_by(Workflow.created_at.desc()).offset((page - 1) * limit).limit(limit)
        rows = (await self._db.execute(q)).scalars().all()
        return list(rows), total

    async def get_workflow(self, workflow_id: uuid.UUID) -> Workflow:
        row = await self._db.get(Workflow, workflow_id)
        if not row:
            raise WorkflowNotFoundError(f"Workflow '{workflow_id}' not found")
        return row

    async def create_workflow(self, req: CreateWorkflowRequest) -> Workflow:
        wf = Workflow(
            name=req.name,
            description=req.description,
            nodes=[n.model_dump() for n in req.nodes],
            edges=[e.model_dump() for e in req.edges],
            status="draft",
        )
        self._db.add(wf)
        await self._db.flush()
        await self._db.refresh(wf)
        return wf

    async def update_workflow(
        self, workflow_id: uuid.UUID, req: UpdateWorkflowRequest
    ) -> Workflow:
        wf = await self.get_workflow(workflow_id)
        if req.name is not None:
            wf.name = req.name
        if req.description is not None:
            wf.description = req.description
        if req.nodes is not None:
            wf.nodes = [n.model_dump() for n in req.nodes]
        if req.edges is not None:
            wf.edges = [e.model_dump() for e in req.edges]
        if req.status is not None:
            wf.status = req.status
        wf.updated_at = datetime.now(UTC)
        await self._db.flush()
        await self._db.refresh(wf)
        return wf

    async def delete_workflow(self, workflow_id: uuid.UUID) -> None:
        wf = await self.get_workflow(workflow_id)
        await self._db.delete(wf)
        await self._db.flush()

    async def create_from_template(self, req: FromTemplateRequest) -> Workflow:
        template_def = instantiate_template(
            req.template_id, req.name, req.agent_mappings
        )
        wf = Workflow(
            name=template_def["name"],
            description=template_def.get("description", ""),
            nodes=template_def["nodes"],
            edges=template_def["edges"],
            template_id=req.template_id,
            status="draft",
        )
        self._db.add(wf)
        await self._db.flush()
        await self._db.refresh(wf)
        return wf
