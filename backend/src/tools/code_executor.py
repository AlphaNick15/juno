# ============================================================
# JUNO — Code Executor Tool (subprocess sandbox)
# © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
# ============================================================
from __future__ import annotations

import subprocess
import sys

from crewai.tools import tool

_BLOCKED_KEYWORDS = [
    "import os", "import sys", "import subprocess", "import socket",
    "open(", "__import__", "exec(", "eval(", "compile(",
    "importlib", "requests", "httpx", "urllib",
]

_MAX_CODE_LEN = 2000
_TIMEOUT_SECONDS = 5


@tool("code_executor")
def code_executor_tool(code: str) -> str:
    """Execute Python code in a restricted subprocess sandbox and return output.

    Args:
        code: Python code to execute. No network access, no file I/O.

    Returns:
        Standard output of the code (truncated at 1000 chars)
    """
    if len(code) > _MAX_CODE_LEN:
        return f"Error: Code too long ({len(code)} chars, max {_MAX_CODE_LEN})"

    # Static check for blocked patterns
    code_lower = code.lower()
    for keyword in _BLOCKED_KEYWORDS:
        if keyword.lower() in code_lower:
            return f"Blocked: '{keyword}' is not allowed in the code executor"

    # Wrap in safe builtins restriction
    safe_wrapper = f"""
import sys
import builtins

_safe_builtins = {{
    'print': print, 'range': range, 'len': len, 'int': int, 'float': float,
    'str': str, 'list': list, 'dict': dict, 'tuple': tuple, 'set': set,
    'bool': bool, 'abs': abs, 'max': max, 'min': min, 'sum': sum,
    'round': round, 'sorted': sorted, 'enumerate': enumerate, 'zip': zip,
    'map': map, 'filter': filter, 'isinstance': isinstance, 'type': type,
    'True': True, 'False': False, 'None': None,
}}

exec(compile('''{code.replace("'", "\\'")}''', '<code>', 'exec'),
     {{'__builtins__': _safe_builtins}})
"""

    try:
        result = subprocess.run(
            [sys.executable, "-c", safe_wrapper],
            capture_output=True,
            text=True,
            timeout=_TIMEOUT_SECONDS,
            env={},   # empty environment = no env var access
        )
        if result.returncode != 0:
            return f"Error:\n{result.stderr[:500]}"
        output = result.stdout[:1000]
        return output if output else "(No output)"
    except subprocess.TimeoutExpired:
        return f"Error: Code execution timed out after {_TIMEOUT_SECONDS}s"
    except Exception as e:
        return f"Execution failed: {e}"
