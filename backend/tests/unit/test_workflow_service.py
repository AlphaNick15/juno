# ============================================================
# JUNO — Unit Tests: Workflow Templates
# © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
# ============================================================
from __future__ import annotations

import pytest

from src.common.exceptions import TemplateNotFoundError
from src.workflows.template_service import (
    extract_agent_slots,
    get_all_templates,
    get_template_by_id,
    instantiate_template,
)


def test_get_all_templates_returns_three():
    templates = get_all_templates()
    assert len(templates) == 3


def test_template_ids_are_unique():
    templates = get_all_templates()
    ids = [t["id"] for t in templates]
    assert len(ids) == len(set(ids))


def test_research_report_template_has_feedback_loop_false():
    """Research template is a pure DAG — no backward edges."""
    t = get_template_by_id("research-report-v1")
    backward_edges = [e for e in t["edges"] if e.get("is_backward_edge")]
    assert len(backward_edges) == 0


def test_quality_review_loop_template_has_backward_edge():
    """Quality Review Loop template must have exactly one backward edge (the feedback loop)."""
    t = get_template_by_id("quality-review-loop-v1")
    backward_edges = [e for e in t["edges"] if e.get("is_backward_edge")]
    assert len(backward_edges) == 1, "Quality Review Loop must have exactly one backward edge"
    assert backward_edges[0]["target"] == "n1", "Feedback loop must route back to Writer node (n1)"


def test_template_not_found_raises():
    with pytest.raises(TemplateNotFoundError):
        get_template_by_id("nonexistent-template-xyz")


def test_extract_agent_slots_research():
    slots = extract_agent_slots("research-report-v1")
    assert "researcher" in slots
    assert "analyst" in slots
    assert "reporter" in slots


def test_extract_agent_slots_quality_review():
    slots = extract_agent_slots("quality-review-loop-v1")
    assert "writer" in slots
    assert "critic" in slots


def test_instantiate_template_resolves_placeholders():
    result = instantiate_template(
        "research-report-v1",
        "My Research Pipeline",
        {"researcher": "agent-uuid-1", "analyst": "agent-uuid-2", "reporter": "agent-uuid-3"},
    )
    agent_nodes = [n for n in result["nodes"] if n["type"] == "agent"]
    agent_ids = [n["config"].get("agentId") for n in agent_nodes]
    assert "agent-uuid-1" in agent_ids
    assert "agent-uuid-2" in agent_ids
    assert "agent-uuid-3" in agent_ids


def test_instantiate_template_keeps_name():
    result = instantiate_template("research-report-v1", "Custom Name", {})
    assert result["name"] == "Custom Name"
