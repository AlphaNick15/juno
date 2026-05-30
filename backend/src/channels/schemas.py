# ============================================================
# JUNO — Channel Pydantic Schemas
# © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
# ============================================================
from __future__ import annotations

import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


class CreateMockChannelRequest(BaseModel):
    agent_id: uuid.UUID
    channel_type: Literal["mock"] = "mock"
    config: dict = Field(default_factory=dict)


class CreateWhatsAppChannelRequest(BaseModel):
    agent_id: uuid.UUID
    channel_type: Literal["whatsapp"] = "whatsapp"
    config: dict = Field(default_factory=dict)


# Union discriminated by channel_type
CreateChannelRequest = (
    CreateMockChannelRequest
    | CreateWhatsAppChannelRequest
)


class ChannelResponse(BaseModel):
    id: uuid.UUID
    agent_id: uuid.UUID
    channel_type: str
    is_active: bool
    status: str
    created_at: datetime

    model_config = {"from_attributes": True}


class MockSendRequest(BaseModel):
    agent_id: uuid.UUID
    message: str = Field(..., min_length=1)


class MockSendResponse(BaseModel):
    user_message: str
    agent_response: str
    execution_id: uuid.UUID
    agent_id: uuid.UUID
    tokens: dict
    cost_usd: float
