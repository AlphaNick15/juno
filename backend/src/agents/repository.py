# ============================================================
# JUNO — Agent Repository (DB queries)
# © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
# ============================================================
from __future__ import annotations

import uuid
from datetime import UTC, datetime

from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from src.agents.models import Agent
from src.common.exceptions import AgentNameExistsError, AgentNotFoundError


class AgentRepository:
    def __init__(self, db: AsyncSession) -> None:
        self._db = db

    async def get_by_id(self, agent_id: uuid.UUID) -> Agent:
        result = await self._db.execute(select(Agent).where(Agent.id == agent_id))
        agent = result.scalar_one_or_none()
        if not agent:
            raise AgentNotFoundError(f"Agent '{agent_id}' not found")
        return agent

    async def get_by_name(self, name: str) -> Agent | None:
        result = await self._db.execute(select(Agent).where(Agent.name == name))
        return result.scalar_one_or_none()

    async def list_all(
        self,
        page: int,
        limit: int,
        status: str | None = None,
        search: str | None = None,
    ) -> tuple[list[Agent], int]:
        query = select(Agent)
        count_query = select(func.count(Agent.id))

        if status:
            query = query.where(Agent.status == status)
            count_query = count_query.where(Agent.status == status)
        if search:
            like = f"%{search}%"
            query = query.where(Agent.name.ilike(like))
            count_query = count_query.where(Agent.name.ilike(like))

        total_result = await self._db.execute(count_query)
        total = total_result.scalar_one()

        query = query.order_by(Agent.created_at.desc()).offset((page - 1) * limit).limit(limit)
        result = await self._db.execute(query)
        return list(result.scalars().all()), total

    async def create(self, data: dict) -> Agent:
        # Check name uniqueness
        existing = await self.get_by_name(data["name"])
        if existing:
            raise AgentNameExistsError(f"Agent with name '{data['name']}' already exists")

        agent = Agent(**data)
        self._db.add(agent)
        await self._db.flush()
        await self._db.refresh(agent)
        return agent

    async def update(self, agent_id: uuid.UUID, data: dict) -> Agent:
        agent = await self.get_by_id(agent_id)

        # Check name uniqueness if changing name
        if "name" in data and data["name"] != agent.name:
            existing = await self.get_by_name(data["name"])
            if existing:
                raise AgentNameExistsError(f"Agent with name '{data['name']}' already exists")

        for key, value in data.items():
            setattr(agent, key, value)
        agent.updated_at = datetime.now(UTC)
        await self._db.flush()
        await self._db.refresh(agent)
        return agent

    async def update_status(self, agent_id: uuid.UUID, status: str) -> None:
        await self._db.execute(
            update(Agent)
            .where(Agent.id == agent_id)
            .values(status=status, updated_at=datetime.now(UTC))
        )

    async def delete(self, agent_id: uuid.UUID) -> None:
        agent = await self.get_by_id(agent_id)
        await self._db.delete(agent)
        await self._db.flush()

    async def get_all_ids(self) -> list[uuid.UUID]:
        result = await self._db.execute(select(Agent.id))
        return list(result.scalars().all())
