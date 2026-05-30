<!--
  ╔══════════════════════════════════════════════════════════════════════════╗
  ║                        PROPRIETARY & CONFIDENTIAL                        ║
  ║                                                                          ║
  ║  This document and all associated materials are the exclusive property   ║
  ║  of the author. All rights reserved. No portion of this document may be  ║
  ║  reproduced, copied, redistributed, published, or used to train AI/ML    ║
  ║  models without prior written permission from the author.                ║
  ║                                                                          ║
  ║  © 2025 Nikhil Jha. Unauthorized use is strictly prohibited.            ║
  ╚══════════════════════════════════════════════════════════════════════════╝
-->

# Product Requirements Document (PRD)
## JUNO — AI Agent Orchestration Platform
**Version:** 1.1.0  
**Date:** 2025-05-25  
**Author:** Nikhil Jha  
**Status:** Approved for Implementation

---

## 1. Executive Summary

JUNO is a full-stack AI Agent Orchestration Platform that enables users to create, configure, and deploy autonomous AI agents that collaborate in multi-agent workflows to complete complex tasks. The platform provides a visual workflow builder, real-time monitoring, persistent memory, and integration with two external messaging channels — **Telegram** and **WhatsApp** — so humans can interact with agents conversationally through the channel of their choice. Agents may use models from both **OpenAI** (GPT-4o, GPT-4, GPT-3.5-turbo) and **Anthropic** (Claude 3.5 Sonnet, Claude 3 Haiku, Claude 3 Opus).

---

## 2. Problem Statement

Modern AI development requires orchestrating multiple specialized AI agents that must:
- Operate autonomously with distinct personalities, roles, and capabilities
- Communicate asynchronously and coordinate to complete multi-step tasks
- Be configurable without code — via visual UI
- Be reachable from external channels (Telegram **and** WhatsApp)
- Support multiple LLM providers without lock-in
- Provide full observability: logs, cost tracking, message history

---

## 3. Goals & Non-Goals

### Goals
| # | Goal | Priority |
|---|------|----------|
| G1 | Full Agent CRUD with 10+ configurable dimensions | Must Have |
| G2 | Visual drag-and-drop workflow builder with conditions and feedback loops | Must Have |
| G3 | Real **CrewAI** runtime executing real agent logic (Agents + Crews + Flows) | Must Have |
| G4 | **Telegram** bot integration for conversational human-agent interaction | Must Have |
| G5 | **WhatsApp** integration (QR-scan auth, no Meta Business account required) | Must Have |
| G6 | **OpenAI** model support (GPT-4o, GPT-4-turbo, GPT-3.5-turbo) | Must Have |
| G7 | **Anthropic** model support (Claude 3.5 Sonnet, Claude 3 Haiku, Claude 3 Opus) | Must Have |
| G8 | Asynchronous workflow execution: HTTP returns `202 Accepted` immediately; CrewAI runs in background via FastAPI `BackgroundTask`; Redis broadcasts events to monitoring | Must Have |
| G9 | Persistent memory per agent via **CrewAI built-in memory** (short-term + long-term); snapshots persisted to PostgreSQL `agent_memory_snapshots` for UI visibility | Must Have |
| G10 | Real-time monitoring dashboard (logs, messages, token & cost metrics) | Must Have |
| G11 | At least 2 pre-built workflow templates | Must Have |
| G12 | Single-command local setup (`./setup.sh`) | Must Have |
| G13 | Docker Compose full-stack orchestration | Must Have |

### Non-Goals
- Cloud deployment / managed hosting (optional, out of scope for v1)
- Voice interfaces
- Multi-tenancy / authentication beyond a single admin user
- Fine-tuning models
- Mobile native apps
- Meta WhatsApp Cloud API (requires business verification — not needed; we use Baileys)

---

## 4. User Personas

### Persona 1: "The Builder" (Primary)
- **Who:** AI engineer / developer building autonomous agent pipelines
- **Need:** Quickly compose multi-agent workflows, test them, iterate
- **Uses:** Workflow builder, agent CRUD, run/monitor executions

### Persona 2: "The Telegram End User" (Secondary)
- **Who:** Business user or stakeholder on Telegram
- **Need:** Chat with a smart assistant via Telegram that orchestrates tasks behind the scenes
- **Uses:** Telegram chat → triggers agent workflows

### Persona 3: "The WhatsApp End User" (Secondary)
- **Who:** Business user or stakeholder on WhatsApp
- **Need:** Same as Telegram user but via their preferred WhatsApp channel
- **Uses:** WhatsApp chat → triggers agent workflows

### Persona 4: "The Observer" (Tertiary)
- **Who:** Engineering manager or auditor
- **Need:** Visibility into what agents are doing, cost tracking
- **Uses:** Live monitoring dashboard, execution logs

---

## 5. Functional Requirements

### 5.1 Agent Management (CRUD)

| ID | Requirement | Priority |
|----|-------------|----------|
| FR-1 | Create agent with name, role description, system prompt | P0 |
| FR-1b | Configure agent **personality**: a short tone/style descriptor (e.g., "professional and concise", "friendly and empathetic") that is prepended to the system prompt at runtime. Named explicitly to satisfy the requirement dimension. | P0 |
| FR-2 | Select AI model from **OpenAI**: GPT-4o, GPT-4o-mini, GPT-4-turbo, GPT-3.5-turbo | P0 |
| FR-3 | Select AI model from **Anthropic**: Claude 3.5 Sonnet, Claude 3 Haiku, Claude 3 Opus | P0 |
| FR-4 | Model selector groups by provider (OpenAI / Anthropic) with cost indicators | P0 |
| FR-5 | Assign built-in tools: `web_search`, `calculator`, `http_request`, `code_executor`, `file_reader` | P0 |
| FR-6 | Assign external channel: **Telegram** (bot token) or **WhatsApp** (linked phone session) | P0 |
| FR-7 | An agent may have at most one Telegram channel and/or one WhatsApp channel | P0 |
| FR-8 | Configure memory: enabled/disabled, type (session/persistent), max context tokens | P0 |
| FR-9 | Configure schedule: cron expression or manual | P1 |
| FR-10 | Configure skills: named capability blocks | P1 |
| FR-11 | Configure interaction rules: temperature, max_tokens, top_p, max_turns | P0 |
| FR-12 | Configure guardrails: content filter, per-run cost cap, rate limits, topic allowlist/blocklist | P1 |
| FR-13 | View/edit agent memory (conversation history snapshot) | P1 |
| FR-14 | Start / Stop / Pause individual agents | P0 |

### 5.2 Visual Workflow Builder

| ID | Requirement | Priority |
|----|-------------|----------|
| FR-15 | Drag-and-drop canvas to place agent nodes (Angular CDK + custom SVG) | P0 |
| FR-16 | Connect nodes with directed bezier-curve edges | P0 |
| FR-17 | Add **conditional edges** with JavaScript expression-based routing (e.g., `state.score >= 7`) | P0 |
| FR-18 | Add **backward edges** (feedback loops): an edge whose target is a node earlier in the graph, creating a cycle | P0 |
| FR-19 | Node types: Trigger, Agent, Condition, Output | P0 |
| FR-20 | Cycle detection: canvas must visually distinguish backward edges (dashed/curved) from forward edges | P0 |
| FR-21 | Loop guard: each agent node config exposes `maxLoopIterations` (default: 3) — the runtime enforces it to prevent infinite loops | P0 |
| FR-22 | Pan the canvas by click-and-drag on empty space | P0 |
| FR-23 | Zoom with mouse wheel; zoom controls in toolbar | P0 |
| FR-24 | Click node → right-side inspector panel shows editable config | P0 |
| FR-25 | Click edge → shows edge label, condition expression, and loop guard toggle | P0 |
| FR-26 | Delete selected node or edge (Delete key + button) | P0 |
| FR-27 | Save / Load workflow definitions | P0 |
| FR-28w | Load from pre-built templates | P0 |
| FR-29w | Execute workflow manually with custom input payload | P0 |
| FR-30w | Real-time execution overlay: active node highlighted; loop iteration counter shown on cycled nodes | P1 |

### 5.3 Pre-Built Workflow Templates

**Template 1: Research & Report Pipeline**
- `Trigger` → `Web Researcher Agent` → `Content Analyst Agent` → `Report Writer Agent` → `Output`
- Demonstrates: linear multi-agent chaining, tool use (web_search + calculator)

**Template 2: Multi-Channel Customer Support Bot**
- `Telegram/WhatsApp Trigger` → `Triage Agent` → `[Condition: technical/general]` → `Technical Specialist` OR `General Assistant` → `Response Composer` → `Channel Reply`
- Demonstrates: conditional routing, external channel integration

**Template 3: Quality Review Loop** ← *dedicated feedback loop demonstration*
- `Trigger` → `Draft Writer Agent` → `Critic Agent` → `[Condition: score ≥ 7]` → if pass: `Output`; if fail: **back to `Draft Writer Agent`** (loop, max 3 iterations)
- Demonstrates: **genuine feedback loop** (backward edge creating a cycle), loop iteration guard, quality gate pattern

### 5.4 Mock Channel (Local Development)

| ID | Requirement | Priority |
|----|-------------|----------|
| FR-28 | **Mock Channel adapter** available for local development — no external service, no phone, no API key required | P0 |
| FR-29 | UI panel: "Send Test Message" text input + "Send" button on any agent with a Mock Channel configured | P0 |
| FR-30 | Mock message is sent via `POST /api/v1/channels/mock/send` and processed identically to a real channel message | P0 |
| FR-31 | Agent response is returned in the same API response and displayed in the UI in real time (WebSocket) | P0 |
| FR-32 | Full message history for mock conversations persisted and visible in Monitoring UI | P0 |
| FR-33 | Mock channel is the **default channel for local demo** — no external credentials needed | P0 |

### 5.5 Messaging Channel Integration — Telegram (Production)

| ID | Requirement | Priority |
|----|-------------|----------|
| FR-34 | Configure Telegram bot token in agent settings | P0 |
| FR-35 | **Polling mode** when `ENVIRONMENT=development` — polls Telegram API locally, no public URL or ngrok needed; polling channels are re-established on backend startup | P0 |
| FR-36 | **Webhook mode** when `ENVIRONMENT=production` — registers `setWebhook` to a public HTTPS URL | P1 |
| FR-37 | Route Telegram messages to the assigned agent | P0 |
| FR-38 | Send agent response back to Telegram user | P0 |
| FR-39 | Persist Telegram conversation history (session per chat_id) | P0 |
| FR-40 | Show Telegram conversation history in Monitoring UI | P0 |

### 5.6 Messaging Channel Integration — WhatsApp (Production)

| ID | Requirement | Priority |
|----|-------------|----------|
| FR-41 | Display WhatsApp QR code in the UI when channel is being configured | P0 |
| FR-42 | Stream QR code updates to UI via WebSocket until authenticated | P0 |
| FR-43 | User scans QR with WhatsApp mobile app to authenticate | P0 |
| FR-44 | Show "Connected" status with linked phone number after auth | P0 |
| FR-45 | Persist WhatsApp session (no need to re-scan on restart) | P0 |
| FR-46 | Receive incoming WhatsApp messages (**direct 1:1 chats only** — groups/broadcast ignored); only messages starting with the trigger word (`WHATSAPP_TRIGGER_WORD`, default `@junobot`) are processed, and the trigger is stripped before routing | P0 |
| FR-47 | Route WhatsApp messages to the assigned agent | P0 |
| FR-48 | Send agent response back to WhatsApp user | P0 |
| FR-49 | Persist WhatsApp conversation history per sender | P0 |
| FR-50 | Show WhatsApp conversation history in Monitoring UI | P0 |
| FR-51 | Disconnect/logout WhatsApp channel from UI | P0 |

### 5.7 Agent Runtime (CrewAI)

| ID | Requirement | Priority |
|----|-------------|----------|
| FR-46 | Execute agent logic using **CrewAI** — sequential workflows via `Crew`, conditional/loop workflows via `CrewAI Flow` | P0 |
| FR-47 | Support OpenAI models via `langchain-openai` (`ChatOpenAI`) | P0 |
| FR-48 | Support Anthropic models via `langchain-anthropic` (`ChatAnthropic`) | P0 |
| FR-49 | Model routed at runtime: `ChatOpenAI` if model starts with `gpt-`, `ChatAnthropic` if starts with `claude-` | P0 |
| FR-50 | Asynchronous execution: `POST /workflows/:id/execute` returns `202` immediately; crew runs in `BackgroundTask`; events broadcast via Socket.IO | P0 |
| FR-51 | Persistent memory: CrewAI `memory=True` activates short/long-term memory; snapshots saved to `agent_memory_snapshots` table | P0 |
| FR-52 | Execute real tools (not mocked): web_search, calculator, http_request, code_executor, file_reader | P0 |
| FR-53 | Stream agent token output to UI via Socket.IO `execution:token` event (LangChain streaming callback) | P1 |

### 5.8 Live Monitoring

| ID | Requirement | Priority |
|----|-------------|----------|
| FR-54 | Real-time log stream per execution (WebSocket) | P0 |
| FR-55 | Inter-agent message log with timestamps | P0 |
| FR-56 | Token usage per agent turn | P0 |
| FR-57 | Estimated cost per execution (OpenAI + Anthropic pricing tables) | P0 |
| FR-58 | Execution status: pending → running → completed/failed | P0 |
| FR-59 | WhatsApp QR code stream events visible in channel status panel | P0 |
| FR-60 | Historical execution list with search/filter | P1 |

---

## 6. Non-Functional Requirements

| ID | Requirement | Target |
|----|-------------|--------|
| NFR-1 | Single setup command (`./setup.sh`) boots entire stack | < 5 min cold start |
| NFR-2 | API response time (CRUD operations) | < 200ms p95 |
| NFR-3 | WebSocket log delivery latency | < 500ms |
| NFR-4 | Telegram message round-trip | < 5s |
| NFR-5 | WhatsApp message round-trip | < 5s |
| NFR-6 | Frontend initial load | < 3s on localhost |
| NFR-7 | Test coverage on critical paths | ≥ 80% |
| NFR-8 | All secrets via environment variables | 100% |
| NFR-9 | WhatsApp session persists across backend restarts | Required |

---

## 7. User Stories

### US-1: Create a Research Agent (OpenAI)
> As a builder, I create a "Web Researcher" agent using GPT-4o with web_search tool and persistent memory.

### US-2: Create a Support Agent (Anthropic)
> As a builder, I create a "Support Assistant" agent using Claude 3.5 Sonnet with a Telegram channel configured.

### US-3: Chat via Telegram
> As a Telegram user, I send a message to the bot and receive an intelligent response generated by the assigned agent.

### US-4: Chat via WhatsApp
> As a WhatsApp user, I scan the QR code in the platform UI with my phone, then message the number. The assigned agent responds within seconds.

### US-5: Build a Multi-Agent Workflow
> As a builder, I compose a 3-agent workflow on the visual canvas connecting Researcher → Analyst → Reporter.

### US-6: Monitor a Running Execution
> As a builder, I watch a live execution and see each agent's messages, tool calls, token counts, and cost in real time via the WebSocket-powered log stream.

---

## 8. Impact Metrics

| Metric | Target |
|--------|--------|
| Configurable dimensions per agent | ≥ 10 |
| LLM providers supported | 2 (OpenAI + Anthropic) |
| External channels supported | 2 (Telegram + WhatsApp) |
| Time from zero to working multi-agent workflow | < 10 minutes |
| End-to-end task completion rate | ≥ 95% in demo scenarios |
| Agent-to-agent message reliability | 99% |

---

## 9. Release Milestones

| Milestone | Deliverables |
|-----------|-------------|
| M1 – Foundation | DB schema, backend scaffold, Docker Compose, Angular shell |
| M2 – Agent CRUD | Full agent management API + Angular agent form UI (both providers) |
| M3 – Runtime | CrewAI (Crews + Flows) + OpenAI + Anthropic + tool execution |
| M4 – Workflows | Visual canvas builder (CDK+SVG) + execution engine |
| M5 – Channels | Mock channel + Telegram (polling dev / webhook prod) + WhatsApp QR session end-to-end |
| M6 – Monitoring | Real-time WebSocket logs, cost tracking UI |
| M7 – Polish | Templates, tests, docs, README, demo |

---

*© 2025 Nikhil Jha — Proprietary & Confidential. All rights reserved.*
