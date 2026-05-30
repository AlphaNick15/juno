# ============================================================
# JUNO — CrewAI Agent Factory
# Converts a JUNO AgentConfig dict into a crewai.Agent.
# © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
# ============================================================
from __future__ import annotations

import os

import structlog
from crewai import Agent

from src.common.exceptions import ModelProviderKeyMissingError
from src.config import settings
from src.runtime.cost_tracker import CostTrackingCallback
from src.tools.registry import get_tools

log = structlog.get_logger()


def build_llm(model: str, temperature: float, max_tokens: int, callbacks: list) -> object:
    """Build a LangChain chat model for the given model ID."""
    if model.startswith("gpt-"):
        from langchain_openai import ChatOpenAI
        if not settings.OPENAI_API_KEY:
            raise ModelProviderKeyMissingError(
                f"OPENAI_API_KEY is not set but model '{model}' requires it"
            )
        return ChatOpenAI(
            model=model,
            temperature=temperature,
            max_tokens=max_tokens,
            api_key=settings.OPENAI_API_KEY,
            streaming=True,
            # stream_options tells OpenAI to include usage in the final streamed chunk
            # so on_llm_end receives accurate token counts even in streaming mode
            stream_options={"include_usage": True},
            callbacks=callbacks,
        )

    if model.startswith("claude-"):
        from langchain_anthropic import ChatAnthropic
        if not settings.ANTHROPIC_API_KEY:
            raise ModelProviderKeyMissingError(
                f"ANTHROPIC_API_KEY is not set but model '{model}' requires it"
            )
        return ChatAnthropic(
            model=model,
            temperature=temperature,
            max_tokens=max_tokens,
            api_key=settings.ANTHROPIC_API_KEY,
            streaming=True,
            callbacks=callbacks,
        )

    raise ValueError(f"Unsupported model: {model}")


def build_crewai_agent(
    agent_config: dict,
    execution_id: str,
    cost_callback: CostTrackingCallback | None = None,
) -> Agent:
    """Build a crewai.Agent from a JUNO agent config dict.

    Maps:
        role        → Agent.role
        personality → Agent.goal
        system_prompt → Agent.backstory
    """
    model = agent_config["model"]
    rules = agent_config.get("interaction_rules", {})
    temperature = float(rules.get("temperature", 0.7))
    max_tokens = int(rules.get("max_tokens", 2048))
    max_iter = int(rules.get("max_turns", 10))
    rate_limit_rpm = int(agent_config.get("guardrails", {}).get("rate_limit_rpm", 20))

    callbacks = [cost_callback] if cost_callback else []
    llm = build_llm(model, temperature, max_tokens, callbacks)

    # Build backstory: personality prefixed to system_prompt
    personality = agent_config.get("personality", "").strip()
    system_prompt = agent_config.get("system_prompt", "")
    backstory = (
        f"Personality: {personality}\n\n{system_prompt}" if personality else system_prompt
    )

    # Append skills to backstory
    for skill in agent_config.get("skills", []):
        if skill.get("instructions"):
            backstory += f"\n\nSkill — {skill['name']}: {skill['instructions']}"

    tool_ids = agent_config.get("tools", [])
    tools = get_tools(tool_ids)

    log.info(
        "Building CrewAI agent",
        agent_id=agent_config["id"],
        name=agent_config["name"],
        model=model,
        tools=tool_ids,
    )

    return Agent(
        role=agent_config["role"],
        goal=agent_config["personality"] or "Complete the assigned task accurately",
        backstory=backstory,
        tools=tools,
        llm=llm,
        memory=agent_config.get("memory_config", {}).get("enabled", False),
        max_iter=max_iter,
        max_rpm=rate_limit_rpm,
        verbose=settings.is_development,
        allow_delegation=False,  # no auto-delegation — explicit workflow topology
    )
