# ============================================================
# JUNO — HTTP Request Tool (allowlisted external calls)
# © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
# ============================================================
from __future__ import annotations

import json

import httpx
from crewai.tools import tool

# URL prefix allowlist — agents cannot call arbitrary URLs
_ALLOWED_PREFIXES = [
    "https://api.",
    "https://data.",
    "https://jsonplaceholder.typicode.com",
    "https://httpbin.org",
    "https://pokeapi.co",
    "https://api.github.com",
    "https://api.openweathermap.org",
    "https://restcountries.com",
    "https://api.coindesk.com",
]


def _is_allowed(url: str) -> bool:
    return any(url.startswith(prefix) for prefix in _ALLOWED_PREFIXES)


@tool("http_request")
def http_request_tool(url: str, method: str = "GET", body: str = "") -> str:
    """Make an HTTP GET or POST request to an external API.

    Args:
        url:    The URL to request (must start with an allowed prefix)
        method: HTTP method — GET or POST (default: GET)
        body:   JSON body for POST requests (as a JSON string)

    Returns:
        The response body as text (truncated at 2000 chars)
    """
    if not _is_allowed(url):
        return (
            f"Blocked: URL '{url}' is not in the allowed list. "
            f"Allowed prefixes: {', '.join(_ALLOWED_PREFIXES[:3])}..."
        )

    method = method.upper()
    if method not in ("GET", "POST"):
        return "Error: Only GET and POST methods are allowed"

    try:
        timeout = httpx.Timeout(10.0)
        headers = {"Content-Type": "application/json", "Accept": "application/json"}

        if method == "GET":
            resp = httpx.get(url, headers=headers, timeout=timeout, follow_redirects=True)
        else:
            parsed_body = json.loads(body) if body else {}
            resp = httpx.post(url, json=parsed_body, headers=headers, timeout=timeout)

        resp.raise_for_status()
        content = resp.text[:2000]
        return f"Status: {resp.status_code}\n\nResponse:\n{content}"
    except httpx.HTTPStatusError as e:
        return f"HTTP error {e.response.status_code}: {e.response.text[:500]}"
    except Exception as e:
        return f"Request failed: {e}"
