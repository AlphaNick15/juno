# ============================================================
# JUNO — Agent Pydantic Schemas (request/response)
# © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
# ============================================================
from __future__ import annotations

import uuid
from datetime import datetime
from enum import Enum
from typing import Annotated, Literal

from pydantic import BaseModel, Field, computed_field


# ── Model IDs ─────────────────────────────────────────────────
class ModelId(str, Enum):
    # OpenAI
    GPT_4O           = "gpt-4o"
    GPT_4O_MINI      = "gpt-4o-mini"
    GPT_4_TURBO      = "gpt-4-turbo"
    GPT_35_TURBO     = "gpt-3.5-turbo"
    # Anthropic
    CLAUDE_35_SONNET = "claude-3-5-sonnet-20241022"
    CLAUDE_3_HAIKU   = "claude-3-haiku-20240307"
    CLAUDE_3_OPUS    = "claude-3-opus-20240229"

    @property
    def provider(self) -> str:
        return "openai" if self.value.startswith("gpt-") else "anthropic"

    @property
    def requires_openai(self) -> bool:
        return self.value.startswith("gpt-")

    @property
    def requires_anthropic(self) -> bool:
        return self.value.startswith("claude-")


TOOL_IDS = Literal[
    "web_search", "calculator", "http_request", "code_executor", "file_reader"
]


# ── Sub-schemas ───────────────────────────────────────────────
class MemoryConfig(BaseModel):
    enabled: bool = False
    type: Literal["session", "persistent"] = "session"
    max_context_tokens: int = Field(default=4096, ge=256, le=32768)
    summarize_at: int = Field(default=3072, ge=256, le=32768)


class ScheduleConfig(BaseModel):
    enabled: bool = False
    cron_expression: str = "0 9 * * 1-5"
    timezone: str = "UTC"
    input_payload: dict | None = None


class InteractionRules(BaseModel):
    max_turns: int = Field(default=10, ge=1, le=50)
    temperature: float = Field(default=0.7, ge=0.0, le=2.0)
    max_tokens: int = Field(default=2048, ge=100, le=32000)
    top_p: float = Field(default=1.0, ge=0.0, le=1.0)
    stream_output: bool = True


class Guardrails(BaseModel):
    content_filter_enabled: bool = True
    max_cost_per_run_usd: float = Field(default=0.50, ge=0.01, le=100.0)
    rate_limit_rpm: int = Field(default=20, ge=1, le=1000)
    allowed_topics: list[str] = Field(default_factory=list)
    blocked_topics: list[str] = Field(default_factory=list)


class Skill(BaseModel):
    id: str
    name: str = Field(..., min_length=1)
    description: str = Field(..., min_length=1)
    instructions: str = Field(..., min_length=1)


# ── Request schemas ───────────────────────────────────────────
class CreateAgentRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=255)
    role: str = Field(..., min_length=1, max_length=500)
    personality: str = Field(
        ..., min_length=1, max_length=500,
        description="Tone and style descriptor, e.g. 'professional and concise'"
    )
    system_prompt: str = Field(..., min_length=10, max_length=10000)
    model: ModelId = ModelId.GPT_4O
    tools: list[str] = Field(default_factory=list)
    memory_config: MemoryConfig = Field(default_factory=MemoryConfig)
    schedule_config: ScheduleConfig | None = None
    interaction_rules: InteractionRules = Field(default_factory=InteractionRules)
    guardrails: Guardrails = Field(default_factory=Guardrails)
    skills: list[Skill] = Field(default_factory=list)


class UpdateAgentRequest(BaseModel):
    """All fields optional for partial updates."""
    name: str | None = Field(None, min_length=1, max_length=255)
    role: str | None = Field(None, min_length=1, max_length=500)
    personality: str | None = Field(None, min_length=1, max_length=500)
    system_prompt: str | None = Field(None, min_length=10, max_length=10000)
    model: ModelId | None = None
    tools: list[str] | None = None
    memory_config: MemoryConfig | None = None
    schedule_config: ScheduleConfig | None = None
    interaction_rules: InteractionRules | None = None
    guardrails: Guardrails | None = None
    skills: list[Skill] | None = None


# ── Response schemas ──────────────────────────────────────────
class AgentResponse(BaseModel):
    id: uuid.UUID
    name: str
    role: str
    personality: str
    system_prompt: str
    model: str
    tools: list[str]
    memory_config: MemoryConfig
    schedule_config: ScheduleConfig | None
    interaction_rules: InteractionRules
    guardrails: Guardrails
    skills: list[Skill]
    status: str
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}

    @computed_field  # type: ignore[misc]
    @property
    def model_provider(self) -> str:
        """Derived from model name — never stored in DB."""
        return "openai" if self.model.startswith("gpt-") else "anthropic"


class AgentSummaryResponse(BaseModel):
    """Compact response for list endpoints."""
    id: uuid.UUID
    name: str
    role: str
    model: str
    status: str
    tools: list[str]
    created_at: datetime

    model_config = {"from_attributes": True}

    @computed_field  # type: ignore[misc]
    @property
    def model_provider(self) -> str:
        return "openai" if self.model.startswith("gpt-") else "anthropic"

class StartAgentRequest(BaseModel):
    input: str = Field(..., min_length=1)
    context_override: dict | None = None


class StartAgentResponse(BaseModel):
    execution_id: uuid.UUID
    agent_id: uuid.UUID
    status: str = "running"
