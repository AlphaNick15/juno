# ============================================================
# JUNO — Template: Quality Review Loop
# Demonstrates a genuine feedback loop (backward edge / cycle).
# © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
# ============================================================

QUALITY_REVIEW_LOOP_TEMPLATE: dict = {
    "id": "quality-review-loop-v1",
    "name": "Quality Review Loop",
    "description": (
        "Draft Writer produces content. Critic scores it (0-10). "
        "If score < 7 AND iterations < 3, loops back to Writer for revision. "
        "Demonstrates a genuine feedback loop with a backward edge and loop guard."
    ),
    "tags": ["feedback-loop", "quality", "cycle", "review"],
    "nodes": [
        {
            "id": "t1",
            "type": "trigger",
            "label": "Start",
            "config": {"triggerType": "manual", "inputSchema": {"topic": "string"}},
            "position": {"x": 80, "y": 250},
        },
        {
            "id": "n1",
            "type": "agent",
            "label": "Draft Writer",
            # maxLoopIterations is read by the flow builder to enforce the loop guard
            "config": {"agentId": "__WRITER__", "maxLoopIterations": 3},
            "position": {"x": 340, "y": 250},
        },
        {
            "id": "n2",
            "type": "agent",
            "label": "Critic",
            "config": {"agentId": "__CRITIC__"},
            "position": {"x": 600, "y": 250},
        },
        {
            "id": "c1",
            "type": "condition",
            "label": "Score ≥ 7 or Max Loops?",
            "config": {
                "expression": (
                    "state.metadata.score >= 7 || state.metadata.loop_count >= 3"
                )
            },
            "position": {"x": 860, "y": 250},
        },
        {
            "id": "o1",
            "type": "output",
            "label": "Final Output",
            "config": {"format": "text"},
            "position": {"x": 1120, "y": 150},
        },
    ],
    "edges": [
        {"id": "e1", "source": "t1", "target": "n1"},
        {"id": "e2", "source": "n1", "target": "n2"},
        {"id": "e3", "source": "n2", "target": "c1"},
        {
            "id": "e4",
            "source": "c1",
            "target": "o1",
            "condition": "state.metadata.score >= 7 || state.metadata.loop_count >= 3",
            "label": "Pass ✓",
        },
        {
            "id": "e5",
            "source": "c1",
            "target": "n1",
            "condition": "state.metadata.score < 7 && state.metadata.loop_count < 3",
            "label": "Revise ↩",
            "is_backward_edge": True,  # ← renders as dashed arc in canvas
        },
    ],
}
