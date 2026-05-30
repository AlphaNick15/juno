# ============================================================
# JUNO — Custom Exceptions & Error Handlers
# © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
# ============================================================
from __future__ import annotations

from fastapi import FastAPI, Request, status
from fastapi.responses import JSONResponse


class JunoException(Exception):
    """Base JUNO exception."""
    status_code: int = status.HTTP_500_INTERNAL_SERVER_ERROR
    error_code: str = "INTERNAL_SERVER_ERROR"

    def __init__(self, message: str, details: dict | None = None) -> None:
        super().__init__(message)
        self.message = message
        self.details = details or {}


class NotFoundError(JunoException):
    status_code = status.HTTP_404_NOT_FOUND
    error_code = "NOT_FOUND"


class AgentNotFoundError(NotFoundError):
    error_code = "AGENT_NOT_FOUND"

class WorkflowNotFoundError(NotFoundError):
    error_code = "WORKFLOW_NOT_FOUND"

class ExecutionNotFoundError(NotFoundError):
    error_code = "EXECUTION_NOT_FOUND"

class ChannelNotFoundError(NotFoundError):
    error_code = "CHANNEL_NOT_FOUND"

class TemplateNotFoundError(NotFoundError):
    error_code = "TEMPLATE_NOT_FOUND"


class ConflictError(JunoException):
    status_code = status.HTTP_409_CONFLICT
    error_code = "CONFLICT"

class AgentNameExistsError(ConflictError):
    error_code = "AGENT_NAME_EXISTS"

class AgentInUseError(ConflictError):
    error_code = "AGENT_IN_USE"

class ChannelTypeExistsError(ConflictError):
    error_code = "CHANNEL_TYPE_EXISTS"

class ExecutionAlreadyRunningError(ConflictError):
    error_code = "EXECUTION_ALREADY_RUNNING"


class ValidationError(JunoException):
    status_code = status.HTTP_422_UNPROCESSABLE_CONTENT
    error_code = "VALIDATION_ERROR"

class WorkflowInvalidError(ValidationError):
    error_code = "WORKFLOW_INVALID"

class ModelProviderKeyMissingError(ValidationError):
    status_code = status.HTTP_422_UNPROCESSABLE_CONTENT
    error_code = "MODEL_PROVIDER_KEY_MISSING"


class PaymentRequiredError(JunoException):
    status_code = status.HTTP_402_PAYMENT_REQUIRED
    error_code = "COST_LIMIT_EXCEEDED"


class BadGatewayError(JunoException):
    status_code = status.HTTP_502_BAD_GATEWAY
    error_code = "EXTERNAL_SERVICE_ERROR"

class ChannelWebhookFailedError(BadGatewayError):
    error_code = "CHANNEL_WEBHOOK_FAILED"

class ModelApiError(BadGatewayError):
    error_code = "MODEL_API_ERROR"


def _error_response(request: Request, exc: JunoException) -> JSONResponse:
    from datetime import UTC, datetime
    return JSONResponse(
        status_code=exc.status_code,
        content={
            "success": False,
            "error": {
                "code": exc.error_code,
                "message": exc.message,
                "details": exc.details,
            },
            "meta": {
                "timestamp": datetime.now(UTC).isoformat(),
                "path": str(request.url),
            },
        },
    )


def register_exception_handlers(app: FastAPI) -> None:
    """Register all custom exception handlers on the FastAPI app."""

    @app.exception_handler(JunoException)
    async def handle_juno(request: Request, exc: JunoException) -> JSONResponse:
        return _error_response(request, exc)

    @app.exception_handler(Exception)
    async def handle_generic(request: Request, exc: Exception) -> JSONResponse:
        import structlog
        log = structlog.get_logger()
        log.exception("Unhandled exception", path=str(request.url))
        return JSONResponse(
            status_code=500,
            content={
                "success": False,
                "error": {
                    "code": "INTERNAL_SERVER_ERROR",
                    "message": "An unexpected error occurred",
                    "details": {},
                },
            },
        )
