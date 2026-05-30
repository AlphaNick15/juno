<!--
  ╔══════════════════════════════════════════════════════════════════════════╗
  ║                        PROPRIETARY & CONFIDENTIAL                        ║
  ║  © 2025 Nikhil Jha. All rights reserved.                                ║
  ╚══════════════════════════════════════════════════════════════════════════╝
-->

# Demo Workflows Guide
## JUNO — AI Agent Orchestration Platform

This document walks through creating and running every workflow in JUNO —
step by step, screen by screen, exactly what to click and what to type.

**Pre-requisite:** Complete `docs/DEMO_AGENTS.md` first. All 9 agents must exist before workflows can reference them.

---

## The Workflow Builder — Quick Orientation

Open **http://localhost:80 → Workflows → New Workflow**

```
┌──────────────────────────────────────────────────────────────────────────┐
│  ← Back   [Workflow name…]  ●(dirty)        Templates  Save  ▶ Run      │  ← Toolbar
├──────────┬────────────────────────────────────────────┬──────────────────┤
│          │                                            │                  │
│  Add     │                                            │   Node Inspector │
│  Node    │            SVG Canvas                     │   (appears when  │
│          │     (pan: drag background)                 │   a node is      │
│  Trigger │     (zoom: scroll wheel)                   │   selected)      │
│  Agent   │     (nodes: drag to move)                  │                  │
│  Condtn  │     (connect: drag output→input port)      │                  │
│  Output  │                                            │                  │
│          │                                            │                  │
│  [hints] │                ⊕  −  ⊡  (zoom controls)  │                  │
└──────────┴────────────────────────────────────────────┴──────────────────┘
```

| Action | How to do it |
|--------|-------------|
| Add a node | Click a type in the left palette |
| Move a node | Click and drag it on the canvas |
| Connect nodes | Drag from the **right port** (circle on the right edge) to the **left port** of the next node |
| Select a node | Click it → inspector appears on the right |
| Delete a node or edge | Select it → press **Delete** key, or use the Remove button in the inspector |
| Zoom in/out | Scroll wheel, or use the **+ − ⊡** buttons (bottom-right of canvas) |
| Pan | Click and drag on the **empty canvas background** |
| Fit view | Click **⊡** (fit) button, or it runs automatically after loading a template |
| Save | Click **Save** button in the toolbar |
| Run | Click **▶ Run** — auto-saves first if needed |

---

## Workflow 1 — Research & Report Pipeline

**What it does:** You type a research question → Web Researcher searches the web → Content Analyst synthesises the findings → Report Writer formats a polished document.

**Agents needed:** Web Researcher · Content Analyst · Report Writer

**Estimated cost per run:** $0.04 – $0.10

---

### Option A — Load from Template (fastest)

1. Go to **Workflows → New Workflow**
2. Click **Templates** in the toolbar
3. Select **"Research & Report Pipeline"**
4. The canvas populates with 5 nodes in sequence. Click **⊡** if they're off-screen.
5. Click the **"Web Researcher"** agent node → inspector opens on the right
6. In the **Agent** dropdown, select `Web Researcher`
7. Click the **"Content Analyst"** node → select `Content Analyst`
8. Click the **"Report Writer"** node → select `Report Writer`
9. Name the workflow: click the name field in the toolbar, type `Research & Report Pipeline`
10. Click **Save**

---

### Option B — Build from scratch (to understand the canvas)

**Step 1 — Add nodes**

Click each of these in the left palette (they appear at staggered positions):
1. **Trigger** → click palette → node appears → drag it to the left of the canvas
2. **Agent** × 3 → click Agent three times → drag them in a row after the Trigger
3. **Output** → click Output → drag it to the right end

You should have: `Trigger → Agent → Agent → Agent → Output`

**Step 2 — Connect them**

For each pair, drag from the right circle port to the left circle port of the next node:
- Trigger's right port → first Agent's left port
- First Agent's right port → second Agent's left port
- Second Agent's right port → third Agent's left port
- Third Agent's right port → Output's left port

**Step 3 — Assign agents**

Click each Agent node and use the **Agent** dropdown in the right inspector:
- Agent 1 → `Web Researcher`
- Agent 2 → `Content Analyst`
- Agent 3 → `Report Writer`

The node label updates automatically to the agent name.

**Step 4 — Name and save**

- Click the name field in the toolbar, type `Research & Report Pipeline`
- Click **Save** (or press ▶ Run — it auto-saves)

---

### Running the workflow

1. Click **▶ Run**
2. An input dialog prompts for the initial query — type:
   ```
   What are the latest breakthroughs in AI agents in 2025?
   ```
3. You are redirected to the **Execution Detail** page automatically
4. Watch in real time:
   - **Log stream** (left panel): each agent's tool calls, token usage, progress
   - **Message timeline** (right panel): what each agent passed to the next
   - **Metrics panel** (top-right): live token counter and cost gauge

**What you'll see:**
```
[Web Researcher]  → calls web_search("AI agent frameworks 2025")
                  → calls web_search("autonomous AI agents breakthroughs 2025")
                  → produces: "## Research Summary: AI Agents 2025 ..."

[Content Analyst] → receives researcher output
                  → calls calculator (if comparing numbers)
                  → produces: "## Executive Summary ... ## Theme Analysis ..."

[Report Writer]   → receives analyst output
                  → produces: "# AI Agents in 2025: Executive Report ..."
```

**Expected output:** A polished 400–600 word markdown report with sections, key takeaways, and recommended next steps.

**Demo questions to try:**
```
What is the current state of large language model research?
Compare the top 3 vector database solutions for production use
Summarise recent developments in quantum computing commercialisation
What are the key differences between CrewAI, AutoGen, and LangGraph?
```

---

## Workflow 2 — Quality Review Loop

**What it does:** Draft Writer creates content → Critic scores it 0–10 → if score < 7, loops back to Draft Writer for revision (up to 3 times) → when score ≥ 7 or 3 revisions done, final draft goes to Output.

**Agents needed:** Draft Writer · Critic

**Estimated cost per run:** $0.02 – $0.12 (depending on how many loops)

**This workflow demonstrates the feedback loop (backward edge).**

---

### Option A — Load from Template

1. **Workflows → New Workflow → Templates → "Quality Review Loop"**
2. Canvas loads with: `Trigger → Draft Writer → Critic → [Condition] → Output` (with a backward dashed edge from Condition back to Draft Writer)
3. Click the **"Draft Writer"** node → assign `Draft Writer` agent
4. Click the **"Critic"** node → assign `Critic` agent
5. Click the **Draft Writer** node again → check **Max Loop Iterations** in the inspector (should be `3`)
6. Name: `Quality Review Loop`
7. **Save**

---

### Option B — Build from scratch

**Step 1 — Add nodes:**
1. **Trigger** → place on far left
2. **Agent** → place to the right (this will be Draft Writer)
3. **Agent** → place to the right of that (this will be Critic)
4. **Condition** → place to the right of Critic
5. **Output** → place above-right of Condition (for the "pass" route)

**Step 2 — Forward connections:**
- Trigger → Draft Writer
- Draft Writer → Critic
- Critic → Condition
- Condition → Output

**Step 3 — Create the feedback loop (backward edge):**
- Drag from **Condition's right port** back to **Draft Writer's left port**
- A **dashed amber/yellow edge** appears — this is the backward/loop edge
- A toast notification confirms: "Feedback loop created"

**Step 4 — Configure the condition node:**
Click the **Condition** node → in the Expression field, type:
```
state.metadata.score >= 7 || state.metadata.loop_count >= 3
```
This means: "pass if score is good enough OR we've looped 3 times already"

**Step 5 — Configure the edges:**

Click the **forward edge** from Condition → Output:
- Label: `Pass ✓`
- Condition: `state.metadata.score >= 7 || state.metadata.loop_count >= 3`

Click the **backward (dashed) edge** from Condition → Draft Writer:
- Label: `Revise ↩`
- Condition: `state.metadata.score < 7 && state.metadata.loop_count < 3`

**Step 6 — Set loop guard on Draft Writer:**
- Click Draft Writer node
- **Max Loop Iterations** field shows → set to `3`

**Step 7 — Assign agents:**
- Agent 1 (Draft Writer node) → `Draft Writer`
- Agent 2 (Critic node) → `Critic`

**Step 8 — Save**

---

### Running the workflow

1. Click **▶ Run** → input prompt appears
2. Type a topic for the draft:
   ```
   Write an article about why multi-agent AI systems are the future of software development
   ```
3. Watch the execution:

**What you'll see (example with 2 loops):**
```
Loop 1:
  [Draft Writer]  → produces first draft
  [Critic]        → scores: 5/10 — "Needs more concrete examples"
  [Condition]     → score=5 < 7 → route: Revise ↩

Loop 2:
  [Draft Writer]  → improves draft based on critic feedback
  [Critic]        → scores: 8/10 — "Improved structure and specifics"
  [Condition]     → score=8 ≥ 7 → route: Pass ✓

[Output]         → final polished draft delivered
```

**The loop counter badge** appears on the Draft Writer node showing `2/3` iterations.

**Demo topics to try:**
```
Write a blog post about the impact of AI on software engineering jobs
Draft an article on why Python is still the dominant language for AI in 2025
Write a short piece on the business case for adopting AI agents in enterprise
```

---

## Workflow 3 — Multi-Channel Customer Support Bot

**What it does:** An incoming message (via Telegram, WhatsApp, or Mock Channel) → Triage Agent classifies it (technical/general) → routes to the right specialist → Response Composer polishes the reply → sent back to the channel.

**Agents needed:** Triage Agent · Technical Specialist · General Assistant · Response Composer

**Estimated cost per run:** $0.01 – $0.03 per message

**This workflow demonstrates: conditional routing + external channel integration.**

---

### Option A — Load from Template

1. **Workflows → New Workflow → Templates → "Multi-Channel Customer Support Bot"**
2. Canvas loads with 7 nodes including a conditional branch
3. Assign agents:
   - **"Triage Agent"** node → `Triage Agent`
   - **"Technical Specialist"** node → `Technical Specialist`
   - **"General Assistant"** node → `General Assistant`
   - **"Response Composer"** node → `Response Composer`
4. Name: `Customer Support Bot`
5. **Save**

---

### Option B — Build from scratch

**Node layout:**
```
[Trigger] → [Triage] → [Condition] ──Technical──→ [Tech Specialist] ──→ [Composer] → [Output]
                                  └──General───→ [Gen Assistant]   ──┘
```

**Step 1 — Add nodes in order:**
1. Trigger
2. Agent (Triage)
3. Condition (Is Technical?)
4. Agent (Technical Specialist) — place above right of Condition
5. Agent (General Assistant) — place below right of Condition
6. Agent (Response Composer) — place to the right, between the two specialists
7. Output

**Step 2 — Connect:**
- Trigger → Triage Agent
- Triage Agent → Condition
- Condition → Technical Specialist *(upper route)*
- Condition → General Assistant *(lower route)*
- Technical Specialist → Response Composer
- General Assistant → Response Composer
- Response Composer → Output

**Step 3 — Configure the Condition node:**
Click the Condition node → Expression:
```
state.metadata.category === 'technical'
```

**Step 4 — Configure the two edges out of Condition:**

Upper edge (Condition → Technical Specialist):
- Label: `Technical`
- Condition: `state.metadata.category === 'technical'`

Lower edge (Condition → General Assistant):
- Label: `General`
- Condition: `state.metadata.category !== 'technical'`

**Step 5 — Assign agents:**
- Triage node → `Triage Agent`
- Upper Agent → `Technical Specialist`
- Lower Agent → `General Assistant`
- Composer node → `Response Composer`

**Step 6 — Save**

---

### Testing with Mock Channel (no phone needed)

The quickest way to test the support bot is via the **Mock Channel** directly on the Triage Agent:

1. Go to **Agents → Triage Agent**
2. Use the **"Send Test Message"** panel
3. Send a **technical** message:
   ```
   I'm getting a 500 Internal Server Error when calling the API with valid credentials
   ```
   Expected: Triage classifies → routes to Technical Specialist → Composer formats → polished technical response

4. Send a **general** message:
   ```
   Can you explain what's included in the enterprise pricing plan?
   ```
   Expected: Triage classifies → routes to General Assistant → Composer formats → friendly general response

---

### Testing with Telegram

1. Go to **Agents → Triage Agent → Edit → Channel tab**
2. Paste your Telegram bot token
3. Open Telegram on your phone
4. Send to the bot:
   ```
   My webhook isn't receiving events after I deployed to production
   ```
5. Within 2–3 seconds, you receive a polished technical support response

---

### Testing with WhatsApp

1. Go to **Agents → Triage Agent** (the agent detail page) → **WhatsApp** panel
2. Click **"Connect WhatsApp"** → QR code appears (use **Refresh QR** if it expires before you scan)
3. Open WhatsApp → Settings → Linked Devices → Link a Device → scan QR
4. Status shows: "✅ Connected — +1 (234) 567-8900"
5. Send a WhatsApp message that **starts with the trigger word `@junobot`**:
   ```
   @junobot How do I cancel my subscription?
   ```
6. Receive a friendly general response within seconds

> **Why the `@junobot` prefix?** Only direct 1:1 messages starting with the
> trigger word are routed to the agent — groups, broadcasts, and newsletter
> posts are ignored, and the trigger is stripped before the agent sees the text.
>
> **Self-testing:** you can test without a second phone — open the **"Message
> Yourself"** chat on the linked phone and send `@junobot <question>`. Your
> message is processed while the bot's own (un-prefixed) reply is ignored, so
> there's no reply loop. The trigger word is configurable via
> `WHATSAPP_TRIGGER_WORD`.

---

## Quick Workflow Builder Cheat Sheet

### Connecting nodes correctly

```
Node A                          Node B
┌──────────────────┐ ○──────────○ ┌──────────────────┐
│                  │              │                  │
└──────────────────┘              └──────────────────┘
                    ↑              ↑
              Output port      Input port
              (right edge)     (left edge)
              Drag FROM here   Release HERE
```

### Reading the canvas

| Colour | Meaning |
|--------|---------|
| Green border | Trigger node (start) |
| Blue border | Agent node |
| Amber/yellow border | Condition node |
| Purple border | Output node |
| Solid grey edge | Forward connection |
| Dashed amber edge | Backward edge (feedback loop) |
| Blue edge | Currently selected edge |

### Common mistakes and fixes

| Symptom | Cause | Fix |
|---------|-------|-----|
| Node jumps when dragged | Old build cached | Hard refresh (Ctrl+Shift+R) |
| "No agent assigned" in subtitle | Forgot to pick agent in inspector | Click node → select from Agent dropdown |
| Run button does nothing | Canvas is empty | Add at least a Trigger + Agent + Output |
| Execution fails immediately | Agent has no API key set | Check .env: OPENAI_API_KEY or ANTHROPIC_API_KEY |
| Condition node doesn't route | Expression syntax error | Check expression uses `state.metadata.` prefix |
| Backward edge not appearing | Connecting nodes in wrong order | Source → Target must create a cycle for dashed edge |
| Nodes all clustered at origin | Template loaded but not fit | Click the **⊡** fit-view button |

---

## Full Demo Run Order

This is the recommended order for a live demo showing all 3 workflows:

```
1. Research & Report  →  Shows: multi-agent chaining, tool use, real web search
                          Input: "Summarise the latest AI agent frameworks in 2025"
                          Time:  ~45 seconds
                          Cost:  ~$0.05

2. Quality Review     →  Shows: feedback loop, iteration counter, score gate
                          Input: "Write an article about AI agents in enterprise"
                          Time:  ~60–90 seconds (depends on loop count)
                          Cost:  ~$0.04–$0.08

3. Support Bot        →  Shows: conditional routing, Telegram/WhatsApp live message
   (Mock first)           Input (technical): "I get a 401 when calling the API"
   (Then Telegram)        Input (general):   "What does the enterprise plan include?"
                          Time:  ~10 seconds per message
                          Cost:  ~$0.02 per message
```

---

## Execution Detail Page — What Each Panel Shows

When you click Run, you land on the Execution Detail page:

```
┌─────────────────────────────────────────────────────────┐
│  Execution abc12345...   Status: running  Tokens: 1,240  Cost: $0.02 │
├──────────────────────────┬──────────────────────────────┤
│  LIVE LOGS               │  MESSAGES                    │
│                          │                              │
│  10:01:02 [WebResearcher] │  🤖 Web Researcher           │
│  Tool call: web_search() │  "I found 5 relevant papers: │
│  10:01:04 [WebResearcher] │   ..."                       │
│  Tool result: "Found..."  │                              │
│  10:01:06 [ContentAnalyst]│  🤖 Content Analyst          │
│  Processing research...  │  "Based on the research, the │
│  ...                     │   key themes are..."         │
├──────────────────────────┴──────────────────────────────┤
│  FINAL OUTPUT                                           │
│  # AI Agents in 2025: Executive Report                 │
│  ...                                                   │
└─────────────────────────────────────────────────────────┘
```

| Panel | What it shows |
|-------|--------------|
| **Live Logs** | Every step: tool calls, tool results, agent thinking, errors |
| **Messages** | The inter-agent conversation — what each agent passed to the next |
| **Metrics** | Real-time token count (prompt + completion) and USD cost |
| **Final Output** | The last agent's response — the workflow result |

---

*© 2025 Nikhil Jha — Proprietary & Confidential. All rights reserved.*
