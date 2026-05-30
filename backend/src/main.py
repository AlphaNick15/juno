# ============================================================
# JUNO — FastAPI Application Entry Point
# © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
# All rights reserved. Unauthorized use, copying, redistribution,
# or use for AI/ML training is strictly prohibited.
# ============================================================
from __future__ import annotations

from contextlib import asynccontextmanager
from datetime import UTC, datetime

import socketio
import structlog
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from src.agents.router import router as agents_router
from src.channels.router import router as channels_router
from src.common.exceptions import register_exception_handlers
from src.config import settings
from src.database import engine, Base
from src.models_catalog.router import router as models_router
from src.monitoring.router import router as monitoring_router
from src.tools.router import router as tools_router
from src.websocket.server import sio
from src.workflows.router import router as workflows_router

log = structlog.get_logger()


@asynccontextmanager
async def lifespan(app: FastAPI):  # type: ignore[type-arg]
    """Application startup and shutdown lifecycle."""
    log.info(
        "JUNO starting",
        environment=settings.ENVIRONMENT.value,
        openai=settings.has_openai,
        anthropic=settings.has_anthropic,
    )

    if not settings.has_any_ai_provider:
        log.warning(
            "No AI provider API keys configured. "
            "Set OPENAI_API_KEY and/or ANTHROPIC_API_KEY in .env before creating agents."
        )

    # Create DB tables (Alembic handles production migrations;
    # this is a convenience for fast local dev startup)
    if settings.is_development:
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
        log.info("DB tables checked/created (dev mode)")

    # Channel startup: WhatsApp sessions reconnect from persisted Baileys credentials.
    try:
        from src.channels.manager import start_active_channels
        await start_active_channels()
    except Exception:  # noqa: BLE001
        log.exception("Failed to start channels")

    log.info("JUNO ready", port=settings.PORT)
    yield
    log.info("JUNO shutting down")
    await engine.dispose()


# ── FastAPI app ────────────────────────────────────────────────
app = FastAPI(
    title="JUNO API",
    description=(
        "JUNO — AI Agent Orchestration Platform\n\n"
        "© 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL\n"
        "All rights reserved. Unauthorized use prohibited."
    ),
    version="1.0.0",
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_url="/openapi.json",
)

# ── CORS ───────────────────────────────────────────────────────
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Exception handlers ─────────────────────────────────────────
register_exception_handlers(app)

# ── API Routes ─────────────────────────────────────────────────
API_PREFIX = "/api/v1"

app.include_router(agents_router,    prefix=API_PREFIX)
app.include_router(workflows_router, prefix=API_PREFIX)
app.include_router(channels_router,  prefix=API_PREFIX)
app.include_router(monitoring_router, prefix=API_PREFIX)
app.include_router(models_router,    prefix=API_PREFIX)
app.include_router(tools_router,     prefix=API_PREFIX)


# ── Health check ────────────────────────────────────────────────
@app.get("/health", tags=["Health"], include_in_schema=False)
async def health() -> dict:
    return {
        "status": "ok",
        "version": "1.0.0",
        "timestamp": datetime.now(UTC).isoformat(),
        "environment": settings.ENVIRONMENT.value,
        "providers": {
            "openai": settings.has_openai,
            "anthropic": settings.has_anthropic,
        },
    }


# ── Mount Socket.IO as sub-application ─────────────────────────
# IMPORTANT: This must come AFTER all routes are registered.
socket_app = socketio.ASGIApp(sio, app)

# Export `socket_app` as the ASGI app that Uvicorn serves.
# In docker/uvicorn command: uvicorn src.main:socket_app
