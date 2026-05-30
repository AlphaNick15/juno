# ============================================================
# JUNO — Unit Tests: Mock Channel Adapter
# © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
# ============================================================
from __future__ import annotations

import pytest

from src.channels.adapters.mock_adapter import MockChannelAdapter


@pytest.mark.asyncio
async def test_mock_adapter_always_connected():
    adapter = MockChannelAdapter()
    status = await adapter.get_status({})
    assert status.connected is True
    assert "mock" in status.detail.lower()


@pytest.mark.asyncio
async def test_mock_adapter_connect_is_noop():
    adapter = MockChannelAdapter()
    await adapter.connect("channel-123", {})  # Should not raise


@pytest.mark.asyncio
async def test_mock_adapter_send_is_noop():
    adapter = MockChannelAdapter()
    await adapter.send_message({}, "recipient", "Hello")  # Should not raise


@pytest.mark.asyncio
async def test_mock_adapter_disconnect_is_noop():
    adapter = MockChannelAdapter()
    await adapter.disconnect({})  # Should not raise


def test_mock_adapter_channel_type():
    adapter = MockChannelAdapter()
    assert adapter.channel_type == "mock"
