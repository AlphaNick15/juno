# ============================================================
# JUNO — Calculator Tool (safe math evaluation)
# © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
# ============================================================
from __future__ import annotations

import ast
import operator as op

from crewai.tools import tool

# Allowed operators for safe evaluation
_OPERATORS = {
    ast.Add: op.add, ast.Sub: op.sub, ast.Mult: op.mul,
    ast.Div: op.truediv, ast.Pow: op.pow, ast.USub: op.neg,
    ast.UAdd: op.pos, ast.Mod: op.mod, ast.FloorDiv: op.floordiv,
}


def _safe_eval(node: ast.AST) -> float:
    if isinstance(node, ast.Constant) and isinstance(node.value, (int, float)):
        return float(node.value)
    if isinstance(node, ast.BinOp):
        op_fn = _OPERATORS.get(type(node.op))
        if not op_fn:
            raise ValueError(f"Operator not allowed: {type(node.op)}")
        return op_fn(_safe_eval(node.left), _safe_eval(node.right))
    if isinstance(node, ast.UnaryOp):
        op_fn = _OPERATORS.get(type(node.op))
        if not op_fn:
            raise ValueError(f"Unary operator not allowed: {type(node.op)}")
        return op_fn(_safe_eval(node.operand))
    raise ValueError(f"Expression type not allowed: {type(node)}")


@tool("calculator")
def calculator_tool(expression: str) -> str:
    """Safely evaluate a mathematical expression and return the result.

    Args:
        expression: A mathematical expression string, e.g. '2 + 2 * (3 / 4)'

    Returns:
        The numerical result as a string
    """
    try:
        # Strip whitespace and validate
        expr = expression.strip()
        if len(expr) > 500:
            return "Error: Expression too long"

        tree = ast.parse(expr, mode="eval")
        result = _safe_eval(tree.body)

        # Return integer if possible, else float
        if result == int(result):
            return str(int(result))
        return str(round(result, 10))
    except (ValueError, ZeroDivisionError) as e:
        return f"Calculation error: {e}"
    except SyntaxError:
        return f"Syntax error in expression: {expression}"
    except Exception as e:
        return f"Error: {e}"
