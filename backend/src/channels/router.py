# ============================================================
# JUNO — Channels FastAPI Router
# © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
# ============================================================
from __future__ import annotations

import uuid

import structlog
from fastapi import APIRouter, Depends, Header, HTTPException, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from src.channels.models import AgentChannel
from src.channels.routing_service import ChannelRoutingService
from src.channels.schemas import (
    ChannelResponse,
    MockSendRequest,
    MockSendResponse,
)
from src.common.pagination import SuccessResponse
from src.config import settings
from src.database import get_db

log = structlog.get_logger()
router = APIRouter(prefix="/channels", tags=["Channels"])


def get_routing_svc(db: AsyncSession = Depends(get_db)) -> ChannelRoutingService:
    return ChannelRoutingService(db)


@router.post("/mock/send", response_model=SuccessResponse[MockSendResponse])
async def mock_send(req: MockSendRequest) -> SuccessResponse[MockSendResponse]:
    """Zero-dependency local channel — send a message directly to an agent."""
    from src.database import AsyncSessionLocal
    from src.runtime.models import Execution

    async with AsyncSessionLocal() as db:
        svc = ChannelRoutingService(db)
        response_text, execution_id = await svc.route_mock_message(req.agent_id, req.message)
        await db.commit()

        exec_row = await db.get(Execution, execution_id)
        output = exec_row.output or {} if exec_row else {}
        metrics = output.get("metrics", {}) or {}

    return SuccessResponse(data=MockSendResponse(
        user_message=req.message,
        agent_response=response_text,
        execution_id=execution_id,
        agent_id=req.agent_id,
        tokens={
            "prompt": metrics.get("prompt_tokens", 0),
            "completion": metrics.get("completion_tokens", 0),
            "total": metrics.get("total_tokens", 0),
        },
        cost_usd=metrics.get("estimated_cost_usd", 0.0),
    ))


@router.post("", response_model=SuccessResponse[dict], status_code=status.HTTP_201_CREATED)
async def create_channel(
    body: dict,
    db: AsyncSession = Depends(get_db),
) -> SuccessResponse[dict]:
    """Register a channel for an agent. Supports: mock, whatsapp."""
    channel_type = body.get("channel_type", "mock")
    agent_id = body.get("agent_id")
    config = body.get("config", {})

    if channel_type not in ("mock", "whatsapp"):
        raise HTTPException(status_code=400, detail=f"Unsupported channel type: {channel_type}")

    channel = AgentChannel(
        agent_id=uuid.UUID(str(agent_id)),
        channel_type=channel_type,
        config={**config, "channel_id": ""},
        is_active=channel_type == "mock",
        status="active" if channel_type == "mock" else "pending",
    )
    db.add(channel)
    await db.flush()
    channel.config = {**channel.config, "channel_id": str(channel.id)}
    await db.flush()

    # WhatsApp: commit the channel record FIRST then kick off the microservice
    # async so the HTTP response returns immediately and the frontend can
    # subscribe to the WS room before the QR event arrives.
    if channel_type == "whatsapp":
        channel.status = "pending_qr"
        await db.flush()
        await db.commit()

        import asyncio
        async def _start_wa_session() -> None:
            from src.channels.adapters.whatsapp_bridge import WhatsAppBridgeAdapter
            try:
                await WhatsAppBridgeAdapter().connect(str(channel.id), {
                    "agent_id": str(agent_id),
                    "channel_id": str(channel.id),
                })
                log.info("WhatsApp session start requested", channel_id=str(channel.id))
            except Exception as exc:
                log.warning("WhatsApp service not reachable — QR will appear when service responds",
                            error=str(exc))

        asyncio.create_task(_start_wa_session())
    else:
        await db.commit()

    response_data: dict = {
        "id": str(channel.id),
        "channel_type": channel_type,
        "status": channel.status,
        "is_active": channel.is_active,
        "websocket_room": f"whatsapp:{channel.id}" if channel_type == "whatsapp" else None,
        "message": "Subscribe to WS room 'whatsapp:<id>' for QR events" if channel_type == "whatsapp" else None,
        "send_endpoint": "POST /api/v1/channels/mock/send" if channel_type == "mock" else None,
    }
    return SuccessResponse(data=response_data)


@router.get("", response_model=SuccessResponse[list])
async def list_channels(
    agent_id: str | None = None,
    db: AsyncSession = Depends(get_db),
) -> SuccessResponse[list]:
    from sqlalchemy import select
    import uuid as _uuid
    q = select(AgentChannel).order_by(AgentChannel.created_at.desc())
    if agent_id:
        q = q.where(AgentChannel.agent_id == _uuid.UUID(agent_id))
    result = await db.execute(q)
    channels = result.scalars().all()
    return SuccessResponse(data=[
        {
            "id":           str(c.id),
            "agent_id":     str(c.agent_id),
            "channel_type": c.channel_type,
            "is_active":    c.is_active,
            "status":       c.status,
            "config": {
                "phone_number": c.config.get("phone_number") if c.config else None,
                "workflow_id":  c.config.get("workflow_id")  if c.config else None,
            },
            "created_at": c.created_at.isoformat(),
        }
        for c in channels
    ])


@router.get("/{channel_id}/status", response_model=SuccessResponse[dict])
async def get_channel_status(
    channel_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
) -> SuccessResponse[dict]:
    channel = await db.get(AgentChannel, channel_id)
    if not channel:
        raise HTTPException(status_code=404, detail="Channel not found")
    return SuccessResponse(data={
        "channel_id": str(channel_id),
        "type": channel.channel_type,
        "status": channel.status,
        "is_active": channel.is_active,
    })


@router.delete("/{channel_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_channel(
    channel_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
) -> None:
    channel = await db.get(AgentChannel, channel_id)
    if not channel:
        raise HTTPException(status_code=404, detail="Channel not found")

    config = {**(channel.config or {}), "channel_id": str(channel_id)}
    try:
        if channel.channel_type == "whatsapp":
            from src.channels.adapters.whatsapp_bridge import WhatsAppBridgeAdapter
            await WhatsAppBridgeAdapter().disconnect(config)
    except Exception as e:
        log.warning("Channel session stop failed (continuing with delete)",
                    channel_id=str(channel_id), error=str(e))

    await db.delete(channel)


@router.post("/whatsapp/incoming")
async def whatsapp_incoming(
    request: Request,
    x_service_secret: str | None = Header(default=None),
) -> dict:
    """Receives incoming WhatsApp messages from the Node.js microservice."""
    if x_service_secret != settings.WHATSAPP_SERVICE_SECRET:
        raise HTTPException(status_code=403, detail="Invalid service secret")

    body = await request.json()
    channel_id = uuid.UUID(body["channel_id"])
    sender_jid = body["sender_jid"]
    message_text = body["text"]

    import asyncio
    from src.database import AsyncSessionLocal

    async def _route() -> None:
        async with AsyncSessionLocal() as session:
            try:
                svc = ChannelRoutingService(session)
                await svc.route_whatsapp_message(channel_id, sender_jid, message_text)
                await session.commit()
            except Exception:
                await session.rollback()
                log.exception("WhatsApp routing failed", channel_id=str(channel_id))

    asyncio.create_task(_route())
    return {"ok": True}


# ── WhatsApp event callbacks from the Node.js microservice ─────────────────

@router.post("/whatsapp/qr-event")
async def whatsapp_qr_event(
    request: Request,
    x_service_secret: str | None = Header(default=None),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """QR code generated by Baileys → emit to frontend via Socket.IO."""
    if x_service_secret != settings.WHATSAPP_SERVICE_SECRET:
        raise HTTPException(status_code=403, detail="Invalid service secret")

    body = await request.json()
    channel_id = body.get("channel_id", "")
    agent_id   = body.get("agent_id",   "")
    qr_data    = body.get("qr",         "")

    from src.websocket.events import emit_whatsapp_qr
    await emit_whatsapp_qr(channel_id, agent_id, qr_data)
    log.info("WhatsApp QR forwarded to frontend", channel_id=channel_id)
    return {"ok": True}


@router.post("/whatsapp/ready-event")
async def whatsapp_ready_event(
    request: Request,
    x_service_secret: str | None = Header(default=None),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """WhatsApp session authenticated → update DB status + emit to frontend."""
    if x_service_secret != settings.WHATSAPP_SERVICE_SECRET:
        raise HTTPException(status_code=403, detail="Invalid service secret")

    body        = await request.json()
    channel_id  = body.get("channel_id", "")
    agent_id    = body.get("agent_id",   "")
    phone       = body.get("phone_number", "")

    if channel_id:
        channel = await db.get(AgentChannel, uuid.UUID(channel_id))
        if channel:
            channel.status    = "authenticated"
            channel.is_active = True
            channel.config    = {**(channel.config or {}), "phone_number": phone}
            await db.flush()
            await db.commit()

    from src.websocket.events import emit_whatsapp_ready
    await emit_whatsapp_ready(channel_id, agent_id, phone)
    log.info("WhatsApp authenticated", channel_id=channel_id, phone=phone)
    return {"ok": True}


@router.post("/whatsapp/disconnect-event")
async def whatsapp_disconnect_event(
    request: Request,
    x_service_secret: str | None = Header(default=None),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """WhatsApp session disconnected → update DB + emit to frontend."""
    if x_service_secret != settings.WHATSAPP_SERVICE_SECRET:
        raise HTTPException(status_code=403, detail="Invalid service secret")

    body       = await request.json()
    channel_id = body.get("channel_id", "")
    agent_id   = body.get("agent_id",   "")
    reason     = body.get("reason",     "")

    if channel_id:
        channel = await db.get(AgentChannel, uuid.UUID(channel_id))
        if channel:
            channel.status    = "disconnected"
            channel.is_active = False
            await db.flush()
            await db.commit()

    from src.websocket.events import emit_whatsapp_disconnected
    await emit_whatsapp_disconnected(channel_id, agent_id, reason)
    log.info("WhatsApp disconnected", channel_id=channel_id, reason=reason)
    return {"ok": True}


@router.put("/{channel_id}/config", response_model=SuccessResponse[dict])
async def update_channel_config(
    channel_id: uuid.UUID,
    body: dict,
    db: AsyncSession = Depends(get_db),
) -> SuccessResponse[dict]:
    """Update mutable config fields for a channel.
    Used to set workflow_id, clear workflow_id, etc.
    Only merges the provided keys — does not replace the entire config.
    """
    channel = await db.get(AgentChannel, channel_id)
    if not channel:
        raise HTTPException(status_code=404, detail="Channel not found")

    # Merge only the provided keys into the existing config
    channel.config = {**(channel.config or {}), **body}
    await db.flush()
    await db.commit()

    return SuccessResponse(data={
        "channel_id": str(channel_id),
        "config": {
            "workflow_id": channel.config.get("workflow_id"),
            "phone_number": channel.config.get("phone_number"),
        },
    })


@router.post("/{channel_id}/reconnect", response_model=SuccessResponse[dict])
async def reconnect_channel(
    channel_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
) -> SuccessResponse[dict]:
    """For WhatsApp: restart session (triggers new QR if needed)."""
    channel = await db.get(AgentChannel, channel_id)
    if not channel:
        raise HTTPException(status_code=404, detail="Channel not found")

    if channel.channel_type == "whatsapp":
        channel.status = "pending_qr"
        await db.flush()
        await db.commit()

        import asyncio
        agent_id_str = str(channel.agent_id)

        async def _reconnect() -> None:
            from src.channels.adapters.whatsapp_bridge import WhatsAppBridgeAdapter
            try:
                await WhatsAppBridgeAdapter().connect(str(channel_id), {
                    "agent_id": agent_id_str,
                    "channel_id": str(channel_id),
                })
            except Exception as exc:
                log.warning("WhatsApp reconnect failed", error=str(exc))

        asyncio.create_task(_reconnect())

    return SuccessResponse(data={"channel_id": str(channel_id), "status": channel.status})
