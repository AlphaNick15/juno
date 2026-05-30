# ============================================================
# JUNO — Agent Service (business logic)
# © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
# ============================================================
from __future__ import annotations

import uuid
from datetime import UTC, datetime

from sqlalchemy.ext.asyncio import AsyncSession

from src.agents.models import Agent
from src.agents.repository import AgentRepository
from src.agents.schemas import CreateAgentRequest, UpdateAgentRequest
from src.common.exceptions import AgentInUseError, ModelProviderKeyMissingError
from src.config import settings


class AgentService:
    def __init__(self, db: AsyncSession) -> None:
        self._repo = AgentRepository(db)

    def _validate_model_provider(self, model: str) -> None:
        """Ensure the API key is configured for the selected model's provider."""
        if model.startswith("gpt-") and not settings.has_openai:
            raise ModelProviderKeyMissingError(
                f"OPENAI_API_KEY is not configured but model '{model}' requires it"
            )
        if model.startswith("claude-") and not settings.has_anthropic:
            raise ModelProviderKeyMissingError(
                f"ANTHROPIC_API_KEY is not configured but model '{model}' requires it"
            )

    async def list_agents(
        self,
        page: int = 1,
        limit: int = 20,
        status: str | None = None,
        search: str | None = None,
    ) -> tuple[list[Agent], int]:
        return await self._repo.list_all(page, limit, status, search)

    async def get_agent(self, agent_id: uuid.UUID) -> Agent:
        return await self._repo.get_by_id(agent_id)

    async def create_agent(self, req: CreateAgentRequest) -> Agent:
        self._validate_model_provider(req.model.value)
        data = {
            "name": req.name,
            "role": req.role,
            "personality": req.personality,
            "system_prompt": req.system_prompt,
            "model": req.model.value,
            "tools": req.tools,
            "memory_config": req.memory_config.model_dump(),
            "schedule_config": req.schedule_config.model_dump() if req.schedule_config else None,
            "interaction_rules": req.interaction_rules.model_dump(),
            "guardrails": req.guardrails.model_dump(),
            "skills": [s.model_dump() for s in req.skills],
            "status": "idle",
        }
        return await self._repo.create(data)

    async def update_agent(self, agent_id: uuid.UUID, req: UpdateAgentRequest) -> Agent:
        updates: dict = {}

        if req.model is not None:
            self._validate_model_provider(req.model.value)
            updates["model"] = req.model.value

        for field in ("name", "role", "personality", "system_prompt", "tools"):
            val = getattr(req, field)
            if val is not None:
                updates[field] = val

        for config_field in ("memory_config", "schedule_config", "interaction_rules", "guardrails"):
            val = getattr(req, config_field)
            if val is not None:
                updates[config_field] = val.model_dump()

        if req.skills is not None:
            updates["skills"] = [s.model_dump() for s in req.skills]

        return await self._repo.update(agent_id, updates)

    async def delete_agent(self, agent_id: uuid.UUID) -> None:
        # Check not in use (simplified — full check via execution repo)
        agent = await self._repo.get_by_id(agent_id)
        if agent.status == "running":
            raise AgentInUseError(f"Agent '{agent_id}' is currently running")
        await self._repo.delete(agent_id)

    async def set_status(self, agent_id: uuid.UUID, status: str) -> None:
        await self._repo.update_status(agent_id, status)

    async def get_agent_for_runtime(self, agent_id: uuid.UUID) -> dict:
        """Return agent config dict suitable for the runtime layer.
        Raises ModelProviderKeyMissingError if provider key not set."""
        agent = await self._repo.get_by_id(agent_id)
        self._validate_model_provider(agent.model)
        return {
            "id": str(agent.id),
            "name": agent.name,
            "role": agent.role,
            "personality": agent.personality,
            "system_prompt": agent.system_prompt,
            "model": agent.model,
            "tools": agent.tools or [],
            "memory_config": agent.memory_config,
            "interaction_rules": agent.interaction_rules,
            "guardrails": agent.guardrails,
            "skills": agent.skills or [],
        }
