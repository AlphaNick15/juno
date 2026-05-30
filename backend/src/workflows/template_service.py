# ============================================================
# JUNO — Workflow Template Service
# Loads and manages pre-built workflow templates.
# © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
# ============================================================
from __future__ import annotations

import re

from src.common.exceptions import TemplateNotFoundError
from src.workflows.templates.quality_review_loop import QUALITY_REVIEW_LOOP_TEMPLATE
from src.workflows.templates.research_report import RESEARCH_REPORT_TEMPLATE
from src.workflows.templates.support_bot import SUPPORT_BOT_TEMPLATE

_ALL_TEMPLATES = [
    RESEARCH_REPORT_TEMPLATE,
    SUPPORT_BOT_TEMPLATE,
    QUALITY_REVIEW_LOOP_TEMPLATE,
]

# Index by id for fast lookup
_TEMPLATE_INDEX = {t["id"]: t for t in _ALL_TEMPLATES}


def get_all_templates() -> list[dict]:
    return list(_ALL_TEMPLATES)


def get_template_by_id(template_id: str) -> dict:
    template = _TEMPLATE_INDEX.get(template_id)
    if not template:
        raise TemplateNotFoundError(f"Template '{template_id}' not found")
    return template


def instantiate_template(
    template_id: str,
    workflow_name: str,
    agent_mappings: dict[str, str],
) -> dict:
    """Return a workflow definition with __placeholders__ replaced by real agent IDs."""
    template = get_template_by_id(template_id)
    nodes = []
    for node in template["nodes"]:
        node_copy = dict(node)
        config_copy = dict(node.get("config", {}))
        agent_id_raw = config_copy.get("agentId", "")
        if agent_id_raw and agent_id_raw.startswith("__"):
            # Extract slot key: "__RESEARCHER__" → "researcher"
            slot_key = agent_id_raw.strip("_").lower()
            resolved = agent_mappings.get(slot_key) or agent_mappings.get(agent_id_raw)
            if resolved:
                config_copy["agentId"] = resolved
        node_copy["config"] = config_copy
        nodes.append(node_copy)

    return {
        "name": workflow_name,
        "description": template.get("description", ""),
        "nodes": nodes,
        "edges": list(template["edges"]),
        "template_id": template_id,
    }


def extract_agent_slots(template_id: str) -> list[str]:
    """Return all agent slot keys from a template (e.g. ['researcher', 'analyst'])."""
    template = get_template_by_id(template_id)
    slots = []
    for node in template["nodes"]:
        agent_id = node.get("config", {}).get("agentId", "")
        if agent_id and agent_id.startswith("__"):
            slot = agent_id.strip("_").lower()
            if slot not in slots:
                slots.append(slot)
    return slots
