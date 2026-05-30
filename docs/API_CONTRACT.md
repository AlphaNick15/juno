<!--
  ╔══════════════════════════════════════════════════════════════════════════╗
  ║                        PROPRIETARY & CONFIDENTIAL                        ║
  ║  © 2025 Nikhil Jha. All rights reserved.                                ║
  ╚══════════════════════════════════════════════════════════════════════════╝
-->

# API Contract
## JUNO — AI Agent Orchestration Platform
**Version:** 1.0.0 | **Date:** 2025-05-25  
**Base URL:** `http://localhost:8000/api/v1`  
**Content-Type:** `application/json`

> All field names in request/response bodies use **snake_case** (e.g. `system_prompt`, `model_provider`, `total_tokens`). The examples below reflect that convention.

---

## Global Response Envelope

```json
// Success
{ "success": true, "data": { ... } }

// Paginated
{ "success": true, "data": [...], "pagination": { "page": 1, "limit": 20, "total": 100, "total_pages": 5 } }

// Error
{ "success": false, "error": { "code": "AGENT_NOT_FOUND", "message": "...", "details": {} } }
```

---

## 1. Agents API

### `GET /agents`
List agents with pagination. Returns a compact summary per agent.

**Query Params:** `page`, `limit`, `status` (idle|running|error), `search`

**Response 200:**
```json
{
  "success": true,
  "data": [
    {
      "id": "550e8400-...",
      "name": "Web Researcher",
      "role": "Searches the web for accurate information",
      "model": "gpt-4o",
      "model_provider": "openai",
      "status": "idle",
      "tools": ["web_search", "calculator"],
      "created_at": "2025-05-25T09:00:00Z"
    }
  ],
  "pagination": { "page": 1, "limit": 20, "total": 3, "total_pages": 1 }
}
```

> `model_provider` is a computed field derived from the model id (not stored). The list endpoint does not embed channels or memory config — fetch a single agent via `GET /agents/{id}` for the full object.

---

### `POST /agents`
Create a new agent.

**Request Body:**
```json
{
  "name": "Support Assistant",
  "role": "Handles customer support requests with empathy and precision",
  "personality": "professional, warm, and concise",
  "system_prompt": "You are a helpful customer support agent. Be concise, friendly, and accurate. If you don't know something, say so clearly.",
  "model": "claude-3-5-sonnet-20241022",
  "tools": ["web_search", "calculator"],
  "memory_config": {
    "enabled": true,
    "type": "persistent",
    "max_context_tokens": 4096,
    "summarize_at": 3072
  },
  "schedule_config": {
    "enabled": false,
    "cron_expression": "0 9 * * 1-5",
    "timezone": "UTC",
    "input_payload": null
  },
  "interaction_rules": {
    "max_turns": 10,
    "temperature": 0.7,
    "max_tokens": 2048,
    "top_p": 1.0,
    "stream_output": true
  },
  "guardrails": {
    "content_filter_enabled": true,
    "max_cost_per_run_usd": 0.50,
    "rate_limit_rpm": 20,
    "allowed_topics": [],
    "blocked_topics": ["violence", "illegal activities"]
  },
  "skills": [
    {
      "id": "empathetic_response",
      "name": "Empathetic Response",
      "description": "Respond with empathy first",
      "instructions": "Always acknowledge the user's feelings before providing a solution."
    }
  ]
}
```

**Validation Rules:**
- `name`: required, 1–255 chars
- `role`: required, 1–500 chars
- `personality`: required, 1–500 chars
- `system_prompt`: required, 10–10000 chars
- `model`: required, must be a valid `ModelId` (OpenAI or Anthropic) — defaults to `gpt-4o`
- `interaction_rules.temperature`: 0.0–2.0
- `guardrails.max_cost_per_run_usd`: 0.01–100.0
- `skills[].id`, `skills[].name`, `skills[].description`, `skills[].instructions`: all required

> `schedule_config` is optional. When `enabled: true` with a valid `cron_expression`, the `celery-beat` service dispatches a scheduled run each time the cron matches (minute granularity).

**Response 201:** Full agent object

**Errors:** `400 VALIDATION_ERROR`, `409 AGENT_NAME_EXISTS`, `422 MODEL_PROVIDER_KEY_MISSING`

---

### `GET /agents/{id}`
Get single agent (full config). Returns the full `AgentResponse` including `personality`, `system_prompt`, `memory_config`, `schedule_config`, `interaction_rules`, `guardrails`, `skills`, and the computed `model_provider`.

**Response 200:** Full agent object.

---

### `PUT /agents/{id}`
Update agent. All body fields are optional — only the fields you send are updated (partial update).

**Response 200:** Updated agent object

---

### `DELETE /agents/{id}`
**Response 204** | Errors: `404`, `409 AGENT_IN_USE`

---

### `POST /agents/{id}/start`
Start a standalone agent run.

**Request Body:** `{ "input": "Your question here", "context_override": {} }`

**Response 200:**
```json
{ "success": true, "data": { "execution_id": "exec-uuid", "agent_id": "...", "status": "running" } }
```

---

### `POST /agents/{id}/stop`
**Response 200:** `{ "success": true, "data": { "agent_id": "...", "status": "idle" } }`

---

### `GET /agents/{id}/memory`
**Response 200:** `{ "success": true, "data": { "agent_id": "...", "snapshots": [...] } }`

---

### `DELETE /agents/{id}/memory`
**Response 200:** `{ "success": true, "data": { "agent_id": "...", "cleared_snapshots": 3 } }`

---

## 2. Models API

### `GET /models`
Returns all available models grouped by provider, with availability flags. Wrapped in the standard `{ "success": true, "data": { ... } }` envelope.

**Response 200 (`data`):**
```json
{
  "models": {
    "openai": [
      { "id": "gpt-4o",        "display_name": "GPT-4o",        "input_cost": 0.005,  "output_cost": 0.015,  "available": true },
      { "id": "gpt-4o-mini",   "display_name": "GPT-4o Mini",   "input_cost": 0.00015,"output_cost": 0.0006, "available": true },
      { "id": "gpt-4-turbo",   "display_name": "GPT-4 Turbo",   "input_cost": 0.010,  "output_cost": 0.030,  "available": true },
      { "id": "gpt-3.5-turbo", "display_name": "GPT-3.5 Turbo", "input_cost": 0.0005, "output_cost": 0.0015, "available": true }
    ],
    "anthropic": [
      { "id": "claude-3-5-sonnet-20241022", "display_name": "Claude 3.5 Sonnet", "input_cost": 0.003,   "output_cost": 0.015,   "available": true },
      { "id": "claude-3-haiku-20240307",    "display_name": "Claude 3 Haiku",    "input_cost": 0.00025, "output_cost": 0.00125, "available": true },
      { "id": "claude-3-opus-20240229",     "display_name": "Claude 3 Opus",     "input_cost": 0.015,   "output_cost": 0.075,   "available": true }
    ]
  },
  "provider_status": {
    "openai": "available",
    "anthropic": "available"
  }
}
```

> `available` reflects whether the corresponding API key is configured. `provider_status` is `"available"` when the key is set, otherwise `"key_missing"`. Costs are USD per 1,000 tokens.

---

## 3. Workflows API

### `GET /workflows`
**Query Params:** `page`, `limit`, `status` (draft|active|inactive), `search`

---

### `POST /workflows`
**Request Body:**
```json
{
  "name": "My Research Pipeline",
  "description": "...",
  "nodes": [
    { "id": "t1", "type": "trigger",   "label": "Start", "config": { "triggerType": "manual" }, "position": { "x": 80, "y": 200 } },
    { "id": "n1", "type": "agent",     "label": "Researcher", "config": { "agentId": "agent-uuid" }, "position": { "x": 320, "y": 200 } },
    { "id": "o1", "type": "output",    "label": "Done",  "config": { "format": "text" },             "position": { "x": 560, "y": 200 } }
  ],
  "edges": [
    { "id": "e1", "source": "t1", "target": "n1" },
    { "id": "e2", "source": "n1", "target": "o1" }
  ]
}
```

**Response 201:** Created workflow

---

### `GET /workflows/:id`
Full workflow definition (nodes, edges, all configs).

---

### `PUT /workflows/:id`
Update workflow definition.

---

### `DELETE /workflows/:id`
**Response 204**

---

### `POST /workflows/{id}/execute`
Trigger a workflow execution. Returns immediately; the run continues in a background task. Subscribe to WS room `execution:<id>` for real-time updates.

**Request Body:** `{ "input": { "query": "Summarize LLM advances in 2025" } }`

**Response 200:**
```json
{
  "success": true,
  "data": {
    "execution_id": "exec-uuid",
    "workflow_id": "wf-uuid",
    "status": "pending",
    "started_at": "2025-05-25T10:00:00Z",
    "websocket_room": "execution:exec-uuid"
  }
}
```

---

### `GET /workflows/{id}/executions`
Paginated execution history. **Query Params:** `page`, `limit`. Each item: `id`, `status`, `started_at`, `completed_at`, `total_tokens`, `estimated_cost_usd`.

---

### `GET /workflows/templates`
List the built-in workflow templates.

**Response 200:**
```json
{
  "success": true,
  "data": [
    {
      "id": "research-report-v1",
      "name": "Research & Report Pipeline",
      "description": "A 3-agent pipeline: Web Researcher gathers information, Content Analyst synthesizes it, Report Writer formats a final document.",
      "tags": ["research", "automation", "reporting"],
      "node_count": 5,
      "agent_slots": ["researcher", "analyst", "reporter"]
    },
    {
      "id": "support-bot-v1",
      "name": "Multi-Channel Customer Support Bot",
      "description": "Triage + conditional routing + response composition.",
      "tags": ["telegram", "whatsapp", "support", "conditional"],
      "node_count": 7,
      "agent_slots": ["triage", "technical", "general", "composer"]
    },
    {
      "id": "quality-review-loop-v1",
      "name": "Quality Review Loop",
      "description": "Draft Writer + Critic with a backward edge that loops until score ≥ 7 or 3 iterations.",
      "tags": ["feedback-loop", "quality", "cycle", "review"],
      "node_count": 4,
      "agent_slots": ["writer", "critic"]
    }
  ]
}
```

---

### `GET /workflows/templates/{template_id}`
Return the full template definition — including `nodes` and `edges` — so the frontend canvas can render it. Also includes `id`, `name`, `description`, `tags`, `agent_slots`.

**Errors:** `404 TEMPLATE_NOT_FOUND`

---

### `POST /workflows/from-template`
**Request Body:**
```json
{
  "template_id": "research-report-v1",
  "name": "My Research Pipeline",
  "agent_mappings": {
    "researcher": "agent-uuid-1",
    "analyst": "agent-uuid-2",
    "reporter": "agent-uuid-3"
  }
}
```

> `agent_mappings` keys are the lowercased slot keys (e.g. `researcher`). The template stores placeholders as `__RESEARCHER__`; they are resolved to the real agent UUID at instantiation.

**Response 201:** Created workflow with agent IDs resolved

---

## 4. Executions API

> Execution endpoints live under the **monitoring** router, so they are prefixed with `/monitoring`.

### `GET /monitoring/executions/{id}`
**Response 200:**
```json
{
  "success": true,
  "data": {
    "id": "exec-uuid",
    "workflow_id": "wf-uuid",
    "status": "completed",
    "input": { "query": "..." },
    "output": { "report": "..." },
    "started_at": "...",
    "completed_at": "...",
    "metrics": {
      "total_tokens": 4532,
      "prompt_tokens": 3210,
      "completion_tokens": 1322,
      "estimated_cost_usd": 0.0423
    },
    "error_message": null
  }
}
```

**Errors:** `404 EXECUTION_NOT_FOUND`

---

### `GET /monitoring/executions/{id}/messages`
Returns messages ordered by timestamp. `fromAgent`/`toAgent` are `{ id, name }` objects (or `null`).

**Response 200:**
```json
{
  "success": true,
  "data": [
    {
      "id": "msg-uuid",
      "fromAgent": { "id": "a1", "name": "Web Researcher" },
      "toAgent":   { "id": "a2", "name": "Content Analyst" },
      "channel": "internal",
      "role": "assistant",
      "content": "I found 5 relevant papers: ...",
      "token_count": 250,
      "timestamp": "2025-05-25T10:01:00Z"
    },
    {
      "id": "msg-uuid-2",
      "fromAgent": null,
      "toAgent":   { "id": "a1", "name": "Support Bot" },
      "channel": "whatsapp",
      "role": "user",
      "content": "Can you help me with my order?",
      "token_count": 12,
      "timestamp": "2025-05-25T10:01:05Z"
    }
  ]
}
```

---

### `GET /monitoring/executions/{id}/logs`
**Query Params:** `level` (filter by log level)

Each item: `id`, `agent_id`, `level`, `message`, `metadata`, `timestamp`.

---

## 5. Channels API

### `GET /channels`
List channels, newest first. **Query Params:** `agent_id` (optional — filter to one agent).

Sensitive tokens are masked in `config.bot_token`; only safe config fields (`phone_number`, masked `bot_token`) are returned.

**Response 200:**
```json
{
  "success": true,
  "data": [
    {
      "id": "ch-uuid-0",
      "agent_id": "agent-uuid",
      "channel_type": "mock",
      "is_active": true,
      "status": "active",
      "config": { "phone_number": null, "bot_token": null },
      "created_at": "..."
    },
    {
      "id": "ch-uuid-1",
      "agent_id": "agent-uuid",
      "channel_type": "telegram",
      "is_active": true,
      "status": "active",
      "config": { "phone_number": null, "bot_token": "7123****" },
      "created_at": "..."
    },
    {
      "id": "ch-uuid-2",
      "agent_id": "agent-uuid",
      "channel_type": "whatsapp",
      "is_active": true,
      "status": "authenticated",
      "config": { "phone_number": "+1234567890", "bot_token": null },
      "created_at": "..."
    }
  ]
}
```

---

### `POST /channels/mock/send`
Send a test message directly to an agent via the Mock Channel. **No external service required.** This is the primary demo path for local development.

**Request Body:**
```json
{ "agent_id": "agent-uuid", "message": "What is quantum computing?" }
```

**Response 200:**
```json
{
  "success": true,
  "data": {
    "user_message": "What is quantum computing?",
    "agent_response": "Quantum computing is a type of computation that...",
    "execution_id": "exec-uuid",
    "agent_id": "agent-uuid",
    "tokens": { "prompt": 285, "completion": 127, "total": 412 },
    "cost_usd": 0.0031
  }
}
```

---

### `POST /channels`
Register a channel for an agent. Accepts a raw JSON body with `agent_id`, `channel_type` (`mock` | `telegram` | `whatsapp`), and a `config` object. All three types share the same response shape (fields are `null` when not applicable).

**Request Body (Mock — local dev):**
```json
{
  "agent_id": "agent-uuid",
  "channel_type": "mock",
  "config": { "label": "Local Test Channel" }
}
```

**Response 201 (Mock):**
```json
{
  "success": true,
  "data": {
    "id": "ch-uuid",
    "channel_type": "mock",
    "status": "active",
    "is_active": true,
    "websocket_room": null,
    "message": null,
    "send_endpoint": "POST /api/v1/channels/mock/send"
  }
}
```

---

**Request Body (Telegram):**
```json
{
  "agent_id": "agent-uuid",
  "channel_type": "telegram",
  "config": { "bot_token": "7123456789:AAG..." }
}
```

The `bot_token` is encrypted at rest. On registration the backend starts Telegram **polling** (development) and sets `status` to `active` (or `error` if the token is rejected). No webhook URL is required locally.

**Response 201 (Telegram):**
```json
{
  "success": true,
  "data": {
    "id": "ch-uuid",
    "channel_type": "telegram",
    "status": "active",
    "is_active": true,
    "websocket_room": null,
    "message": null,
    "send_endpoint": null
  }
}
```

---

**Request Body (WhatsApp):**
```json
{
  "agent_id": "agent-uuid",
  "channel_type": "whatsapp"
}
```

The channel record is committed immediately with `status: "pending_qr"`, then the Baileys session is started in the background so the client can subscribe to the WS room before the QR arrives.

**Response 201 (WhatsApp):**
```json
{
  "success": true,
  "data": {
    "id": "ch-uuid",
    "channel_type": "whatsapp",
    "status": "pending_qr",
    "is_active": false,
    "websocket_room": "whatsapp:ch-uuid",
    "message": "Subscribe to WS room 'whatsapp:<id>' for QR events",
    "send_endpoint": null
  }
}
```

After this, subscribe to WebSocket room `whatsapp:ch-uuid` to receive:
- `whatsapp:qr` — rendered QR code (base64 PNG data URL)
- `whatsapp:ready` — authenticated, with phone number
- `whatsapp:disconnected` — session ended

---

### `GET /channels/{id}/status`
**Response 200:**
```json
{
  "success": true,
  "data": {
    "channel_id": "ch-uuid",
    "type": "whatsapp",
    "status": "authenticated",
    "is_active": true
  }
}
```

**Errors:** `404` (channel not found)

---

### `DELETE /channels/{id}`
Remove channel. The live session is stopped **before** the record is deleted: WhatsApp calls the microservice `/disconnect` (logout + clears session files); Telegram stops polling. Failure to stop the session is logged but does not block deletion.

**Response 204**

---

### `POST /channels/{id}/reconnect`
For WhatsApp: restart the Baileys session. Reconnects from saved credentials when they're still valid (no re-scan); emits a new QR only if re-auth is needed. The session start runs in the background, so the response returns immediately. For non-WhatsApp channels the status is returned unchanged.

**Response 200:** `{ "success": true, "data": { "channel_id": "ch-uuid", "status": "pending_qr" } }`

---

### `POST /channels/telegram/webhook` ← Public (Telegram calls this in production)
Telegram delivers incoming messages here.

**Headers:** `X-Telegram-Bot-Api-Secret-Token: <secret>` (must equal `TELEGRAM_WEBHOOK_SECRET`, else `403`)  
**Request Body:** Standard Telegram `Update` object  
**Response 200:** `{ "ok": true }`

---

### WhatsApp Microservice Callbacks (internal)
These endpoints are POSTed by the Node.js `whatsapp-service`, authenticated with the `X-Service-Secret` header (must equal `WHATSAPP_SERVICE_SECRET`, else `403`). They are not called by the frontend.

| Route | Purpose |
|-------|---------|
| `POST /channels/whatsapp/incoming` | Inbound message `{ channel_id, sender_jid, text }` → routed to the agent in the background |
| `POST /channels/whatsapp/qr-event` | `{ channel_id, agent_id, qr }` → forwarded to the browser as `whatsapp:qr` |
| `POST /channels/whatsapp/ready-event` | `{ channel_id, agent_id, phone_number }` → sets channel `authenticated`, emits `whatsapp:ready` |
| `POST /channels/whatsapp/disconnect-event` | `{ channel_id, agent_id, reason }` → sets channel `disconnected`, emits `whatsapp:disconnected` |

---

## 6. Tools API

### `GET /tools`
Returns metadata for the five built-in tools. Each item: `id`, `name`, `description`, `requires_api_key`, and (for web_search) `note`.

**Response 200:**
```json
{
  "success": true,
  "data": [
    {
      "id": "web_search",
      "name": "Web Search",
      "description": "Search the web for current information",
      "requires_api_key": false,
      "note": "DuckDuckGo (free) or SerpAPI if key provided"
    },
    {
      "id": "calculator",
      "name": "Calculator",
      "description": "Safely evaluate mathematical expressions",
      "requires_api_key": false
    },
    {
      "id": "http_request",
      "name": "HTTP Request",
      "description": "Make HTTP GET/POST requests to external APIs",
      "requires_api_key": false
    },
    {
      "id": "code_executor",
      "name": "Code Executor",
      "description": "Execute Python code in a secure sandbox",
      "requires_api_key": false
    },
    {
      "id": "file_reader",
      "name": "File Reader",
      "description": "Read text files from the uploads directory",
      "requires_api_key": false
    }
  ]
}
```

---

## 7. Monitoring API

### `GET /monitoring/dashboard`
**Response 200:**
```json
{
  "success": true,
  "data": {
    "agents":     { "total": 5, "idle": 3, "running": 2, "error": 0 },
    "workflows":  { "total": 3, "active": 2 },
    "executions": { "running": 1, "completed_today": 12, "failed_today": 1 },
    "channels": { "mock": 1, "telegram": 2, "whatsapp": 1 },
    "costs": { "total_today_usd": 0.42 },
    "recent_executions": [
      { "id": "exec-uuid", "status": "completed", "created_at": "...", "estimated_cost_usd": 0.0423 }
    ]
  }
}
```

> `channels` is a flat map of `channel_type → count` (grouped from the DB). `costs` reports today's total only.

---

## 8. WebSocket Events Reference (Socket.IO)

**Endpoint:** `ws://localhost:8000` (Socket.IO, mounted as an ASGI sub-app). WebSocket payloads use **camelCase** (unlike the REST bodies, which use snake_case).

### Client → Server

| Event | Payload | Description |
|-------|---------|-------------|
| `subscribe:execution` | `{ executionId }` | Join execution event room |
| `unsubscribe:execution` | `{ executionId }` | Leave room |
| `subscribe:whatsapp` | `{ channelId }` | Subscribe to WhatsApp QR + status events |

### Server → Client: Execution Events

| Event | Payload |
|-------|---------|
| `execution:started` | `{ executionId, workflowId, workflowName, startedAt }` |
| `execution:log` | `{ executionId, agentId, agentName, level, message, metadata, timestamp }` |
| `execution:message` | `{ executionId, fromAgent, toAgent, channel, content, role, tokenCount, timestamp }` |
| `execution:token` | `{ executionId, agentId, token }` (streaming) |
| `execution:metrics` | `{ executionId, totalTokens, promptTokens, completionTokens, estimatedCostUsd, provider }` |
| `execution:completed` | `{ executionId, output, metrics, durationMs }` |
| `execution:failed` | `{ executionId, error, partialOutput }` |
| `agent:status` | `{ agentId, status, updatedAt }` |

### Server → Client: WhatsApp Channel Events

| Event | Payload | When |
|-------|---------|------|
| `whatsapp:qr` | `{ agentId, channelId, qr: "data:image/png;base64,..." }` | New QR available (every ~20s until scan) |
| `whatsapp:ready` | `{ agentId, channelId, phoneNumber: "+1234567890" }` | Successfully authenticated |
| `whatsapp:disconnected` | `{ agentId, channelId, reason }` | Session ended (phone logged out, etc.) |

---

## 9. Error Codes Reference

| Code | HTTP | Description |
|------|------|-------------|
| `VALIDATION_ERROR` | 400 | Request body fails schema validation |
| `AGENT_NOT_FOUND` | 404 | Agent ID not found |
| `WORKFLOW_NOT_FOUND` | 404 | Workflow ID not found |
| `EXECUTION_NOT_FOUND` | 404 | Execution ID not found |
| `CHANNEL_NOT_FOUND` | 404 | Channel ID not found |
| `TEMPLATE_NOT_FOUND` | 404 | Template ID not found |
| `AGENT_NAME_EXISTS` | 409 | Duplicate agent name |
| `AGENT_IN_USE` | 409 | Agent is part of running execution |
| `CHANNEL_TYPE_EXISTS` | 409 | Agent already has a channel of this type |
| `WORKFLOW_INVALID` | 422 | Invalid graph (cycle, dangling edge, missing agent) |
| `EXECUTION_ALREADY_RUNNING` | 409 | Workflow already has active execution |
| `MODEL_PROVIDER_KEY_MISSING` | 422 | API key for selected model provider not configured |
| `WHATSAPP_SESSION_ACTIVE` | 409 | WhatsApp session already running for this agent |
| `WHATSAPP_NOT_AUTHENTICATED` | 409 | Cannot send — WhatsApp session not authenticated |
| `CHANNEL_WEBHOOK_FAILED` | 502 | Telegram webhook registration failed |
| `MODEL_API_ERROR` | 502 | LLM provider (OpenAI/Anthropic) API error |
| `TOOL_EXECUTION_ERROR` | 500 | Tool failed to execute |
| `COST_LIMIT_EXCEEDED` | 402 | Exceeded agent's per-run cost guardrail |
| `INTERNAL_SERVER_ERROR` | 500 | Unexpected server error |

---

*© 2025 Nikhil Jha — Proprietary & Confidential. All rights reserved.*
