<!--
  ╔══════════════════════════════════════════════════════════════════════════╗
  ║                        PROPRIETARY & CONFIDENTIAL                        ║
  ║  © 2025 Nikhil Jha. All rights reserved.                                ║
  ╚══════════════════════════════════════════════════════════════════════════╝
-->

# Architecture Document
## JUNO — AI Agent Orchestration Platform
**Version:** 1.1.0 | **Date:** 2025-05-25 | **Author:** Nikhil Jha

---

## 1. Architectural Principles

| Principle | Application |
|-----------|-------------|
| **Separation of Concerns** | UI layer, API layer, runtime layer, and persistence layer are strictly independent |
| **Async by Default** | Executions run as FastAPI background tasks (`crew.kickoff_async` / `flow.kickoff_async`); scheduled runs are dispatched via Celery + Redis |
| **Config-as-Data** | Workflow graphs stored as JSON in PostgreSQL; runtime builds them dynamically |
| **Observable by Default** | Every execution event is logged; every agent turn emitted via WebSocket |
| **Provider Agnostic** | Multi-model routing behind `agent_factory.build_llm` (prefix match: `gpt-` → ChatOpenAI, `claude-` → ChatAnthropic); no LLM-specific code leaks into agent logic |
| **Channel Agnostic** | `BaseChannelAdapter` interface; adding a third channel (Slack, etc.) is additive only |
| **Locally Runnable** | Single `docker compose up` bootstraps the entire stack |
| **Extensible** | New tool, channel, or workflow template = implement one interface, register, done |

---

## 2. C4 Model — Context Level

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                             System Context                                    │
│                                                                               │
│  ┌─────────────┐        ┌──────────────────────────────────────────────┐    │
│  │  Platform   │        │               JUNO Platform                    │    │
│  │  User       │──────►│   AI Agent Orchestration System                │    │
│  │  (Builder)  │        │                                                │    │
│  └─────────────┘        └─────────────────┬──────────────────────────┬─┘    │
│                                           │                          │        │
│  ┌─────────────┐                          │                          │        │
│  │  Telegram   │◄─────────────────────────┤                          │        │
│  │  End User   │  chat messages           │                          │        │
│  └─────────────┘                          │                          │        │
│                                           │                          │        │
│  ┌─────────────┐                          │                          │        │
│  │  WhatsApp   │◄─────────────────────────┘                          │        │
│  │  End User   │  chat messages                                       │        │
│  └─────────────┘                                          ┌───────────▼────┐  │
│                                                            │  OpenAI API    │  │
│                                                            │  Anthropic API │  │
│                                                            │  SerpAPI       │  │
│                                                            └────────────────┘  │
└───────────────────────────────────────────────────────────────────────────────┘
```

---

## 3. C4 Model — Container Level

```
┌────────────────────────────────────────────────────────────────────────────────────┐
│                              JUNO — Docker Compose Network                          │
│                                                                                      │
│  ┌────────────────────────────┐         ┌────────────────────────────────────────┐ │
│  │   Angular SPA               │         │   Python FastAPI Backend                │ │
│  │   (nginx :80 / dev :4200)  │◄─HTTP──►│   (Uvicorn :8000)                       │ │
│  │                             │◄─WS────►│                                         │ │
│  │   Angular 18.2 Standalone  │         │   FastAPI  Pydantic v2  SQLAlchemy      │ │
│  │   Angular Material          │         │   CrewAI (Agents + Crews + Flows)       │ │
│  │   TailwindCSS               │         │   langchain-openai  langchain-anthropic │ │
│  │   Angular CDK + SVG canvas  │         │   python-socketio  Celery               │ │
│  │   d3-zoom                   │         │   python-telegram-bot                   │ │
│  │   Socket.IO Client          │         │   WhatsAppBridgeAdapter (→ :3001)       │ │
│  │   WhatsApp QR viewer        │         │                                         │ │
│  └────────────────────────────┘         └────────────────┬────────────────────────┘ │
│                                                           │                           │
│         ┌─────────────────┬──────────────────────────────┤                          │
│         │                 │                               │                          │
│  ┌──────▼──────┐  ┌────────▼────────┐  ┌────────────────▼──────────────────────┐  │
│  │PostgreSQL 15│  │    Redis 7       │  │          External Services              │  │
│  │(:5432)      │  │    (:6379)       │  │                                         │  │
│  │             │  │                  │  │  Telegram API (api.telegram.org)         │  │
│  │ agents      │  │ Celery broker    │  │  WhatsApp (WA Web protocol via Baileys) │  │
│  │ workflows   │  │ Celery results   │  │  OpenAI API (api.openai.com)            │  │
│  │ executions  │  │                  │  │  Anthropic API (api.anthropic.com)      │  │
│  │ messages    │  │                  │  │  SerpAPI / DuckDuckGo (search tool)     │  │
│  │ memory      │  │                  │  │                                         │  │
│  │ tg sessions │  │                  │  └─────────────────────────────────────────┘  │
│  │ wa sessions │  │                  │                                               │
│  └─────────────┘  └─────────────────┘                                               │
│                                                                                      │
│  Volumes:                                                                            │
│    postgres_data     — PostgreSQL data directory                                     │
│    redis_data        — Redis persistence                                             │
│    whatsapp_sessions — Baileys auth state per agent (prevents re-scan on restart)   │
└──────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 4. Component Level (Python FastAPI Backend)

```
FastAPI Application (:8000)
  main.py — creates app, mounts python-socketio ASGI, registers all routers
  │
  ├── src/agents/router.py           REST CRUD /api/v1/agents
  │   ├── agents/service.py          business logic
  │   ├── agents/repository.py       SQLAlchemy queries
  │   └── agents/schemas.py          Pydantic: CreateAgentRequest, AgentResponse
  │
  ├── src/models_catalog/router.py   GET /api/v1/models
  │   └── catalog.py                 MODEL_CATALOG dict + provider availability
  │
  ├── src/workflows/router.py        CRUD + execute + templates
  │   ├── workflows/service.py
  │   ├── workflows/template_service.py   loads pre-built templates (3)
  │   └── workflows/templates/
  │       ├── research_report.py
  │       ├── support_bot.py
  │       └── quality_review_loop.py  ← feedback loop template
  │
  ├── src/runtime/orchestrator.py    execution lifecycle
  │   ├── runtime/crew_builder.py    builds CrewAI Crew (sequential workflows)
  │   ├── runtime/flow_builder.py    builds CrewAI Flow (conditional + loops)
  │   ├── runtime/agent_factory.py   build_crewai_agent(config) → crewai.Agent
  │   ├── runtime/cost_tracker.py    LangChain callback → Socket.IO metrics
  │   └── runtime/memory_service.py  snapshots CrewAI memory → DB
  │
  ├── src/tools/registry.py          TOOL_REGISTRY + get_tools(ids)
  │   ├── tools/web_search.py        @tool — DuckDuckGo / SerpAPI
  │   ├── tools/calculator.py        @tool — safe math eval
  │   ├── tools/http_request.py      @tool — httpx + URL allowlist
  │   ├── tools/code_executor.py     @tool — subprocess sandbox
  │   └── tools/file_reader.py       @tool — /tmp/juno-uploads/ only
  │
  ├── src/channels/router.py         REST CRUD + mock/send + telegram/webhook + whatsapp/*-event
  │   ├── channels/routing_service.py    routes messages → agent
  │   ├── channels/manager.py            registers Telegram routing callbacks + starts polling;
  │   │                                  re-establishes active channels on backend startup
  │   ├── channels/adapters/
  │   │   ├── base.py                    BaseChannelAdapter ABC + IncomingMessage
  │   │   ├── mock_adapter.py            zero-deps local channel
  │   │   ├── telegram_adapter.py        python-telegram-bot (polling/webhook)
  │   │   └── whatsapp_bridge.py         HTTP client to :3001 microservice
  │   └── channels/models.py             AgentChannel, TelegramSession, WhatsAppSession
  │
  ├── src/monitoring/router.py       /api/v1/monitoring
  ├── src/tools/router.py            GET /api/v1/tools — tool catalog
  ├── src/scheduler/celery_app.py    Celery app + Beat schedule ("dispatch-due-schedules" / minute)
  │   └── scheduler/tasks.py         dispatch_due_schedules (croniter cron match) + run_scheduled_agent
  │
  └── src/websocket/server.py        python-socketio AsyncServer
      events emitted:
        execution:started, execution:log, execution:message,
        execution:token, execution:metrics, execution:completed,
        execution:failed, agent:status,
        whatsapp:qr, whatsapp:ready, whatsapp:disconnected

whatsapp-service/ (Node.js :3001)
  index.js — Express + Baileys
    POST  /send { jid, text }           → sends WhatsApp message
    POST  /connect { agent_id }         → starts Baileys session
    → on message received: POST backend:8000/api/v1/channels/whatsapp/incoming
    → on QR: POST backend:8000 via Socket.IO emit
```

---

## 5. Data Flow Diagrams

### 5.1 Workflow Execution (Multi-Provider)

```
User → POST /api/v1/workflows/:id/execute { input }
              │
              ▼
   RuntimeOrchestrator.execute_workflow(workflow_id, nodes, edges, input)
              │
              ├── Load workflow nodes + edges from PostgreSQL
              ├── Create Execution record { status: 'pending' } and COMMIT
              ├── Return execution_id; real work runs in a FastAPI BackgroundTask
              │
              ▼
   RuntimeOrchestrator.run_workflow_background(execution_id, ...)
              │
              ├── Emit WS: execution:started
              ├── Resolve agent configs for every agent node
              ├── Classify the workflow by its edges:
              │
              ├── [No conditions / no backward edges] → CrewAI Crew (sequential)
              │     crew_builder.build_sequential_crew(nodes, configs, ...)
              │       per agent node → agent_factory.build_crewai_agent(config)
              │         model.startswith('gpt-')    → ChatOpenAI
              │         model.startswith('claude-') → ChatAnthropic
              │         tools = registry.get_tools(config.tools)
              │       Crew(agents, tasks, process=Process.sequential)
              │     result = await crew.kickoff_async(inputs=input)
              │     tokens via crew.calculate_usage_metrics()
              │
              └── [Has conditions or backward edges] → CrewAI Flow
                    flow_builder.build_flow_from_workflow(nodes, edges, ..., usage_acc)
                      dynamic Flow[WorkflowFlowState] with @start/@router/@listen
                      conditions evaluated against state.metadata
                      backward edges increment loop_count (guarded by maxLoopIterations)
                    result = await flow.kickoff_async()
                    per-node token usage accumulated into usage_acc
              │
              ├── Throughout: CostTrackingCallback (LangChain AsyncCallbackHandler)
              │     on_llm_new_token → WS emit: execution:token
              │     on_llm_end       → WS emit: execution:metrics
              │     on_tool_start/end → WS emit: execution:log
              ├── Persist per-agent rows to execution_messages
              │
              ▼
   Update Execution: status='completed', tokens, estimated_cost_usd
   Emit WS: execution:completed { output, metrics }
```

> Token and cost are tracked for **both** paths — the sequential Crew via
> `crew.calculate_usage_metrics()`, and the Flow via the per-node usage
> accumulator threaded through `build_flow_from_workflow`.

### 5.2 Mock Channel Flow (Local — Zero External Dependencies)

```
Developer / UI
  │ POST /api/v1/channels/mock/send { agent_id, message }
  ▼
channels/router.py — mock/send handler
  │
  ▼
ChannelRoutingService (mock route)
  │  ← identical code path to Telegram / WhatsApp from here
  ▼
RuntimeOrchestrator.run_standalone(agent_id, message, channel='mock')
  ▼
single-agent CrewAI Crew.kickoff_async → LLM + tools → agentResponse
  │
  ├── WS emit: execution:message  (monitoring UI updates live)
  ├── Persist to execution_messages (channel: 'mock')
  ▼
HTTP 200: { agent_response, tokens, cost_usd }

No Telegram. No phone. No ngrok. No internet beyond LLM API call.
```

### 5.3 Telegram Message Flow

```
Telegram User types message
       │
       │ In development: python-telegram-bot polling (no webhook, no ngrok).
       │ channels/manager.py registers a per-channel routing callback and
       │ starts polling; active channels are re-established on backend startup.
       │ A webhook handler (POST /api/v1/channels/telegram/webhook) also exists.
       ▼
ChannelRoutingService.route_telegram_message(channel_id, incoming)
       │
       ├── Load AgentChannel (decrypted config) + agent config
       ├── Load/create TelegramSession for chat_id
       ▼
RuntimeOrchestrator.run_standalone(agent_id, message, channel='telegram')
       │
       ▼
single-agent CrewAI Crew.kickoff_async → LLM call + tools → response text
       │
       ├── Save to execution_messages
       ▼
TelegramAdapter sends reply to chat_id
       │
       ▼
Telegram User receives agent reply ✅
```

### 5.3 WhatsApp Message Flow (Baileys)

```
WhatsApp User sends message on phone
       │ (Baileys WS receives messages.upsert in the Node.js microservice :3001)
       ▼
whatsapp-service/index.js
       │
       ├── Direct 1:1 chats only — groups (@g.us), broadcast, newsletter ignored
       ├── Accepts both @s.whatsapp.net and @lid sender JIDs
       ├── Requires a trigger word (default "@junobot", env WHATSAPP_TRIGGER_WORD);
       │   the trigger is stripped before the text is forwarded
       │ POST http://backend:8000/api/v1/channels/whatsapp/incoming
       │ { channel_id, sender_jid, text }
       ▼
ChannelRoutingService.route_whatsapp_message(channel_id, sender_jid, text)
       │
       ├── Load AgentChannel + agent config
       ├── Load/create WhatsAppSession for sender_jid
       ▼
RuntimeOrchestrator.run_standalone(agent_id, text, channel='whatsapp')
       │
       ▼
single-agent CrewAI Crew.kickoff_async → LLM + tools → response text
       │
       ├── Save to execution_messages
       ▼
WhatsAppBridgeAdapter → POST :3001 /send { jid, text, channel_id }
       │ microservice: sock.sendMessage(jid, { text })
       ▼
WhatsApp User receives agent reply ✅
```

### 5.4 WhatsApp QR Code Setup Flow

```
User clicks "Connect WhatsApp" in UI
       │ POST /api/v1/channels { channel_type: 'whatsapp', agent_id }
       ▼
channels/router.py — create channel
       │
       ├── Create AgentChannel record { status: 'pending_qr' }
       ├── WhatsAppBridgeAdapter → POST :3001 /connect { channel_id, agent_id }
       │     microservice: makeWASocket() with useMultiFileAuthState(sessionDir)
       │
Browser subscribes to WS room "whatsapp:{channelId}"
       │
       ├── Baileys emits QR → microservice POST backend /whatsapp/qr-event
       │     → backend emits Socket.IO: whatsapp:qr { channel_id, agent_id, qr: base64png }
       │
Frontend renders <img [src]="qrDataUrl"> — QR visible in UI
       │
User opens WhatsApp on phone → "Linked Devices" → scan QR
       │
       ├── Baileys: connection.update { connection: 'open' }
       ├── microservice POST backend /whatsapp/ready-event
       │     → backend emits Socket.IO: whatsapp:ready { phone_number }
       ├── AgentChannel updated: { status: 'authenticated' }
       │
Frontend shows: "✅ Connected — +1 (234) 567-8900"
```

### 5.5 Inter-Agent Messaging (CrewAI state handoff)

```
Within a workflow execution:

ResearcherAgent completes its task
  → CrewAI passes its output into the next task's context (Crew sequential
    process), or the Flow stores it in state.agent_outputs[node_id]

AnalystAgent runs next
  → receives the prior agent's output as task context
  → produces its analysis, handed forward in the same way

Observability (no Redis pub/sub in the data path):
  → CostTrackingCallback emits execution:token / execution:message /
    execution:metrics / execution:log over Socket.IO in real time
  → the orchestrator persists rows to execution_messages and execution_logs
  → the Monitoring API reads these tables for the history view
```

> Redis is used as the **Celery broker / result backend** only. Inter-agent
> handoff happens inside CrewAI (task context for a Crew, `state.agent_outputs`
> for a Flow) — there is no Redis pub/sub channel in the execution path.

---

## 6. Workflow Canvas Architecture (SVG + d3-zoom)

> **Implementation note (current code):** the canvas ships as two files —
> `workflow-canvas.component.ts` (inline SVG template + d3-zoom) and
> `workflow-canvas.service.ts` (node/edge state + backward-edge DFS). There are
> **no** separate per-node component files; nodes are rendered inline in the
> SVG. Node dragging is done with **pure SVG mousemove**, not `cdkDrag` inside a
> `foreignObject` (the component comments call this out explicitly to avoid the
> drag/zoom conflict). Backward edges are drawn as an amber dashed stroke. The
> pseudo-code below is illustrative of the conceptual structure.

```
WorkflowBuilderComponent
 ├── WorkflowToolbarComponent  (save | run | zoom-in | zoom-out | fit | templates)
 ├── NodePaletteComponent      (draggable: Trigger | Agent | Condition | Output)
 ├── WorkflowCanvasComponent   (main canvas — see below)
 └── NodeInspectorPanelComponent (right panel — rendered on node click)

WorkflowCanvasComponent
 Template:
   <div cdkDropList (cdkDropListDropped)="onDropFromPalette($event)">
     <div #container class="canvas-container"
          (wheel)="zoom.handleWheel($event)"
          (mousedown)="pan.start($event)">
       <svg #svg>
         <defs>
           <!-- Arrow marker for edge ends -->
           <marker id="arrowhead" ...><path d="M0,0 L10,5 L0,10 Z" /></marker>
         </defs>
         <g [attr.transform]="transform$ | async">
           <!-- Layer 1: Edges (rendered behind nodes) -->
           <g class="edges">
             <g *ngFor="let edge of edges$ | async"
                (click)="canvasService.selectEdge(edge.id)">
               <path [attr.d]="getBezierPath(edge)"
                     [class.selected]="(selectedEdge$ | async)?.id === edge.id"
                     marker-end="url(#arrowhead)" />
               <text *ngIf="edge.label" ...>{{ edge.label }}</text>
             </g>
           </g>
           <!-- Layer 2: Nodes (Angular CDK draggable via foreignObject) -->
           <foreignObject *ngFor="let node of nodes$ | async"
                          [attr.x]="node.position.x" [attr.y]="node.position.y"
                          width="200" height="80"
                          cdkDrag [cdkDragFreeDragPosition]="node.position"
                          (cdkDragMoved)="onNodeDrag(node, $event)"
                          (cdkDragEnded)="onNodeDragEnd(node)">
             <app-trigger-node   *ngIf="node.type==='trigger'"   [node]="node" />
             <app-agent-node     *ngIf="node.type==='agent'"     [node]="node"
                                 [agents]="agents$ | async" />
             <app-condition-node *ngIf="node.type==='condition'" [node]="node" />
             <app-output-node    *ngIf="node.type==='output'"    [node]="node" />
           </foreignObject>
           <!-- Edge-drawing preview line (while user drags from output port) -->
           <line *ngIf="edgeDrawing$ | async as ed"
                 [attr.x1]="ed.startX" [attr.y1]="ed.startY"
                 [attr.x2]="ed.currentX" [attr.y2]="ed.currentY"
                 stroke="var(--juno-accent)" stroke-dasharray="5,5" />
         </g>
       </svg>
     </div>
   </div>

 WorkflowCanvasService (state management):
   nodes$: BehaviorSubject<WorkflowNode[]>
   edges$: BehaviorSubject<WorkflowEdge[]>
   selectedNode$: BehaviorSubject<WorkflowNode | null>
   selectedEdge$: BehaviorSubject<WorkflowEdge | null>
   isDirty$: BehaviorSubject<boolean>

   Methods:
     addNode(type, position) → WorkflowNode
     removeNode(id) → removes node + all connected edges
     updateNodeConfig(id, config)
     addEdge(sourceId, targetId, condition?) → WorkflowEdge
       - Detects if this edge creates a cycle (DFS check on current graph)
       - If cycle detected: sets edge.isBackwardEdge = true automatically
     removeEdge(id)
     serialize(): WorkflowDefinition  ← used for save
     deserialize(def: WorkflowDefinition)  ← used for load
     getEdgePath(edge): string
       - Forward edge: cubic bezier path (existing)
       - Backward edge (isBackwardEdge): arc path that curves above nodes,
         rendered as dashed stroke to visually signal the loop

 Backward edge rendering (SVG arc for loops):
   Standard forward edge: <path d="M x1,y1 C cx1,cy1 cx2,cy2 x2,y2" />
   Backward/loop edge:    <path d="M x1,y1 A rx,ry 0 1 0 x2,y2"
                                stroke-dasharray="8,4" />
   This produces a visible looping arc above the node row, clearly distinct.

 Loop iteration counter overlay (P1):
   When execution is running and a node is on a cycle, a small badge
   "<n>/3" is rendered on the node's top-right corner via the
   execution:log WS event metadata (loopCount field).

 d3-zoom integration:
   const zoom = d3.zoom().scaleExtent([0.1, 2]).on('zoom', (e) => {
     this.transform$.next(`translate(${e.transform.x},${e.transform.y}) scale(${e.transform.k})`);
   });
   d3.select(this.svg.nativeElement).call(zoom);
```

---

## 7. Template Definitions

### Template 1: Research & Report Pipeline

```json
{
  "id": "research-report-v1",
  "name": "Research & Report Pipeline",
  "description": "Researcher gathers web data → Analyst synthesizes → Reporter formats final document",
  "tags": ["research", "automation", "reporting"],
  "nodes": [
    { "id": "t1", "type": "trigger",   "label": "Start",           "config": { "triggerType": "manual" },       "position": { "x": 80,   "y": 200 } },
    { "id": "n1", "type": "agent",     "label": "Web Researcher",  "config": { "agentId": "__RESEARCHER__" },   "position": { "x": 320,  "y": 200 } },
    { "id": "n2", "type": "agent",     "label": "Content Analyst", "config": { "agentId": "__ANALYST__" },     "position": { "x": 580,  "y": 200 } },
    { "id": "n3", "type": "agent",     "label": "Report Writer",   "config": { "agentId": "__REPORTER__" },    "position": { "x": 840,  "y": 200 } },
    { "id": "o1", "type": "output",    "label": "Final Report",    "config": { "format": "text" },              "position": { "x": 1100, "y": 200 } }
  ],
  "edges": [
    { "id": "e1", "source": "t1", "target": "n1" },
    { "id": "e2", "source": "n1", "target": "n2" },
    { "id": "e3", "source": "n2", "target": "n3" },
    { "id": "e4", "source": "n3", "target": "o1" }
  ]
}
```

### Template 3: Quality Review Loop ← *feedback loop demonstration*

```json
{
  "id": "quality-review-loop-v1",
  "name": "Quality Review Loop",
  "description": "Draft Writer produces content; Critic scores it; if score < 7, loops back to Writer (max 3 iterations). Demonstrates a genuine feedback loop with a backward edge.",
  "tags": ["feedback-loop", "quality", "cycle"],
  "nodes": [
    { "id": "t1",  "type": "trigger",   "label": "Start",         "config": { "triggerType": "manual" },                                                           "position": { "x": 80,   "y": 250 } },
    { "id": "n1",  "type": "agent",     "label": "Draft Writer",  "config": { "agentId": "__WRITER__", "maxLoopIterations": 3 },                                   "position": { "x": 320,  "y": 250 } },
    { "id": "n2",  "type": "agent",     "label": "Critic",        "config": { "agentId": "__CRITIC__" },                                                           "position": { "x": 580,  "y": 250 } },
    { "id": "c1",  "type": "condition", "label": "Score ≥ 7?",    "config": { "expression": "state.metadata.score >= 7 || state.metadata.loop_count >= 3" },       "position": { "x": 820,  "y": 250 } },
    { "id": "o1",  "type": "output",    "label": "Final Output",  "config": { "format": "text" },                                                                  "position": { "x": 1060, "y": 150 } }
  ],
  "edges": [
    { "id": "e1", "source": "t1", "target": "n1" },
    { "id": "e2", "source": "n1", "target": "n2" },
    { "id": "e3", "source": "n2", "target": "c1" },
    {
      "id": "e4", "source": "c1", "target": "o1",
      "condition": "state.metadata.score >= 7 || state.metadata.loop_count >= 3",
      "label": "Pass ✓"
    },
    {
      "id": "e5", "source": "c1", "target": "n1",
      "condition": "state.metadata.score < 7 && state.metadata.loop_count < 3",
      "label": "Revise ↩",
      "is_backward_edge": true
    }
  ]
}
```

**Key design notes:**
- `is_backward_edge: true` on `e5` (the stored/template key; the Angular canvas service uses the camelCase `isBackwardEdge`) tells the canvas to render it as a **dashed amber arc** looping back, visually distinct from forward edges
- `maxLoopIterations: 3` in the Writer node config is enforced by the CrewAI Flow loop guard in `flow_builder.py`: once `state.metadata["loop_count"] >= maxLoopIterations`, the looping node is skipped regardless of score
- The condition expression (e.g. `state.metadata.score >= 7 || state.metadata.loop_count >= 3`) is translated to Python and evaluated against the flow state in `_eval_condition`
- The backward-edge node increments `state.metadata["loop_count"]` on each pass, which is the absolute safety net

---

### Template 2: Multi-Channel Customer Support Bot

```json
{
  "id": "support-bot-v1",
  "name": "Multi-Channel Customer Support Bot",
  "description": "Handles Telegram or WhatsApp messages with triage → conditional routing → response",
  "tags": ["telegram", "whatsapp", "support", "conditional"],
  "nodes": [
    { "id": "t1",  "type": "trigger",   "label": "Channel Trigger",       "config": { "triggerType": "channel" },     "position": { "x": 80,   "y": 280 } },
    { "id": "n1",  "type": "agent",     "label": "Triage Agent",          "config": { "agentId": "__TRIAGE__" },      "position": { "x": 320,  "y": 280 } },
    { "id": "c1",  "type": "condition", "label": "Is Technical?",         "config": { "expression": "state.metadata.category === 'technical'" }, "position": { "x": 580, "y": 280 } },
    { "id": "n2",  "type": "agent",     "label": "Technical Specialist",  "config": { "agentId": "__TECHNICAL__" },   "position": { "x": 820,  "y": 160 } },
    { "id": "n3",  "type": "agent",     "label": "General Assistant",     "config": { "agentId": "__GENERAL__" },     "position": { "x": 820,  "y": 400 } },
    { "id": "n4",  "type": "agent",     "label": "Response Composer",     "config": { "agentId": "__COMPOSER__" },    "position": { "x": 1060, "y": 280 } },
    { "id": "o1",  "type": "output",    "label": "Send Reply",            "config": { "format": "text", "channel": "source" }, "position": { "x": 1300, "y": 280 } }
  ],
  "edges": [
    { "id": "e1", "source": "t1",  "target": "n1" },
    { "id": "e2", "source": "n1",  "target": "c1" },
    { "id": "e3", "source": "c1",  "target": "n2", "condition": "state.metadata.category === 'technical'", "label": "Technical" },
    { "id": "e4", "source": "c1",  "target": "n3", "condition": "state.metadata.category !== 'technical'", "label": "General" },
    { "id": "e5", "source": "n2",  "target": "n4" },
    { "id": "e6", "source": "n3",  "target": "n4" },
    { "id": "e7", "source": "n4",  "target": "o1" }
  ]
}
```

---

## 8. Extension Points

### Adding a New Tool
1. `backend/src/tools/<name>.py` — implement a CrewAI/LangChain `@tool`
2. Register it in `backend/src/tools/registry.py` (`TOOL_REGISTRY`)
3. Add the ID to the `TOOL_IDS` Literal in `backend/src/agents/schemas.py`

### Adding a New Messaging Channel
1. `backend/src/channels/adapters/<name>.py` — implement `BaseChannelAdapter`
2. Wire routing in `channels/routing_service.py` and add a route/handler in `channels/router.py`
3. Add the channel type to `AgentChannel` and (if live) reconnect it in `channels/manager.py`

### Adding a New Workflow Template
1. `backend/src/workflows/templates/<name>.py` — export a template dict
2. Register it in `backend/src/workflows/template_service.py` (`_ALL_TEMPLATES`)

### Adding a New AI Model Provider
1. `backend/src/runtime/agent_factory.py` — add a `model.startswith(...)` branch in `build_llm`
2. Add new model IDs to the `ModelId` enum (`agents/schemas.py`) and `MODEL_CATALOG`
3. Add the environment variable for the new provider's API key
4. Models appear automatically in the agent form model dropdown

---

*© 2025 Nikhil Jha — Proprietary & Confidential. All rights reserved.*
