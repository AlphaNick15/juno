<!--
  ╔══════════════════════════════════════════════════════════════════════════╗
  ║                        PROPRIETARY & CONFIDENTIAL                        ║
  ║  © 2025 Nikhil Jha. All rights reserved.                                ║
  ╚══════════════════════════════════════════════════════════════════════════╝
-->

# Technical Requirements Document (TRD)
## JUNO — AI Agent Orchestration Platform
**Version:** 2.0.0 | **Date:** 2025-05-25 | **Author:** Nikhil Jha
**Stack:** Python 3.12 + FastAPI + CrewAI + Angular 18.2

---

## 1. Technology Stack Decisions & Justification

### 1.1 Backend: Python 3.12 + FastAPI

**Decision:** Python 3.12 with FastAPI (async), Uvicorn ASGI server, Pydantic v2

**Justification over Node.js/NestJS:**
- **CrewAI is Python-first** — the entire CrewAI ecosystem (Flows, memory backends, tool integrations) runs natively in Python. Using CrewAI from Node.js would require a subprocess or REST bridge — unnecessary complexity.
- The Python AI ecosystem (LangChain, CrewAI, LlamaIndex, litellm) is far more mature than the JS equivalents.
- FastAPI provides the same modular, typed, async-first development experience as NestJS — with auto-generated Swagger at `/docs`.
- Pydantic v2 gives compile-time-equivalent type validation across all request/response models.
- `python-telegram-bot` natively supports both polling and webhook modes — no ngrok needed for dev.
- No custom checkpointer needed — CrewAI has built-in memory (short-term, long-term, entity memory).

**FastAPI features used:**
- Dependency injection via `Depends()`
- Background tasks via `BackgroundTasks`
- Native WebSocket support
- Auto-generated OpenAPI at `/docs`
- Lifespan context for startup/shutdown (dev table creation, Telegram channel reconnection). Scheduling runs in a separate `celery-beat` service, not in the app lifespan

### 1.2 Frontend: Angular 18.2 (Standalone Components)

**Decision:** Angular 18.2 with Angular Material, TailwindCSS, Angular CDK, d3 (d3-zoom) + socket.io-client

**No change from original design.** Angular is required by the project specification. The frontend communicates with the backend via HTTP REST and WebSocket — it is entirely backend-language-agnostic.

### 1.3 Workflow Canvas: Angular CDK drag-drop + Custom SVG + d3-zoom

**No change.** This is a frontend concern. See ARCHITECTURE.md §6 for full canvas design.

### 1.4 AI Runtime: CrewAI (Agents + Crews + Flows)

**Decision:** `crewai` + `crewai-tools` with CrewAI Flows for conditional/loop workflows

**Why CrewAI over LangGraph (Python), AutoGen, and custom runtime:**

| Framework | Why Not Chosen |
|-----------|----------------|
| LangGraph (Python) | More complex graph API; requires manual state type definitions; more boilerplate for simple pipelines. CrewAI is higher-level for role-based agents. |
| AutoGen | Conversation-centric (back-and-forth chat between agents); less natural for pipeline/workflow patterns; heavier overhead |
| Custom runtime | CrewAI solves memory, tool integration, streaming, and multi-agent orchestration out of the box — no reason to rebuild these |

**Why CrewAI excels for this requirement:**
- `Agent(role, goal, backstory, tools, memory, max_iter, llm)` maps directly to our agent config schema
- `Crew(agents, tasks, process=Process.sequential)` = linear multi-agent workflow
- `CrewAI Flows` = conditional routing + feedback loops via `@start`, `@router`, `@listen` decorators
- Built-in memory: `short_term_memory`, `long_term_memory` (via embeddings), `entity_memory`
- Built-in tools: `SerperDevTool`, `WebsiteSearchTool`, `CodeInterpreterTool`, etc.
- Native support for `ChatOpenAI` and `ChatAnthropic` as `llm` parameter — no custom model factory needed
- Token/cost tracking via LangChain callbacks (CrewAI is built on LangChain)
- Streaming via `crew.kickoff_async()` with callbacks

**CrewAI agent configuration mapping:**

```python
from crewai import Agent
from langchain_openai import ChatOpenAI
from langchain_anthropic import ChatAnthropic

def build_crewai_agent(config: AgentConfig) -> Agent:
    llm = (
        ChatOpenAI(model=config.model, temperature=config.interaction_rules.temperature)
        if config.model.startswith("gpt-")
        else ChatAnthropic(model=config.model, temperature=config.interaction_rules.temperature)
    )
    return Agent(
        role=config.role,
        goal=config.personality,          # personality → goal
        backstory=config.system_prompt,   # system_prompt → backstory
        tools=tool_registry.get(config.tools),
        memory=config.memory_config.enabled,
        max_iter=config.interaction_rules.max_turns,
        max_rpm=config.guardrails.rate_limit_rpm,
        llm=llm,
        verbose=True,
        allow_delegation=False,
    )
```

**CrewAI Flows for conditional routing and feedback loops:**

```python
from crewai.flow.flow import Flow, start, router, listen

class WorkflowFlow(Flow):
    """Dynamically built at runtime from the workflow DB definition."""

    @start()
    async def execute_first_node(self):
        result = await run_agent_node(self.state.input, self.state.nodes[0])
        self.state.outputs[self.state.nodes[0].id] = result

    @router(execute_first_node)
    def route_after_first(self):
        # Evaluates the conditional edge expression against current state
        for edge in self.state.outgoing_edges(self.state.nodes[0].id):
            if edge.condition and eval_condition(edge.condition, self.state):
                return edge.target_node_id
        return "default_next"

    # feedback loop example
    @router(execute_critic_node)
    def quality_gate(self):
        score = self.state.metadata.get("score", 0)
        count = self.state.metadata.get("loop_count", 0)
        if score >= 7 or count >= self.state.max_loop_iterations:
            return "output"
        self.state.metadata["loop_count"] = count + 1
        return "writer"      # ← backward route = feedback loop
```

**`flow_builder.build_flow_from_workflow(...)`** builds this `Flow` from the DB workflow definition: it defines a nested `DynamicWorkflowFlow(Flow[WorkflowFlowState])` whose `@start`/`@router`/`@listen` steps close over the captured nodes, edges, and agent configs, then evaluate edge conditions and backward-edge loop guards against the flow state at runtime.

### 1.5 AI Model Providers: OpenAI + Anthropic

**Decision:** Both, via LangChain's provider packages (same as original design)

| Provider | Package | Models |
|----------|---------|--------|
| OpenAI | `langchain-openai` | GPT-4o, GPT-4o-mini, GPT-4-turbo, GPT-3.5-turbo |
| Anthropic | `langchain-anthropic` | Claude 3.5 Sonnet, Claude 3 Haiku, Claude 3 Opus |

No `ModelFactoryService` needed in Python — just:
```python
llm = ChatOpenAI(model=config.model) if config.model.startswith("gpt-") else ChatAnthropic(model=config.model)
```

### 1.6 Database: PostgreSQL 15 + SQLAlchemy 2.0 + Alembic

**Decision:** SQLAlchemy 2.0 async ORM with asyncpg driver; Alembic for migrations

- SQLAlchemy 2.0 provides a clean async API (`AsyncSession`, `async_sessionmaker`)
- Alembic generates and runs migrations reliably
- Pydantic schemas separate from SQLAlchemy models — clean layering
- `JSONB` columns for flexible agent configs and workflow node/edge definitions

### 1.7 Async Task Queue: Celery + Redis

**Decision:** Celery with Redis as broker and result backend

- Celery handles scheduled agent jobs (cron-based triggers)
- Celery Beat ticks every minute (`dispatch-due-schedules` in `scheduler/celery_app.py`); `dispatch_due_schedules` matches each agent's `schedule_config` cron via `croniter` (in the agent's timezone) and enqueues `run_scheduled_agent`. Runs in the dedicated `celery-beat` Docker service
- Redis serves as the Celery broker and result backend (there is no Redis pub/sub in the data path; real-time updates go over Socket.IO)

### 1.8 Real-Time Communication: python-socketio + FastAPI

**Decision:** `python-socketio` with ASGI integration in FastAPI

```python
import socketio
sio = socketio.AsyncServer(async_mode='asgi', cors_allowed_origins='*')
combined_app = socketio.ASGIApp(sio, fastapi_app)
```

Same WebSocket event contract as the original design (execution:log, execution:message, whatsapp:qr, etc.) — the Angular frontend requires zero changes.

### 1.9 Channel Strategy: Mock → Telegram → WhatsApp

#### Mock Channel (Local Development — Zero Dependencies)

```python
class MockChannelAdapter(BaseChannelAdapter):
    channel_type = "mock"

    async def connect(self, channel_id: str, config: dict) -> None:
        pass  # always active

    async def send_message(self, config: dict, recipient_id: str, text: str) -> None:
        # Response returned via HTTP and emitted via Socket.IO — no external call
        pass

    async def get_status(self, config: dict) -> ChannelStatus:
        return ChannelStatus(connected=True, detail="Mock channel — local only")
```

`POST /api/v1/channels/mock/send { agent_id, message }` — routes directly through the channel routing service. No external service, no phone, no internet beyond the LLM API call.

#### Telegram (Optional Local / Production)

```python
# python-telegram-bot — polling dev, webhook prod
from telegram.ext import Application, MessageHandler, filters

app = Application.builder().token(bot_token).build()
app.add_handler(MessageHandler(filters.TEXT, handle_message))

if settings.ENV == "development":
    await app.run_polling()   # ← no ngrok, no public URL needed
else:
    await app.run_webhook(url=f"{settings.WEBHOOK_BASE_URL}/telegram/{token}")
```

#### WhatsApp (Production)

`@whiskeysockets/baileys` is JavaScript-only. Python alternatives:

| Library | Assessment |
|---------|-----------|
| `pywa` | Uses Meta Cloud API — requires business account |
| `whatsapp-api-client-python` | Unofficial, unmaintained |
| Baileys via Node.js microservice | Run a tiny Node.js WhatsApp service alongside FastAPI |

**Decision:** WhatsApp is implemented as a **dedicated Node.js microservice** (`whatsapp-service/`) that runs alongside the Python backend in Docker Compose. It exposes a simple HTTP API (all guarded by an `X-Service-Secret` header):
- `POST /connect { channel_id, agent_id }` — start a Baileys session
- `POST /send { jid, text, channel_id }` — send a message
- `POST /disconnect { channel_id }` and `GET /status/:channelId`
- Handles direct 1:1 chats only and requires a trigger word; forwards incoming messages to the Python backend via HTTP POST
- The Python backend's `WhatsAppBridgeAdapter` calls this microservice

This keeps the Python backend clean while retaining full WhatsApp (Baileys) capability.

---

## 2. System Architecture (Python Stack)

### 2.1 High-Level Component Diagram

```
┌──────────────────────────────────────────────────────────────────────────────────────┐
│                              JUNO — Docker Compose Stack                              │
│                                                                                        │
│  ┌──────────────────────────┐         ┌──────────────────────────────────────────┐   │
│  │   Angular SPA             │         │   Python FastAPI Backend                  │   │
│  │   (nginx :80 / dev :4200)│◄─HTTP──►│   (Uvicorn :8000)                         │   │
│  │                           │◄─WS────►│                                           │   │
│  │   Angular CDK + SVG canvas│         │   FastAPI  Pydantic  SQLAlchemy           │   │
│  │   d3-zoom                 │         │   CrewAI   python-socketio                │   │
│  │   Socket.IO Client        │         │   python-telegram-bot  Celery             │   │
│  └──────────────────────────┘         └────────────────┬──────────────────────────┘   │
│                                                         │                               │
│         ┌──────────────────┬──────────────────────────┬┤                              │
│         │                  │                           ││                              │
│  ┌──────▼──────┐  ┌────────▼────────┐  ┌─────────────▼▼───────────────────────────┐ │
│  │PostgreSQL 15│  │    Redis 7       │  │     Node.js WhatsApp Microservice         │ │
│  │(:5432)      │  │(:6379)           │  │     (:3001) — @whiskeysockets/baileys     │ │
│  │             │  │ Celery broker    │  │     QR auth → receives messages           │ │
│  │ SQLAlchemy  │  │ Celery results   │  │     → HTTP POST to FastAPI backend        │ │
│  │ Alembic     │  │                  │  └──────────────────────────────────────────┘ │
│  └─────────────┘  └─────────────────┘                                                │
│                                                                                        │
│  Also connects (external):                                                             │
│    OpenAI API · Anthropic API · Telegram API · SerpAPI                               │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

### 2.2 CrewAI Runtime Flow

```
WorkflowExecutionService.execute(workflow_id, input_data)
  │
  ├── Load workflow definition from DB (nodes + edges)
  ├── Classify workflow type:
  │     - All forward edges, no conditions → Crew (sequential process)
  │     - Has conditions or backward edges → CrewAI Flow
  │
  ├── [Sequential Crew]
  │     agents = [build_crewai_agent(node.agent_id) for node in agent_nodes]
  │     tasks  = [build_task(node, agents) for node in agent_nodes]
  │     crew   = Crew(agents=agents, tasks=tasks, process=Process.sequential,
  │                   verbose=True, callbacks=[execution_callback])
  │     result = await crew.kickoff_async(inputs=input_data)
  │
  └── [CrewAI Flow — for conditionals and feedback loops]
        FlowClass = FlowBuilder.build(workflow)  ← dynamic class construction
        flow = FlowClass()
        flow.state.input = input_data
        flow.state.execution_id = execution_id
        result = await flow.kickoff_async()

  ─── At each agent turn (via LangChain callback) ───
      emit Socket.IO: execution:log, execution:message, execution:metrics
      persist to: execution_logs, execution_messages
      check guardrail: cost cap, max_iter
```

### 2.3 Mock Channel Flow

```
POST /api/v1/channels/mock/send { agent_id, message }
  │
  ├── ChannelRouter.route_mock(agent_id, message)
  ├── Creates lightweight execution context
  ▼
RuntimeOrchestrator.run_agent_turn(agent_id, message)  ← same code path as Telegram/WhatsApp
  │
  ▼
CrewAI single-agent Crew.kickoff(inputs={"message": message})
  │
  ├── emit Socket.IO: execution:message
  ├── persist to execution_messages (channel="mock")
  ▼
HTTP 200: { agent_response, execution_id, tokens, cost_usd }
```

### 2.4 Telegram Message Flow

```
[Polling mode — development]
python-telegram-bot polls getUpdates every 1s
  │
  ▼
TelegramAdapter.handle_message(update, context)
  │
  ▼
ChannelRouter.route_telegram(bot_token, chat_id, text)

[Webhook mode — production]
POST /api/v1/channels/telegram/webhook
  │ (identical from here)
  ▼
```

### 2.5 WhatsApp Message Flow (Node.js microservice bridge)

```
WhatsApp User sends message
  │ (Baileys WS receives it in Node.js microservice)
  ▼
WhatsApp Microservice (:3001)
  │ POST http://backend:8000/api/v1/channels/whatsapp/incoming
  │ { agent_id, sender_jid, text }
  ▼
FastAPI WhatsAppBridgeAdapter.handle_incoming(agent_id, sender_jid, text)
  │
  ▼
ChannelRouter.route_whatsapp(agent_id, sender_jid, text)
  │
  ▼
RuntimeOrchestrator.run_agent_turn(agent_id, text)
  │
  ▼
WhatsApp Microservice: POST /send { jid, text: agent_response }
  │
  ▼
WhatsApp User receives reply ✅
```

---

## 3. Database Schema

*(Schema is unchanged from v1.1 — PostgreSQL tables, JSONB columns, and relations are backend-language-agnostic)*

```sql
-- agents, agent_channels, workflows, workflow_templates,
-- executions, execution_logs, execution_messages,
-- agent_memory_snapshots (now used as CrewAI long-term memory cache),
-- telegram_sessions, whatsapp_sessions
-- [full definitions in ARCHITECTURE.md §3]
```

**SQLAlchemy model example:**
```python
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column
from sqlalchemy.dialects.postgresql import JSONB, ARRAY
from sqlalchemy import String, Text, DateTime
import uuid

class Agent(Base):
    __tablename__ = "agents"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[str] = mapped_column(Text, nullable=False)
    personality: Mapped[str] = mapped_column(Text, nullable=False)
    system_prompt: Mapped[str] = mapped_column(Text, nullable=False)
    model: Mapped[str] = mapped_column(String(100), nullable=False, default="gpt-4o")
    tools: Mapped[list[str]] = mapped_column(ARRAY(String), default=[])
    memory_config: Mapped[dict] = mapped_column(JSONB, default={})
    schedule_config: Mapped[dict | None] = mapped_column(JSONB, nullable=True)  # cron schedule (nullable)
    interaction_rules: Mapped[dict] = mapped_column(JSONB, default={})
    guardrails: Mapped[dict] = mapped_column(JSONB, default={})
    skills: Mapped[list] = mapped_column(JSONB, default=[])
    status: Mapped[str] = mapped_column(String(20), default="idle")
```

---

## 4. Agent Configuration Schema (Pydantic)

```python
from pydantic import BaseModel, Field, field_validator
from typing import Literal
from enum import Enum

class ModelId(str, Enum):
    # OpenAI
    GPT_4O           = "gpt-4o"
    GPT_4O_MINI      = "gpt-4o-mini"
    GPT_4_TURBO      = "gpt-4-turbo"
    GPT_35_TURBO     = "gpt-3.5-turbo"
    # Anthropic
    CLAUDE_35_SONNET = "claude-3-5-sonnet-20241022"
    CLAUDE_3_HAIKU   = "claude-3-haiku-20240307"
    CLAUDE_3_OPUS    = "claude-3-opus-20240229"

MODEL_CATALOG = {
    ModelId.GPT_4O:           {"provider": "openai",    "display": "GPT-4o",           "input": 0.005,   "output": 0.015},
    ModelId.GPT_4O_MINI:      {"provider": "openai",    "display": "GPT-4o Mini",       "input": 0.00015, "output": 0.0006},
    ModelId.GPT_4_TURBO:      {"provider": "openai",    "display": "GPT-4 Turbo",       "input": 0.010,   "output": 0.030},
    ModelId.GPT_35_TURBO:     {"provider": "openai",    "display": "GPT-3.5 Turbo",     "input": 0.0005,  "output": 0.0015},
    ModelId.CLAUDE_35_SONNET: {"provider": "anthropic", "display": "Claude 3.5 Sonnet", "input": 0.003,   "output": 0.015},
    ModelId.CLAUDE_3_HAIKU:   {"provider": "anthropic", "display": "Claude 3 Haiku",    "input": 0.00025, "output": 0.00125},
    ModelId.CLAUDE_3_OPUS:    {"provider": "anthropic", "display": "Claude 3 Opus",     "input": 0.015,   "output": 0.075},
}

class MemoryConfig(BaseModel):
    enabled: bool = False
    type: Literal["session", "persistent"] = "session"
    max_context_tokens: int = 4096
    summarize_at: int = 3072

class InteractionRules(BaseModel):
    max_turns: int = Field(default=10, ge=1, le=50)
    temperature: float = Field(default=0.7, ge=0.0, le=2.0)
    max_tokens: int = Field(default=2048, ge=100, le=32000)
    top_p: float = Field(default=1.0, ge=0.0, le=1.0)
    stream_output: bool = True

class Guardrails(BaseModel):
    content_filter_enabled: bool = True
    max_cost_per_run_usd: float = Field(default=0.50, ge=0.01, le=100.0)
    rate_limit_rpm: int = Field(default=20, ge=1, le=1000)
    allowed_topics: list[str] = []
    blocked_topics: list[str] = []

class ScheduleConfig(BaseModel):
    enabled: bool = False
    cron_expression: str = "0 9 * * 1-5"
    timezone: str = "UTC"
    input_payload: dict | None = None

class Skill(BaseModel):
    id: str
    name: str
    description: str
    instructions: str   # appended to backstory when skill is active

class AgentConfig(BaseModel):
    id: str
    name: str
    role: str                    # → CrewAI Agent.role
    personality: str             # → CrewAI Agent.goal (tone/style descriptor)
    system_prompt: str           # → CrewAI Agent.backstory
    model: ModelId
    tools: list[str] = []
    memory_config: MemoryConfig = MemoryConfig()
    schedule_config: ScheduleConfig | None = None
    interaction_rules: InteractionRules = InteractionRules()
    guardrails: Guardrails = Guardrails()
    skills: list[Skill] = []
    status: str = "idle"

class CreateAgentRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=255)
    role: str = Field(..., min_length=1, max_length=500)
    personality: str = Field(..., min_length=1, max_length=500)
    system_prompt: str = Field(..., min_length=10, max_length=10000)
    model: ModelId = ModelId.GPT_4O
    tools: list[str] = []
    memory_config: MemoryConfig = MemoryConfig()
    schedule_config: ScheduleConfig | None = None
    interaction_rules: InteractionRules = InteractionRules()
    guardrails: Guardrails = Guardrails()
    skills: list[Skill] = []
```

---

## 5. CrewAI Memory — No Custom Checkpointer Needed

CrewAI has built-in memory that requires **zero custom implementation**:

```python
from crewai import Agent, Crew, Task, Process
from crewai.memory import ShortTermMemory, LongTermMemory, EntityMemory

# Memory is enabled at the Crew level:
crew = Crew(
    agents=[agent],
    tasks=[task],
    memory=True,           # enables short-term + long-term + entity memory
    process=Process.sequential,
)

# Short-term: in-memory conversation context (within a run)
# Long-term:  vector storage (ChromaDB by default) — persists across runs
# Entity:     tracks entities mentioned (people, places, concepts)
```

For persistent cross-session memory (visible in the UI), we snapshot the CrewAI memory state to the `agent_memory_snapshots` table after each execution. The `MemoryService` handles this.

**This eliminates the PostgresSaver problem entirely.** No custom checkpoint implementation — CrewAI handles it.

---

## 6. Python Tools Implementation

CrewAI tools are standard LangChain tools or use CrewAI's `@tool` decorator:

```python
from crewai_tools import tool, SerperDevTool, WebsiteSearchTool
from langchain.tools import StructuredTool
import mathjs  # python-mathjs
import subprocess, ast

@tool("web_search")
def web_search(query: str, max_results: int = 5) -> str:
    """Search the web for current information."""
    if os.getenv("SERPAPI_API_KEY"):
        return SerperDevTool().run(query)
    # Free fallback: DuckDuckGo Instant Answer API
    resp = httpx.get(f"https://api.duckduckgo.com/?q={query}&format=json")
    return resp.json().get("AbstractText", "No results found")

@tool("calculator")
def calculator(expression: str) -> str:
    """Safely evaluate a mathematical expression."""
    try:
        # Use ast.literal_eval + safe eval — no exec/eval of arbitrary code
        result = safe_math_eval(expression)
        return str(result)
    except Exception as e:
        return f"Error: {e}"

@tool("code_executor")
def code_executor(code: str) -> str:
    """Execute Python code in a restricted subprocess sandbox."""
    # RestrictedPython or subprocess with timeout + resource limits
    result = subprocess.run(
        ["python3", "-c", code],
        capture_output=True, text=True,
        timeout=5,
        env={"PATH": "/usr/bin"}  # minimal env
    )
    return result.stdout or result.stderr

TOOL_REGISTRY: dict[str, Any] = {
    "web_search":    web_search,
    "calculator":    calculator,
    "http_request":  http_request_tool,
    "code_executor": code_executor,
    "file_reader":   file_reader_tool,
}

def get_tools(tool_ids: list[str]) -> list:
    return [TOOL_REGISTRY[t] for t in tool_ids if t in TOOL_REGISTRY]
```

---

## 7. LangChain Cost Tracking Callback

```python
from langchain.callbacks.base import BaseCallbackHandler
from langchain.schema import LLMResult

class CostTrackingCallback(BaseCallbackHandler):
    def __init__(self, execution_id: str, agent_id: str, sio: AsyncServer):
        self.execution_id = execution_id
        self.agent_id = agent_id
        self.sio = sio
        self.total_cost = 0.0

    def on_llm_end(self, response: LLMResult, **kwargs) -> None:
        usage = response.llm_output.get("token_usage", {})
        prompt_tokens = usage.get("prompt_tokens", 0)
        completion_tokens = usage.get("completion_tokens", 0)
        model = response.llm_output.get("model_name", "")
        cost = calculate_cost(model, prompt_tokens, completion_tokens)
        self.total_cost += cost
        asyncio.create_task(self.sio.emit("execution:metrics", {
            "executionId": self.execution_id,
            "agentId": self.agent_id,
            "promptTokens": prompt_tokens,
            "completionTokens": completion_tokens,
            "estimatedCostUsd": round(self.total_cost, 6),
        }))
```

---

## 8. Feedback Loops — CrewAI Flow Design

```python
from crewai.flow.flow import Flow, start, router, listen
from pydantic import BaseModel

class QualityReviewState(BaseModel):
    input_query: str = ""
    draft: str = ""
    score: int = 0
    loop_count: int = 0
    max_loop_iterations: int = 3
    execution_id: str = ""

class QualityReviewFlow(Flow[QualityReviewState]):

    @start()
    async def write_draft(self):
        crew = Crew(agents=[writer_agent], tasks=[write_task])
        result = await crew.kickoff_async(inputs={"query": self.state.input_query,
                                                   "previous_draft": self.state.draft})
        self.state.draft = str(result)

    @router(write_draft)
    async def review_draft(self):
        crew = Crew(agents=[critic_agent], tasks=[review_task])
        result = await crew.kickoff_async(inputs={"draft": self.state.draft})
        self.state.score = extract_score(str(result))      # e.g., parses "Score: 6/10"
        self.state.loop_count += 1

        if self.state.score >= 7 or self.state.loop_count >= self.state.max_loop_iterations:
            return "finalize"
        return "revise"       # ← loops back to write_draft listener

    @listen("revise")
    async def request_revision(self):
        return await self.write_draft()   # ← feedback loop

    @listen("finalize")
    def output_result(self):
        return self.state.draft
```

**`build_flow_from_workflow(nodes, edges, agent_configs, ...)`** constructs an analogous `Flow` from the DB nodes/edges — defining a nested `Flow` subclass whose `@start`/`@router`/`@listen` steps close over the workflow definition and route via the edge conditions and backward-edge loop guard. (Token usage for the flow path is accumulated into a shared `usage_acc` dict so cost is tracked the same as for sequential crews.)

---

## 9. "Asynchronous Agent Communication" — Accurate Description

**What is async in our design:**
- FastAPI uses `async def` route handlers and `await` for all I/O — the HTTP thread is never blocked
- `crew.kickoff_async()` runs the CrewAI execution as a coroutine — the execution result is returned asynchronously
- HTTP response for `POST /workflows/:id/execute` returns immediately with `202 Accepted + execution_id`
- The actual crew execution runs in a FastAPI `BackgroundTask`
- Multiple workflow executions run concurrently as separate background tasks
- Celery workers handle scheduled triggers independently and asynchronously
- Socket.IO events are emitted asynchronously to all subscribers as execution proceeds

**What is sequential within one execution:**
- Within a `Crew.kickoff()`, tasks run in the order defined (sequential process) or as delegated (hierarchical). This is by design — each task builds on the previous result.
- This does not block the server; it runs in a background coroutine.

---

## 10. Security Considerations

| Concern | Mitigation |
|---------|-----------|
| Telegram bot token storage | AES-256 (Fernet) encrypted in DB; decrypted only in adapter |
| WhatsApp session files | Stored in Docker volume; not exposed via API |
| Code executor sandbox | `subprocess` with timeout=5s, minimal env, no network |
| Input validation | Pydantic v2 on all request bodies; strict mode |
| SQL injection | SQLAlchemy parameterized queries; no raw SQL from user input |
| Rate limiting | Per-agent LLM cap via CrewAI `max_rpm` (from `guardrails.rate_limit_rpm`); `slowapi` is available as a dependency for HTTP-level limiting |
| CORS | FastAPI `CORSMiddleware` — whitelist frontend origin only |
| Secrets | Pydantic Settings from env vars; never hardcoded |

---

## 11. Environment Variables

```bash
# Application
ENVIRONMENT=development     # development | production
HOST=0.0.0.0
PORT=8000
FRONTEND_URL=http://localhost:4200
SECRET_KEY=<random-32-chars>             # FastAPI sessions
ENCRYPTION_KEY=<32-byte-fernet-key>     # for Telegram bot tokens

# PostgreSQL
DATABASE_URL=postgresql+asyncpg://juno:password@postgres:5432/juno_db

# Redis
REDIS_URL=redis://redis:6379/0

# AI Providers (at least ONE required)
OPENAI_API_KEY=sk-...
ANTHROPIC_API_KEY=sk-ant-...

# Telegram (optional — polling mode used in development, no URL needed)
TELEGRAM_WEBHOOK_SECRET=<random-32-chars>
TELEGRAM_WEBHOOK_BASE_URL=https://your-domain.com   # prod only

# WhatsApp (Node.js microservice bridge)
WHATSAPP_SERVICE_URL=http://whatsapp-service:3001
WHATSAPP_SERVICE_SECRET=<shared-secret>
WHATSAPP_TRIGGER_WORD=@junobot   # inbound messages must start with this; stripped before reaching the agent

# Tools
SERPAPI_API_KEY=     # optional — DuckDuckGo fallback if not set

# Celery
CELERY_CONCURRENCY=4

# Logging
LOG_LEVEL=DEBUG
```

---

## 12. Testing Strategy

| Layer | Framework | Target |
|-------|-----------|--------|
| Unit | `pytest` + `pytest-asyncio` | ≥ 80% coverage |
| Integration (API) | `pytest` + `httpx.AsyncClient` | All CRUD + execution endpoints |
| E2E | `pytest` + Docker Testcontainers | Agent create → workflow execute → message deliver |
| Frontend | Jasmine + Karma | Agent form, canvas service, WS events |

**Current test files** (the suite is a representative subset, not exhaustive):
```
backend/tests/
  conftest.py
  unit/
    test_agent_service.py
    test_workflow_service.py
    test_mock_channel_adapter.py
    test_tools.py
  integration/
    test_agents_router.py
  e2e/
    test_mock_channel.py
```

---

*© 2025 Nikhil Jha — Proprietary & Confidential. All rights reserved.*
