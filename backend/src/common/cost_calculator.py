# ============================================================
# JUNO — Token Cost Calculator
# © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
# ============================================================
from __future__ import annotations

# Cost per 1,000 tokens in USD (as of 2025)
MODEL_PRICING: dict[str, dict[str, float]] = {
    # OpenAI
    "gpt-4o":          {"input": 0.005,   "output": 0.015,   "provider": "openai"},
    "gpt-4o-mini":     {"input": 0.00015, "output": 0.0006,  "provider": "openai"},
    "gpt-4-turbo":     {"input": 0.010,   "output": 0.030,   "provider": "openai"},
    "gpt-3.5-turbo":   {"input": 0.0005,  "output": 0.0015,  "provider": "openai"},
    # Anthropic
    "claude-3-5-sonnet-20241022": {"input": 0.003,   "output": 0.015,   "provider": "anthropic"},
    "claude-3-haiku-20240307":    {"input": 0.00025, "output": 0.00125, "provider": "anthropic"},
    "claude-3-opus-20240229":     {"input": 0.015,   "output": 0.075,   "provider": "anthropic"},
}

_DEFAULT_PRICING = {"input": 0.002, "output": 0.002, "provider": "unknown"}


def calculate_cost(
    model: str,
    prompt_tokens: int,
    completion_tokens: int,
) -> float:
    """Return estimated cost in USD for a given model + token counts."""
    pricing = MODEL_PRICING.get(model, _DEFAULT_PRICING)
    cost = (
        (prompt_tokens / 1000) * pricing["input"]
        + (completion_tokens / 1000) * pricing["output"]
    )
    return round(cost, 8)


def get_provider(model: str) -> str:
    return MODEL_PRICING.get(model, _DEFAULT_PRICING)["provider"]


def get_available_models(has_openai: bool, has_anthropic: bool) -> dict[str, list[dict]]:
    """Return models grouped by provider with availability flags."""
    catalog = {
        "openai": [
            {"id": "gpt-4o",        "display_name": "GPT-4o",        "input_cost": 0.005,   "output_cost": 0.015,   "available": has_openai},
            {"id": "gpt-4o-mini",   "display_name": "GPT-4o Mini",   "input_cost": 0.00015, "output_cost": 0.0006,  "available": has_openai},
            {"id": "gpt-4-turbo",   "display_name": "GPT-4 Turbo",   "input_cost": 0.010,   "output_cost": 0.030,   "available": has_openai},
            {"id": "gpt-3.5-turbo", "display_name": "GPT-3.5 Turbo", "input_cost": 0.0005,  "output_cost": 0.0015,  "available": has_openai},
        ],
        "anthropic": [
            {"id": "claude-3-5-sonnet-20241022", "display_name": "Claude 3.5 Sonnet", "input_cost": 0.003,   "output_cost": 0.015,   "available": has_anthropic},
            {"id": "claude-3-haiku-20240307",    "display_name": "Claude 3 Haiku",    "input_cost": 0.00025, "output_cost": 0.00125, "available": has_anthropic},
            {"id": "claude-3-opus-20240229",     "display_name": "Claude 3 Opus",     "input_cost": 0.015,   "output_cost": 0.075,   "available": has_anthropic},
        ],
    }
    return catalog
