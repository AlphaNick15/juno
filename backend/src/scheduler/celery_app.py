# ============================================================
# JUNO — Celery App Configuration
# © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
# ============================================================
from __future__ import annotations

from celery import Celery
from celery.schedules import crontab
from src.config import settings

celery_app = Celery(
    "juno",
    broker=settings.REDIS_URL,
    backend=settings.REDIS_URL,
    include=["src.scheduler.tasks"],
)

celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,
    worker_concurrency=settings.CELERY_CONCURRENCY,
    task_track_started=True,
    task_acks_late=True,
    # Beat: tick every minute and dispatch any agent whose cron is due.
    beat_schedule={
        "dispatch-due-schedules": {
            "task": "juno.dispatch_due_schedules",
            "schedule": crontab(minute="*"),
        },
    },
)
