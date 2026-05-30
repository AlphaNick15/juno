<!--
  ╔══════════════════════════════════════════════════════════════════════════╗
  ║                        PROPRIETARY & CONFIDENTIAL                        ║
  ║                                                                          ║
  ║  This repository and all its contents are the exclusive intellectual     ║
  ║  property of Nikhil Jha. All rights reserved.                           ║
  ║                                                                          ║
  ║  No portion of this code, architecture, or documentation may be          ║
  ║  reproduced, copied, redistributed, published, or used to train          ║
  ║  AI/ML models without prior written permission from the author.          ║
  ║                                                                          ║
  ║  © 2025 Nikhil Jha. Unauthorized use is strictly prohibited.            ║
  ╚══════════════════════════════════════════════════════════════════════════╝
-->

<div align="center">

# 🤖 JUNO
### AI Agent Orchestration Platform

*Create · Configure · Connect · Automate*

[![Python](https://img.shields.io/badge/Python-3.12-blue)](https://python.org)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115-009688)](https://fastapi.tiangolo.com)
[![CrewAI](https://img.shields.io/badge/CrewAI-latest-purple)](https://crewai.com)
[![Angular](https://img.shields.io/badge/Angular-18.2-dd0031)](https://angular.io)
[![OpenAI](https://img.shields.io/badge/OpenAI-GPT--4o-black)](https://openai.com)
[![Anthropic](https://img.shields.io/badge/Anthropic-Claude%203.5-orange)](https://anthropic.com)
[![Telegram](https://img.shields.io/badge/Telegram-Bot%20API-2CA5E0)](https://core.telegram.org/bots/api)
[![WhatsApp](https://img.shields.io/badge/WhatsApp-Baileys-25D366)](https://github.com/WhiskeySockets/Baileys)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-15-blue)](https://postgresql.org)
[![Redis](https://img.shields.io/badge/Redis-7-red)](https://redis.io)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ed)](https://docker.com)

</div>

---

## 📋 Table of Contents

1. [Overview](#overview)
2. [Architecture](#architecture)
3. [Technology Decisions](#technology-decisions)
4. [Quick Start](#quick-start)
5. [Configuration](#configuration)
6. [Features](#features)
7. [API Reference](#api-reference)
8. [Extending the Platform](#extending-the-platform)
9. [Running Tests](#running-tests)
10. [Demo](#demo)
11. [Project Structure](#project-structure)

---

## Overview

**JUNO** is a full-stack AI Agent Orchestration Platform where you can:

- **Create AI agents** with 10+ configurable dimensions: name, role, system prompt, model, tools, memory, schedules, guardrails, and external messaging channels
- **Choose from two LLM providers**: OpenAI (GPT-4o, GPT-4-turbo, GPT-3.5-turbo) or Anthropic (Claude 3.5 Sonnet, Claude 3 Haiku, Claude 3 Opus) — selectable per agent
- **Build multi-agent workflows** visually — drag, drop, connect agents on an interactive SVG canvas with conditional routing
- **Execute real workflows** powered by **CrewAI** — a real agent runtime (Crews + Flows) that actually calls LLMs and tools
- **Chat with agents via Telegram** — configure a bot token, send a message, receive an intelligent response
- **Chat with agents via WhatsApp** — scan a QR code in the UI, then message that number; agent responds within seconds
- **Monitor everything live** — real-time logs, inter-agent messages, per-provider token/cost tracking

---

## Architecture

```
┌───────────────────────────────────────────────────────────────────────────────────┐
│                              JUNO — Docker Compose Stack                           │
│                                                                                     │
│  ┌──────────────────────────┐          ┌──────────────────────────────────────┐   │
│  │   Angular SPA             │          │    Python FastAPI Backend             │   │
│  │   (nginx :80 / dev :4200)│◄─HTTP──►│    (Uvicorn :8000)                    │   │
│  │                           │◄─WS────►│                                      │   │
│  │  Angular CDK + SVG canvas│          │  CrewAI    SQLAlchemy  python-socketio│   │
│  │  d3-zoom (pan/zoom)       │          │  langchain-openai  langchain-anthropic│   │
│  │  WhatsApp QR viewer       │          │  python-telegram-bot  Celery         │   │
│  └──────────────────────────┘          └────────────────┬─────────────────────┘   │
│          ┌────────────────────────────┬──────────────────┤                         │
│          │                            │                   │                         │
│  ┌───────▼──────┐  ┌──────────────────▼──┐  ┌───────────▼─────────────────────┐  │
│  │ PostgreSQL 15 │  │     Redis 7          │  │      External Services          │  │
│  │              │  │                      │  │                                  │  │
│  │ agents       │  │ Pub/Sub (agent msgs) │  │  OpenAI API (gpt-4o, gpt-4…)   │  │
│  │ workflows    │  │ Celery (schedules)   │  │  Anthropic API (claude-3.5…)   │  │
│  │ executions   │  │ Cache               │  │  Telegram Bot API               │  │
│  │ tg sessions  │  │                      │  │  WhatsApp Web (Baileys WS)      │  │
│  │ wa sessions  │  │                      │  └─────────────────────────────────┘  │
│  │ memory       │  │                      │                                        │
│  └──────────────┘  └──────────────────────┘                                       │
│                                                                                     │
│  Volumes: postgres_data | redis_data | whatsapp_sessions (Baileys auth state)      │
└─────────────────────────────────────────────────────────────────────────────────────┘
```

---

## Technology Decisions

### Architecture Layers

The codebase enforces strict separation across three layers — as required by the code quality standards:

| Layer | Location | Responsibility |
|-------|----------|----------------|
| **UI Layer** | `frontend/` | Angular SPA — display, forms, canvas, real-time events via Socket.IO. Zero business logic. |
| **Agent Runtime Layer** | `backend/src/runtime/` | CrewAI orchestration, agent execution, tool calls, memory. No HTTP concerns, no DB queries. |
| **Data / Persistence Layer** | `backend/src/agents/`, `backend/src/workflows/`, `backend/alembic/` | SQLAlchemy models, Alembic migrations, repository classes. Zero runtime logic. |

Each layer communicates only through well-defined interfaces (Pydantic schemas between API and runtime; `BackgroundTask` between HTTP handler and runtime; `python-socketio` events between runtime and UI).

### Why Python + FastAPI?
- **CrewAI is Python-first** — the entire CrewAI ecosystem runs natively in Python. Bridging it from Node.js would add unnecessary complexity.
- The Python AI ecosystem (CrewAI, LangChain, LangSmith) is more mature than JS equivalents.
- FastAPI provides async-first, auto-documented APIs with Pydantic v2 validation — comparable developer experience to NestJS but native to the Python AI stack.
- `python-telegram-bot` natively supports polling mode — **no ngrok needed for local dev**.
- CrewAI's built-in memory eliminates the need for a custom PostgreSQL checkpointer.

### Why CrewAI?

| Framework | Why Not Chosen |
|-----------|----------------|
| **LangGraph (Python)** | Lower-level graph API; more boilerplate; better for custom graph topologies than role-based agent pipelines |
| **AutoGen** | Conversation-centric (agent chat loops); less natural for pipeline/workflow patterns |
| **Custom runtime** | CrewAI solves memory, tool integration, streaming, and multi-agent orchestration out of the box |

CrewAI's `Agent(role, goal, backstory)` maps directly to our config: `role → role`, `personality → goal`, `system_prompt → backstory`. CrewAI Flows handle conditional routing and feedback loops natively via `@router` and `@listen` decorators. No custom checkpointer required.

### Why Telegram Polling (not Webhooks) for Local Dev?
The requirement mandates a **single setup command** with fully local operation. Telegram webhook mode requires a public HTTPS URL — satisfying this locally requires ngrok as a separate install, breaking the single-command constraint. `python-telegram-bot` supports polling mode which long-polls Telegram's API every ~1s with **zero external dependencies** — no public URL, no ngrok, no firewall rules. Polling is used automatically when `ENVIRONMENT=development`. Webhook mode is available for production deployments.

### Why Both OpenAI and Anthropic?
- **No provider lock-in** — evaluators can test with whatever keys they have
- **Complementary strengths**: GPT-4o has the richest tool-use; Claude 3.5 Sonnet has superior instruction-following for agent tasks
- **Single unified abstraction** — `agent_factory` routes `gpt-*` → `ChatOpenAI` and `claude-*` → `ChatAnthropic`; agent logic is completely provider-agnostic

### Why Angular CDK + Custom SVG + d3-zoom?

Chosen over all third-party graph libraries:

| Library | Why Not Chosen |
|---------|----------------|
| `@swimlane/ngx-graph` | Display/visualization only; not designed for interactive node editing |
| `@maxgraph/core` | Complex Java-era API; large bundle; poor Angular 18 integration |
| `jsPlumb Community` | DOM-manipulation conflicts with Angular change detection; poor TypeScript |
| `GoJS` | Commercial license required ($1,500/dev) |

**Why Angular CDK + SVG:**
- `@angular/cdk/drag-drop` is maintained by the Angular team — guaranteed compatibility
- Nodes are real Angular components (full reactivity, Material components, animations)
- SVG edges are calculated bezier curves — full control over visual style
- `d3-zoom` is a tiny (~8KB) focused library for production-quality pan/zoom on any SVG
- Zero licensing concerns; entire canvas is inspectable, testable Angular code

### Why Telegram + WhatsApp?
Both channels supported — users choose either or both:

| Channel | Approach | Auth | Why |
|---------|---------|------|-----|
| **Telegram** | `python-telegram-bot` (polling in dev, webhook in prod) | Bot token from @BotFather | Free, instant setup, no approval |
| **WhatsApp** | `@whiskeysockets/baileys` (pure Node.js WS) | QR code scan | No Meta Business account; no Puppeteer; lean Docker image |

WhatsApp uses **Baileys** (not `whatsapp-web.js`) because Baileys is a pure Node.js WebSocket implementation of the WhatsApp Web protocol — no Chromium/Puppeteer needed. This keeps the Docker image small (~200MB) and startup fast.

---

## Quick Start

### Prerequisites
- [Node.js 20+](https://nodejs.org)
- [Docker Desktop](https://docker.com/products/docker-desktop)
- An [OpenAI API key](https://platform.openai.com/api-keys) **and/or** [Anthropic API key](https://console.anthropic.com/)
- *(Optional)* A Telegram bot token — from [@BotFather](https://t.me/botfather) in ~1 minute; polling mode used locally, no ngrok needed
- *(Optional)* A WhatsApp account on your phone — for the WhatsApp channel

> **The platform works fully locally with just an LLM API key.** Telegram and WhatsApp are production channels — the built-in **Mock Channel** handles all local testing without any external service.

### Setup

```bash
chmod +x setup.sh
./setup.sh
```

The script prompts for your API keys, generates secrets, builds all containers, and prints the URLs when ready. Telegram uses polling mode in dev — no ngrok or public URL needed.

### Access URLs

| Service | URL |
|---------|-----|
| 🖥️ Web UI | http://localhost:80 |
| 📡 API | http://localhost:8000 |
| 📚 Swagger | http://localhost:8000/docs |
| 📡 WhatsApp Service | http://localhost:3001 (internal) |

### Development Mode (hot reload)

```bash
docker compose -f docker-compose.dev.yml up
# Frontend: http://localhost:4200  Backend: http://localhost:8000
```

---

## Configuration

Key variables in `.env`:

```bash
# At least ONE of these is required:
OPENAI_API_KEY=sk-...                  # Enables GPT-4o, GPT-4-turbo, GPT-3.5-turbo
ANTHROPIC_API_KEY=sk-ant-...           # Enables Claude 3.5 Sonnet, Haiku, Opus

# For Telegram (optional):
TELEGRAM_WEBHOOK_BASE_URL=https://...  # Your ngrok URL

# WhatsApp (Baileys) — no external URL needed, session saved to volume:
WHATSAPP_SESSIONS_DIR=/app/whatsapp-sessions
WHATSAPP_TRIGGER_WORD=@junobot         # Inbound messages must start with this to reach the agent
```

> ⚠️ **Never commit `.env`** — it is in `.gitignore`.

---

## Features

### Agent Configuration (10+ dimensions)

| Dimension | Options |
|-----------|---------|
| Name & Role | Display name + short role description |
| System Prompt | Full LLM instruction text |
| **Model** | **OpenAI**: GPT-4o, GPT-4o-mini, GPT-4-turbo, GPT-3.5-turbo |
|           | **Anthropic**: Claude 3.5 Sonnet, Claude 3 Haiku, Claude 3 Opus |
| Tools | web_search, calculator, http_request, code_executor, file_reader |
| **Channels** | **Telegram** (bot token; polling in dev) + **WhatsApp** (QR scan) |
| Memory | Session or persistent (PostgreSQL checkpoints), max context tokens |
| Schedule | Cron expression for timed triggers |
| Skills | Named capability blocks appended to system prompt |
| Interaction Rules | temperature, max_tokens, max_turns, top_p, stream |
| Guardrails | Cost cap per run, rate limits, topic allowlist/blocklist |

### Visual Workflow Builder (Angular CDK + SVG + d3-zoom)

- **Drag-and-drop canvas**: drop nodes from palette, drag to reposition
- **Connect nodes**: drag from output port to input port to draw bezier edges
- **4 node types**: Trigger (green), Agent (blue), Condition (yellow diamond), Output (purple)
- **Conditional edges**: click any edge to add a JavaScript expression condition
- **Pan & zoom**: scroll to zoom, drag empty canvas to pan
- **Node inspector**: click any node to configure it in the right panel
- **Save/Load**: workflow definitions persisted as JSON
- **Templates**: load from 3 pre-built templates with agent-slot assignment
- **Live overlay**: active node pulses green during execution

### External Channels

**Mock Channel (default — zero config):**
- Every agent gets a Mock Channel automatically
- UI "Send Test Message" panel sends directly to the agent via `POST /channels/mock/send`
- Full agent pipeline runs; response returned inline and in monitoring
- No phone, no bot token, no internet beyond the LLM API call

**Telegram (optional):**
- Configure bot token (from [@BotFather](https://t.me/botfather)) in Agent → Channel tab
- In `development` mode: polling starts — **no ngrok, no public URL**
- In `production` mode: webhook registered if `TELEGRAM_WEBHOOK_BASE_URL` is set
- Polling is re-established automatically on backend startup for every active channel
- All conversations persisted and visible in Monitoring UI

**WhatsApp (optional):**
- Click "Connect WhatsApp" → QR code appears in the UI (use **Refresh QR** if it expires)
- Scan with WhatsApp mobile (Settings → Linked Devices)
- Session persists across backend restarts (Docker volume) and reconnects from saved credentials — no re-scan needed
- **Direct chats only:** group (`@g.us`), broadcast/status, and newsletter messages are ignored
- **Trigger word:** an inbound message must start with `@junobot` to reach the agent (configurable via `WHATSAPP_TRIGGER_WORD`). The trigger is stripped before the agent sees the text.
  - This also enables **self-testing**: message *yourself* with `@junobot <question>` — your message is processed, while the bot's own (un-prefixed) reply is ignored, so there's no reply loop.
- All conversations persisted and visible in Monitoring UI

### Scheduled Agents
- Configure a cron schedule per agent in the **Schedule** tab (enabled toggle, cron expression, timezone, prompt).
- A **Celery beat** service ticks every minute and dispatches `run_scheduled_agent` for every agent whose cron is due (evaluated with `croniter` in the agent's timezone) — so schedules actually fire, not just store.
- Each scheduled run is a normal execution, visible with logs and token/cost in the Monitoring UI.

### Pre-Built Templates

**1. Research & Report Pipeline**
```
Trigger → Web Researcher → Content Analyst → Report Writer → Output
```
Linear multi-agent chaining with web_search tool

**2. Multi-Channel Customer Support Bot**
```
Channel Trigger → Triage Agent → [Technical?] → Technical Specialist ──┐
                                              └→ General Assistant    ──→ Composer → Reply
```
Conditional routing + Telegram/WhatsApp trigger

**3. Quality Review Loop** ← *feedback loop demonstration*
```
Trigger → Draft Writer ──→ Critic → [Score ≥ 7 or max 3 loops?] ──→ Output
                ↑__________________________|  (loop back if score < 7)
```
Genuine backward edge / feedback cycle with loop guard (max iterations)

### Live Monitoring

- **Log stream**: real-time WebSocket feed per execution, auto-scrolling
- **Message timeline**: inter-agent messages with channel icon badges (internal / Telegram / WhatsApp)
- **Cost tracker**: live token counter + estimated cost, broken down by provider (OpenAI vs Anthropic)
- **System dashboard**: agent counts by status, channel status (Telegram active / WhatsApp authenticated)

---

## API Reference

Full Swagger UI auto-generated at **http://localhost:8000/docs**

| Endpoint | Description |
|----------|-------------|
| `GET /api/v1/models` | List all models grouped by provider (OpenAI / Anthropic) |
| `POST /api/v1/agents` | Create agent (any supported model) |
| `GET /api/v1/agents` | List agents |
| `POST /api/v1/workflows` | Create workflow |
| `POST /api/v1/workflows/:id/execute` | Execute workflow (returns executionId + WS room) |
| `GET /api/v1/workflows/templates` | Get 3 pre-built templates |
| `POST /api/v1/channels` | Register Telegram or WhatsApp channel |
| `GET /api/v1/channels/:id/status` | Check Telegram webhook / WhatsApp connection status |
| `GET /api/v1/executions/:id/messages` | Full message history with channel type |
| `GET /api/v1/monitoring/dashboard` | System-wide stats including channel counts |

Full schema: [`docs/API_CONTRACT.md`](docs/API_CONTRACT.md)

---

## Extending the Platform

### Add a New Tool
1. Create `backend/src/tools/my_tool.py` exposing a tool function (wrapped as a CrewAI tool)
2. Register it in the `TOOL_REGISTRY` dict in `backend/src/tools/registry.py`

### Add a New Messaging Channel
1. Create `backend/src/channels/adapters/my_channel_adapter.py` extending the base adapter in `adapters/base.py`
2. Wire it into `backend/src/channels/manager.py` / `router.py`
3. Add a sub-tab in the frontend Channels tab of the agent form

Full guide: [`docs/ADDING_CHANNELS.md`](docs/ADDING_CHANNELS.md)

### Add a New Workflow Template
1. Create `backend/src/workflows/templates/my_template.py`
2. Register it in `backend/src/workflows/template_service.py`

### Add a New AI Model Provider
1. Add new model IDs + pricing to `MODEL_PRICING` / `get_available_models()` in `backend/src/common/cost_calculator.py`
2. Add the provider branch (e.g. `ChatNewProvider(...)`) in `backend/src/runtime/agent_factory.py`
3. Add the provider API key to `.env.example`

---

## Running Tests

The backend has **44 tests** across unit, integration, and e2e suites (`backend/tests/`).

```bash
# Backend — full suite (uv + pytest)
cd backend && uv run pytest

# Backend — coverage report
cd backend && uv run pytest --cov=src

# Backend — a single suite
cd backend && uv run pytest tests/unit
cd backend && uv run pytest tests/integration
cd backend && uv run pytest tests/e2e

# Frontend — component tests
cd frontend && ng test
```

---

## Demo

> 📹 Demo recording: `docs/demo.gif` *(added after full implementation)*

**Demo Scenario:**
1. Create **"Web Researcher"** agent (GPT-4o, web_search tool, persistent memory)
2. Create **"Report Writer"** agent (Claude 3.5 Sonnet, no tools)
3. Build workflow on canvas: Researcher → Reporter
4. Execute → watch live: Researcher calls web_search, hands findings to Reporter
5. Reporter (Claude 3.5) formats a polished summary
6. Cost panel shows split: OpenAI cost + Anthropic cost
7. Switch to **Telegram**: send "Tell me about recent AI agent frameworks" → agent responds
8. Switch to **WhatsApp**: QR already scanned → send "What is LangGraph?" → agent responds
9. Open Monitoring → both conversations visible in message timeline

---

## Project Structure

```
juno/
├── backend/          # Python FastAPI + CrewAI runtime + Telegram + channels
├── whatsapp-service/ # Tiny Node.js Baileys microservice (WhatsApp bridge)
├── frontend/         # Angular 18.2 SPA (CDK canvas, Material, TailwindCSS)
├── docs/             # Full documentation suite
│   ├── PRD.md        # Product Requirements
│   ├── TRD.md        # Technical Requirements (canvas, dual models, dual channels)
│   ├── ARCHITECTURE.md
│   ├── API_CONTRACT.md
│   ├── DEPLOYMENT.md
│   ├── MILESTONES.md
│   └── FOLDER_STRUCTURE.md
├── docker-compose.yml          # Includes whatsapp_sessions volume
├── docker-compose.dev.yml
├── setup.sh                    # Prompts for both OpenAI + Anthropic keys
├── .env.example
└── README.md
```

---

## License & Proprietary Notice

> **PROPRIETARY AND CONFIDENTIAL**
>
> This repository, including all source code, architecture designs, documentation, and associated materials, is the exclusive intellectual property of **Nikhil Jha**. All rights reserved.
>
> **No permission is granted to:**
> - Copy, reproduce, or redistribute any part of this work
> - Modify, adapt, or create derivative works
> - Use this work for commercial purposes
> - Use this work to train, fine-tune, or evaluate artificial intelligence or machine learning models
> - Sublicense or transfer any rights
>
> Any unauthorized use constitutes a violation of applicable intellectual property and copyright laws.
>
> For licensing inquiries: nikhiljha.9922@gmail.com

---

<div align="center">

**© 2025 Nikhil Jha. All rights reserved.**

*Built for the Yuno AI Engineer Hiring Challenge*

</div>
