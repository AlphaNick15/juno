# ============================================================
# JUNO — Channel Manager
# Re-establishes live channels on application startup.
# WhatsApp sessions are managed by the
# Node.js microservice and persist via Docker volume.
# © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
# ============================================================
from __future__ import annotations

import structlog

log = structlog.get_logger()


async def start_active_channels() -> None:
    """No-op: WhatsApp sessions survive restarts via the Baileys volume.
    The microservice reconnects automatically from saved credentials.
    """
    log.info("Channel startup: WhatsApp sessions reconnect from persisted credentials")
