# ============================================================
# JUNO — Integration Tests: Agents API
# © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
# ============================================================
from __future__ import annotations

import pytest
from httpx import AsyncClient

from tests.conftest import make_agent_payload


@pytest.mark.asyncio
async def test_health_endpoint(client: AsyncClient):
    resp = await client.get("/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert "version" in data
    assert "providers" in data


@pytest.mark.asyncio
async def test_list_agents_returns_success(client: AsyncClient):
    resp = await client.get("/api/v1/agents")
    assert resp.status_code == 200
    body = resp.json()
    assert body["success"] is True
    assert "data" in body
    assert "pagination" in body


@pytest.mark.asyncio
async def test_get_models_returns_both_providers(client: AsyncClient):
    resp = await client.get("/api/v1/models")
    assert resp.status_code == 200
    body = resp.json()
    assert "openai" in body["data"]["models"]
    assert "anthropic" in body["data"]["models"]
    assert len(body["data"]["models"]["openai"]) >= 4
    assert len(body["data"]["models"]["anthropic"]) >= 3


@pytest.mark.asyncio
async def test_get_tools_returns_five(client: AsyncClient):
    resp = await client.get("/api/v1/tools")
    assert resp.status_code == 200
    tools = resp.json()["data"]
    tool_ids = [t["id"] for t in tools]
    assert "web_search" in tool_ids
    assert "calculator" in tool_ids
    assert "http_request" in tool_ids
    assert "code_executor" in tool_ids
    assert "file_reader" in tool_ids


@pytest.mark.asyncio
async def test_list_workflow_templates(client: AsyncClient):
    resp = await client.get("/api/v1/workflows/templates")
    assert resp.status_code == 200
    templates = resp.json()["data"]
    template_ids = [t["id"] for t in templates]
    assert "research-report-v1" in template_ids
    assert "support-bot-v1" in template_ids
    assert "quality-review-loop-v1" in template_ids


@pytest.mark.asyncio
async def test_create_agent_missing_name_returns_422(client: AsyncClient):
    payload = make_agent_payload()
    del payload["name"]
    resp = await client.post("/api/v1/agents", json=payload)
    assert resp.status_code == 422


@pytest.mark.asyncio
async def test_create_agent_missing_personality_returns_422(client: AsyncClient):
    payload = make_agent_payload()
    del payload["personality"]
    resp = await client.post("/api/v1/agents", json=payload)
    assert resp.status_code == 422


@pytest.mark.asyncio
async def test_get_nonexistent_agent_returns_404(client: AsyncClient):
    resp = await client.get("/api/v1/agents/00000000-0000-0000-0000-000000000000")
    assert resp.status_code == 404
    assert resp.json()["success"] is False
