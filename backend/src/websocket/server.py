# ============================================================
# JUNO — Socket.IO Server (python-socketio)
# All real-time events flow through this singleton.
# © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
# ============================================================
from __future__ import annotations

import socketio

from src.config import settings

# Single AsyncServer instance — shared across the whole app
# In development allow all origins so localhost:80, localhost:4200, etc. all work.
# In production restrict to the configured frontend URL.
_cors = "*" if settings.is_development else settings.cors_origins

sio = socketio.AsyncServer(
    async_mode="asgi",
    cors_allowed_origins=_cors,
    logger=False,
    engineio_logger=False,
)


@sio.event
async def connect(sid: str, environ: dict, auth: dict | None = None) -> None:
    import structlog
    log = structlog.get_logger()
    log.info("WebSocket client connected", sid=sid)


@sio.event
async def disconnect(sid: str) -> None:
    import structlog
    log = structlog.get_logger()
    log.info("WebSocket client disconnected", sid=sid)


@sio.event
async def subscribe_execution(sid: str, data: dict) -> None:
    """Client joins an execution-specific room for real-time events."""
    execution_id = data.get("executionId")
    if execution_id:
        await sio.enter_room(sid, f"execution:{execution_id}")


@sio.event
async def unsubscribe_execution(sid: str, data: dict) -> None:
    execution_id = data.get("executionId")
    if execution_id:
        await sio.leave_room(sid, f"execution:{execution_id}")


@sio.on("subscribe:whatsapp")
async def subscribe_whatsapp(sid: str, data: dict) -> None:
    """Client subscribes to WhatsApp QR events for a channel."""
    channel_id = data.get("channelId")
    if channel_id:
        await sio.enter_room(sid, f"whatsapp:{channel_id}")
        import structlog
        structlog.get_logger().info("WS client joined whatsapp room", sid=sid, channel_id=channel_id)


@sio.on("subscribe:execution")
async def subscribe_execution_colon(sid: str, data: dict) -> None:
    """Explicit colon-named handler (frontend emits 'subscribe:execution')."""
    execution_id = data.get("executionId")
    if execution_id:
        await sio.enter_room(sid, f"execution:{execution_id}")
