# ============================================================
# JUNO — Template: Multi-Channel Customer Support Bot
# © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
# ============================================================

SUPPORT_BOT_TEMPLATE: dict = {
    "id": "support-bot-v1",
    "name": "Multi-Channel Customer Support Bot",
    "description": (
        "Triage agent classifies incoming messages and routes to Technical or General "
        "specialist via conditional edge. Response Composer formats the final reply. "
        "Works with WhatsApp or Mock channel."
    ),
    "tags": ["whatsapp", "support", "conditional"],
    "nodes": [
        {
            "id": "t1",
            "type": "trigger",
            "label": "Channel Trigger",
            "config": {"triggerType": "channel"},
            "position": {"x": 80, "y": 280},
        },
        {
            "id": "n1",
            "type": "agent",
            "label": "Triage Agent",
            "config": {"agentId": "__TRIAGE__"},
            "position": {"x": 340, "y": 280},
        },
        {
            "id": "c1",
            "type": "condition",
            "label": "Is Technical?",
            "config": {"expression": "state.metadata.category === 'technical'"},
            "position": {"x": 600, "y": 280},
        },
        {
            "id": "n2",
            "type": "agent",
            "label": "Technical Specialist",
            "config": {"agentId": "__TECHNICAL__"},
            "position": {"x": 860, "y": 160},
        },
        {
            "id": "n3",
            "type": "agent",
            "label": "General Assistant",
            "config": {"agentId": "__GENERAL__"},
            "position": {"x": 860, "y": 400},
        },
        {
            "id": "n4",
            "type": "agent",
            "label": "Response Composer",
            "config": {"agentId": "__COMPOSER__"},
            "position": {"x": 1120, "y": 280},
        },
        {
            "id": "o1",
            "type": "output",
            "label": "Send Reply",
            "config": {"format": "text", "channel": "source"},
            "position": {"x": 1380, "y": 280},
        },
    ],
    "edges": [
        {"id": "e1", "source": "t1", "target": "n1"},
        {"id": "e2", "source": "n1", "target": "c1"},
        {
            "id": "e3",
            "source": "c1",
            "target": "n2",
            "condition": "state.metadata.category === 'technical'",
            "label": "Technical",
        },
        {
            "id": "e4",
            "source": "c1",
            "target": "n3",
            "condition": "state.metadata.category !== 'technical'",
            "label": "General",
        },
        {"id": "e5", "source": "n2", "target": "n4"},
        {"id": "e6", "source": "n3", "target": "n4"},
        {"id": "e7", "source": "n4", "target": "o1"},
    ],
}
