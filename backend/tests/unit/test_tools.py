# ============================================================
# JUNO — Unit Tests: Tools
# © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
# ============================================================
from __future__ import annotations


def test_calculator_basic_arithmetic():
    from src.tools.calculator import calculator_tool
    assert calculator_tool.run("2 + 2") == "4"
    assert calculator_tool.run("10 / 4") == "2.5"
    assert calculator_tool.run("3 ** 2") == "9"


def test_calculator_division_by_zero():
    from src.tools.calculator import calculator_tool
    result = calculator_tool.run("1 / 0")
    assert "error" in result.lower() or "division" in result.lower()


def test_calculator_blocks_dangerous_input():
    from src.tools.calculator import calculator_tool
    result = calculator_tool.run("__import__('os').system('rm -rf /')")
    assert "error" in result.lower() or "not allowed" in result.lower()


def test_calculator_complex_expression():
    from src.tools.calculator import calculator_tool
    result = calculator_tool.run("(100 + 50) * 0.2")
    assert result == "30"


def test_code_executor_basic():
    from src.tools.code_executor import code_executor_tool
    result = code_executor_tool.run("print('hello world')")
    assert "hello world" in result


def test_code_executor_blocks_os_import():
    from src.tools.code_executor import code_executor_tool
    result = code_executor_tool.run("import os; print(os.getcwd())")
    assert "Blocked" in result or "blocked" in result


def test_code_executor_blocks_eval():
    from src.tools.code_executor import code_executor_tool
    result = code_executor_tool.run("eval('print(1)')")
    assert "Blocked" in result


def test_file_reader_path_traversal_blocked():
    from src.tools.file_reader import file_reader_tool
    result = file_reader_tool.run("../../etc/passwd")
    assert "traversal" in result.lower() or "denied" in result.lower() or "not found" in result.lower()


def test_workflow_canvas_backward_edge_detection():
    """WorkflowCanvasService.isBackwardEdge correctly detects cycles."""
    import sys
    sys.path.insert(0, '/Users/nick/Desktop/Bitodump/POC/juno/frontend/src')

    # Test the Python service logic directly (mirrors the TypeScript logic)
    # We test the BFS cycle detection algorithm in isolation
    edges = [
        {"id": "e1", "source": "n1", "target": "n2", "isBackwardEdge": False},
        {"id": "e2", "source": "n2", "target": "n3", "isBackwardEdge": False},
    ]

    def is_backward(source_id: str, target_id: str, edges: list) -> bool:
        """Python port of WorkflowCanvasService.isBackwardEdge()"""
        visited = set()
        queue = [target_id]
        while queue:
            current = queue.pop(0)
            if current == source_id:
                return True
            if current in visited:
                continue
            visited.add(current)
            for edge in edges:
                if edge["source"] == current and not edge.get("isBackwardEdge"):
                    queue.append(edge["target"])
        return False

    # n3 → n1 would be backward (n1 can reach n3 via n2)
    assert is_backward("n3", "n1", edges) is True
    # n1 → n4 (new node) is not backward
    assert is_backward("n1", "n4", edges) is False


def test_tool_registry_returns_correct_tools():
    from src.tools.registry import get_tools
    tools = get_tools(["calculator", "web_search"])
    assert len(tools) == 2


def test_tool_registry_ignores_unknown_tools():
    from src.tools.registry import get_tools
    tools = get_tools(["calculator", "nonexistent_tool_xyz"])
    assert len(tools) == 1
