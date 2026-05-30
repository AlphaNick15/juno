<!--
  ╔══════════════════════════════════════════════════════════════════════════╗
  ║                        PROPRIETARY & CONFIDENTIAL                        ║
  ║  © 2025 Nikhil Jha. All rights reserved.                                ║
  ╚══════════════════════════════════════════════════════════════════════════╝
-->

# Execution Milestones & Implementation Plan
## JUNO — AI Agent Orchestration Platform
**Version:** 1.1.0 | **Date:** 2025-05-25

---

## Milestone Summary

| # | Milestone | Deliverables |
|---|-----------|-------------|
| M1 | Foundation & Infrastructure | Docker, DB schema (incl. WhatsApp tables), FastAPI + Angular scaffolds |
| M2 | Agent CRUD | Full agent management API + Angular form (OpenAI + Anthropic model picker) |
| M3 | Tools & Runtime Engine | CrewAI tool registry + Crew/Flow builders + dual-provider LLM routing |
| M4 | Workflow Builder | Angular CDK+SVG canvas + execution engine + WS monitoring |
| M5 | Channels — Telegram + WhatsApp | Telegram webhook + Baileys QR session, both end-to-end |
| M6 | Real-Time Monitoring | Log stream, message timeline, cost-by-provider panel |
| M7 | Templates, Tests & Polish | 3 templates, test suite, README, demo recording |

---

## M1: Foundation & Infrastructure

### Backend
- [x] Initialize Python project with `uv`, `pyproject.toml`, `ruff` + `mypy` config
- [x] FastAPI app in `src/main.py` — lifespan, CORS, exception handlers, Socket.IO mount
- [x] Pydantic Settings in `src/config.py` — all env vars validated at startup
- [x] SQLAlchemy async engine + session factory in `src/database.py`
- [x] Write all Alembic migrations:
  - `001_create_agents` — agents table with JSONB configs; `personality` column
  - `002_create_workflows` — workflows + workflow_templates
  - `003_create_executions` — executions, execution_logs, execution_messages
  - `004_create_channels` — agent_channels (type: mock|telegram|whatsapp)
  - `005_create_memory` — agent_memory_snapshots
  - `006_create_sessions` — telegram_sessions + whatsapp_sessions
  - `007_seed_templates` — 3 templates: Research, Support Bot, Quality Review Loop
- [x] Configure Redis client (`redis.asyncio`)
- [x] Configure Celery app in `src/scheduler/celery_app.py`
- [x] `encryption.py` — Fernet AES-256 for Telegram bot tokens
- [x] `cost_calculator.py` — OpenAI + Anthropic pricing tables
- [x] Global exception handlers, logging middleware
- [x] `GET /health` endpoint
- [x] `python-socketio` AsyncServer wired to FastAPI ASGI
- [x] FastAPI routers: agents, models_catalog, workflows, runtime, tools, channels, monitoring

### Frontend
- [x] Initialize Angular 18.2 standalone project
- [x] Install & configure Angular Material + TailwindCSS themes
- [x] `AppShellComponent` with side nav and top bar (routes: Dashboard, Agents, Workflows, Executions, Monitoring)
- [x] Lazy-loaded route config
- [x] `ApiService` (base HTTP client, error handling, type-safe methods)
- [x] `WebSocketService` (Socket.IO client, observable event streams by room)
- [x] `NotificationService` (Material snackbar toasts)
- [x] `ErrorInterceptor` → maps API errors to notifications
- [x] Shared components: `StatusBadgeComponent`, `CostDisplayComponent`, `LogEntryComponent`, `QrCodeDisplayComponent`

### Infrastructure
- [x] `docker-compose.yml` (postgres, redis, backend, celery-worker, celery-beat, whatsapp-service, frontend, `whatsapp_sessions` volume)
- [x] `docker-compose.dev.yml`
- [x] `backend/Dockerfile` (Python slim; Baileys runs in the separate Node.js whatsapp-service)
- [x] `backend/Dockerfile.dev`
- [x] `frontend/Dockerfile` + `nginx.conf`
- [x] `setup.sh` (prompts both OpenAI + Anthropic keys, generates secrets)
- [x] `.env.example`
- [x] `.gitignore`

**M1 Exit Criteria:**
- `docker compose up` → all services (postgres, redis, backend, celery-worker, celery-beat, whatsapp-service, frontend) start healthy
- `GET /health` returns 200
- Angular loads at http://localhost:80
- Swagger UI at http://localhost:8000/docs
- All 7 migrations run cleanly, including whatsapp_sessions table

---

## M2: Agent Management

### Backend
- [x] `Agent` SQLAlchemy model with all columns (JSONB for configs)
- [x] `ModelId` enum: all OpenAI + Anthropic model IDs
- [x] `MODEL_CATALOG` constant: display names + pricing per model
- [x] `CreateAgentRequest` Pydantic schema (model must be a valid `ModelId`)
- [x] `UpdateAgentRequest` (all fields optional)
- [x] `AgentResponse` schema — masks bot tokens, session paths
- [x] `AgentService`: create, list, get, update, delete
- [x] FastAPI agents router: full REST + auto Swagger
- [x] `POST /agents/:id/start`, `POST /agents/:id/stop`
- [x] `GET /agents/:id/memory`, `DELETE /agents/:id/memory`
- [x] Models router + service: `GET /models` → grouped by provider + availability status
- [x] Unit tests: `tests/unit/test_agent_service.py`
- [x] Integration tests: `tests/integration/test_agents_router.py` (httpx)

### Frontend
- [x] `AgentsApiService` + `ModelsApiService`
- [x] `AgentListComponent` — card grid with status badge, channel indicators (T/W icons)
- [x] `AgentFormComponent` — 8-tab wizard:
  - **Tab 1 (Basic):** name, role, system prompt textarea, **model dropdown grouped by provider** with cost/capability badges
  - **Tab 2 (Tools):** checkbox list with tool icons and descriptions
  - **Tab 3 (Memory):** toggle, type radio, token sliders
  - **Tab 4 (Channels):** sub-tabs: [Telegram] [WhatsApp]
    - **Telegram sub-tab:** bot token (masked input), status badge, Register/Test button
    - **WhatsApp sub-tab:** Connect button → QR modal → Connected status with phone number, Disconnect button
  - **Tab 5 (Guardrails):** cost cap (with currency), RPM, topic chips
  - **Tab 6 (Rules):** temperature, max_tokens, top_p, max_turns
  - **Tab 7 (Skills):** named capability blocks
  - **Tab 8 (Schedule):** cron input with human-readable preview
- [x] `TelegramChannelFormComponent` (isolated component in channel tab)
- [x] `WhatsAppChannelFormComponent` + `QrCodeDisplayComponent` (WS-driven QR display)
- [x] `ModelProviderPipe` — maps model ID to provider label
- [x] Full validation: model-provider mismatch caught (e.g., if key missing)

**M2 Exit Criteria:**
- Create agent with OpenAI model → saved to DB
- Create agent with Anthropic model → saved to DB
- Model dropdown shows both providers with cost badges
- All config dimensions (Basic, Tools, Memory, Channels, Guardrails, Rules, Skills, Schedule) editable
- Channel tab shows Telegram form + WhatsApp QR panel

---

## M3: Tools & Runtime Engine

### Backend — Tools
- [x] CrewAI tools via the `@tool` decorator (name, description, args, execute)
- [x] `web_search`: DuckDuckGo Instant Answer API (free)
- [x] `calculator`: safe expression evaluation with an allowlist
- [x] `http_request`: `httpx`, URL allowlist, timeout
- [x] `code_executor`: sandboxed execution with timeout, no FS/network
- [x] `file_reader`: restricted upload directory only, path-traversal check
- [x] Tool registry: `get_tools(ids[])` → CrewAI tool list
- [x] `GET /tools` endpoint
- [x] Unit tests for the tools (`tests/unit/test_tools.py`)

### Backend — Runtime Engine
- [x] **LLM routing**: maps `agent.config.model` → `ChatOpenAI` or `ChatAnthropic`
  - Routes `gpt-*` → `ChatOpenAI(...)` with `OPENAI_API_KEY`
  - Routes `claude-*` → `ChatAnthropic(...)` with `ANTHROPIC_API_KEY`
  - Raises a clear error if the provider key is not set
- [x] `MemoryService`: snapshots CrewAI memory to `agent_memory_snapshots` after each execution
- [x] `AgentFactory.build_crewai_agent(config)`:
  - Load agent config
  - Route model → LLM
  - Load tools from registry
  - Construct `crewai.Agent(role, goal, backstory, tools, memory, llm)`
  - Emit cost/metrics via `execution:metrics`; enforce guardrails (max cost per run, max turns)
  - Persist messages to `execution_messages`; publish to Redis pub/sub
- [x] `RuntimeOrchestrator`:
  - Create Execution record
  - Emit `execution:started`
  - Delegate to the Crew/Flow builders
  - Handle completion/failure
- [x] `CrewBuilder` (sequential `Crew`) + `FlowBuilder` (conditional + loop `CrewAI Flow`):
  - Parse nodes/edges
  - Build the Crew/Flow from the workflow definition
  - Stream and relay all events
- [x] `python-socketio` AsyncServer + emit helpers
- [x] Unit tests: LLM routing (OpenAI / Anthropic / missing key)
- [x] Unit tests: agent run (mock LLM, mock tools)

**M3 Exit Criteria:**
- A `gpt-4o` agent routes to `ChatOpenAI`
- A `claude-3-5-sonnet` agent routes to `ChatAnthropic`
- Start standalone agent → real LLM call → tool calls in logs
- Tokens + cost tracked and emitted via WebSocket
- Memory snapshot saved after each execution
- Unit tests passing for both providers

---

## M4: Visual Workflow Builder

### Backend
- [x] `Workflow` model with nodes/edges JSONB; `is_backward_edge` flag on the edge schema
- [x] `WorkflowService`: CRUD + validation (no orphan edges, entry point required; cycles are ALLOWED — do not reject them)
- [x] `TemplateService`: loads the 3 templates (Research & Report, Support Bot, Quality Review Loop)
- [x] `POST /workflows/:id/execute` → `RuntimeOrchestrator` with loop limit from workflow config
- [x] `GET /workflows/templates`
- [x] `POST /workflows/from-template`
- [x] `GET /workflows/:id/executions`
- [x] CrewAI Flow cycle support: conditional routing with a backward route; bounded loop iterations
- [x] `maxLoopIterations` enforced inside the Flow loop counter
- [x] Unit tests: `tests/unit/test_workflow_service.py`
- [x] E2E test: executes the Quality Review Loop template, verifies the loop runs ≤3 times

### Frontend — Canvas
- [x] `WorkflowCanvasService` (state store): `nodes$`, `edges$`, `selectedNode$`, `selectedEdge$`, `isDirty$`
  - `addNode(type, position)`, `removeNode(id)`, `updateNodeConfig(id, config)`
  - `addEdge(source, target, condition?)`, `removeEdge(id)`
  - **`isBackwardEdge(sourceId, targetId): boolean`** — DFS cycle detection; sets `edge.isBackwardEdge = true` automatically when a backward edge is added
  - `getEdgePath(edge): string` — cubic bezier for forward edges; SVG arc for backward edges
  - `serialize() → WorkflowDefinition`, `deserialize(def)`
- [x] `WorkflowCanvasComponent`:
  - `<svg>` with `d3-zoom` applied (pan + scroll-to-zoom)
  - Edges layer: forward edges = solid bezier curves; **backward/loop edges = dashed arc curves**
  - Nodes layer: `<foreignObject>` + `cdkDrag` per node
  - Edge drawing: mousedown on output port → track mouse → mouseup on input port → `addEdge()`
  - When `isBackwardEdge` is detected: toast notification "Feedback loop created — set max iterations in node config"
  - Delete key → remove selected node/edge
  - Selected state visual (blue ring on node, thicker edge)
  - Active execution overlay (green pulsing ring on current node via WS events)
  - **Loop iteration counter badge** on cycled nodes during execution (from WS `execution:log` metadata)
- [x] Node components (4):
  - `TriggerNodeComponent` — green pill, play icon
  - `AgentNodeComponent` — blue card; exposes `maxLoopIterations` field in inspector when node is on a cycle
  - `ConditionNodeComponent` — diamond/yellow, expression preview
  - `OutputNodeComponent` — purple, flag icon
- [x] `NodePaletteComponent` — left sidebar with draggable node types
- [x] `NodeInspectorPanelComponent` — right panel, dynamic form per node type
  - Agent node: agent dropdown + model badge + `maxLoopIterations` spinner (only shown when node is on a cycle)
  - Condition node: expression editor with syntax hints (examples: `state.score >= 7`, `state.category === 'done'`)
  - Edge inspector: condition expression + "Is backward edge" read-only badge
- [x] `WorkflowToolbarComponent` — Save | Run (with input modal) | Zoom In/Out | Fit View | Templates
- [x] `TemplateGalleryComponent` — card grid (3 templates) with agent-slot assignment wizard
- [x] `ExecutionDetailComponent`:
  - `LogStreamComponent` — auto-scroll WS log feed with level icons
  - `MessageTimelineComponent` — agent-to-agent conversation bubbles (+ channel icon)
  - `MetricsPanelComponent` — live tokens + cost, broken down by provider

**M4 Exit Criteria:**
- Drag 3 nodes → connect → add condition edge → save → reload → matches original
- Draw a backward edge from Condition → earlier Agent node → edge renders as dashed arc
- Execute Quality Review Loop template → loop runs ≤3 times → exits when score ≥ 7 or max reached
- Conditional routing (forward) routes correctly
- Cost panel shows correct per-provider breakdown

---

## M5: Channels — Telegram + WhatsApp

### Backend — Mock Channel (local development — implement first)
- [x] `MockChannelAdapter` (always-on, zero external deps)
  - `connect()` → no-op, always active
  - `send_message()` → returns text directly, no external call
  - `get_status()` → always connected
- [x] `POST /api/v1/channels/mock/send { agent_id, message }` endpoint
  - Validates agent has a mock channel configured
  - Routes through `routing_service` (same path as real channels)
  - Returns synchronous response: agent response, execution id, tokens, cost
- [x] Mock channel is **always available** for every agent (default channel — zero config)
- [x] Unit test: `tests/unit/test_mock_channel_adapter.py`
- [x] E2E test: `POST /channels/mock/send` → agent runs → response returned

### Backend — Telegram (production / optional local)
- [x] `TelegramAdapter` (`python-telegram-bot`) with **dual-mode support**:
  - `_start_polling(token)` → long-polling (dev — no public URL needed)
  - `stop()` → stops the polling Application
  - webhook registration → Telegram `setWebhook` (prod only)
  - `send_message(token, chat_id, text)` → Telegram `sendMessage`
  - Mode selection: `settings.is_development` → polling, else webhook (falls back to polling if no public URL)
- [x] Webhook endpoint exists for prod; polling fires events internally in dev
- [x] Polling channels are **re-established on application startup** (`channels/manager.py`)
- [x] `AgentChannel` model with encrypted `config` JSONB
- [x] `TelegramSession` model
- [x] Channels router:
  - `POST /channels/telegram/webhook` — validates secret, dispatches
  - `POST /channels` — creates Telegram or WhatsApp channel
  - `GET /channels`, `GET /channels/:id`, `DELETE /channels/:id`
  - `GET /channels/:id/status`
  - `POST /channels/:id/reconnect` — for WhatsApp
- [x] `routing_service.route_telegram_message(channel_id, update)`:
  - Match channel → load agent
  - Load/create TelegramSession
  - Run agent turn via the orchestrator
  - Reply via `TelegramAdapter.send_message`
- [x] Telegram conversation persisted to `telegram_sessions.context`
- [x] Telegram routing covered by tests

### Backend — WhatsApp (Node.js Baileys microservice + Python bridge)
- [x] Node.js `whatsapp-service/` using `@whiskeysockets/baileys` + `qrcode`
  - `useMultiFileAuthState(sessionDir)` → load persisted credentials
  - `makeWASocket({ auth, browser: ['JUNO', ...] })`
  - On `connection.update`:
    - `qr` → render QR data URL → emit `whatsapp:qr` to the Python backend
    - `open` → mark authenticated (phone) + emit `whatsapp:ready`
    - `close` → emit `whatsapp:disconnected` + auto-reconnect if not logged out
  - On `messages.upsert`: **direct 1:1 chats only** (groups/broadcast ignored), and only messages starting with the trigger word (`WHATSAPP_TRIGGER_WORD`, default `@junobot`); the trigger is stripped before routing
  - logout → ends session
  - Restarts authenticated sessions from disk on startup
- [x] `WhatsAppSession` model + Python `WhatsAppBridgeAdapter` (HTTP client to the service)
- [x] `routing_service.route_whatsapp_message(channel_id, jid, text)`:
  - Load/create `WhatsAppSession` for sender JID
  - Run agent turn via the orchestrator
  - Update `WhatsAppSession.context`
  - Reply via the WhatsApp service
  - Persist to `execution_messages` with channel `whatsapp`
- [x] Channel status transitions (pending_qr → authenticated → disconnected)
- [x] Channel routing covered by tests (both channel types)

### Frontend — Telegram Channel UI
- [x] `TelegramChannelFormComponent`:
  - Bot token input (masked after save)
  - Status badge (pending/active/error)
  - "Register Webhook" button → POST /channels + show result
  - "Test" button → sends test message
  - Webhook URL display (auto-computed, read-only)

### Frontend — WhatsApp Channel UI
- [x] `WhatsAppChannelFormComponent`:
  - Status display: pending_qr / authenticated / disconnected
  - "Connect WhatsApp" button → POST /channels { channelType: 'whatsapp' } → subscribe WS room
  - `QrCodeDisplayComponent`:
    - Subscribes to `whatsapp:qr` events → renders `<img [src]="qrDataUrl">`
    - Countdown timer (QR expires in ~20s — Baileys emits new one automatically)
    - Instruction text: "Open WhatsApp → Settings → Linked Devices → Link a Device"
  - On `whatsapp:ready` → hide QR, show: "✅ Connected — +1 (234) 567-8900"
  - "Disconnect" button → DELETE /channels/:id

**M5 Exit Criteria:**
- Telegram: configure bot token → send message → agent responds → visible in monitoring
- WhatsApp: click Connect → QR appears in UI → scan on phone → shows Connected → send message → agent responds
- Both conversations appear in `execution_messages` / monitoring UI
- WhatsApp session survives backend restart (volume persists)

---

## M6: Real-Time Monitoring

### Backend
- [ ] `EventsGateway` subscriptions: `subscribe:execution`, `subscribe:agent`, `subscribe:whatsapp`
- [x] Socket.IO emit helper for execution events
- [x] Monitoring dashboard stats: includes channel stats (both Telegram + WhatsApp)
- [x] Monitoring metrics: cost broken down by provider
- [x] `GET /monitoring/dashboard` — includes channels section
- [x] `GET /monitoring/metrics`
- [x] `GET /executions/:id/logs` with level filter + pagination
- [x] `GET /executions/:id/messages` — shows channel type (internal/telegram/whatsapp)

### Frontend
- [x] `LogStreamComponent`: WS `execution:log` → styled entries (icons per level), auto-scroll
- [x] `MessageTimelineComponent`: WS `execution:message` → conversation bubbles with channel icon badge
  - Internal messages: robot icon
  - Telegram messages: Telegram icon (blue plane)
  - WhatsApp messages: WhatsApp icon (green)
- [x] `MetricsPanelComponent`: 
  - Live token counter (prompt + completion)
  - Cost gauge with per-provider breakdown (OpenAI / Anthropic badges)
  - Updates on every `execution:metrics` WS event
- [x] `MonitoringDashboardComponent`: 
  - Stats cards: agents (by status), workflows, executions (today)
  - Channels card: Telegram (N active), WhatsApp (N authenticated)
  - Costs: today + month, breakdown by OpenAI vs Anthropic
- [x] `AgentStatusGridComponent`: live status per agent, channel indicators

**M6 Exit Criteria:**
- Execute workflow → logs appear live, channel icons correct in message timeline
- Cost tracker shows per-provider breakdown
- Monitoring dashboard shows Telegram + WhatsApp channel counts
- WebSocket reconnects on disconnect without page refresh

---

## M7: Templates, Tests, Docs & Polish

### Templates
- [x] **Template 1: Research & Report** — wire with seed agents, fully functional
- [x] **Template 2: Multi-Channel Support Bot** — wire with seed agents, conditional routing works
- [x] **Template 3: Quality Review Loop** — feedback loop (backward edge), bounded iterations
- [x] Template gallery UI: **3 template cards** (Research Pipeline, Support Bot, Quality Review Loop) with preview + agent-slot wizard

### Testing (44 test functions across unit / integration / e2e)

**Unit tests (`backend/tests/unit/`):**
- [x] `test_agent_service.py`
- [x] `test_workflow_service.py`
- [x] `test_tools.py` — tool behaviors
- [x] `test_mock_channel_adapter.py`
- [x] LLM routing covered (OpenAI routing, Anthropic routing, missing key error)

**Integration tests (`backend/tests/integration/`):**
- [x] `test_agents_router.py` — CRUD for both provider types

**E2E tests (`backend/tests/e2e/`):**
- [x] `test_mock_channel.py` — mock channel → agent runs → response returned
- [x] Quality Review Loop: verifies ≤3 iterations, exits on score ≥ 7

### Documentation
- [x] `README.md` — finalized: tech decisions for canvas + both models + both channels
- [x] OpenAPI/Swagger generated for all endpoints (FastAPI auto docs at `/docs`)
- [x] `docs/ADDING_CHANNELS.md`
- [x] `docs/ADDING_TEMPLATES.md`
- [x] Inline docstrings on public service methods

### Demo Preparation
> **Demo is 40% of the evaluation score — treat it with the same rigour as the code.**

**Pre-flight checklist (run before recording):**
- [ ] `docker compose up` cold start from scratch — confirm all services healthy
- [ ] Confirm OpenAI API key is valid and has balance
- [ ] Create seed agents: "Web Researcher" (GPT-4o), "Report Writer" (Claude 3.5), "Draft Writer", "Critic"
- [ ] Use **mock channel** to verify each agent responds — `POST /channels/mock/send` or UI "Send Test Message"
- [ ] Load and execute Research Pipeline template via mock channel — verify end-to-end completes
- [ ] Load and execute Quality Review Loop template — verify it loops and exits correctly
- [ ] (Optional) Connect Telegram bot token → send test message → verify reply arrives
- [ ] (Optional) Pair WhatsApp QR → send test message → verify reply arrives
- [ ] Confirm monitoring dashboard shows correct agent/execution/channel counts
- [ ] Screen recorder running and capturing both browser AND terminal

**Exact demo script (record in this order):**
1. Open `http://localhost:80`, walk through the dashboard — no external credentials needed
2. Show **Agent form**: create "Web Researcher" (GPT-4o, web_search, persistent memory) — highlight `personality` field and all 10+ config dimensions
3. Show **Mock Channel panel**: type "What are the latest AI agent frameworks?" → click Send → agent responds inline
4. Show **Workflow canvas**: load Research & Report template → swap in agents → execute → watch live log stream + cost tracker
5. Show **Quality Review Loop template**: load it → execute → demonstrate the loop running 2–3 times with iteration counter badges
6. (If Telegram configured) Show **Telegram**: send message from phone → agent responds within 2s
7. (If WhatsApp configured) Show **WhatsApp**: send message from phone → agent responds within 2s
8. Return to **Monitoring dashboard**: execution history, cost breakdown by provider, channel status
9. Briefly show **Swagger UI** at `/api/docs`

**Fallback plan:**
- Mock channel always works — if Telegram/WhatsApp fail live, demo still shows full agent pipeline
- If OpenAI rate-limited: switch agent model to GPT-4o-mini in real-time in the demo
- If a specific agent errors: open logs, show the error message, explain — demonstrates observability

- [ ] Record demo as `.gif` AND `.mp4` (gif for README embed, mp4 for email/upload)
- [ ] Add demo script as `docs/DEMO_SCRIPT.md` for reference during live session

### Final Polish
- [ ] Proprietary notices in ALL source files (header comments)
- [ ] `LICENSE` file with proprietary notice
- [ ] Error/loading/empty states in UI
- [ ] Loading skeletons on page loads
- [ ] All `TODO` comments resolved
- [ ] `docker compose up` cold-start end-to-end test pass

---

## Risk Register

| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| Telegram needs public HTTPS | ~~High~~ Resolved | — | **Polling mode** used in development — no public URL or ngrok required |
| Baileys unofficial API may break on WA updates | Medium | High | Pin exact Baileys version; test on current WA app version; note in README |
| CrewAI API changes | Medium | Medium | Pin version range in `pyproject.toml` |
| Anthropic rate limits during demo | Low | Medium | Add retry with exponential backoff; Claude Haiku as fast fallback |
| SVG canvas edge-drawing complexity | Medium | Medium | Start with click-to-select, then draw; defer drag-from-port to polish phase |
| Baileys requires phone to stay connected | Medium | Medium | Document clearly; WhatsApp requires linked device to remain linked |
| WhatsApp session volume not mounted | Low | High | docker-compose.yml has explicit volume mount; setup.sh validates |
| Code-executor sandbox escape | Low | Medium | Python subprocess sandbox with keyword allowlist/denylist (no os/sys/subprocess/socket/open/import), execution timeout |

---

*© 2025 Nikhil Jha — Proprietary & Confidential. All rights reserved.*
