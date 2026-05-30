<!--
  ╔══════════════════════════════════════════════════════════════════════════╗
  ║                        PROPRIETARY & CONFIDENTIAL                        ║
  ║  © 2025 Nikhil Jha. All rights reserved.                                ║
  ╚══════════════════════════════════════════════════════════════════════════╝
-->

# Project Folder Structure
## JUNO — AI Agent Orchestration Platform
**Version:** 2.0.0 | **Stack:** Python 3.12 + FastAPI + CrewAI + Angular 18.2

---

```
juno/                                          # Project root
│
├── 📄 README.md
├── 📄 IMPLEMENTATION_PLAN.md
├── 📄 docker-compose.yml                      # All services incl. whatsapp-service
├── 📄 docker-compose.dev.yml
├── 📄 .env.example
├── 📄 .gitignore
├── 📄 setup.sh
│
├── 📁 docs/
│   ├── PRD.md
│   ├── TRD.md
│   ├── ARCHITECTURE.md
│   ├── API_CONTRACT.md
│   ├── FOLDER_STRUCTURE.md
│   ├── DEPLOYMENT.md
│   ├── MILESTONES.md
│   ├── ADDING_CHANNELS.md
│   └── ADDING_TEMPLATES.md
│
├── 📁 backend/                                # Python FastAPI + CrewAI
│   ├── 📄 pyproject.toml                      # PEP 621 deps + metadata; managed with `uv`. Ruff + mypy config inline
│   ├── 📄 alembic.ini                         # Alembic migration config
│   ├── 📄 Dockerfile
│   ├── 📄 Dockerfile.dev
│   │
│   ├── 📁 alembic/                            # Database migrations
│   │   ├── env.py
│   │   ├── script.py.mako
│   │   └── versions/
│   │       └── 001_initial_schema.py          # all tables (agents, workflows, executions, channels, sessions)
│   │
│   └── 📁 src/
│       ├── 📄 main.py                         # FastAPI app + lifespan + Socket.IO mount
│       ├── 📄 config.py                       # Pydantic Settings (all env vars)
│       ├── 📄 database.py                     # SQLAlchemy async engine + session factory
│       │
│       ├── 📁 agents/                         # Agent management
│       │   ├── router.py                      # FastAPI APIRouter — /api/v1/agents
│       │   ├── service.py                     # Business logic
│       │   ├── repository.py                  # DB queries (SQLAlchemy)
│       │   ├── models.py                      # SQLAlchemy ORM models
│       │   └── schemas.py                     # Pydantic request/response schemas
│       │       # CreateAgentRequest, AgentResponse, AgentConfig
│       │       # ModelId enum, MemoryConfig, InteractionRules, Guardrails, Skill
│       │
│       ├── 📁 models_catalog/                 # AI model provider catalog
│       │   ├── router.py                      # GET /api/v1/models
│       │   └── catalog.py                     # MODEL_CATALOG dict, availability check
│       │
│       ├── 📁 workflows/                      # Workflow management
│       │   ├── router.py                      # /api/v1/workflows
│       │   ├── service.py                     # CRUD + execute (queries live in service)
│       │   ├── models.py
│       │   ├── schemas.py
│       │   ├── template_service.py            # Loads pre-built templates
│       │   └── 📁 templates/
│       │       ├── research_report.py         # Template 1
│       │       ├── support_bot.py             # Template 2
│       │       └── quality_review_loop.py     # Template 3 (feedback loop demo)
│       │
│       ├── 📁 runtime/                        # CrewAI Execution Engine
│       │   ├── orchestrator.py                # Main entry: execute_workflow / run_standalone
│       │   ├── crew_builder.py                # Builds CrewAI Crew for sequential workflows
│       │   ├── flow_builder.py                # Builds CrewAI Flow for conditional/loop workflows; accumulates per-node usage
│       │   ├── agent_factory.py               # build_crewai_agent(config) → crewai.Agent
│       │   ├── cost_tracker.py                # LangChain callback: token/cost tracking
│       │   ├── memory_service.py              # Snapshot CrewAI memory
│       │   └── models.py                      # Execution, ExecutionLog, ExecutionMessage SQLAlchemy
│       │
│       ├── 📁 tools/                          # CrewAI Tool Implementations
│       │   ├── router.py                      # GET /api/v1/tools — tool catalog
│       │   ├── registry.py                    # TOOL_REGISTRY dict + get_tools(ids)
│       │   ├── web_search.py                  # @tool — DuckDuckGo free / SerpAPI
│       │   ├── calculator.py                  # @tool — safe math evaluation
│       │   ├── http_request.py                # @tool — httpx with URL allowlist
│       │   ├── code_executor.py               # @tool — subprocess sandbox, timeout 5s
│       │   └── file_reader.py                 # @tool — /tmp/juno-uploads/ only
│       │
│       ├── 📁 channels/                       # Channel integrations
│       │   ├── router.py                      # /api/v1/channels + /mock/send + /telegram/webhook + /whatsapp/*-event
│       │   ├── routing_service.py             # Routes incoming → agent → response
│       │   ├── manager.py                     # Wires live channels (Telegram polling) + restarts them on startup
│       │   ├── models.py                      # AgentChannel, TelegramSession, WhatsAppSession
│       │   ├── schemas.py
│       │   └── 📁 adapters/
│       │       ├── base.py                    # BaseChannelAdapter ABC + IncomingMessage
│       │       ├── mock_adapter.py            # Zero-dependency local channel
│       │       ├── telegram_adapter.py        # python-telegram-bot (polling/webhook)
│       │       └── whatsapp_bridge.py         # HTTP bridge to Node.js microservice
│       │
│       ├── 📁 monitoring/                     # Monitoring & Metrics
│       │   └── router.py                      # /api/v1/monitoring
│       │
│       ├── 📁 scheduler/                      # Celery Tasks + Beat
│       │   ├── celery_app.py                  # Celery app + Beat schedule ("dispatch-due-schedules" every minute)
│       │   └── tasks.py                       # dispatch_due_schedules (croniter match) + run_scheduled_agent
│       │
│       ├── 📁 websocket/                      # Socket.IO
│       │   ├── server.py                      # python-socketio AsyncServer instance + room handlers
│       │   └── events.py                      # Event emitter helpers: emit_log, emit_message, etc.
│       │
│       └── 📁 common/                         # Shared utilities
│           ├── encryption.py                  # Fernet AES-256 encrypt/decrypt
│           ├── cost_calculator.py             # calculate_cost(model, prompt, completion) → float
│           ├── pagination.py                  # PaginatedResponse generic, query params
│           └── exceptions.py                  # Custom exception classes + HTTP handlers
│
├── 📁 whatsapp-service/                       # Node.js WhatsApp Microservice
│   ├── 📄 package.json
│   ├── 📄 Dockerfile
│   ├── 📄 index.js                            # Express + Baileys
│   │   # Exposes (all require X-Service-Secret):
│   │   #   POST /connect    { channel_id, agent_id } → start Baileys session
│   │   #   POST /send       { jid, text, channel_id } → send WhatsApp message
│   │   #   POST /disconnect { channel_id }            → logout + clear session
│   │   #   GET  /status/:channelId                    → session status
│   │   # Direct 1:1 chats only; requires trigger word (default "@junobot")
│   │   # Incoming → POST backend:8000/api/v1/channels/whatsapp/incoming
│   │   # QR → POST backend:8000/api/v1/channels/whatsapp/qr-event
│   └── 📁 sessions/                           # Baileys auth state per channel (Docker volume)
│
└── 📁 frontend/                              # Angular 18.2 SPA
    ├── 📄 package.json
    ├── 📄 angular.json
    ├── 📄 tsconfig.json
    ├── 📄 tailwind.config.js
    ├── 📄 Dockerfile
    ├── 📄 Dockerfile.dev
    ├── 📄 nginx.conf
    └── 📁 src/
        ├── 📄 main.ts
        ├── 📄 index.html
        ├── 📄 styles.scss
        ├── 📁 environments/
        │   ├── environment.ts
        │   └── environment.prod.ts
        └── 📁 app/
            ├── 📄 app.component.ts            # root shell (component + .html + .scss)
            ├── 📄 app.config.ts               # standalone app providers
            ├── 📄 app.routes.ts
            ├── 📁 core/
            │   └── services/
            │       ├── api.service.ts         # HTTP client (base URL: :8000)
            │       ├── websocket.service.ts   # Socket.IO client
            │       └── notification.service.ts
            └── 📁 features/
                ├── 📁 dashboard/
                │   └── dashboard.component.ts
                ├── 📁 agents/
                │   ├── agent-list/agent-list.component.ts
                │   ├── agent-detail/agent-detail.component.ts
                │   ├── agent-form/agent-form.component.ts   # single component (Material tabs inline — no per-tab files)
                │   └── services/agents-api.service.ts
                ├── 📁 workflows/
                │   ├── workflow-list/workflow-list.component.ts
                │   └── workflow-builder/
                │       ├── workflow-builder.component.ts
                │       └── canvas/
                │           ├── workflow-canvas.component.ts
                │           └── workflow-canvas.service.ts   # node/edge state + backward-edge detection
                ├── 📁 executions/
                │   └── execution-detail/execution-detail.component.ts
                └── 📁 monitoring/
                    └── monitoring-dashboard.component.ts
```

---

## pyproject.toml — Key Dependencies

PEP 621 `[project]` format, managed with `uv` (no Poetry / lock-file committed). Ruff and mypy config live inline in this same file.

```toml
[project]
requires-python = ">=3.12"
dependencies = [
    # Web framework
    "fastapi>=0.115,<1.0",
    "uvicorn[standard]>=0.34,<1.0",
    "python-multipart>=0.0.20",

    # Validation & settings
    "pydantic>=2.10,<3.0",
    "pydantic-settings>=2.7,<3.0",
    "python-dotenv>=1.0",

    # AI / Agents
    "crewai>=0.130,<1.0",
    "crewai-tools>=0.38,<1.0",
    "langchain-openai>=0.3,<1.0",
    "langchain-anthropic>=0.3,<1.0",

    # Database
    "sqlalchemy[asyncio]>=2.0,<3.0",
    "asyncpg>=0.30,<1.0",
    "alembic>=1.14,<2.0",

    # Redis / Tasks
    "redis[hiredis]>=5.2,<6.0",
    "celery[redis]>=5.4,<6.0",
    "croniter>=2.0,<4.0",         # cron matching for scheduled agents

    # Channels
    "python-telegram-bot[job-queue]>=21,<22",
    "httpx>=0.28,<1.0",          # WhatsApp bridge + http_request tool
    "cryptography>=44,<46",      # Fernet for bot token encryption

    # WebSocket / Real-time
    "python-socketio>=5.11,<6.0",

    # Security & Rate limiting
    "slowapi>=0.1.9,<1.0",

    # Utilities
    "structlog>=24,<26",
]

[project.optional-dependencies]
dev = [
    "pytest>=8.3", "pytest-asyncio>=0.24", "pytest-cov>=6.0",
    "httpx>=0.28", "ruff>=0.8", "mypy>=1.13", "factory-boy>=3.3",
    "testcontainers>=4.0", "anyio>=4.0", "asgi-lifespan>=2.0",
]
```

---

## Key File Responsibilities

| File | Purpose |
|------|---------|
| `src/main.py` | FastAPI app creation, Socket.IO ASGI mount, lifespan (dev table create + Telegram channel reconnect). Scheduling runs in the separate `celery-beat` service, not in the app lifespan |
| `src/runtime/orchestrator.py` | Entry point for all executions; dispatches to crew_builder (sequential) or flow_builder (conditional/loop) |
| `src/runtime/crew_builder.py` | Builds `crewai.Crew` for sequential workflows |
| `src/runtime/flow_builder.py` | Dynamically builds `CrewAI Flow` class for conditional + feedback loop workflows; accumulates per-node token usage |
| `src/runtime/agent_factory.py` | `build_crewai_agent(config)` → sets role, goal (personality), backstory (system_prompt), tools, llm |
| `src/runtime/cost_tracker.py` | LangChain callback — emits `execution:metrics` via Socket.IO after each LLM call |
| `src/channels/manager.py` | Registers routing callbacks + starts Telegram polling; re-establishes active channels on startup |
| `src/channels/adapters/mock_adapter.py` | Zero-dependency local channel; routes directly through to agent |
| `src/channels/adapters/telegram_adapter.py` | polling dev / webhook prod via `python-telegram-bot` |
| `src/channels/adapters/whatsapp_bridge.py` | HTTP client to Node.js `whatsapp-service` microservice |
| `src/websocket/server.py` | Single `python-socketio.AsyncServer` instance shared across the app |
| `src/scheduler/celery_app.py` | Celery app + Beat schedule; `dispatch-due-schedules` task ticks every minute |
| `src/scheduler/tasks.py` | `dispatch_due_schedules` (matches each agent's cron via croniter, in its timezone) + `run_scheduled_agent` |
| `whatsapp-service/index.js` | Tiny Node.js Baileys wrapper; direct 1:1 chats only, trigger word required; sends/receives WhatsApp messages; bridges to Python via HTTP |

---

*© 2025 Nikhil Jha — Proprietary & Confidential. All rights reserved.*
