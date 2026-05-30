# ============================================================
# JUNO Backend — Production Dockerfile (Python 3.12)
# © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
# ============================================================

# Stage 1: Install dependencies
FROM python:3.12-slim AS builder
WORKDIR /app

RUN pip install --no-cache-dir uv==0.5.20

COPY pyproject.toml ./
RUN uv pip install --system --no-cache .

# Stage 2: Lean runtime image
FROM python:3.12-slim AS runtime
WORKDIR /app

RUN apt-get update && \
    apt-get install -y --no-install-recommends curl && \
    rm -rf /var/lib/apt/lists/*

# Copy installed packages from builder
COPY --from=builder /usr/local/lib/python3.12/site-packages /usr/local/lib/python3.12/site-packages
COPY --from=builder /usr/local/bin /usr/local/bin

COPY src/ ./src/
COPY alembic/ ./alembic/
COPY alembic.ini ./

EXPOSE 8000
HEALTHCHECK --interval=10s --timeout=5s --retries=5 --start-period=30s \
  CMD curl -f http://localhost:8000/health || exit 1

CMD ["uvicorn", "src.main:socket_app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1"]
