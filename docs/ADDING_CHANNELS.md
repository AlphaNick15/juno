<!--
  ╔══════════════════════════════════════════════════════════════════════════╗
  ║                        PROPRIETARY & CONFIDENTIAL                        ║
  ║  © 2025 Nikhil Jha. All rights reserved.                                ║
  ╚══════════════════════════════════════════════════════════════════════════╝
-->

# Guide: Adding a New Messaging Channel
## JUNO — AI Agent Orchestration Platform
**Stack:** Python 3.12 + FastAPI + CrewAI

This guide explains how to add a third messaging channel (e.g., Slack, Discord, SMS) to JUNO. The channel system is built around a `BaseChannelAdapter` abstract base class (`backend/src/channels/adapters/base.py`). Adding a new channel is additive only.

---

## Step 1: Create the Channel Adapter

Create `backend/src/channels/adapters/slack_adapter.py` and subclass `BaseChannelAdapter`. The ABC defines exactly four abstract coroutines — `connect`, `send_message`, `disconnect`, and `get_status` — plus a `channel_type` class attribute. There is **no** `parse_incoming` hook; message normalisation into the shared `IncomingMessage` dataclass happens wherever you receive the inbound event (a webhook route, or the routing service).

```python
# backend/src/channels/adapters/slack_adapter.py
from src.channels.adapters.base import BaseChannelAdapter, ChannelStatus
from slack_sdk.web.async_client import AsyncWebClient

class SlackAdapter(BaseChannelAdapter):
    channel_type = "slack"

    async def connect(self, channel_id: str, config: dict) -> None:
        """Called when a channel is registered (or on startup) — verify credentials."""
        client = AsyncWebClient(token=config["bot_token"])
        await client.auth_test()   # raises SlackApiError if token invalid

    async def send_message(self, config: dict, recipient_id: str, text: str) -> None:
        """Send a reply to the originating user/chat."""
        client = AsyncWebClient(token=config["bot_token"])
        await client.chat_postMessage(channel=recipient_id, text=text)

    async def disconnect(self, config: dict) -> None:
        """Clean up webhooks, subscriptions, etc. on channel delete."""
        pass   # add Slack app unsubscription logic if needed

    async def get_status(self, config: dict) -> ChannelStatus:
        try:
            client = AsyncWebClient(token=config["bot_token"])
            res = await client.auth_test()
            return ChannelStatus(connected=True, detail=f"Connected as {res['user']}")
        except Exception as e:
            return ChannelStatus(connected=False, detail=str(e))
```

`IncomingMessage` (also in `base.py`) has these fields: `sender_id`, `text`, `channel_ref` (default `""`), `sender_name` (default `""`), `raw` (default `None`).

---

## Step 2: Wire the Adapter into the Routing Service

The `ChannelRoutingService` (`backend/src/channels/routing_service.py`) does **not** use an adapter registry dict — it instantiates the adapters it needs directly in `__init__` (`self._mock`, `self._telegram`, `self._whatsapp`) and exposes a `route_<channel>_message(...)` method per channel. Add an instance and a routing method:

```python
# in ChannelRoutingService.__init__
from src.channels.adapters.slack_adapter import SlackAdapter
...
self._slack = SlackAdapter()

# new method, mirroring route_telegram_message / route_whatsapp_message
async def route_slack_message(self, channel_id: uuid.UUID, sender_id: str, text: str) -> None:
    channel = await self._get_channel(channel_id)
    if not channel:
        return
    agent_id = uuid.UUID(str(channel.agent_id))
    response, _ = await self.route_mock_message(agent_id, text)   # runs the agent
    await self._slack.send_message(channel.config, sender_id, response)
```

For a **polling** or **socket-mode** channel (like Telegram), also wire a startup hook in `backend/src/channels/manager.py` following `start_telegram_channel` / `start_active_channels`, so the live session is re-established on every backend restart (polling state is in-memory).

---

## Step 3: Persist the Channel Type

Channel rows are stored in the `agent_channels` table with a free-form `channel_type` string and a JSON `config` column (see `backend/src/channels/models.py`); the value is set straight from the request body in `POST /channels`. There is no Pydantic discriminated-union of channel configs in `agents/schemas.py`, and `create_channel` accepts a raw `dict`, so a new type generally needs **no migration**.

If you want to harden the type with a DB check constraint (optional), add an Alembic migration:

```python
# backend/alembic/versions/XXX_add_slack_channel.py
def upgrade() -> None:
    op.execute("""
        ALTER TABLE agent_channels
            DROP CONSTRAINT IF EXISTS agent_channels_channel_type_check;
        ALTER TABLE agent_channels
            ADD CONSTRAINT agent_channels_channel_type_check
            CHECK (channel_type IN ('mock', 'telegram', 'whatsapp', 'slack'));
    """)
```

Apply it:
```bash
cd backend && alembic upgrade head
```

> If you want strongly-typed validation for the new config, add a request model in `backend/src/channels/schemas.py` (alongside `CreateMockChannelRequest`, `CreateTelegramChannelRequest`, `CreateWhatsAppChannelRequest`) and extend the `CreateChannelRequest` union there.

---

## Step 4: Add the Webhook/Event Route (if needed)

If Slack uses the Events API (webhooks), add a route to `backend/src/channels/router.py`. Note `create_channel` and friends build the routing service via the `get_routing_svc` dependency, and inbound handlers route in a background task using their **own** DB session (the request-scoped session is closed once the handler returns):

```python
@router.post("/slack/events")
async def handle_slack_event(
    request: Request,
    svc: ChannelRoutingService = Depends(get_routing_svc),
) -> dict:
    body = await request.json()
    # Slack sends a challenge on first setup — respond immediately
    if body.get("type") == "url_verification":
        return {"challenge": body["challenge"]}
    # Route the actual event to the assigned agent (background, own session)
    ...
    return {"ok": True}
```

If using polling or socket mode instead, start it inside `SlackAdapter.connect()` and wire it through `manager.py` (Step 2).

---

## Step 5: Add the UI Form (Angular)

In the Angular frontend, open `channel-config.tab.ts` and add a Slack sub-tab:

```html
<!-- channel-config.tab.html — add alongside existing tabs -->
<mat-tab label="Slack">
  <app-slack-channel-form
    [formGroup]="slackForm"
    [channelStatus]="agent.channels | channelStatus:'slack'">
  </app-slack-channel-form>
</mat-tab>
```

Create `slack-channel-form.component.ts` following the same pattern as `telegram-channel-form.component.ts` — just different field names (`bot_token`, `workspace_id`).

---

## Checklist Summary

- [ ] `backend/src/channels/adapters/slack_adapter.py` — implements `BaseChannelAdapter` (connect / send_message / disconnect / get_status)
- [ ] Wired into `ChannelRoutingService` (adapter instance + `route_slack_message`)
- [ ] Live-session startup hook added to `channels/manager.py` (if polling/socket mode)
- [ ] (Optional) Alembic check constraint + request schema/union in `channels/schemas.py`; apply with `alembic upgrade head`
- [ ] Webhook route added to `channels/router.py` (if using Slack Events API)
- [ ] `frontend/.../slack-channel-form.component.ts` — UI form
- [ ] Unit test: `backend/tests/unit/test_slack_adapter.py`
- [ ] Integration test: `POST /channels` with `channel_type: 'slack'`
- [ ] README updated to list Slack in supported channels

---

*© 2025 Nikhil Jha — Proprietary & Confidential. All rights reserved.*
