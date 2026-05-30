# ============================================================
# JUNO — Tool Registry
# © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
# ============================================================
from __future__ import annotations

from src.tools.calculator import calculator_tool
from src.tools.code_executor import code_executor_tool
from src.tools.file_reader import file_reader_tool
from src.tools.http_request import http_request_tool
from src.tools.web_search import web_search_tool

TOOL_REGISTRY: dict[str, object] = {
    "web_search":    web_search_tool,
    "calculator":    calculator_tool,
    "http_request":  http_request_tool,
    "code_executor": code_executor_tool,
    "file_reader":   file_reader_tool,
}

TOOL_METADATA: dict[str, dict] = {
    "web_search":    {"name": "Web Search",    "description": "Search the web for current information", "requires_api_key": False, "note": "DuckDuckGo (free) or SerpAPI if key provided"},
    "calculator":    {"name": "Calculator",    "description": "Safely evaluate mathematical expressions", "requires_api_key": False},
    "http_request":  {"name": "HTTP Request",  "description": "Make HTTP GET/POST requests to external APIs", "requires_api_key": False},
    "code_executor": {"name": "Code Executor", "description": "Execute Python code in a secure sandbox", "requires_api_key": False},
    "file_reader":   {"name": "File Reader",   "description": "Read text files from the uploads directory", "requires_api_key": False},
}


def get_tools(tool_ids: list[str]) -> list:
    """Return a list of crewai/langchain tool instances for the given IDs."""
    tools = []
    for tool_id in tool_ids:
        if tool_id in TOOL_REGISTRY:
            tools.append(TOOL_REGISTRY[tool_id])
    return tools


def get_all_tool_metadata() -> list[dict]:
    return [
        {"id": tid, **meta}
        for tid, meta in TOOL_METADATA.items()
    ]
