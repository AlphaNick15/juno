# ============================================================
# JUNO — Channel Adapter Base Class
# © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
# ============================================================
from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass


@dataclass
class IncomingMessage:
    sender_id: str
    text: str
    channel_ref: str = ""         # WhatsApp JID, or other channel-specific ref
    sender_name: str = ""
    raw: dict | None = None


@dataclass
class ChannelStatus:
    connected: bool
    detail: str = ""
    extra: dict | None = None


class BaseChannelAdapter(ABC):
    """Contract that every channel adapter must fulfil."""

    channel_type: str

    @abstractmethod
    async def connect(self, channel_id: str, config: dict) -> None:
        """Called when a channel is registered or service starts up."""

    @abstractmethod
    async def send_message(self, config: dict, recipient_id: str, text: str) -> None:
        """Send a reply to the originating user/chat."""

    @abstractmethod
    async def disconnect(self, config: dict) -> None:
        """Called when a channel is deleted — clean up webhooks/sessions."""

    @abstractmethod
    async def get_status(self, config: dict) -> ChannelStatus:
        """Return the current connection status for the UI."""
