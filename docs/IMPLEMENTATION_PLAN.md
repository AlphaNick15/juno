<!--
  ╔══════════════════════════════════════════════════════════════════════════╗
  ║                        PROPRIETARY & CONFIDENTIAL                        ║
  ║                                                                          ║
  ║  This document and the entire codebase are the exclusive intellectual    ║
  ║  property of the author. All rights reserved. Unauthorized use,          ║
  ║  copying, redistribution, modification, or use for training AI/ML        ║
  ║  models is strictly prohibited without prior written consent.            ║
  ║                                                                          ║
  ║  © 2025 Nikhil Jha. All rights reserved.                                ║
  ╚══════════════════════════════════════════════════════════════════════════╝
-->

# Master Implementation Plan
## JUNO — AI Agent Orchestration Platform
**Version:** 1.1.0 | **Date:** 2025-05-25

---

## Project Summary

**JUNO** is a production-grade AI Agent Orchestration Platform built to satisfy the Yuno AI Engineer Hiring Challenge. It enables users to:

1. Create and configure AI agents with 10+ dimensions (personality, tools, memory, guardrails, schedules, channels)
2. Choose from **two LLM providers per agent**: OpenAI (GPT-4o, GPT-4, GPT-3.5) or Anthropic (Claude 3.5 Sonnet, Haiku, Opus)
3. Compose agents into collaborative multi-agent workflows via a **visual Angular CDK + SVG canvas** with d3-zoom
4. Execute real workflows powered by **CrewAI** — sequential `Crew` for linear pipelines, `CrewAI Flow` for conditional routing and feedback loops
5. Interact via **Mock** (always-on local), **Telegram** (polling in dev / webhook in prod) and **WhatsApp** (Baileys QR session) — all fully supported
6. Monitor all executions in real-time: logs, inter-agent messages, per-provider token/cost tracking

---

## Definitive Technology Stack

| Layer | Technology | Justification |
|-------|-----------|---------------|
| **Backend** | **Python 3.12 + FastAPI + Uvicorn** | Python-native CrewAI ecosystem; async-first; Pydantic v2 validation; auto Swagger |
| Frontend | Angular 18.2 (standalone) + Angular Material + TailwindCSS | Specified requirement; reactive forms for complex configs |
| **Workflow Canvas** | **Angular CDK drag-drop + Custom SVG + d3-zoom** | Angular-team maintained; nodes = Angular components; full control; zero licensing |
| **AI Runtime** | **CrewAI** (Agents + Crews + Flows) | Role/goal/backstory maps directly to our config; Flows handle feedback loops natively; built-in memory |
| **AI Models** | **OpenAI** (`langchain-openai`) + **Anthropic** (`langchain-anthropic`) | Dual-provider via LangChain; no custom model factory needed — direct LLM constructor |
| Database | PostgreSQL 15 + SQLAlchemy 2.0 async + Alembic | ACID, JSONB, async ORM, reliable migrations |
| Messaging Bus | Redis 7 + Celery | Celery for scheduled agent jobs; Redis pub/sub for monitoring events |
| Real-Time | `python-socketio` (ASGI) | Same Socket.IO event contract; frontend unchanged |
| **Channel: Local** | **Mock Channel** (zero-deps direct injection) | No external service; single `POST /channels/mock/send`; works offline |
| **Channel: Telegram** | `python-telegram-bot` (polling dev / webhook prod) | Polling = no ngrok; native Python; production webhook when needed |
| **Channel: WhatsApp** | Node.js microservice (`whatsapp-service/`) + Baileys bridge | Baileys is JS-only; thin Node.js HTTP bridge; Python backend stays clean |
| Infra | Docker Compose (postgres, redis, backend, celery-worker, celery-beat, whatsapp-service, frontend) | `./setup.sh` single command; `whatsapp_sessions` volume |

---

## Implementation Phases

### Phase 1: Foundation (M1)
Bootstrap. No business logic.
- Docker Compose: postgres, redis, backend (Python/FastAPI), celery-worker, celery-beat, whatsapp-service (Node.js/Baileys), frontend
- All DB migrations (7 files) via Alembic
- FastAPI app scaffold: health check at `/health`, auto Swagger at `/docs`, Socket.IO ASGI mount
- Angular scaffold: shell, routing, `ApiService` pointing to `:8000`
- `setup.sh` prompts for OpenAI + Anthropic keys, generates secrets

### Phase 2: Agent CRUD (M2)
Full agent management without execution.
- SQLAlchemy `Agent` model + Pydantic schemas: `ModelId` enum, `AgentConfig`, `CreateAgentRequest`
- `GET /api/v1/models` — MODEL_CATALOG grouped by provider with availability flags
- FastAPI CRUD router: list, get, create, update, delete, start, stop, memory
- Angular: agent form with `personality` field + model picker (grouped OpenAI/Anthropic) + channel sub-tabs

### Phase 3: Runtime & Tools (M3)
The execution engine — core of the platform.
- 5 CrewAI tools using `@tool` decorator: web_search, calculator, http_request, code_executor, file_reader
- `AgentFactory.build_crewai_agent(config)` — maps config to `crewai.Agent(role, goal, backstory, tools, memory, llm)`
- `CrewBuilder.build(workflow)` — builds sequential `Crew` for linear workflows
- `FlowBuilder.build(workflow)` — dynamically constructs `CrewAI Flow` class for conditional + loop workflows
- `CostTrackingCallback` — LangChain callback → emits `execution:metrics` Socket.IO event
- `MemoryService` — snapshots CrewAI memory to `agent_memory_snapshots` after each execution
- `python-socketio` AsyncServer — wired to FastAPI via ASGI

### Phase 4: Workflow Builder (M4)
Visual canvas and end-to-end execution.
- Angular CDK + SVG canvas (unchanged design from v1.1 — frontend is language-agnostic)
- `WorkflowCanvasService.isBackwardEdge()` — DFS cycle detection
- Feedback loop: dashed arc SVG path for backward edges + loop iteration counter badge
- 3 templates: Research & Report, Support Bot, Quality Review Loop

### Phase 5: Channels (M5)
All three channel tiers — Mock first, then real.
- **Mock**: `MockChannelAdapter` + `POST /channels/mock/send` — zero deps, first demo path
- **Telegram**: `python-telegram-bot` — polling in dev (no ngrok), webhook in prod
- **WhatsApp**: `whatsapp-service/index.js` (Baileys) + `WhatsAppBridgeAdapter` (Python HTTP client)
- QR events: whatsapp-service emits to Python Socket.IO via HTTP call

### Phase 6: Monitoring (M6)
Observability.
- Log stream, message timeline (mock/telegram/whatsapp icons), cost-by-provider panel
- Monitoring dashboard: agent counts, channel status, execution history

### Phase 7: Templates, Tests, Docs & Demo (M7)
Polish and delivery.
- All 3 templates functional with seed agents
- ≥80% test coverage (`pytest + pytest-asyncio + httpx`)
- E2E: feedback loop test, mock channel test, Telegram test
- Demo recording: Mock channel demo (no external deps) → Telegram → WhatsApp

---

## Key Architectural Decisions

### 1. Python + CrewAI over Node.js + LangGraph.js

CrewAI is Python-native; bridging it from Node.js would add a subprocess or REST proxy layer. Python gives us: CrewAI Flows (feedback loops), built-in memory (no custom checkpointer), `python-telegram-bot` polling (no ngrok), and the mature Python AI ecosystem. FastAPI provides the same developer experience as NestJS with Pydantic v2 for validation.

### 2. Mock Channel as the Primary Local Demo Path

`POST /channels/mock/send { agent_id, message }` routes through the exact same code path as Telegram/WhatsApp — `ChannelRouter → RuntimeOrchestrator → CrewAI → response`. No external service, no phone, no ngrok. The evaluator can see the full multi-agent pipeline work locally without any credentials beyond the LLM API key.

### 3. Dual LLM Provider — No Custom Factory Needed

In Python, routing is trivial:
```python
llm = ChatOpenAI(model=config.model) if config.model.startswith("gpt-") else ChatAnthropic(model=config.model)
```
Both `langchain-openai` and `langchain-anthropic` implement the same `BaseChatModel` interface — no abstraction layer required.

### 4. CrewAI Memory — No Custom Checkpointer

CrewAI has `memory=True` on `Crew` which activates short-term, long-term, and entity memory out of the box. We snapshot the memory to `agent_memory_snapshots` after each execution for UI visibility and cross-session persistence. Zero custom infrastructure.

### 5. WhatsApp via Node.js Microservice

Baileys (`@whiskeysockets/baileys`) is JavaScript-only and has no mature Python equivalent. Rather than compromising, we run a tiny Node.js HTTP service (`whatsapp-service/`) alongside the Python backend in Docker Compose. The Python `WhatsAppBridgeAdapter` calls `POST :3001/send` and receives incoming messages via `POST :8000/api/v1/channels/whatsapp/incoming`. The Python backend stays clean; Baileys stays in its native runtime.

### 6. Angular CDK + SVG Canvas

Nodes are real Angular components. No commercial licensing. `WorkflowCanvasService` owns graph state as BehaviorSubjects (testable). DFS cycle detection enables feedback loop backward edges. Backend language is irrelevant — the canvas serializes to JSON and the API contract is stable.

---

## Proprietary Notice

> **This platform, its architecture, source code, and all associated documentation are the exclusive intellectual property of Nikhil Jha. All rights reserved.**
>
> No part of this work may be reproduced, copied, modified, distributed, sold, sublicensed, or used to train artificial intelligence or machine learning models without prior written permission.
>
> Any unauthorized use constitutes a violation of applicable intellectual property laws.

---

*© 2025 Nikhil Jha. All rights reserved.*
