# ============================================================
# JUNO — Application Configuration
# © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
# All rights reserved. Unauthorized use prohibited.
# ============================================================
from __future__ import annotations

from enum import Enum
from functools import lru_cache
from typing import Annotated

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Environment(str, Enum):
    DEVELOPMENT = "development"
    PRODUCTION = "production"
    TEST = "test"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # ── Application ───────────────────────────────────────────
    ENVIRONMENT: Environment = Environment.DEVELOPMENT
    HOST: str = "0.0.0.0"
    PORT: int = 8000
    FRONTEND_URL: str = "http://localhost:4200"
    SECRET_KEY: str = Field(..., min_length=32)
    ENCRYPTION_KEY: str = Field(..., min_length=32)

    # ── Database ──────────────────────────────────────────────
    DATABASE_URL: str = Field(
        default="postgresql+asyncpg://juno:password@localhost:5432/juno_db"
    )

    # ── Redis ─────────────────────────────────────────────────
    REDIS_URL: str = "redis://localhost:6379/0"

    # ── AI Providers ─────────────────────────────────────────
    OPENAI_API_KEY: str | None = None
    ANTHROPIC_API_KEY: str | None = None

    # ── WhatsApp ─────────────────────────────────────────────
    WHATSAPP_SERVICE_URL: str = "http://localhost:3001"
    WHATSAPP_SERVICE_SECRET: str = "change_me"

    # ── Tools ────────────────────────────────────────────────
    SERPAPI_API_KEY: str | None = None

    # ── Celery ───────────────────────────────────────────────
    CELERY_CONCURRENCY: int = 4

    # ── Logging ──────────────────────────────────────────────
    LOG_LEVEL: str = "DEBUG"

    @property
    def is_development(self) -> bool:
        return self.ENVIRONMENT == Environment.DEVELOPMENT

    @property
    def is_production(self) -> bool:
        return self.ENVIRONMENT == Environment.PRODUCTION

    @property
    def has_openai(self) -> bool:
        return bool(self.OPENAI_API_KEY)

    @property
    def has_anthropic(self) -> bool:
        return bool(self.ANTHROPIC_API_KEY)

    @property
    def has_any_ai_provider(self) -> bool:
        return self.has_openai or self.has_anthropic

    @field_validator("DATABASE_URL")
    @classmethod
    def validate_db_url(cls, v: str) -> str:
        if not v.startswith("postgresql"):
            raise ValueError("DATABASE_URL must be a PostgreSQL connection string")
        return v

    @property
    def cors_origins(self) -> list[str]:
        origins = [self.FRONTEND_URL]
        if self.is_development:
            # Include all localhost variants — nginx can be on :80 or bare :80 without port
            origins.extend([
                "http://localhost",         # nginx serving Angular (no port = :80)
                "http://localhost:80",       # explicit :80
                "http://localhost:4200",     # Angular dev server
                "http://127.0.0.1",
                "http://127.0.0.1:80",
                "http://127.0.0.1:4200",
            ])
        return origins


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
