# ============================================================
# JUNO — Models Catalog Router
# © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
# ============================================================
from __future__ import annotations

from fastapi import APIRouter

from src.common.cost_calculator import get_available_models
from src.common.pagination import SuccessResponse
from src.config import settings

router = APIRouter(prefix="/models", tags=["Models"])


@router.get("", response_model=SuccessResponse[dict])
async def list_models() -> SuccessResponse[dict]:
    """Return all available AI models grouped by provider, with availability flags."""
    catalog = get_available_models(settings.has_openai, settings.has_anthropic)
    return SuccessResponse(data={
        "models": catalog,
        "provider_status": {
            "openai":    "available" if settings.has_openai    else "key_missing",
            "anthropic": "available" if settings.has_anthropic else "key_missing",
        },
    })
