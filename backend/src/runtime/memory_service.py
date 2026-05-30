# ============================================================
# JUNO — Agent Memory Service
# Persists CrewAI memory snapshots to PostgreSQL.
# © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
# ============================================================
from __future__ import annotations

import uuid
from datetime import UTC, datetime

from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.runtime.models import AgentMemorySnapshot


class MemoryService:
    def __init__(self, db: AsyncSession) -> None:
        self._db = db

    async def save_snapshot(
        self,
        agent_id: uuid.UUID,
        content: dict,
        execution_id: uuid.UUID | None = None,
        token_count: int | None = None,
        snapshot_type: str = "checkpoint",
    ) -> AgentMemorySnapshot:
        snapshot = AgentMemorySnapshot(
            agent_id=agent_id,
            execution_id=execution_id,
            snapshot_type=snapshot_type,
            content=content,
            token_count=token_count,
        )
        self._db.add(snapshot)
        await self._db.flush()
        return snapshot

    async def get_latest_snapshot(
        self, agent_id: uuid.UUID
    ) -> AgentMemorySnapshot | None:
        result = await self._db.execute(
            select(AgentMemorySnapshot)
            .where(AgentMemorySnapshot.agent_id == agent_id)
            .order_by(AgentMemorySnapshot.created_at.desc())
            .limit(1)
        )
        return result.scalar_one_or_none()

    async def get_snapshots(self, agent_id: uuid.UUID) -> list[dict]:
        result = await self._db.execute(
            select(AgentMemorySnapshot)
            .where(AgentMemorySnapshot.agent_id == agent_id)
            .order_by(AgentMemorySnapshot.created_at.desc())
            .limit(20)
        )
        snapshots = result.scalars().all()
        return [
            {
                "id": str(s.id),
                "snapshot_type": s.snapshot_type,
                "token_count": s.token_count,
                "content": s.content,
                "created_at": s.created_at.isoformat(),
            }
            for s in snapshots
        ]

    async def clear_snapshots(self, agent_id: uuid.UUID) -> int:
        result = await self._db.execute(
            delete(AgentMemorySnapshot).where(AgentMemorySnapshot.agent_id == agent_id)
        )
        return result.rowcount  # type: ignore[return-value]
