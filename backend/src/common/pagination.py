# ============================================================
# JUNO — Pagination Utilities
# © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
# ============================================================
from __future__ import annotations

from typing import Generic, TypeVar

from fastapi import Query
from pydantic import BaseModel, Field

T = TypeVar("T")


class PaginationParams:
    """FastAPI dependency for pagination query parameters."""

    def __init__(
        self,
        page: int = Query(default=1, ge=1, description="Page number"),
        limit: int = Query(default=20, ge=1, le=100, description="Items per page"),
    ) -> None:
        self.page = page
        self.limit = limit

    @property
    def offset(self) -> int:
        return (self.page - 1) * self.limit


class PaginatedResponse(BaseModel, Generic[T]):
    success: bool = True
    data: list[T]
    pagination: dict

    @classmethod
    def create(
        cls,
        items: list[T],
        total: int,
        page: int,
        limit: int,
    ) -> "PaginatedResponse[T]":
        total_pages = max(1, (total + limit - 1) // limit)
        return cls(
            data=items,
            pagination={
                "page": page,
                "limit": limit,
                "total": total,
                "total_pages": total_pages,
            },
        )


class SuccessResponse(BaseModel, Generic[T]):
    success: bool = True
    data: T
