# ============================================================
# JUNO — File Reader Tool (sandboxed /tmp/juno-uploads/ only)
# © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
# ============================================================
from __future__ import annotations

import os
from pathlib import Path

from crewai.tools import tool

_UPLOAD_DIR = Path("/tmp/juno-uploads")  # noqa: S108
_MAX_FILE_SIZE = 100_000  # 100 KB


@tool("file_reader")
def file_reader_tool(filename: str) -> str:
    """Read a text file from the JUNO uploads directory (/tmp/juno-uploads/).

    Args:
        filename: Name of the file to read (no path traversal allowed)

    Returns:
        The text content of the file (truncated at 100 KB)
    """
    # Sanitize filename — strip any path components
    safe_name = Path(filename).name
    if not safe_name or safe_name.startswith("."):
        return "Error: Invalid filename"

    target = _UPLOAD_DIR / safe_name

    # Resolve and verify it's still within the upload dir
    try:
        resolved = target.resolve()
        resolved.relative_to(_UPLOAD_DIR.resolve())
    except ValueError:
        return "Error: Path traversal detected — access denied"

    if not resolved.exists():
        return f"Error: File '{safe_name}' not found in uploads directory"

    if not resolved.is_file():
        return f"Error: '{safe_name}' is not a regular file"

    file_size = resolved.stat().st_size
    if file_size > _MAX_FILE_SIZE:
        return f"Error: File too large ({file_size} bytes, max {_MAX_FILE_SIZE})"

    try:
        content = resolved.read_text(encoding="utf-8", errors="replace")
        return content[:_MAX_FILE_SIZE]
    except Exception as e:
        return f"Error reading file: {e}"
