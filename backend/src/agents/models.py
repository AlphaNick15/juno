# ============================================================
# JUNO — Agent SQLAlchemy Models
# © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
# ============================================================
from __future__ import annotations

import uuid
from datetime import UTC, datetime

from sqlalchemy import DateTime, String, Text
from sqlalchemy.dialects.postgresql import ARRAY, JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from src.database import Base


class Agent(Base):
    __tablename__ = "agents"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    name: Mapped[str] = mapped_column(String(255), nullable=False, unique=True)
    role: Mapped[str] = mapped_column(Text, nullable=False)
    personality: Mapped[str] = mapped_column(Text, nullable=False, default="")
    system_prompt: Mapped[str] = mapped_column(Text, nullable=False)
    model: Mapped[str] = mapped_column(String(100), nullable=False, default="gpt-4o")
    tools: Mapped[list[str]] = mapped_column(ARRAY(String), nullable=False, default=list)
    memory_config: Mapped[dict] = mapped_column(
        JSONB, nullable=False,
        default=lambda: {"enabled": False, "type": "session", "max_context_tokens": 4096},
    )
    schedule_config: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    interaction_rules: Mapped[dict] = mapped_column(
        JSONB, nullable=False,
        default=lambda: {"max_turns": 10, "temperature": 0.7, "max_tokens": 2048, "top_p": 1.0, "stream_output": True},
    )
    guardrails: Mapped[dict] = mapped_column(
        JSONB, nullable=False,
        default=lambda: {"content_filter_enabled": True, "max_cost_per_run_usd": 0.50, "rate_limit_rpm": 20},
    )
    skills: Mapped[list] = mapped_column(JSONB, nullable=False, default=list)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="idle")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(UTC)
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False,
        default=lambda: datetime.now(UTC),
        onupdate=lambda: datetime.now(UTC),
    )
