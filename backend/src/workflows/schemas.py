# ============================================================
# JUNO — Workflow Pydantic Schemas
# © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
# ============================================================
from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field


# ── Node / Edge schemas ────────────────────────────────────────
class NodePosition(BaseModel):
    x: float = 0.0
    y: float = 0.0


class WorkflowNode(BaseModel):
    id: str
    type: str  # trigger | agent | condition | output
    label: str
    config: dict[str, Any] = Field(default_factory=dict)
    position: NodePosition = Field(default_factory=NodePosition)


class WorkflowEdge(BaseModel):
    id: str
    source: str
    target: str
    label: str | None = None
    condition: str | None = None        # JS expression for conditional routing
    is_backward_edge: bool = False       # True = feedback loop arc rendering


# ── Request schemas ────────────────────────────────────────────
class CreateWorkflowRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=255)
    description: str | None = None
    nodes: list[WorkflowNode] = Field(default_factory=list)
    edges: list[WorkflowEdge] = Field(default_factory=list)


class UpdateWorkflowRequest(BaseModel):
    name: str | None = Field(None, min_length=1, max_length=255)
    description: str | None = None
    nodes: list[WorkflowNode] | None = None
    edges: list[WorkflowEdge] | None = None
    status: str | None = None


class ExecuteWorkflowRequest(BaseModel):
    input: dict[str, Any] = Field(default_factory=dict)


class FromTemplateRequest(BaseModel):
    template_id: str
    name: str = Field(..., min_length=1, max_length=255)
    agent_mappings: dict[str, str] = Field(
        default_factory=dict,
        description="Maps placeholder slot keys to real agent UUIDs"
    )


# ── Response schemas ───────────────────────────────────────────
class WorkflowResponse(BaseModel):
    id: uuid.UUID
    name: str
    description: str | None
    nodes: list[dict]
    edges: list[dict]
    template_id: str | None
    status: str
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class WorkflowSummaryResponse(BaseModel):
    id: uuid.UUID
    name: str
    description: str | None
    status: str
    node_count: int
    edge_count: int
    template_id: str | None
    created_at: datetime

    model_config = {"from_attributes": True}

    @classmethod
    def from_workflow(cls, w: Any) -> "WorkflowSummaryResponse":
        return cls(
            id=w.id,
            name=w.name,
            description=w.description,
            status=w.status,
            node_count=len(w.nodes or []),
            edge_count=len(w.edges or []),
            template_id=w.template_id,
            created_at=w.created_at,
        )


class ExecuteWorkflowResponse(BaseModel):
    execution_id: uuid.UUID
    workflow_id: uuid.UUID
    status: str = "pending"
    started_at: datetime
    websocket_room: str


class TemplateSummary(BaseModel):
    id: str
    name: str
    description: str | None
    tags: list[str]
    node_count: int
    agent_slots: list[str]
