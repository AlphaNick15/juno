# ============================================================
# JUNO — Mock Channel Adapter (local development, zero deps)
# Messages are injected directly via POST /channels/mock/send
# © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
# ============================================================
from __future__ import annotations

from src.channels.adapters.base import BaseChannelAdapter, ChannelStatus, IncomingMessage


class MockChannelAdapter(BaseChannelAdapter):
    """Zero-dependency local channel. The agent response is returned
    directly in the HTTP response — no external service involved."""

    channel_type = "mock"

    async def connect(self, channel_id: str, config: dict) -> None:
        pass  # Always connected — nothing to set up

    async def send_message(self, config: dict, recipient_id: str, text: str) -> None:
        pass  # Response is returned via the API — nothing to send externally

    async def disconnect(self, config: dict) -> None:
        pass  # Nothing to tear down

    async def get_status(self, config: dict) -> ChannelStatus:
        return ChannelStatus(connected=True, detail="Mock channel — local only, always active")
