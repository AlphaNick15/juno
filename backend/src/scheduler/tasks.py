# ============================================================
# JUNO — Celery Tasks (scheduled agent runs)
# © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
# ============================================================
from __future__ import annotations

import asyncio
import uuid

import structlog

from src.scheduler.celery_app import celery_app

log = structlog.get_logger()


@celery_app.task(name="juno.run_scheduled_agent", bind=True, max_retries=3)
def run_scheduled_agent(self: object, agent_id: str, input_payload: dict | None = None) -> dict:
    """Celery task: run a scheduled agent turn."""
    async def _run() -> dict:
        from src.database import AsyncSessionLocal
        from src.runtime.orchestrator import RuntimeOrchestrator

        async with AsyncSessionLocal() as db:
            orchestrator = RuntimeOrchestrator(db)
            execution_id = await orchestrator.run_standalone(
                uuid.UUID(agent_id),
                input_payload.get("message", "Execute scheduled task") if input_payload else "Execute scheduled task",
                channel="scheduler",
            )
            return {"execution_id": str(execution_id), "agent_id": agent_id}

    try:
        return asyncio.get_event_loop().run_until_complete(_run())
    except Exception as exc:
        log.exception("Scheduled agent run failed", agent_id=agent_id)
        raise self.retry(exc=exc, countdown=60) from exc


@celery_app.task(name="juno.dispatch_due_schedules")
def dispatch_due_schedules() -> dict:
    """Beat tick (runs every minute): find agents whose cron schedule is due
    this minute and dispatch run_scheduled_agent for each.

    This is the bridge between the stored ``schedule_config`` on an agent and
    the Celery task that runs it — without it, schedules are stored but never
    fire.
    """
    from datetime import datetime
    from zoneinfo import ZoneInfo

    from croniter import croniter
    from sqlalchemy import select

    from src.agents.models import Agent

    async def _scan() -> list[str]:
        from src.database import AsyncSessionLocal

        dispatched: list[str] = []
        async with AsyncSessionLocal() as db:
            result = await db.execute(select(Agent))
            agents = result.scalars().all()

        for agent in agents:
            sched = agent.schedule_config or {}
            if not sched.get("enabled"):
                continue
            cron_expr = sched.get("cron_expression", "")
            if not cron_expr or not croniter.is_valid(cron_expr):
                continue
            try:
                tz = ZoneInfo(sched.get("timezone", "UTC"))
            except Exception:
                tz = ZoneInfo("UTC")
            now = datetime.now(tz)
            # croniter.match is minute-granular; beat fires once per minute.
            if croniter.match(cron_expr, now):
                run_scheduled_agent.delay(str(agent.id), sched.get("input_payload"))
                dispatched.append(str(agent.id))
        return dispatched

    dispatched = asyncio.get_event_loop().run_until_complete(_scan())
    if dispatched:
        log.info("Dispatched scheduled agents", count=len(dispatched), agent_ids=dispatched)
    return {"dispatched": dispatched}
