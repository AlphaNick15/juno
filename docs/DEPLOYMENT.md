<!--
  ╔══════════════════════════════════════════════════════════════════════════╗
  ║                        PROPRIETARY & CONFIDENTIAL                        ║
  ║  © 2025 Nikhil Jha. All rights reserved.                                ║
  ╚══════════════════════════════════════════════════════════════════════════╝
-->

# Deployment Strategy
## JUNO — AI Agent Orchestration Platform
**Version:** 1.1.0 | **Date:** 2025-05-25

---

## 1. Local Development (Primary Target)

Single-command setup:

```bash
chmod +x setup.sh && ./setup.sh
```

This script:
1. Validates system dependencies (Node.js ≥ 18, npm, Docker, Docker Compose V2)
2. Copies `.env.example` → `.env` (if not present)
3. Prompts for required secrets (OpenAI and/or Anthropic API key)
4. Generates random `ENCRYPTION_KEY`, `SECRET_KEY`, `WHATSAPP_SERVICE_SECRET`, `TELEGRAM_WEBHOOK_SECRET`, and `DB_PASSWORD`
5. Runs `docker compose up --build`
6. Waits for the backend `/health` endpoint to report healthy
7. Prints access URLs

> Note: Telegram uses polling mode in development, so **ngrok is not required**. WhatsApp (Baileys) connects directly over WebSocket — also no public URL needed.

### Service URLs

| Service | URL |
|---------|-----|
| Angular Frontend | http://localhost:80 |
| FastAPI Backend | http://localhost:8000 |
| Swagger UI | http://localhost:8000/docs |
| ReDoc | http://localhost:8000/redoc |
| WhatsApp Microservice | http://localhost:3001 |
| PostgreSQL | localhost:5432 |
| Redis | localhost:6379 |

---

## 2. Docker Compose — Production

The full stack runs seven services: `postgres`, `redis`, `backend`, `celery-worker`, `celery-beat`, `whatsapp-service`, and `frontend`. All services share a `juno_net` bridge network.

```yaml
# docker-compose.yml

services:
  postgres:
    image: postgres:15-alpine
    restart: unless-stopped
    environment:
      POSTGRES_DB: ${DB_NAME:-juno_db}
      POSTGRES_USER: ${DB_USER:-juno}
      POSTGRES_PASSWORD: ${DB_PASSWORD}
    volumes:
      - postgres_data:/var/lib/postgresql/data
    ports:
      - "5432:5432"
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${DB_USER:-juno} -d ${DB_NAME:-juno_db}"]
      interval: 5s
      timeout: 5s
      retries: 10

  redis:
    image: redis:7-alpine
    restart: unless-stopped
    command: redis-server --save 20 1 --loglevel warning
    volumes:
      - redis_data:/data
    ports:
      - "6379:6379"
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 5s
      timeout: 3s
      retries: 10

  backend:
    build:
      context: ./backend
      dockerfile: Dockerfile
    restart: unless-stopped
    env_file: .env
    environment:
      DATABASE_URL: postgresql+asyncpg://${DB_USER:-juno}:${DB_PASSWORD}@postgres:5432/${DB_NAME:-juno_db}
      REDIS_URL: redis://redis:6379/0
      WHATSAPP_SERVICE_URL: http://whatsapp-service:3001
    ports:
      - "8000:8000"
    depends_on:
      postgres:
        condition: service_healthy
      redis:
        condition: service_healthy
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:8000/health"]
      interval: 10s
      timeout: 5s
      retries: 5
      start_period: 30s

  celery-worker:
    build:
      context: ./backend
      dockerfile: Dockerfile
    restart: unless-stopped
    env_file: .env
    environment:
      DATABASE_URL: postgresql+asyncpg://${DB_USER:-juno}:${DB_PASSWORD}@postgres:5432/${DB_NAME:-juno_db}
      REDIS_URL: redis://redis:6379/0
    command: celery -A src.scheduler.celery_app worker --loglevel=info --concurrency=4
    # The image inherits an HTTP healthcheck; override it — this container has no web server.
    healthcheck:
      test: ["CMD-SHELL", "celery -A src.scheduler.celery_app inspect ping -t 5 || exit 1"]
      interval: 30s
      timeout: 10s
      retries: 3
      start_period: 30s
    depends_on:
      postgres:
        condition: service_healthy
      redis:
        condition: service_healthy
      backend:
        condition: service_healthy

  celery-beat:                              # ← NEW: fires due cron schedules every minute
    build:
      context: ./backend
      dockerfile: Dockerfile
    restart: unless-stopped
    env_file: .env
    environment:
      DATABASE_URL: postgresql+asyncpg://${DB_USER:-juno}:${DB_PASSWORD}@postgres:5432/${DB_NAME:-juno_db}
      REDIS_URL: redis://redis:6379/0
    command: celery -A src.scheduler.celery_app beat --loglevel=info
    # Beat has no HTTP/inspect endpoint, so disable the inherited healthcheck.
    healthcheck:
      disable: true
    depends_on:
      postgres:
        condition: service_healthy
      redis:
        condition: service_healthy
      backend:
        condition: service_healthy

  whatsapp-service:
    build:
      context: ./whatsapp-service
      dockerfile: Dockerfile
    restart: unless-stopped
    environment:
      BACKEND_URL: http://backend:8000
      WHATSAPP_SERVICE_SECRET: ${WHATSAPP_SERVICE_SECRET}
      WHATSAPP_TRIGGER_WORD: ${WHATSAPP_TRIGGER_WORD:-@junobot}
      PORT: 3001
    ports:
      - "3001:3001"
    volumes:
      - whatsapp_sessions:/app/sessions
    depends_on:
      backend:
        condition: service_healthy
    healthcheck:
      test: ["CMD", "wget", "-q", "--spider", "http://localhost:3001/health"]
      interval: 10s
      timeout: 5s
      retries: 5
      start_period: 20s

  frontend:
    build:
      context: ./frontend
      dockerfile: Dockerfile
    restart: unless-stopped
    ports:
      - "80:80"
    depends_on:
      backend:
        condition: service_healthy

volumes:
  postgres_data:
  redis_data:
  whatsapp_sessions:     # ← Named volume for Baileys auth state (no re-scan on restart)

networks:
  juno_net:
    driver: bridge
```

---

## 3. Docker Compose — Development (Hot Reload)

```yaml
# docker-compose.dev.yml

services:
  postgres:
    # same as production (volume: postgres_data_dev)

  redis:
    # same as production

  backend:
    build:
      context: ./backend
      dockerfile: Dockerfile.dev
    env_file: .env
    environment:
      ENVIRONMENT: development
    volumes:
      - ./backend/src:/app/src
      - ./backend/tests:/app/tests
      - ./backend/alembic:/app/alembic
    command: uvicorn src.main:socket_app --host 0.0.0.0 --port 8000 --reload
    ports:
      - "8000:8000"

  celery-worker:
    # Dockerfile.dev; src/ bind-mounted; command:
    # celery -A src.scheduler.celery_app worker --loglevel=debug --concurrency=2 --autoreload

  celery-beat:
    # Dockerfile.dev; command:
    # celery -A src.scheduler.celery_app beat --loglevel=info

  whatsapp-service:
    # same image as production; index.js bind-mounted; NODE_ENV=development

  frontend:
    build:
      context: ./frontend
      dockerfile: Dockerfile.dev
    volumes:
      - ./frontend/src:/app/src
      - ./frontend/public:/app/public
    ports:
      - "4200:4200"

volumes:
  postgres_data_dev:
  whatsapp_sessions_dev:

networks:
  juno_net:
    driver: bridge
```

---

## 4. Backend Dockerfiles (Python)

### `backend/Dockerfile` (Production — multi-stage)

Dependencies are installed with [`uv`](https://github.com/astral-sh/uv) (not Poetry) directly from `pyproject.toml`. The runtime stage copies the installed packages out of the builder.

```dockerfile
# PROPRIETARY & CONFIDENTIAL — © 2025 Nikhil Jha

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
COPY --from=builder /usr/local/lib/python3.12/site-packages /usr/local/lib/python3.12/site-packages
COPY --from=builder /usr/local/bin /usr/local/bin
COPY src/ ./src/
COPY alembic/ ./alembic/
COPY alembic.ini ./
EXPOSE 8000
HEALTHCHECK --interval=10s --timeout=5s --retries=5 --start-period=30s \
  CMD curl -f http://localhost:8000/health || exit 1
# socket_app wraps the FastAPI app with the Socket.IO ASGI server
CMD ["uvicorn", "src.main:socket_app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1"]
```

### `backend/Dockerfile.dev`

```dockerfile
FROM python:3.12-slim
WORKDIR /app
RUN apt-get update && \
    apt-get install -y --no-install-recommends curl && \
    rm -rf /var/lib/apt/lists/*
RUN pip install --no-cache-dir uv==0.5.20
COPY pyproject.toml ./
# Install with dev extras
RUN uv pip install --system --no-cache ".[dev]"
COPY . .
EXPOSE 8000
# --reload watches the bind-mounted src/ for changes
CMD ["uvicorn", "src.main:socket_app", "--host", "0.0.0.0", "--port", "8000", "--reload"]
```

## 4b. WhatsApp Microservice Dockerfile (Node.js)

The WhatsApp Baileys client is a tiny Node.js service — the only Node.js component in the stack.

```dockerfile
# whatsapp-service/Dockerfile
# Baileys: pure Node.js WebSocket, NO Chromium/Puppeteer needed
FROM node:20-alpine
WORKDIR /app
RUN apk add --no-cache curl wget
COPY package*.json ./
RUN npm ci --only=production
COPY index.js ./
RUN mkdir -p /app/sessions
EXPOSE 3001
HEALTHCHECK --interval=10s --timeout=5s --retries=5 \
  CMD wget -q --spider http://localhost:3001/health || exit 1
CMD ["node", "index.js"]
```

---

## 5. Frontend Dockerfile

### `frontend/Dockerfile`

```dockerfile
# Stage 1: Build Angular
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build -- --configuration production

# Stage 2: Serve with Nginx
FROM nginx:alpine AS runtime
COPY --from=builder /app/dist/frontend/browser /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
```

### `frontend/nginx.conf`

```nginx
server {
    listen 80;
    server_name localhost;
    root /usr/share/nginx/html;
    index index.html;

    # Angular client-side routing
    location / {
        try_files $uri $uri/ /index.html;
    }

    # Proxy API requests to backend
    location /api/ {
        proxy_pass http://backend:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_read_timeout 120s;
    }

    # WebSocket proxy (Socket.IO — execution logs + WhatsApp QR events)
    location /socket.io/ {
        proxy_pass http://backend:8000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_read_timeout 86400s;
    }

    # Cache static assets
    location ~* \.(js|css|png|jpg|svg|ico|woff2)$ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }

    gzip on;
    gzip_types text/plain text/css application/json application/javascript;
}
```

---

## 6. Telegram Setup (Local — Polling Mode, No ngrok Required)

In development, the Python `TelegramAdapter` (built on `python-telegram-bot`) uses **polling mode**. This means the backend long-polls the Telegram API for updates instead of receiving webhooks. There is **no public URL required, no ngrok, no external tunnel** — it works entirely within the Docker Compose stack.

```
ENVIRONMENT=development  →  TelegramAdapter polls getUpdates            ← fully local ✅
ENVIRONMENT=production   →  webhook mode (requires TELEGRAM_WEBHOOK_BASE_URL)  ← public HTTPS
```

**How it works locally:**
1. Register a Telegram channel in the UI (paste bot token, click "Connect")
2. Backend starts polling — the bot polls `https://api.telegram.org/getUpdates` every ~1s
3. User sends a message → Telegram queues it → polling picks it up within ~1s → agent processes → sends reply
4. No ngrok, no setup.sh prompts for URLs, no firewall configuration

**Latency:** Polling adds ~1s vs webhooks. Acceptable for a local demo.

**Production mode (optional):**
If `ENVIRONMENT=production` and `TELEGRAM_WEBHOOK_BASE_URL` is set, the adapter registers a webhook instead:
```
POST https://api.telegram.org/bot<TOKEN>/setWebhook
{ "url": "https://your-domain.com/api/v1/channels/telegram/webhook",
  "secret_token": "<TELEGRAM_WEBHOOK_SECRET>" }
```

ngrok is completely optional and only useful if you want webhook mode on localhost.

---

## 7. WhatsApp Setup (Local)

WhatsApp uses `@whiskeysockets/baileys` — **no webhook URL needed, no ngrok needed**. Baileys connects directly to WhatsApp Web servers via WebSocket from inside Docker.

**Setup flow:**
1. In the JUNO UI, open an agent's Channel tab
2. Click **"Connect WhatsApp"**
3. A QR code appears in the UI (streamed via WebSocket)
4. Open WhatsApp on your phone → Settings → **Linked Devices** → **Link a Device**
5. Scan the QR code
6. UI shows: **"✅ Connected — +1 (234) 567-8900"**
7. Session is saved to the `whatsapp_sessions` Docker volume — **no re-scan on backend restart**
8. Message the number with a **`@junobot`-prefixed** message (see "Message routing" below)

**Message routing:**  
Inbound messages are filtered before reaching an agent:
- **Direct chats only** — groups (`@g.us`), broadcast/status, and newsletter (`@newsletter`) messages are ignored.
- **Trigger word** — a message must start with `@junobot` (configurable via `WHATSAPP_TRIGGER_WORD`) to be processed; the trigger is stripped before the agent sees it.
- Both phone JIDs (`@s.whatsapp.net`) and the newer privacy Linked IDs (`@lid`, used by self-chat) count as direct.
- **Self-testing:** message yourself with `@junobot <question>` — the trigger requirement means the bot's own un-prefixed replies are ignored, preventing a loop.

**Session persistence:**  
The Baileys `useMultiFileAuthState` stores credentials to `/app/sessions/<channelId>/` inside the `whatsapp-service` container. This directory is backed by the `whatsapp_sessions` named Docker volume, so:
- `whatsapp-service` container restart → session reloads automatically
- `docker compose down` → session survives (volume persists)
- `docker compose down -v` → session wiped (requires re-scan)

**Disconnection handling:**  
If WhatsApp disconnects unexpectedly (network issue, phone restart), Baileys automatically attempts reconnection. If the phone explicitly logs out the linked device, the session is invalidated and the UI shows "Disconnected" — user must re-scan.

---

## 8. Environment Configuration

### `.env.example`

```bash
# ============================================================
# JUNO — Environment Configuration Template
# © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
# ============================================================

# ── Application ─────────────────────────────────────────────
ENVIRONMENT=development
HOST=0.0.0.0
PORT=8000
FRONTEND_URL=http://localhost:4200
SECRET_KEY=change_me_random_32_chars_minimum
ENCRYPTION_KEY=change_me_32_bytes_fernet_key_base64=

# ── PostgreSQL ───────────────────────────────────────────────
DB_HOST=localhost
DB_PORT=5432
DB_NAME=juno_db
DB_USER=juno
DB_PASSWORD=change_me_strong_password
DATABASE_URL=postgresql+asyncpg://juno:change_me_strong_password@localhost:5432/juno_db

# ── Redis ────────────────────────────────────────────────────
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_URL=redis://localhost:6379/0

# ── AI Model Providers (at least ONE required) ───────────────
OPENAI_API_KEY=sk-...
ANTHROPIC_API_KEY=sk-ant-...

# ── Telegram Channel (optional) ──────────────────────────────
# Polling mode used in development — no public URL or ngrok needed
TELEGRAM_WEBHOOK_SECRET=change_me_random_32_chars
# Only needed in production (ENVIRONMENT=production) for webhook mode:
# TELEGRAM_WEBHOOK_BASE_URL=https://your-domain.com

# ── WhatsApp Channel (Node.js microservice bridge) ───────────
WHATSAPP_SERVICE_URL=http://localhost:3001
WHATSAPP_SERVICE_SECRET=change_me_shared_secret_32_chars
# Inbound WhatsApp messages must start with this word to reach the agent.
WHATSAPP_TRIGGER_WORD=@junobot

# ── Search Tools (optional) ──────────────────────────────────
SERPAPI_API_KEY=        # Leave blank to use free DuckDuckGo fallback

# ── Celery ───────────────────────────────────────────────────
CELERY_CONCURRENCY=4

# ── Logging ─────────────────────────────────────────────────
LOG_LEVEL=DEBUG
```

---

## 9. Setup Script

### `setup.sh`

```bash
#!/usr/bin/env bash
# ========================================
# JUNO Setup Script — v1.1.0
# © 2025 Nikhil Jha — CONFIDENTIAL
# Usage: ./setup.sh
# ========================================
set -euo pipefail

echo ""
echo "╔══════════════════════════════════════════╗"
echo "║    JUNO — AI Agent Orchestration Platform  ║"
echo "║    Local Setup v1.1.0                      ║"
echo "╚══════════════════════════════════════════╝"
echo ""

# --- Dependency checks ---
command -v node >/dev/null 2>&1 || { echo "❌ Node.js required: https://nodejs.org"; exit 1; }
command -v docker >/dev/null 2>&1 || { echo "❌ Docker required: https://docker.com"; exit 1; }
docker compose version >/dev/null 2>&1 || { echo "❌ Docker Compose V2 required"; exit 1; }

NODE_VER=$(node -v | sed 's/v//' | cut -d. -f1)
[ "$NODE_VER" -ge 18 ] || { echo "❌ Node.js 18+ required (found $(node -v))"; exit 1; }
echo "✅ Node.js $(node -v) | Docker $(docker -v | cut -d' ' -f3 | tr -d ',')"

# --- Environment setup ---
if [ ! -f .env ]; then
  cp .env.example .env

  echo ""
  echo "🔑 AI Provider Setup (at least ONE required):"
  read -p "  OpenAI API Key (sk-... or press Enter to skip): " OPENAI_KEY
  [ -n "$OPENAI_KEY" ] && sed -i.bak "s|OPENAI_API_KEY=.*|OPENAI_API_KEY=${OPENAI_KEY}|" .env

  read -p "  Anthropic API Key (sk-ant-... or press Enter to skip): " ANTHROPIC_KEY
  [ -n "$ANTHROPIC_KEY" ] && sed -i.bak "s|ANTHROPIC_API_KEY=.*|ANTHROPIC_API_KEY=${ANTHROPIC_KEY}|" .env

  if [ -z "${OPENAI_KEY}" ] && [ -z "${ANTHROPIC_KEY}" ]; then
    echo "⚠️  No API keys provided. You can add them to .env before starting agents."
  fi

  # Generate secure random values (Fernet ENCRYPTION_KEY, SECRET_KEY,
  # WHATSAPP_SERVICE_SECRET, TELEGRAM_WEBHOOK_SECRET, and DB_PASSWORD)
  ENCRYPTION_KEY=$(python3 -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())" \
    || node -e "const c=require('crypto'); console.log(c.randomBytes(32).toString('base64url')+'=')")
  SECRET_KEY=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
  WA_SECRET=$(node  -e "console.log(require('crypto').randomBytes(20).toString('hex'))")
  TG_SECRET=$(node  -e "console.log(require('crypto').randomBytes(20).toString('hex'))")
  DB_PASS=$(node    -e "console.log(require('crypto').randomBytes(14).toString('hex'))")
  # ... sed each value into .env ...
  echo "✅ Generated ENCRYPTION_KEY, SECRET_KEY, WHATSAPP_SERVICE_SECRET, TELEGRAM_WEBHOOK_SECRET, DB_PASSWORD"

  echo ""
  echo "ℹ️  Telegram uses POLLING mode locally — no ngrok or public URL needed."
  echo "   Just add your bot token in the UI after startup."
fi
# NOTE: ngrok is NOT required. Telegram uses polling in ENVIRONMENT=development.
# WhatsApp (Baileys) uses direct WebSocket — also no public URL needed.

# --- Build and start ---
echo ""
echo "🐳 Building and starting Docker Compose stack..."
docker compose up --build -d

echo ""
echo "⏳ Waiting for services to be healthy..."
TIMEOUT=120; ELAPSED=0
until curl -sf http://localhost:8000/health > /dev/null 2>&1; do
  sleep 3; ELAPSED=$((ELAPSED+3))
  [ $ELAPSED -ge $TIMEOUT ] && { echo "❌ Timeout. Check: docker compose logs"; exit 1; }
  echo -n "."
done
echo ""

echo ""
echo "╔══════════════════════════════════════════════════════════════╗"
echo "║  🚀 JUNO is running!                                          ║"
echo "║                                                                ║"
echo "║  Frontend:  http://localhost:80                               ║"
echo "║  API:       http://localhost:8000                             ║"
echo "║  Swagger:   http://localhost:8000/docs                        ║"
echo "║                                                                ║"
echo "║  WhatsApp:  Scan QR in Agent → Channel tab (no ngrok needed)    ║"
echo "║  Telegram:  Add bot token in Agent → Channel tab (polling)     ║"
echo "║                                                                ║"
echo "║  Logs:  docker compose logs -f                                ║"
echo "║  Stop:  docker compose down                                   ║"
echo "╚══════════════════════════════════════════════════════════════╝"
```

---

## 10. Development Workflow Commands

```bash
# Start all services (hot reload)
docker compose -f docker-compose.dev.yml up

# Backend only (outside Docker — dependencies installed via uv)
cd backend && uv pip install --system ".[dev]"
cd backend && uvicorn src.main:socket_app --reload --port 8000

# Frontend only (outside Docker)
cd frontend && ng serve

# Run all backend tests
cd backend && pytest

# Run with coverage report
cd backend && pytest --cov=src --cov-report=term-missing

# Run frontend tests
cd frontend && ng test

# Generate a new Alembic migration
cd backend && alembic revision --autogenerate -m "my_migration_name"

# Apply pending migrations manually
cd backend && alembic upgrade head

# Lint + type check
cd backend && ruff check src/ && mypy src/

# Reset everything (wipes all data + WhatsApp sessions)
docker compose down -v && ./setup.sh
```

---

*© 2025 Nikhil Jha — Proprietary & Confidential. All rights reserved.*
