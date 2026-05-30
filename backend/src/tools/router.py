# ============================================================
# JUNO — Tools Router
# © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
# ============================================================
from fastapi import APIRouter
from src.common.pagination import SuccessResponse
from src.tools.registry import get_all_tool_metadata

router = APIRouter(prefix="/tools", tags=["Tools"])

@router.get("", response_model=SuccessResponse[list])
async def list_tools() -> SuccessResponse[list]:
    return SuccessResponse(data=get_all_tool_metadata())
