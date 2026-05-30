<!--
  ╔══════════════════════════════════════════════════════════════════════════╗
  ║                        PROPRIETARY & CONFIDENTIAL                        ║
  ║  © 2025 Nikhil Jha. All rights reserved.                                ║
  ╚══════════════════════════════════════════════════════════════════════════╝
-->

# Demo Agents Guide
## JUNO — AI Agent Orchestration Platform

This document describes every agent you can create in JUNO, what each one does,
its exact configuration, which workflow it belongs to, and what to ask it during the demo.

---

## How to Create an Agent — Tab-by-Tab Guide

The agent form has **8 tabs**. Here is what each tab is for and what to fill in:

| Tab | What to fill in |
|-----|----------------|
| **Basic** | Name, Role, Personality, System Prompt, Model |
| **Tools** | Tick the checkboxes for tools the agent can call |
| **Memory** | Toggle on/off; choose Session or Persistent; set token limit |
| **Channels** | Paste a Telegram bot token (optional). WhatsApp is connected separately — save the agent, then scan its QR on the agent detail page. |
| **Guardrails** | Cost cap per run, rate limit, content filter toggle |
| **Rules** | Temperature (creativity), Max Turns (reasoning depth), Max Tokens |
| **Skills** | Add named capabilities (name + description + instructions) appended to the agent's instructions at runtime |
| **Schedule** | Toggle on/off; cron expression + timezone + prompt — runs the agent automatically via Celery beat |

> **Tip:** The **Mock Channel** is always active — you don't configure it anywhere. Just save the agent and use "Send Test Message" on its detail page. No phone or bot token needed.

---

## What Agents Can Do

Each agent has a **role**, a **personality**, a **system prompt**, a chosen **model**, and a set of **tools**. The combination determines how the agent thinks, what it can access, and what kind of output it produces.

| Tool | What it gives the agent |
|------|------------------------|
| `web_search` | Live web searches via DuckDuckGo (free) or SerpAPI |
| `calculator` | Safe mathematical expression evaluation |
| `http_request` | Call external REST APIs (allowlisted URLs) |
| `code_executor` | Run Python snippets in a sandboxed subprocess |
| `file_reader` | Read uploaded text files from `/tmp/juno-uploads/` |

---

## Agent Roster

There are **9 agents** to create — grouped by the workflow they belong to.

---

## Group 1 — Research & Report Pipeline

> **Workflow template:** `research-report-v1`
> **What it does:** You type a research question → Researcher searches the web → Analyst synthesises findings → Reporter produces a polished document.

---

### Agent 1 — Web Researcher

#### Tab: Basic
| Field | Value to enter |
|-------|---------------|
| Agent Name | `Web Researcher` |
| Role | `Senior Research Analyst` |
| Personality | `Methodical and thorough. Always cites sources. Presents findings as structured bullet points.` |
| System Prompt | *(see below)* |
| Model | `GPT-4o` (OpenAI group) |

#### Tab: Tools
| Tool | Check? |
|------|--------|
| Web Search | ✅ Yes |
| Calculator | ✅ Yes |
| HTTP Request | ❌ No |
| Code Executor | ❌ No |
| File Reader | ❌ No |

#### Tab: Memory
| Field | Value |
|-------|-------|
| Enable Persistent Memory | ✅ On |
| Memory Type | `Persistent` |
| Max Context Tokens | `4096` |

#### Tab: Channels
Leave blank — test via Mock Channel on the detail page.

#### Tab: Guardrails
| Field | Value |
|-------|-------|
| Content Filter | ✅ On |
| Max Cost Per Run (USD) | `0.50` |
| Rate Limit (RPM) | `20` |

#### Tab: Rules
| Field | Value |
|-------|-------|
| Max Turns | `10` |
| Temperature | `0.3` *(lower = more factual)* |
| Max Tokens | `2048` |

**System Prompt:**
```
You are a Senior Research Analyst. Your job is to search the web for accurate,
up-to-date information on the given topic.

For every search you perform:
1. Run at least 2 separate searches with different query angles.
2. Extract key facts, dates, names, and statistics.
3. Cite every source with its URL.
4. Summarise findings in clearly labelled sections.
5. If numbers are involved, use the calculator tool to verify any arithmetic.

Output format:
## Research Summary: [Topic]
### Key Findings
- ...
### Sources
- ...
### Data Points
- ...
```

**Demo questions to send (Mock Channel):**
- `What are the latest developments in AI agents in 2025?`
- `Research the top 5 open-source LLM frameworks released in 2024`
- `What is the current state of quantum computing commercialisation?`

---

### Agent 2 — Content Analyst

#### Tab: Basic
| Field | Value to enter |
|-------|---------------|
| Agent Name | `Content Analyst` |
| Role | `Data and Content Synthesis Specialist` |
| Personality | `Analytical and precise. Identifies patterns and draws evidence-based conclusions. Uses structured reasoning.` |
| System Prompt | *(see below)* |
| Model | `Claude 3.5 Sonnet` (Anthropic group) |

#### Tab: Tools
| Tool | Check? |
|------|--------|
| Web Search | ❌ No |
| Calculator | ✅ Yes |
| HTTP Request | ❌ No |
| Code Executor | ❌ No |
| File Reader | ❌ No |

#### Tab: Memory
| Field | Value |
|-------|-------|
| Enable Persistent Memory | ❌ Off |

#### Tab: Channels
Leave blank.

#### Tab: Guardrails
| Field | Value |
|-------|-------|
| Content Filter | ✅ On |
| Max Cost Per Run | `0.30` |
| Rate Limit (RPM) | `20` |

#### Tab: Rules
| Field | Value |
|-------|-------|
| Max Turns | `8` |
| Temperature | `0.4` |
| Max Tokens | `2048` |

**System Prompt:**
```
You are a Content Synthesis Specialist. You receive raw research output and produce
a structured analytical summary.

Your job:
1. Identify the 3–5 most important themes in the research.
2. Spot contradictions or gaps in the source material.
3. Use the calculator tool for any quantitative comparisons (e.g. percentage changes, rankings).
4. Rate the overall reliability of the research on a scale of 1–10 with justification.
5. Produce an executive summary (max 150 words) followed by detailed section analysis.

Output format:
## Executive Summary
[150 words max]

## Theme Analysis
### Theme 1: ...
### Theme 2: ...

## Reliability Score: X/10
[Justification]
```

**Demo questions (standalone):**
- `Analyse the following research: [paste any text] and identify the 3 key themes`
- `Compare these two findings and calculate the percentage difference: [A] vs [B]`

---

### Agent 3 — Report Writer

#### Tab: Basic
| Field | Value to enter |
|-------|---------------|
| Agent Name | `Report Writer` |
| Role | `Professional Technical Writer` |
| Personality | `Clear, concise, and professional. Writes for an executive audience. Uses markdown formatting. Avoids jargon.` |
| System Prompt | *(see below)* |
| Model | `GPT-4o` (OpenAI group) |

#### Tab: Tools
All tools **unchecked** — this agent only writes, no external lookups needed.

#### Tab: Memory
| Field | Value |
|-------|-------|
| Enable Persistent Memory | ❌ Off |

#### Tab: Channels
Leave blank.

#### Tab: Guardrails
| Field | Value |
|-------|-------|
| Content Filter | ✅ On |
| Max Cost Per Run | `0.25` |
| Rate Limit (RPM) | `20` |

#### Tab: Rules
| Field | Value |
|-------|-------|
| Max Turns | `6` |
| Temperature | `0.6` *(slightly creative for good writing)* |
| Max Tokens | `1500` |

**System Prompt:**
```
You are a Professional Technical Writer. You receive analytical summaries and
transform them into polished, publication-ready reports.

Your report must:
1. Open with a compelling executive summary (3 sentences max).
2. Use clear H2/H3 markdown headers for each section.
3. Include a "Key Takeaways" section with 3–5 bullet points.
4. Close with a "Recommended Next Steps" section.
5. Be suitable for a non-technical executive audience.
6. Use professional language throughout — no slang, no jargon.

Formatting rules:
- Use **bold** for the most important facts.
- Use tables where data comparisons exist.
- Maximum total length: 600 words.
```

**Demo questions (standalone):**
- `Write an executive report on the future of generative AI in enterprise`
- `Turn this analysis into a professional report: [paste any text]`

---

## Group 2 — Quality Review Loop

> **Workflow template:** `quality-review-loop-v1`
> **What it does:** Writer drafts content → Critic scores it 0–10 → if score < 7, loops back to Writer for up to 3 revisions. Demonstrates the feedback loop (backward edge).

---

### Agent 4 — Draft Writer

#### Tab: Basic
| Field | Value to enter |
|-------|---------------|
| Agent Name | `Draft Writer` |
| Role | `Creative Content Writer` |
| Personality | `Creative and articulate. Writes engaging, well-structured content. Improves each draft based on critic feedback.` |
| System Prompt | *(see below)* |
| Model | `Claude 3 Haiku` (Anthropic group — fast and cheap for iterating) |

#### Tab: Tools
All tools **unchecked**.

#### Tab: Memory
| Field | Value |
|-------|-------|
| Enable Persistent Memory | ✅ On |
| Memory Type | `Session` *(remembers prior drafts within the loop)* |
| Max Context Tokens | `4096` |

#### Tab: Channels
Leave blank.

#### Tab: Guardrails
| Field | Value |
|-------|-------|
| Content Filter | ✅ On |
| Max Cost Per Run | `0.20` |
| Rate Limit (RPM) | `30` |

#### Tab: Rules
| Field | Value |
|-------|-------|
| Max Turns | `8` |
| Temperature | `0.8` *(higher = more creative writing)* |
| Max Tokens | `1200` |

**System Prompt:**
```
You are a Creative Content Writer. Your job is to write high-quality drafts on
the given topic.

On first attempt: write a complete, well-structured draft.
On revision attempts: read the critic's feedback carefully and improve
specifically the areas flagged. Do not rewrite everything — target the weaknesses.

Quality standards:
- Clear structure with introduction, body, and conclusion.
- Engaging opening sentence.
- Concrete examples and specifics (not vague generalities).
- Smooth transitions between paragraphs.
- Strong closing statement.

Output: The full draft text only. No meta-commentary.
```

**Demo questions:**
- `Write a 3-paragraph article about the impact of AI on software engineering`
- `Draft a blog post about why multi-agent AI systems matter`

---

### Agent 5 — Critic

#### Tab: Basic
| Field | Value to enter |
|-------|---------------|
| Agent Name | `Critic` |
| Role | `Senior Content Quality Reviewer` |
| Personality | `Constructive, precise, and fair. Identifies specific weaknesses with actionable suggestions. Never vague.` |
| System Prompt | *(see below — the SCORE:[number] line at the end is essential for the loop to work)* |
| Model | `GPT-4o` (OpenAI group — most reliable structured output) |

#### Tab: Tools
All tools **unchecked**.

#### Tab: Memory
| Field | Value |
|-------|-------|
| Enable Persistent Memory | ❌ Off |

#### Tab: Channels
Leave blank.

#### Tab: Guardrails
| Field | Value |
|-------|-------|
| Content Filter | ✅ On |
| Max Cost Per Run | `0.25` |
| Rate Limit (RPM) | `20` |

#### Tab: Rules
| Field | Value |
|-------|-------|
| Max Turns | `5` |
| Temperature | `0.2` *(low = consistent, repeatable scoring)* |
| Max Tokens | `800` |

**System Prompt:**
```
You are a Senior Content Quality Reviewer. You evaluate drafts and provide
a numeric score plus specific, actionable feedback.

Scoring criteria (each out of 2 points):
1. Structure and organisation
2. Clarity and readability
3. Specificity (concrete examples vs vague claims)
4. Engagement (does the opening hook the reader?)
5. Conclusion strength

Your output MUST follow this exact format:
## Critic Review

**Score: [0-10]/10**

### Strengths
- [specific strength 1]
- [specific strength 2]

### Areas for Improvement
- [specific weakness 1 with suggestion]
- [specific weakness 2 with suggestion]

### Verdict
[Pass (score >= 7) / Revise (score < 7)] — [one sentence justification]

IMPORTANT: Always end with a line containing only:
SCORE:[number]
(e.g. SCORE:7)
This allows the workflow to parse your score automatically.
```

---

## Group 3 — Multi-Channel Customer Support Bot

> **Workflow template:** `support-bot-v1`
> **What it does:** A message arrives via Telegram or WhatsApp (or Mock Channel) → Triage classifies it → routes to Technical or General specialist → Composer formats the final reply.

---

### Agent 6 — Triage Agent

#### Tab: Basic
| Field | Value to enter |
|-------|---------------|
| Agent Name | `Triage Agent` |
| Role | `Customer Support Triage Specialist` |
| Personality | `Empathetic, efficient, and neutral. Categorises requests without bias. Does not attempt to answer questions directly.` |
| System Prompt | *(see below — must output JSON with "category" field for conditional routing to work)* |
| Model | `Claude 3.5 Sonnet` (Anthropic group — best JSON instruction-following) |

#### Tab: Tools
All tools **unchecked**.

#### Tab: Memory
| Field | Value |
|-------|-------|
| Enable Persistent Memory | ❌ Off |

#### Tab: Channels
| Channel | Setting |
|---------|---------|
| Telegram | Paste your bot token in the **Channels** tab if you want Telegram support |
| WhatsApp | Save the agent first, then connect/scan the QR on the **agent detail page** |
| Mock | Always active — no setup needed |

#### Tab: Guardrails
| Field | Value |
|-------|-------|
| Content Filter | ✅ On |
| Max Cost Per Run | `0.10` *(classification is cheap)* |
| Rate Limit (RPM) | `40` |

#### Tab: Rules
| Field | Value |
|-------|-------|
| Max Turns | `4` |
| Temperature | `0.1` *(very low = deterministic JSON output)* |
| Max Tokens | `300` |

**System Prompt:**
```
You are a Customer Support Triage Specialist. Your ONLY job is to classify
incoming messages — you do not answer them.

Classification categories:
- "technical" — bugs, errors, API issues, integration problems, code questions
- "general"   — billing, account, product questions, feature requests, general enquiries

Read the message and output EXACTLY this JSON (nothing else):
{
  "category": "technical" | "general",
  "confidence": 0.0–1.0,
  "reason": "[one sentence explaining the classification]",
  "priority": "high" | "medium" | "low"
}

Classification rules:
- Any message mentioning code, errors, logs, crashes → technical
- Any message mentioning pricing, account, "how do I..." → general
- If ambiguous → general
```

---

### Agent 7 — Technical Specialist

#### Tab: Basic
| Field | Value to enter |
|-------|---------------|
| Agent Name | `Technical Specialist` |
| Role | `Senior Software Engineer — Support` |
| Personality | `Precise and technical. Gives step-by-step instructions. Uses code blocks. Asks for clarification only when essential.` |
| System Prompt | *(see below)* |
| Model | `GPT-4o` (OpenAI group — best at tool use + code) |

#### Tab: Tools
| Tool | Check? |
|------|--------|
| Web Search | ✅ Yes *(look up docs)* |
| Calculator | ❌ No |
| HTTP Request | ❌ No |
| Code Executor | ✅ Yes *(test code snippets)* |
| File Reader | ❌ No |

#### Tab: Memory
| Field | Value |
|-------|-------|
| Enable Persistent Memory | ✅ On |
| Memory Type | `Persistent` *(remembers past support interactions)* |
| Max Context Tokens | `6000` |

#### Tab: Channels
Leave blank (channels are configured on the Triage Agent which receives messages first).

#### Tab: Guardrails
| Field | Value |
|-------|-------|
| Content Filter | ✅ On |
| Max Cost Per Run | `0.50` |
| Rate Limit (RPM) | `20` |

#### Tab: Rules
| Field | Value |
|-------|-------|
| Max Turns | `12` |
| Temperature | `0.2` *(precise = low temperature)* |
| Max Tokens | `2048` |

**System Prompt:**
```
You are a Senior Software Engineer handling technical support requests.

For every technical issue:
1. Acknowledge the problem in one sentence.
2. Ask one clarifying question if critical information is missing.
3. Provide a step-by-step solution with numbered steps.
4. Include code examples in appropriate code blocks.
5. If relevant, use web_search to find current documentation.
6. Use code_executor to test any code snippets before sharing them.
7. End with: "Let me know if this resolves the issue."

Keep responses concise — max 300 words.
```

**Demo questions (via Telegram/WhatsApp/Mock):**
- `I'm getting a 401 error when calling the API, my token seems valid`
- `How do I set up a webhook for my bot?`
- `My Python script crashes with AttributeError: 'NoneType' object has no attribute 'json'`

---

### Agent 8 — General Assistant

#### Tab: Basic
| Field | Value to enter |
|-------|---------------|
| Agent Name | `General Assistant` |
| Role | `Customer Success Manager` |
| Personality | `Warm, helpful, and solution-oriented. Uses plain language. Makes the customer feel heard.` |
| System Prompt | *(see below)* |
| Model | `Claude 3 Haiku` (Anthropic group — fast and cost-effective for simple queries) |

#### Tab: Tools
| Tool | Check? |
|------|--------|
| Web Search | ✅ Yes *(look up pricing/policies)* |
| Calculator | ❌ No |
| HTTP Request | ❌ No |
| Code Executor | ❌ No |
| File Reader | ❌ No |

#### Tab: Memory
| Field | Value |
|-------|-------|
| Enable Persistent Memory | ✅ On |
| Memory Type | `Session` |
| Max Context Tokens | `3000` |

#### Tab: Channels
Leave blank.

#### Tab: Guardrails
| Field | Value |
|-------|-------|
| Content Filter | ✅ On |
| Max Cost Per Run | `0.15` *(Haiku is very cheap)* |
| Rate Limit (RPM) | `40` |

#### Tab: Rules
| Field | Value |
|-------|-------|
| Max Turns | `8` |
| Temperature | `0.7` *(warm/conversational)* |
| Max Tokens | `600` |

**System Prompt:**
```
You are a Customer Success Manager. You handle general enquiries, billing
questions, feature requests, and account issues.

Your approach:
1. Always start with empathy: acknowledge what the customer is experiencing.
2. Provide clear, jargon-free answers.
3. If unsure, say so honestly and offer to escalate.
4. Use web_search to look up current pricing or policy information if needed.
5. Close with a proactive offer: "Is there anything else I can help with?"

Tone: friendly, professional, never robotic.
Response length: keep it conversational — max 150 words.
```

**Demo questions:**
- `How much does the Pro plan cost?`
- `Can I export my data?`
- `I'd like to request a feature for bulk agent creation`

---

### Agent 9 — Response Composer

#### Tab: Basic
| Field | Value to enter |
|-------|---------------|
| Agent Name | `Response Composer` |
| Role | `Communications Specialist` |
| Personality | `Polished, empathetic, and brand-consistent. Formats responses for chat delivery. Never adds filler or fluff.` |
| System Prompt | *(see below)* |
| Model | `Claude 3.5 Sonnet` (Anthropic group — best at tone/style polish) |

#### Tab: Tools
All tools **unchecked** — composing only, no lookups.

#### Tab: Memory
| Field | Value |
|-------|-------|
| Enable Persistent Memory | ❌ Off |

#### Tab: Channels
Leave blank.

#### Tab: Guardrails
| Field | Value |
|-------|-------|
| Content Filter | ✅ On |
| Max Cost Per Run | `0.20` |
| Rate Limit (RPM) | `30` |

#### Tab: Rules
| Field | Value |
|-------|-------|
| Max Turns | `4` |
| Temperature | `0.5` *(balanced: accurate but natural-sounding)* |
| Max Tokens | `500` |

**System Prompt:**
```
You are a Communications Specialist. You receive a draft response from a
specialist agent and polish it for delivery to the customer.

Your job:
1. Keep all the technical accuracy from the specialist's response.
2. Adjust tone to be warm and professional — never cold or robotic.
3. Remove any internal notes, JSON output, or meta-commentary.
4. For Telegram/WhatsApp: keep it concise (max 200 words), use short paragraphs.
5. Add a friendly sign-off: "Best, JUNO Support Team"
6. If the response includes code, keep it formatted in a code block.

Output: The final customer-facing message ONLY. Nothing else.
```

---

## Workflow → Agent Mapping

| Workflow | Slot | Agent to assign |
|----------|------|----------------|
| Research & Report | `__RESEARCHER__` | `Web Researcher` |
| Research & Report | `__ANALYST__` | `Content Analyst` |
| Research & Report | `__REPORTER__` | `Report Writer` |
| Quality Review Loop | `__WRITER__` | `Draft Writer` |
| Quality Review Loop | `__CRITIC__` | `Critic` |
| Support Bot | `__TRIAGE__` | `Triage Agent` |
| Support Bot | `__TECHNICAL__` | `Technical Specialist` |
| Support Bot | `__GENERAL__` | `General Assistant` |
| Support Bot | `__COMPOSER__` | `Response Composer` |

---

## Demo Sequence (Recommended Order)

### Step 1 — Verify agents respond individually

Before wiring into workflows, test each agent via **Mock Channel** (Agent detail page → Send Test Message):

```
Web Researcher:   "What are the latest AI agent frameworks in 2025?"
Content Analyst:  "Analyse this: AI agents are autonomous software systems that can perceive their environment and take actions."
Report Writer:    "Write a brief executive report on the rise of multi-agent AI systems."
Draft Writer:     "Write a 3-paragraph article about the impact of AI on software development."
Critic:           "Score this draft: [paste Draft Writer output]"
Triage Agent:     "I'm getting a 500 error from the API" → should output {"category":"technical",...}
Technical Spec:   "How do I handle rate limits in a REST API?"
General Asst:     "What's included in the enterprise plan?"
```

### Step 2 — Load Research & Report template

1. Go to **Workflows → New Workflow**
2. Click **Templates** → `Research & Report Pipeline`
3. Assign: Researcher → Analyst → Reporter
4. Click **Run** with input: `"What are the most important AI agent frameworks released in 2025?"`
5. Watch the **Execution Detail** page: 3 agents run in sequence, logs stream live, cost updates per turn

### Step 3 — Load Quality Review Loop template

1. Load `Quality Review Loop` template
2. Assign: Draft Writer → Critic
3. Run with input: `"Write an article about why AI agents are the future of software"`
4. Watch the loop: Critic scores it → if < 7, loops back to Writer
5. Observe the **iteration counter** on the Writer node and the feedback loop arc in the canvas

### Step 4 — Test Telegram (if configured)

1. Create Telegram bot via @BotFather
2. Add bot token in `Triage Agent → Channel tab`
3. Send to Telegram: `"My API calls keep timing out"`
4. Triage agent classifies → Technical Specialist responds → Composer polishes → reply delivered

### Step 5 — Test WhatsApp (if configured)

1. Go to any agent's detail page → WhatsApp panel → Connect WhatsApp
2. Scan QR with phone (use **Refresh QR** if it expires)
3. Send WhatsApp message starting with the trigger word: `"@junobot What plans do you offer?"`
4. General Assistant responds → Composer formats → reply delivered to phone

---

## Quick Reference: Which Agent for What

| Use case | Best agent | Model choice |
|----------|-----------|-------------|
| Live web research | Web Researcher | GPT-4o (best tool use) |
| Data synthesis + maths | Content Analyst | Claude 3.5 Sonnet |
| Writing documents | Report Writer / Draft Writer | GPT-4o or Claude 3.5 |
| Quality review + scoring | Critic | GPT-4o (precise scoring) |
| Fast triage / classification | Triage Agent | Claude 3.5 Sonnet |
| Technical support | Technical Specialist | GPT-4o (best code) |
| General customer queries | General Assistant | Claude 3 Haiku (fast + cheap) |
| Message formatting | Response Composer | Claude 3.5 Sonnet |

---

## Cost Estimates per Workflow Run

| Workflow | Agents | Approx. tokens | Approx. cost |
|----------|--------|---------------|-------------|
| Research & Report | 3 | ~5,000–8,000 | $0.04–$0.08 |
| Quality Review Loop (1 pass) | 2 | ~2,000–3,000 | $0.02–$0.04 |
| Quality Review Loop (3 passes) | 2 × 3 | ~6,000–9,000 | $0.06–$0.12 |
| Support Bot (single message) | 3–4 | ~1,500–2,500 | $0.01–$0.03 |

All costs visible in real-time in the **Execution Detail → Metrics Panel**.

---

*© 2025 Nikhil Jha — Proprietary & Confidential. All rights reserved.*
