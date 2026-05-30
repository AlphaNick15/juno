# ============================================================
# JUNO — Unit Tests: Flow Builder (metadata extraction + multi-hop)
# © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
# ============================================================
from __future__ import annotations

import pytest

from src.runtime.flow_builder import _extract_metadata_from_output


# ── _extract_metadata_from_output ──────────────────────────────

class TestExtractMetadataFromOutput:
    """Covers all three extraction strategies."""

    # Strategy 1: JSON code block
    def test_json_code_block_score(self):
        output = 'Here is my evaluation:\n```json\n{"score": 8, "feedback": "Good"}\n```'
        result = _extract_metadata_from_output(output)
        assert result["score"] == 8
        assert result["feedback"] == "Good"

    def test_json_code_block_keys_are_lower_cased(self):
        output = '```json\n{"Score": 7, "Category": "Technical"}\n```'
        result = _extract_metadata_from_output(output)
        assert "score" in result
        assert "category" in result

    def test_json_code_block_float_score(self):
        output = '```json\n{"score": 7.5}\n```'
        result = _extract_metadata_from_output(output)
        assert result["score"] == 7.5

    # Strategy 2: bare JSON object
    def test_bare_json_object_score(self):
        output = 'After careful review: {"score": 6, "status": "needs_revision"}'
        result = _extract_metadata_from_output(output)
        assert result["score"] == 6
        assert result["status"] == "needs_revision"

    def test_bare_json_object_with_category(self):
        output = 'Classification result: {"category": "technical"}'
        result = _extract_metadata_from_output(output)
        assert result["category"] == "technical"

    # Strategy 3: key: value patterns
    def test_key_value_score_colon(self):
        output = "The content is well-structured.\nScore: 8\nThe writing could improve slightly."
        result = _extract_metadata_from_output(output)
        assert result["score"] == 8

    def test_key_value_score_case_insensitive(self):
        output = "SCORE: 9 — Excellent quality."
        result = _extract_metadata_from_output(output)
        assert result["score"] == 9

    def test_key_value_category(self):
        output = "Category: technical — this is a bug report."
        result = _extract_metadata_from_output(output)
        assert result["category"] == "technical"

    def test_key_value_rating(self):
        output = "Rating: 7.5 out of 10."
        result = _extract_metadata_from_output(output)
        assert result["rating"] == 7.5

    def test_key_value_integer_preserved(self):
        """Integer scores should not become floats."""
        output = "score: 8"
        result = _extract_metadata_from_output(output)
        assert result["score"] == 8
        assert isinstance(result["score"], int)

    # Edge cases
    def test_empty_string_returns_empty_dict(self):
        assert _extract_metadata_from_output("") == {}

    def test_no_structured_data_returns_empty_dict(self):
        output = "The draft looks great! I have no specific issues to flag."
        result = _extract_metadata_from_output(output)
        assert result == {}

    def test_json_code_block_takes_priority_over_bare_json(self):
        """Code block (score=9) should win over bare JSON (score=5) lower in the text."""
        output = '```json\n{"score": 9}\n```\nOther data: {"score": 5}'
        result = _extract_metadata_from_output(output)
        assert result["score"] == 9

    def test_multiple_numeric_fields(self):
        output = "```json\n{\"score\": 7, \"confidence\": 0.95}\n```"
        result = _extract_metadata_from_output(output)
        assert result["score"] == 7
        assert abs(result["confidence"] - 0.95) < 1e-9

    def test_condition_score_gte_7_passes(self):
        """Simulate the Quality Review Loop condition: score >= 7."""
        output = "The draft is strong.\nScore: 8\nMinor improvements suggested."
        result = _extract_metadata_from_output(output)
        assert result.get("score", 0) >= 7

    def test_condition_score_lt_7_fails(self):
        """Simulate the Quality Review Loop feedback: score < 7 → loop again."""
        output = "The draft needs significant work. Score: 5. Please revise the structure."
        result = _extract_metadata_from_output(output)
        assert result.get("score", 0) < 7

    def test_malformed_json_falls_through_to_kv(self):
        """Broken JSON should not crash — falls through to key:value strategy."""
        output = "Result: {broken json here}\nScore: 7"
        result = _extract_metadata_from_output(output)
        # Key:value extraction still works
        assert result.get("score") == 7
