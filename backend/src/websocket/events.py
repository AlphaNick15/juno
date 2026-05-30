# ============================================================
# JUNO — WebSocket Event Emitters
# Convenience helpers used by the runtime and channel modules.
# © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
# ============================================================
from __future__ import annotations

from datetime import UTC, datetime

from src.websocket.server import sio


async def emit_execution_started(execution_id: str, workflow_id: str, workflow_name: str) -> None:
    await sio.emit(
        "execution:started",
        {
            "executionId": execution_id,
            "workflowId": workflow_id,
            "workflowName": workflow_name,
            "startedAt": datetime.now(UTC).isoformat(),
        },
        room=f"execution:{execution_id}",
    )


async def emit_log(
    execution_id: str,
    agent_id: str | None,
    agent_name: str | None,
    level: str,
    message: str,
    metadata: dict | None = None,
) -> None:
    await sio.emit(
        "execution:log",
        {
            "executionId": execution_id,
            "agentId": agent_id,
            "agentName": agent_name,
            "level": level,
            "message": message,
            "metadata": metadata or {},
            "timestamp": datetime.now(UTC).isoformat(),
        },
        room=f"execution:{execution_id}",
    )


async def emit_message(
    execution_id: str,
    from_agent: dict | None,
    to_agent: dict | None,
    channel: str,
    role: str,
    content: str,
    token_count: int = 0,
) -> None:
    await sio.emit(
        "execution:message",
        {
            "executionId": execution_id,
            "fromAgent": from_agent,
            "toAgent": to_agent,
            "channel": channel,
            "role": role,
            "content": content,
            "tokenCount": token_count,
            "timestamp": datetime.now(UTC).isoformat(),
        },
        room=f"execution:{execution_id}",
    )


async def emit_metrics(
    execution_id: str,
    agent_id: str | None,
    total_tokens: int,
    prompt_tokens: int,
    completion_tokens: int,
    estimated_cost_usd: float,
    provider: str = "unknown",
) -> None:
    await sio.emit(
        "execution:metrics",
        {
            "executionId": execution_id,
            "agentId": agent_id,
            "totalTokens": total_tokens,
            "promptTokens": prompt_tokens,
            "completionTokens": completion_tokens,
            "estimatedCostUsd": estimated_cost_usd,
            "provider": provider,
        },
        room=f"execution:{execution_id}",
    )


async def emit_execution_completed(
    execution_id: str,
    output: dict | str | None,
    metrics: dict,
    duration_ms: int,
) -> None:
    await sio.emit(
        "execution:completed",
        {
            "executionId": execution_id,
            "output": output,
            "metrics": metrics,
            "durationMs": duration_ms,
        },
        room=f"execution:{execution_id}",
    )


async def emit_execution_failed(
    execution_id: str,
    error: str,
    partial_output: dict | None = None,
) -> None:
    await sio.emit(
        "execution:failed",
        {
            "executionId": execution_id,
            "error": error,
            "partialOutput": partial_output,
        },
        room=f"execution:{execution_id}",
    )


async def emit_agent_status(agent_id: str, status: str) -> None:
    await sio.emit(
        "agent:status",
        {"agentId": agent_id, "status": status, "updatedAt": datetime.now(UTC).isoformat()},
    )


async def emit_whatsapp_qr(channel_id: str, agent_id: str, qr: str) -> None:
    await sio.emit(
        "whatsapp:qr",
        {"channelId": channel_id, "agentId": agent_id, "qr": qr},
        room=f"whatsapp:{channel_id}",
    )


async def emit_whatsapp_ready(channel_id: str, agent_id: str, phone_number: str) -> None:
    await sio.emit(
        "whatsapp:ready",
        {"channelId": channel_id, "agentId": agent_id, "phoneNumber": phone_number},
        room=f"whatsapp:{channel_id}",
    )


async def emit_whatsapp_disconnected(channel_id: str, agent_id: str, reason: str = "") -> None:
    await sio.emit(
        "whatsapp:disconnected",
        {"channelId": channel_id, "agentId": agent_id, "reason": reason},
        room=f"whatsapp:{channel_id}",
    )
