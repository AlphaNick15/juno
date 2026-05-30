<!--
  ╔══════════════════════════════════════════════════════════════════════════╗
  ║                        PROPRIETARY & CONFIDENTIAL                        ║
  ║  © 2025 Nikhil Jha. All rights reserved.                                ║
  ╚══════════════════════════════════════════════════════════════════════════╝
-->

# Guide: Adding a New Workflow Template
## JUNO — AI Agent Orchestration Platform

This guide explains how to add a new pre-built workflow template to JUNO. Templates are plain Python `dict`s defined under `backend/src/workflows/templates/` and loaded by the functions in `backend/src/workflows/template_service.py` — no database changes required.

---

## What Is a Template?

A template is a `dict` that defines a reusable workflow graph (`nodes` + `edges`) with placeholder agent slot IDs. Agent nodes reference a slot via `config.agentId` written as an UPPERCASE placeholder wrapped in double underscores, e.g. `"__RESEARCHER__"`. When a user instantiates a template, they map each slot to a real agent ID — the workflow is created with real IDs resolved. The available slots are **derived** from the placeholders (via `extract_agent_slots`); there is no separate `agentSlots` field on the template.

---

## Step 1: Create the Template File

Create `backend/src/workflows/templates/<template_id>.py` exporting a module-level dict:

```python
# backend/src/workflows/templates/data_pipeline.py
# © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL

DATA_PIPELINE_TEMPLATE: dict = {
    "id": "data-pipeline-v1",
    "name": "Data Ingestion & Analysis Pipeline",
    "description": "Fetches data from an API, cleans it, analyses it, and produces a summary report.",
    "tags": ["data", "analysis", "pipeline"],
    "nodes": [
        {
            "id": "t1",
            "type": "trigger",
            "label": "Start",
            "config": {"triggerType": "manual", "inputSchema": {"endpoint": "string", "query": "string"}},
            "position": {"x": 80, "y": 250},
        },
        {
            "id": "n1",
            "type": "agent",
            "label": "Data Fetcher",
            "config": {"agentId": "__FETCHER__"},   # ← UPPERCASE slot key, __-wrapped
            "position": {"x": 320, "y": 250},
        },
        {
            "id": "n2",
            "type": "agent",
            "label": "Data Cleaner",
            "config": {"agentId": "__CLEANER__"},
            "position": {"x": 560, "y": 250},
        },
        {
            "id": "n3",
            "type": "agent",
            "label": "Data Analyst",
            "config": {"agentId": "__ANALYST__"},
            "position": {"x": 800, "y": 250},
        },
        {
            "id": "o1",
            "type": "output",
            "label": "Analysis Report",
            "config": {"format": "text"},
            "position": {"x": 1040, "y": 250},
        },
    ],
    "edges": [
        {"id": "e1", "source": "t1", "target": "n1"},
        {"id": "e2", "source": "n1", "target": "n2"},
        {"id": "e3", "source": "n2", "target": "n3"},
        {"id": "e4", "source": "n3", "target": "o1"},
    ],
}
```

> The slot keys exposed to the UI / `agent_mappings` are the placeholders lowercased and stripped of underscores — so `"__FETCHER__"` becomes the slot key `fetcher`.

### Including a Feedback Loop

If your template has a cycle (backward edge), set `"is_backward_edge": True` on the loop edge and add `"maxLoopIterations"` to the cycled agent node config (see the shipped `quality_review_loop.py` for a working example):

```python
"nodes": [
    {"id": "n1", "type": "agent", "label": "Writer", "config": {"agentId": "__WRITER__", "maxLoopIterations": 3}, ...},
    {"id": "n2", "type": "agent", "label": "Reviewer", "config": {"agentId": "__REVIEWER__"}, ...},
    {"id": "c1", "type": "condition", "label": "Quality OK?",
     "config": {"expression": "state.metadata.score >= 7 || state.metadata.loop_count >= 3"}, ...},
    {"id": "o1", "type": "output", ...},
],
"edges": [
    {"id": "e1", "source": "n1", "target": "n2"},
    {"id": "e2", "source": "n2", "target": "c1"},
    {"id": "e3", "source": "c1", "target": "o1",
     "condition": "state.metadata.score >= 7 || state.metadata.loop_count >= 3", "label": "Pass"},
    {"id": "e4", "source": "c1", "target": "n1",
     "condition": "state.metadata.score < 7 && state.metadata.loop_count < 3",
     "label": "Revise", "is_backward_edge": True},
],
```

---

## Step 2: Register in `template_service.py`

Open `backend/src/workflows/template_service.py`, import your dict, and add it to the `_ALL_TEMPLATES` list:

```python
from src.workflows.templates.data_pipeline import DATA_PIPELINE_TEMPLATE
from src.workflows.templates.quality_review_loop import QUALITY_REVIEW_LOOP_TEMPLATE
from src.workflows.templates.research_report import RESEARCH_REPORT_TEMPLATE
from src.workflows.templates.support_bot import SUPPORT_BOT_TEMPLATE

_ALL_TEMPLATES = [
    RESEARCH_REPORT_TEMPLATE,
    SUPPORT_BOT_TEMPLATE,
    QUALITY_REVIEW_LOOP_TEMPLATE,
    DATA_PIPELINE_TEMPLATE,   # ← add here
]
```

`_TEMPLATE_INDEX` is rebuilt from `_ALL_TEMPLATES`, so `get_all_templates()`, `get_template_by_id()`, and `extract_agent_slots()` pick it up automatically. `GET /workflows/templates` and `GET /workflows/templates/{id}` will now return your template.

---

## Step 3: Resolve Placeholders at Instantiation

When `POST /workflows/from-template` is called, the service uses `instantiate_template()` to replace each `__SLOT__` placeholder with the real agent ID from the `agent_mappings` body. This runs automatically — you do not change it for new templates. The resolution lowercases and strips the placeholder, then looks it up in `agent_mappings` (falling back to the raw placeholder key):

```python
# template_service.py — instantiate_template (already implemented)
agent_id_raw = config_copy.get("agentId", "")
if agent_id_raw and agent_id_raw.startswith("__"):
    slot_key = agent_id_raw.strip("_").lower()        # "__FETCHER__" → "fetcher"
    resolved = agent_mappings.get(slot_key) or agent_mappings.get(agent_id_raw)
    if resolved:
        config_copy["agentId"] = resolved
```

So the request must map the lowercased slot keys:

```json
{ "template_id": "data-pipeline-v1", "name": "My Pipeline",
  "agent_mappings": { "fetcher": "agent-uuid-1", "cleaner": "agent-uuid-2", "analyst": "agent-uuid-3" } }
```

---

## Checklist Summary

- [ ] `backend/src/workflows/templates/<id>.py` created, exporting a module-level dict
- [ ] Imported and appended to `_ALL_TEMPLATES` in `template_service.py`
- [ ] Agent node `config.agentId` placeholders are UPPERCASE and `__`-wrapped (slot keys are derived as the lowercased form)
- [ ] Backward edges (if any) use `"is_backward_edge": True` + `"maxLoopIterations"` in the looped node config
- [ ] Verify: `GET /workflows/templates` returns the new template (with derived `agent_slots`)
- [ ] Verify: `GET /workflows/templates/{id}` returns full nodes + edges
- [ ] Verify: `POST /workflows/from-template` with correct lowercased `agent_mappings` creates a valid workflow
- [ ] Verify: Created workflow can be loaded on the canvas and executed end-to-end

---

*© 2025 Nikhil Jha — Proprietary & Confidential. All rights reserved.*
