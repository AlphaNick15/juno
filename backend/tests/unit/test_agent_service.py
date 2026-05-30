# ============================================================
# JUNO — Unit Tests: AgentService
# © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
# ============================================================
from __future__ import annotations

import uuid
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from src.agents.schemas import CreateAgentRequest, ModelId, MemoryConfig, InteractionRules, Guardrails
from src.common.exceptions import AgentNameExistsError, ModelProviderKeyMissingError


@pytest.fixture
def mock_db():
    return AsyncMock()


@pytest.fixture
def mock_repo():
    return AsyncMock()


@pytest.mark.asyncio
async def test_create_agent_validates_openai_key(mock_db):
    """AgentService raises ModelProviderKeyMissingError when OpenAI key is missing."""
    with patch("src.agents.service.settings") as mock_settings:
        mock_settings.has_openai = False
        mock_settings.has_anthropic = True

        from src.agents.service import AgentService
        svc = AgentService(mock_db)

        req = CreateAgentRequest(
            name="Test Agent",
            role="Tester",
            personality="calm",
            system_prompt="You are a test agent for testing purposes.",
            model=ModelId.GPT_4O,
        )

        with pytest.raises(ModelProviderKeyMissingError):
            await svc.create_agent(req)


@pytest.mark.asyncio
async def test_create_agent_validates_anthropic_key(mock_db):
    """AgentService raises ModelProviderKeyMissingError when Anthropic key is missing."""
    with patch("src.agents.service.settings") as mock_settings:
        mock_settings.has_openai = True
        mock_settings.has_anthropic = False

        from src.agents.service import AgentService
        svc = AgentService(mock_db)

        req = CreateAgentRequest(
            name="Claude Agent",
            role="Assistant",
            personality="helpful",
            system_prompt="You are a helpful AI assistant for testing.",
            model=ModelId.CLAUDE_35_SONNET,
        )

        with pytest.raises(ModelProviderKeyMissingError):
            await svc.create_agent(req)


@pytest.mark.asyncio
async def test_model_id_provider_detection():
    """ModelId.provider correctly identifies provider from model string."""
    assert ModelId.GPT_4O.provider == "openai"
    assert ModelId.GPT_4O_MINI.provider == "openai"
    assert ModelId.CLAUDE_35_SONNET.provider == "anthropic"
    assert ModelId.CLAUDE_3_HAIKU.provider == "anthropic"


def test_cost_calculator_openai():
    """CostCalculatorUtil returns correct cost for OpenAI model."""
    from src.common.cost_calculator import calculate_cost
    cost = calculate_cost("gpt-4o", 1000, 500)
    # 1000 * 0.005/1000 + 500 * 0.015/1000 = 0.005 + 0.0075 = 0.0125
    assert abs(cost - 0.0125) < 0.0001


def test_cost_calculator_anthropic():
    """CostCalculatorUtil returns correct cost for Anthropic model."""
    from src.common.cost_calculator import calculate_cost
    cost = calculate_cost("claude-3-5-sonnet-20241022", 1000, 500)
    # 1000 * 0.003/1000 + 500 * 0.015/1000 = 0.003 + 0.0075 = 0.0105
    assert abs(cost - 0.0105) < 0.0001


def test_encryption_roundtrip():
    """Encrypt then decrypt returns original string."""
    from src.common.encryption import encrypt, decrypt
    original = "7123456789:AAG_test_bot_token"
    encrypted = encrypt(original)
    assert encrypted != original
    decrypted = decrypt(encrypted)
    assert decrypted == original


def test_encryption_mask():
    """mask() returns only first N chars + ****."""
    from src.common.encryption import mask
    assert mask("7123456789:AAG") == "7123****"
    assert mask("ab") == "****"
