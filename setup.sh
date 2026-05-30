#!/usr/bin/env bash
# ============================================================
# JUNO — AI Agent Orchestration Platform
# Single-command local setup script
# © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
#
# Usage:  ./setup.sh
# What it does:
#   1. Checks all system dependencies (installed + running)
#   2. Checks for port conflicts
#   3. Creates and configures .env from .env.example
#   4. Generates npm lock files required by Docker (npm ci)
#   5. Builds and starts all Docker Compose services
#   6. Waits for the backend health endpoint
#   7. Prints access URLs
# ============================================================
set -euo pipefail

RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'; BLUE='\033[0;34m'; BOLD='\033[1m'; NC='\033[0m'
info()    { echo -e "${BLUE}ℹ️  $1${NC}"; }
success() { echo -e "${GREEN}✅ $1${NC}"; }
warn()    { echo -e "${YELLOW}⚠️  $1${NC}"; }
error()   { echo -e "${RED}❌ $1${NC}" >&2; exit 1; }
step()    { echo -e "\n${BOLD}${BLUE}── $1${NC}"; }

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

echo ""
echo -e "${BLUE}╔══════════════════════════════════════════════════════════════════╗${NC}"
echo -e "${BLUE}║   🤖  JUNO — AI Agent Orchestration Platform                     ║${NC}"
echo -e "${BLUE}║   Local Setup  (single-command, everything included)             ║${NC}"
echo -e "${BLUE}╚══════════════════════════════════════════════════════════════════╝${NC}"
echo ""

# ── 1. DEPENDENCY CHECKS ──────────────────────────────────────────────────────
step "Checking system dependencies"

# Docker installed?
command -v docker >/dev/null 2>&1 \
  || error "Docker not found. Install Docker Desktop from https://docker.com and start it, then re-run this script."

# Docker daemon actually running?
if ! docker info >/dev/null 2>&1; then
  echo ""
  echo -e "${RED}╔══════════════════════════════════════════════════════════════════╗${NC}"
  echo -e "${RED}║  🐳  Docker is installed but NOT running                          ║${NC}"
  echo -e "${RED}║                                                                   ║${NC}"
  echo -e "${RED}║  Fix:  Open Docker Desktop and wait until the whale icon in       ║${NC}"
  echo -e "${RED}║        your menu bar stops animating, then re-run:                ║${NC}"
  echo -e "${RED}║                                                                   ║${NC}"
  echo -e "${RED}║          ./setup.sh                                               ║${NC}"
  echo -e "${RED}║                                                                   ║${NC}"
  echo -e "${RED}║  Linux without Docker Desktop:  sudo systemctl start docker       ║${NC}"
  echo -e "${RED}╚══════════════════════════════════════════════════════════════════╝${NC}"
  echo ""
  exit 1
fi

# Docker Compose V2?
docker compose version >/dev/null 2>&1 \
  || error "Docker Compose V2 not found. Update Docker Desktop or install the plugin: https://docs.docker.com/compose/install/"

# Node.js?
command -v node >/dev/null 2>&1 \
  || error "Node.js not found. Install from https://nodejs.org (v18+) then re-run this script."

# npm?
command -v npm >/dev/null 2>&1 \
  || error "npm not found. It ships with Node.js — reinstall Node from https://nodejs.org"

# Node version check
NODE_VER=$(node -v | sed 's/v//' | cut -d. -f1)
[[ "$NODE_VER" -ge 18 ]] \
  || error "Node.js 18+ required. Found: $(node -v). Upgrade at https://nodejs.org"

success "Node.js $(node -v) | npm $(npm -v) | Docker $(docker -v | cut -d' ' -f3 | tr -d ',')"

# ── 2. PORT CONFLICT CHECK ────────────────────────────────────────────────────
step "Checking for port conflicts"

declare -A PORT_LABELS=( [80]="Frontend" [8000]="Backend API" [5432]="PostgreSQL" [6379]="Redis" [3001]="WhatsApp service" )
CONFLICTS=()

for port in 80 8000 5432 6379 3001; do
  if lsof -iTCP:"$port" -sTCP:LISTEN -P -n >/dev/null 2>&1; then
    PROCESS=$(lsof -iTCP:"$port" -sTCP:LISTEN -P -n | awk 'NR==2{print $1}' 2>/dev/null || echo "unknown")
    CONFLICTS+=("  Port $port (${PORT_LABELS[$port]}) — in use by: $PROCESS")
  fi
done

if [[ ${#CONFLICTS[@]} -gt 0 ]]; then
  echo ""
  echo -e "${RED}╔══════════════════════════════════════════════════════════════════╗${NC}"
  echo -e "${RED}║  🔌  Port conflicts detected — Docker will fail to start         ║${NC}"
  echo -e "${RED}╚══════════════════════════════════════════════════════════════════╝${NC}"
  for c in "${CONFLICTS[@]}"; do
    echo -e "${RED}$c${NC}"
  done
  echo ""
  echo -e "${YELLOW}  Stop the conflicting process(es) and re-run ./setup.sh${NC}"
  echo -e "${YELLOW}  Or edit docker-compose.yml to change the host ports.${NC}"
  echo ""
  exit 1
fi

success "All required ports are free (80, 8000, 5432, 6379, 3001)"

# ── 3. ENVIRONMENT SETUP ──────────────────────────────────────────────────────
step "Configuring environment"

[[ -f .env.example ]] \
  || error ".env.example is missing. Cannot configure environment. Please restore it from the repository."

FRESH_ENV=false
if [[ ! -f .env ]]; then
  FRESH_ENV=true
  cp .env.example .env
  echo ""
  echo -e "${YELLOW}  Configure AI Provider Keys — at least ONE is required${NC}"
  echo ""

  read -rp "  OpenAI API Key    (sk-...        or press Enter to skip): " OPENAI_KEY
  read -rp "  Anthropic API Key (sk-ant-...    or press Enter to skip): " ANTHROPIC_KEY

  if [[ -z "${OPENAI_KEY:-}" && -z "${ANTHROPIC_KEY:-}" ]]; then
    warn "No AI provider keys entered. Add OPENAI_API_KEY or ANTHROPIC_API_KEY to .env before creating agents."
  fi

  [[ -n "${OPENAI_KEY:-}"    ]] && sed -i.bak "s|^OPENAI_API_KEY=.*|OPENAI_API_KEY=${OPENAI_KEY}|"       .env
  [[ -n "${ANTHROPIC_KEY:-}" ]] && sed -i.bak "s|^ANTHROPIC_API_KEY=.*|ANTHROPIC_API_KEY=${ANTHROPIC_KEY}|" .env

  # Generate cryptographically secure random values
  info "Generating secure random secrets..."

  # Fernet key: prefer Python's cryptography library; fall back to a Node-generated base64 key
  if python3 -c "from cryptography.fernet import Fernet" >/dev/null 2>&1; then
    ENCRYPTION_KEY=$(python3 -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())")
  else
    warn "Python3 cryptography module not available — generating a compatible key via Node.js"
    ENCRYPTION_KEY=$(node -e "const c=require('crypto'); console.log(c.randomBytes(32).toString('base64url')+'=')")
  fi

  SECRET_KEY=$(node    -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
  WA_SECRET=$(node     -e "console.log(require('crypto').randomBytes(20).toString('hex'))")
  TG_SECRET=$(node     -e "console.log(require('crypto').randomBytes(20).toString('hex'))")
  DB_PASS=$(node       -e "console.log(require('crypto').randomBytes(14).toString('hex'))")

  # Replace values (using | as delimiter to avoid / conflicts in URLs/passwords)
  sed -i.bak "s|^ENCRYPTION_KEY=.*|ENCRYPTION_KEY=${ENCRYPTION_KEY}|"             .env
  sed -i.bak "s|^SECRET_KEY=.*|SECRET_KEY=${SECRET_KEY}|"                         .env
  sed -i.bak "s|^WHATSAPP_SERVICE_SECRET=.*|WHATSAPP_SERVICE_SECRET=${WA_SECRET}|" .env
  sed -i.bak "s|^TELEGRAM_WEBHOOK_SECRET=.*|TELEGRAM_WEBHOOK_SECRET=${TG_SECRET}|" .env
  sed -i.bak "s|^DB_PASSWORD=.*|DB_PASSWORD=${DB_PASS}|"                           .env

  # DATABASE_URL must reference the same password — replace the whole line
  sed -i.bak "s|^DATABASE_URL=.*|DATABASE_URL=postgresql+asyncpg://juno:${DB_PASS}@postgres:5432/juno_db|" .env

  rm -f .env.bak
  success ".env created with generated secrets"
  info  "Telegram: polling mode in dev — no ngrok or public URL needed"
  info  "WhatsApp: scan QR code in the UI after startup"
else
  info ".env already exists — skipping configuration"
fi

# ── STALE VOLUME CHECK ────────────────────────────────────────────────────────
# If .env was just created with fresh passwords but a postgres volume already
# exists (e.g. cloned into a folder with the same name as a previous project),
# the passwords will mismatch and the backend will fail to start.
COMPOSE_PROJECT=$(basename "$SCRIPT_DIR" | tr '[:upper:]' '[:lower:]' | tr -cd '[:alnum:]_-')
PG_VOLUME="${COMPOSE_PROJECT}_postgres_data"

if [[ "$FRESH_ENV" == "true" ]] && docker volume inspect "$PG_VOLUME" >/dev/null 2>&1; then
  echo ""
  echo -e "${YELLOW}╔══════════════════════════════════════════════════════════════════╗${NC}"
  echo -e "${YELLOW}║  ⚠️  Stale database volume detected                               ║${NC}"
  echo -e "${YELLOW}║                                                                   ║${NC}"
  echo -e "${YELLOW}║  A fresh .env was just generated with new passwords, but a        ║${NC}"
  echo -e "${YELLOW}║  Postgres volume ($PG_VOLUME) already exists               ║${NC}"
  echo -e "${YELLOW}║  with different credentials.                                      ║${NC}"
  echo -e "${YELLOW}║                                                                   ║${NC}"
  echo -e "${YELLOW}║  Auto-wiping stale volume so passwords match...                   ║${NC}"
  echo -e "${YELLOW}╚══════════════════════════════════════════════════════════════════╝${NC}"
  echo ""
  docker compose down -v >/dev/null 2>&1 || true
  success "Stale volume removed — will initialise fresh with new credentials"
fi

# ── 4. NPM LOCK FILES (required by 'npm ci' inside Docker) ───────────────────
step "Preparing npm lock files (required for Docker builds)"

# whatsapp-service — Baileys Node.js microservice
if [[ ! -f whatsapp-service/package-lock.json ]]; then
  info "Generating whatsapp-service/package-lock.json ..."
  (cd whatsapp-service && npm install --silent) \
    && success "whatsapp-service/package-lock.json generated" \
    || error "Failed to run npm install in whatsapp-service/ — check that Node.js 18+ is installed."
else
  success "whatsapp-service/package-lock.json already exists"
fi

# frontend — Angular app
if [[ ! -f frontend/package-lock.json ]]; then
  info "Generating frontend/package-lock.json (this installs Angular packages ~1 min) ..."
  (cd frontend && npm install --silent --legacy-peer-deps) \
    && success "frontend/package-lock.json generated" \
    || error "Failed to run npm install in frontend/ — check that Node.js 18+ is installed."
else
  success "frontend/package-lock.json already exists"
fi

# ── 5. DOCKER BUILD & START ────────────────────────────────────────────────────
step "Building and starting Docker Compose stack"
info  "First build may take 3-5 minutes while images download..."
echo ""

if ! docker compose up --build -d; then
  echo ""
  # Check specifically for the DB password mismatch — most common cause
  if docker compose logs backend 2>/dev/null | grep -q "InvalidPasswordError\|password authentication failed"; then
    echo -e "${RED}╔══════════════════════════════════════════════════════════════════╗${NC}"
    echo -e "${RED}║  🔑  Database password mismatch                                   ║${NC}"
    echo -e "${RED}║                                                                   ║${NC}"
    echo -e "${RED}║  Your .env has a different DB password than the existing          ║${NC}"
    echo -e "${RED}║  Postgres volume. This happens when .env is regenerated           ║${NC}"
    echo -e "${RED}║  after the database was already initialised.                      ║${NC}"
    echo -e "${RED}║                                                                   ║${NC}"
    echo -e "${RED}║  Fix (wipes all data and starts fresh):                           ║${NC}"
    echo -e "${RED}║    docker compose down -v && ./setup.sh                           ║${NC}"
    echo -e "${RED}║                                                                   ║${NC}"
    echo -e "${RED}║  To keep your data instead, restore the old DB_PASSWORD           ║${NC}"
    echo -e "${RED}║  in .env to match the existing volume.                            ║${NC}"
    echo -e "${RED}╚══════════════════════════════════════════════════════════════════╝${NC}"
  else
    echo -e "${RED}╔══════════════════════════════════════════════════════════════════╗${NC}"
    echo -e "${RED}║  💥  Docker Compose failed to start                               ║${NC}"
    echo -e "${RED}║                                                                   ║${NC}"
    echo -e "${RED}║  Common causes:                                                   ║${NC}"
    echo -e "${RED}║    • Docker Desktop ran out of memory — increase it in Settings   ║${NC}"
    echo -e "${RED}║    • A port is now in use (re-run ./setup.sh to recheck)          ║${NC}"
    echo -e "${RED}║    • Build error — see output above for the failing service       ║${NC}"
    echo -e "${RED}║                                                                   ║${NC}"
    echo -e "${RED}║  Full logs:  docker compose logs                                  ║${NC}"
    echo -e "${RED}╚══════════════════════════════════════════════════════════════════╝${NC}"
  fi
  echo ""
  exit 1
fi

# ── 6. WAIT FOR HEALTH ────────────────────────────────────────────────────────
echo ""
step "Waiting for backend to be healthy"
TIMEOUT=180
ELAPSED=0

printf "  "
until curl -sf http://localhost:8000/health > /dev/null 2>&1; do
  sleep 3
  ELAPSED=$((ELAPSED + 3))
  if [[ $ELAPSED -ge $TIMEOUT ]]; then
    echo ""
    if docker compose logs backend 2>/dev/null | grep -q "InvalidPasswordError\|password authentication failed"; then
      echo -e "${RED}╔══════════════════════════════════════════════════════════════════╗${NC}"
      echo -e "${RED}║  🔑  Database password mismatch                                   ║${NC}"
      echo -e "${RED}║                                                                   ║${NC}"
      echo -e "${RED}║  Your .env has a different DB password than the existing          ║${NC}"
      echo -e "${RED}║  Postgres volume. Fix by wiping the old volume:                   ║${NC}"
      echo -e "${RED}║                                                                   ║${NC}"
      echo -e "${RED}║    docker compose down -v && ./setup.sh                           ║${NC}"
      echo -e "${RED}║                                                                   ║${NC}"
      echo -e "${RED}║  Warning: this deletes all stored data.                           ║${NC}"
      echo -e "${RED}╚══════════════════════════════════════════════════════════════════╝${NC}"
    else
      echo -e "${RED}╔══════════════════════════════════════════════════════════════════╗${NC}"
      echo -e "${RED}║  ⏱  Backend did not become healthy within ${TIMEOUT}s               ║${NC}"
      echo -e "${RED}║                                                                   ║${NC}"
      echo -e "${RED}║  Diagnose:                                                        ║${NC}"
      echo -e "${RED}║    docker compose logs backend                                    ║${NC}"
      echo -e "${RED}║    docker compose ps                                               ║${NC}"
      echo -e "${RED}║                                                                   ║${NC}"
      echo -e "${RED}║  Once fixed, re-run ./setup.sh — it will skip completed steps.   ║${NC}"
      echo -e "${RED}╚══════════════════════════════════════════════════════════════════╝${NC}"
    fi
    echo ""
    exit 1
  fi
  printf "."
done
echo ""
success "Backend healthy at http://localhost:8000/health"

# ── 7. DONE ───────────────────────────────────────────────────────────────────
echo ""
echo -e "${GREEN}╔════════════════════════════════════════════════════════════════════╗${NC}"
echo -e "${GREEN}║  🚀  JUNO is running!                                               ║${NC}"
echo -e "${GREEN}║                                                                      ║${NC}"
echo -e "${GREEN}║  Web UI    →  http://localhost:80                                   ║${NC}"
echo -e "${GREEN}║  API       →  http://localhost:8000                                 ║${NC}"
echo -e "${GREEN}║  Swagger   →  http://localhost:8000/docs                            ║${NC}"
echo -e "${GREEN}║                                                                      ║${NC}"
echo -e "${GREEN}║  Mock Channel  →  Send test messages directly in the UI             ║${NC}"
echo -e "${GREEN}║                   (no phone / no bot token needed)                  ║${NC}"
echo -e "${GREEN}║  Telegram      →  Add bot token in Agent → Channel tab              ║${NC}"
echo -e "${GREEN}║                   Polling mode — no ngrok needed                    ║${NC}"
echo -e "${GREEN}║  WhatsApp      →  Scan QR code in Agent → Channel tab               ║${NC}"
echo -e "${GREEN}║                                                                      ║${NC}"
echo -e "${GREEN}║  Logs   →  docker compose logs -f                                   ║${NC}"
echo -e "${GREEN}║  Stop   →  docker compose down                                      ║${NC}"
echo -e "${GREEN}║  Reset  →  docker compose down -v  (wipes data)                     ║${NC}"
echo -e "${GREEN}╚════════════════════════════════════════════════════════════════════╝${NC}"
echo ""
