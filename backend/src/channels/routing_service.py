# ============================================================
# JUNO — Channel Routing Service
# Routes incoming messages from any channel to the correct agent.
# © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
# ============================================================
from __future__ import annotations

import asyncio
import uuid

import structlog
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.channels.adapters.mock_adapter import MockChannelAdapter
from src.channels.adapters.whatsapp_bridge import WhatsAppBridgeAdapter
from src.channels.models import AgentChannel, WhatsAppSession
from src.database import AsyncSessionLocal
from src.runtime.models import Execution, ExecutionMessage
from src.runtime.orchestrator import RuntimeOrchestrator
from src.workflows.models import Workflow

log = structlog.get_logger()


class ChannelRoutingService:
    def __init__(self, db: AsyncSession) -> None:
        self._db = db
        self._mock = MockChannelAdapter()
        self._whatsapp = WhatsAppBridgeAdapter()
        self._orchestrator = RuntimeOrchestrator(db)

    async def route_mock_message(
        self, agent_id: uuid.UUID, message: str
    ) -> tuple[str, uuid.UUID]:
        """Route a mock channel message to the agent. Returns (response, execution_id)."""
        execution_id = await self._orchestrator.run_standalone(agent_id, message, "mock")
        result = await self._db.execute(
            select(ExecutionMessage)
            .where(ExecutionMessage.execution_id == execution_id)
            .where(ExecutionMessage.role == "assistant")
            .order_by(ExecutionMessage.timestamp.desc())
            .limit(1)
        )
        msg = result.scalar_one_or_none()
        response = msg.content if msg else "No response generated"
        return response, execution_id

    async def route_whatsapp_message(
        self,
        channel_id: uuid.UUID,
        sender_jid: str,
        message_text: str,
    ) -> None:
        """Route an incoming WhatsApp message to the agent and send back reply."""
        channel = await self._get_channel(channel_id)
        if not channel:
            log.warning("Channel not found", channel_id=str(channel_id))
            return

        workflow_id_str = channel.config.get("workflow_id")
        if workflow_id_str:
            config = {**channel.config, "channel_id": str(channel_id)}
            await self.route_whatsapp_workflow(
                channel_id,
                uuid.UUID(workflow_id_str),
                sender_jid,
                message_text,
                config,
            )
            return

        session = await self._get_or_create_whatsapp_session(channel_id, sender_jid)
        session.context = [*session.context[-20:], {"role": "user", "content": message_text}]

        agent_id = uuid.UUID(str(channel.agent_id))
        response, _ = await self.route_mock_message(agent_id, message_text)

        session.context.append({"role": "assistant", "content": response})
        await self._db.flush()

        config = {**channel.config, "channel_id": str(channel_id)}
        await self._whatsapp.send_message(config, sender_jid, response)
        log.info("WhatsApp message handled", channel_id=str(channel_id))

    async def route_whatsapp_workflow(
        self,
        channel_id: uuid.UUID,
        workflow_id: uuid.UUID,
        sender_jid: str,
        message_text: str,
        wa_config: dict,
    ) -> None:
        """Trigger a full CrewAI workflow from a WhatsApp message."""
        wf: Workflow | None = await self._db.get(Workflow, workflow_id)
        if not wf:
            log.warning("Workflow not found", workflow_id=str(workflow_id))
            await self._whatsapp.send_message(wa_config, sender_jid, "❌ Workflow not found.")
            return

        await self._whatsapp.send_message(
            wa_config, sender_jid, f"⏳ Running workflow *{wf.name}*..."
        )

        input_data = {
            "query": message_text,
            "channel": "whatsapp",
            "sender": sender_jid,
        }

        execution_id = await self._orchestrator.execute_workflow(
            workflow_id, wf.nodes, wf.edges, input_data
        )

        wf_name = wf.name
        wf_nodes = list(wf.nodes)
        wf_edges = list(wf.edges)

        async def _run_background() -> None:
            try:
                async with AsyncSessionLocal() as bg_session:
                    orch = RuntimeOrchestrator(bg_session)
                    await orch.run_workflow_background(
                        execution_id,
                        workflow_id,
                        wf_nodes,
                        wf_edges,
                        {"query": message_text},
                        wf_name,
                    )

                async with AsyncSessionLocal() as result_session:
                    execution: Execution | None = await result_session.get(
                        Execution, execution_id
                    )
                    result_text = ""
                    if execution and execution.output:
                        result_text = (
                            execution.output.get("result")
                            or execution.output.get("response")
                            or ""
                        )

                if result_text:
                    reply = result_text[:3900]
                else:
                    reply = "✅ Workflow completed."

                await self._whatsapp.send_message(wa_config, sender_jid, reply)
                log.info(
                    "WhatsApp workflow completed",
                    channel_id=str(channel_id),
                    workflow_id=str(workflow_id),
                    execution_id=str(execution_id),
                )
            except Exception:
                log.exception(
                    "WhatsApp workflow background task failed",
                    channel_id=str(channel_id),
                    workflow_id=str(workflow_id),
                    execution_id=str(execution_id),
                )

        asyncio.create_task(_run_background())
        log.info(
            "WhatsApp workflow task launched",
            channel_id=str(channel_id),
            workflow_id=str(workflow_id),
            execution_id=str(execution_id),
        )

    async def _get_channel(self, channel_id: uuid.UUID) -> AgentChannel | None:
        result = await self._db.execute(
            select(AgentChannel).where(AgentChannel.id == channel_id)
        )
        return result.scalar_one_or_none()

    async def _get_or_create_whatsapp_session(
        self, channel_id: uuid.UUID, sender_jid: str
    ) -> WhatsAppSession:
        result = await self._db.execute(
            select(WhatsAppSession)
            .where(WhatsAppSession.channel_id == channel_id)
            .where(WhatsAppSession.sender_jid == sender_jid)
        )
        session = result.scalar_one_or_none()
        if not session:
            session = WhatsAppSession(channel_id=channel_id, sender_jid=sender_jid)
            self._db.add(session)
            await self._db.flush()
        return session
