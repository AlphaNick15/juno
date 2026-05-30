# ============================================================
# JUNO — Test Configuration & Fixtures
# © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
# ============================================================
from __future__ import annotations

import asyncio
import os
import uuid
from collections.abc import AsyncGenerator

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.pool import StaticPool

# Set test environment before importing app modules
os.environ.setdefault("ENVIRONMENT", "test")
os.environ.setdefault("SECRET_KEY", "test-secret-key-32-chars-minimum-xx")
os.environ.setdefault("ENCRYPTION_KEY", "dGVzdC1lbmNyeXB0aW9uLWtleS0zMi1jaA==")
os.environ.setdefault("DATABASE_URL", "postgresql+asyncpg://test:test@localhost:5432/juno_test")
os.environ.setdefault("REDIS_URL", "redis://localhost:6379/1")
os.environ.setdefault("OPENAI_API_KEY", "sk-test-key")
os.environ.setdefault("WHATSAPP_SERVICE_SECRET", "test-secret")


@pytest.fixture(scope="session")
def event_loop():
    """Create an instance of the default event loop for the test session."""
    loop = asyncio.get_event_loop_policy().new_event_loop()
    yield loop
    loop.close()


@pytest_asyncio.fixture
async def client() -> AsyncGenerator[AsyncClient, None]:
    """HTTP test client for the FastAPI app."""
    from src.main import socket_app
    transport = ASGITransport(app=socket_app)
    async with AsyncClient(transport=transport, base_url="http://test") as c:
        yield c


def make_agent_payload(**overrides) -> dict:
    """Helper: build a valid CreateAgentRequest payload."""
    defaults = {
        "name": f"Test Agent {uuid.uuid4().hex[:6]}",
        "role": "Senior Test Analyst",
        "personality": "Professional and concise",
        "system_prompt": "You are a test agent for automated testing purposes.",
        "model": "gpt-4o",
        "tools": ["calculator"],
        "memory_config": {"enabled": False, "type": "session", "max_context_tokens": 4096},
        "interaction_rules": {"max_turns": 5, "temperature": 0.5, "max_tokens": 512},
        "guardrails": {"content_filter_enabled": True, "max_cost_per_run_usd": 0.10, "rate_limit_rpm": 10},
        "skills": [],
    }
    return {**defaults, **overrides}
