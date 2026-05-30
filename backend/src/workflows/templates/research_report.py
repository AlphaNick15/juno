# ============================================================
# JUNO — Template: Research & Report Pipeline
# © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
# ============================================================

RESEARCH_REPORT_TEMPLATE: dict = {
    "id": "research-report-v1",
    "name": "Research & Report Pipeline",
    "description": (
        "A 3-agent pipeline: Web Researcher gathers information, "
        "Content Analyst synthesizes it, Report Writer formats a final document."
    ),
    "tags": ["research", "automation", "reporting"],
    "nodes": [
        {
            "id": "t1",
            "type": "trigger",
            "label": "Start",
            "config": {"triggerType": "manual", "inputSchema": {"query": "string"}},
            "position": {"x": 80, "y": 250},
        },
        {
            "id": "n1",
            "type": "agent",
            "label": "Web Researcher",
            "config": {"agentId": "__RESEARCHER__"},
            "position": {"x": 340, "y": 250},
        },
        {
            "id": "n2",
            "type": "agent",
            "label": "Content Analyst",
            "config": {"agentId": "__ANALYST__"},
            "position": {"x": 600, "y": 250},
        },
        {
            "id": "n3",
            "type": "agent",
            "label": "Report Writer",
            "config": {"agentId": "__REPORTER__"},
            "position": {"x": 860, "y": 250},
        },
        {
            "id": "o1",
            "type": "output",
            "label": "Final Report",
            "config": {"format": "text"},
            "position": {"x": 1120, "y": 250},
        },
    ],
    "edges": [
        {"id": "e1", "source": "t1", "target": "n1"},
        {"id": "e2", "source": "n1", "target": "n2"},
        {"id": "e3", "source": "n2", "target": "n3"},
        {"id": "e4", "source": "n3", "target": "o1"},
    ],
}
