# ============================================================
# JUNO — Web Search Tool
# Uses SerpAPI if key is configured, otherwise DuckDuckGo (free).
# © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
# ============================================================
from __future__ import annotations

import httpx
from crewai.tools import tool


@tool("web_search")
def web_search_tool(query: str, max_results: int = 5) -> str:
    """Search the web for current and accurate information.

    Args:
        query: The search query string
        max_results: Maximum number of results to return (default: 5)

    Returns:
        A text summary of the most relevant search results
    """
    import os

    serpapi_key = os.getenv("SERPAPI_API_KEY")

    if serpapi_key:
        return _serpapi_search(query, max_results, serpapi_key)
    return _duckduckgo_search(query, max_results)


def _duckduckgo_search(query: str, max_results: int) -> str:
    """Free DuckDuckGo Instant Answer API fallback."""
    try:
        resp = httpx.get(
            "https://api.duckduckgo.com/",
            params={"q": query, "format": "json", "no_html": "1", "skip_disambig": "1"},
            timeout=10.0,
        )
        resp.raise_for_status()
        data = resp.json()

        results = []
        abstract = data.get("AbstractText", "")
        if abstract:
            results.append(f"Summary: {abstract}")
            if data.get("AbstractURL"):
                results.append(f"Source: {data['AbstractURL']}")

        for topic in data.get("RelatedTopics", [])[:max_results]:
            if isinstance(topic, dict) and "Text" in topic:
                results.append(f"- {topic['Text']}")

        return "\n".join(results) if results else f"No results found for: {query}"
    except Exception as e:
        return f"Search failed: {e}"


def _serpapi_search(query: str, max_results: int, api_key: str) -> str:
    """SerpAPI search for richer results."""
    try:
        resp = httpx.get(
            "https://serpapi.com/search",
            params={"q": query, "api_key": api_key, "num": max_results},
            timeout=15.0,
        )
        resp.raise_for_status()
        data = resp.json()

        results = []
        for item in data.get("organic_results", [])[:max_results]:
            title = item.get("title", "")
            snippet = item.get("snippet", "")
            link = item.get("link", "")
            results.append(f"**{title}**\n{snippet}\n{link}")

        return "\n\n".join(results) if results else f"No results found for: {query}"
    except Exception as e:
        return f"SerpAPI search failed: {e}"
