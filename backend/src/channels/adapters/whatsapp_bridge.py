# ============================================================
# JUNO — WhatsApp Bridge Adapter
# Communicates with the Node.js whatsapp-service microservice.
# © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
# ============================================================
from __future__ import annotations

import structlog
import httpx

from src.channels.adapters.base import BaseChannelAdapter, ChannelStatus, IncomingMessage
from src.config import settings

log = structlog.get_logger()


class WhatsAppBridgeAdapter(BaseChannelAdapter):
    """Bridges JUNO to the Node.js Baileys WhatsApp microservice at :3001."""

    channel_type = "whatsapp"

    @property
    def _base_url(self) -> str:
        return settings.WHATSAPP_SERVICE_URL.rstrip("/")

    @property
    def _headers(self) -> dict:
        return {
            "X-Service-Secret": settings.WHATSAPP_SERVICE_SECRET,
            "Content-Type": "application/json",
        }

    async def connect(self, channel_id: str, config: dict) -> None:
        """Tell the WhatsApp microservice to start a session for this agent."""
        try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                resp = await client.post(
                    f"{self._base_url}/connect",
                    json={"channel_id": channel_id, "agent_id": config.get("agent_id", "")},
                    headers=self._headers,
                )
                resp.raise_for_status()
            log.info("WhatsApp session connect requested", channel_id=channel_id)
        except Exception as e:
            log.error("WhatsApp connect failed", channel_id=channel_id, error=str(e))
            raise

    async def send_message(self, config: dict, recipient_id: str, text: str) -> None:
        """Send a WhatsApp message via the microservice."""
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.post(
                    f"{self._base_url}/send",
                    json={"jid": recipient_id, "text": text, "channel_id": config.get("channel_id")},
                    headers=self._headers,
                )
                resp.raise_for_status()
        except Exception as e:
            log.error("WhatsApp send failed", recipient=recipient_id, error=str(e))
            raise

    async def disconnect(self, config: dict) -> None:
        """Disconnect / logout the WhatsApp session."""
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.post(
                    f"{self._base_url}/disconnect",
                    json={"channel_id": config.get("channel_id")},
                    headers=self._headers,
                )
                resp.raise_for_status()
        except Exception as e:
            log.warning("WhatsApp disconnect error (non-fatal)", error=str(e))

    async def get_status(self, config: dict) -> ChannelStatus:
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                resp = await client.get(
                    f"{self._base_url}/status/{config.get('channel_id')}",
                    headers=self._headers,
                )
                data = resp.json()
                return ChannelStatus(
                    connected=data.get("connected", False),
                    detail=data.get("detail", ""),
                    extra=data,
                )
        except Exception as e:
            return ChannelStatus(connected=False, detail=f"WhatsApp service unreachable: {e}")
