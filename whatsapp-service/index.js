/**
 * JUNO WhatsApp Microservice
 * Bridges the Python FastAPI backend to WhatsApp via @whiskeysockets/baileys.
 *
 * © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
 * All rights reserved. Unauthorized use prohibited.
 *
 * Exposes:
 *   GET  /health                          → service health
 *   POST /connect  { channel_id, agent_id } → start Baileys session (emit QR events)
 *   POST /send     { jid, text, channel_id } → send WhatsApp message
 *   POST /disconnect { channel_id }       → logout and clear session
 *   GET  /status/:channel_id             → session status
 *
 * On incoming message: POST backend:8000/api/v1/channels/whatsapp/incoming
 * On QR ready:         POST backend:8000/api/v1/channels/whatsapp/qr (via Socket.IO)
 */

'use strict';

const express = require('express');
const axios = require('axios');
const QRCode = require('qrcode');
const pino = require('pino');
const {
  makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
} = require('@whiskeysockets/baileys');
const { Boom } = require('@hapi/boom');
const path = require('path');
const fs = require('fs');

// ── Config ─────────────────────────────────────────────────────
const PORT = parseInt(process.env.PORT || '3001', 10);
const BACKEND_URL = (process.env.BACKEND_URL || 'http://localhost:8000').replace(/\/$/, '');
const SERVICE_SECRET = process.env.WHATSAPP_SERVICE_SECRET || 'devsecret';
const SESSIONS_DIR = path.join(__dirname, 'sessions');
// Inbound messages must start with this word to reach the agent. Lets you
// test by messaging yourself while keeping the bot from replying to its own
// (un-prefixed) replies. Configurable via env.
const TRIGGER_WORD = process.env.WHATSAPP_TRIGGER_WORD || '@junobot';

const log = pino({ level: process.env.LOG_LEVEL || 'info' });
const app = express();
app.use(express.json());

// Active Baileys sessions: channel_id → { sock, state }
const sessions = new Map();

// ── Auth middleware ────────────────────────────────────────────
function requireSecret(req, res, next) {
  const secret = req.headers['x-service-secret'];
  if (secret !== SERVICE_SECRET) {
    return res.status(403).json({ ok: false, error: 'Invalid service secret' });
  }
  next();
}

// ── Helpers ────────────────────────────────────────────────────
async function notifyBackend(path, body) {
  try {
    await axios.post(`${BACKEND_URL}${path}`, body, {
      headers: {
        'Content-Type': 'application/json',
        'X-Service-Secret': SERVICE_SECRET,
      },
      timeout: 10000,
    });
  } catch (err) {
    log.warn({ err: err.message, path }, 'Backend notification failed');
  }
}

function extractTextFromMessage(msg) {
  const m = msg.message;
  if (!m) return null;
  return (
    m.conversation ||
    m.extendedTextMessage?.text ||
    m.ephemeralMessage?.message?.extendedTextMessage?.text ||
    null
  );
}

async function startSession(channelId, agentId) {
  if (sessions.has(channelId)) {
    log.info({ channelId }, 'Session already active');
    return;
  }

  const sessionDir = path.join(SESSIONS_DIR, channelId);
  if (!fs.existsSync(sessionDir)) fs.mkdirSync(sessionDir, { recursive: true });

  const { state, saveCreds } = await useMultiFileAuthState(sessionDir);
  const { version } = await fetchLatestBaileysVersion();

  const sock = makeWASocket({
    version,
    auth: state,
    printQRInTerminal: false,
    browser: ['JUNO Platform', 'Chrome', '1.0.0'],
    logger: pino({ level: 'warn' }),
  });

  sessions.set(channelId, { sock, agentId, status: 'pending_qr' });

  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', async (update) => {
    const { connection, lastDisconnect, qr } = update;

    if (qr) {
      try {
        const qrPng = await QRCode.toDataURL(qr);
        log.info({ channelId }, 'QR code generated');
        await notifyBackend('/api/v1/channels/whatsapp/qr-event', {
          channel_id: channelId,
          agent_id: agentId,
          qr: qrPng,
        });
      } catch (err) {
        log.error({ err: err.message }, 'Failed to generate QR PNG');
      }
    }

    if (connection === 'open') {
      const phoneNumber = sock.user?.id?.split(':')[0] || '';
      sessions.get(channelId).status = 'authenticated';
      sessions.get(channelId).phoneNumber = phoneNumber;
      log.info({ channelId, phoneNumber }, 'WhatsApp session authenticated');
      await notifyBackend('/api/v1/channels/whatsapp/ready-event', {
        channel_id: channelId,
        agent_id: agentId,
        phone_number: phoneNumber,
      });
    }

    if (connection === 'close') {
      const statusCode = lastDisconnect?.error instanceof Boom
        ? lastDisconnect.error.output?.statusCode
        : null;
      const shouldReconnect = statusCode !== DisconnectReason.loggedOut;

      log.info({ channelId, statusCode, shouldReconnect }, 'Connection closed');
      sessions.get(channelId).status = 'disconnected';

      await notifyBackend('/api/v1/channels/whatsapp/disconnect-event', {
        channel_id: channelId,
        agent_id: agentId,
        reason: String(statusCode),
      });

      if (shouldReconnect) {
        log.info({ channelId }, 'Reconnecting...');
        sessions.delete(channelId);
        setTimeout(() => startSession(channelId, agentId), 5000);
      }
    }
  });

  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify') return;
    for (const msg of messages) {
      const senderJid = msg.key.remoteJid || '';
      // Only respond to direct 1:1 chats. Block groups (@g.us), broadcast
      // lists / status (@broadcast), and newsletter channels (@newsletter) so
      // the agent never blasts replies into every group the account is in.
      // Everything else — phone JIDs (@s.whatsapp.net) and the newer
      // privacy-preserving Linked IDs (@lid, used by self-chat and many
      // modern 1:1 chats) — is treated as a direct message.
      if (/@(g\.us|broadcast|newsletter)$/.test(senderJid)) {
        log.info({ channelId, senderJid }, 'Ignoring non-direct message');
        continue;
      }

      const text = extractTextFromMessage(msg);
      if (!text) continue;

      // Require an explicit trigger word at the start (e.g. "@junobot ...").
      // This is what makes self-testing possible: messages you send to
      // yourself are flagged fromMe, but the bot's own replies are NOT
      // prefixed with the trigger — so they're ignored and never loop.
      const triggered = text.trim().toLowerCase().startsWith(TRIGGER_WORD.toLowerCase());
      if (!triggered) {
        log.info({ channelId, senderJid, fromMe: !!msg.key.fromMe }, 'Ignoring message without trigger word');
        continue;
      }
      // Strip the trigger so the agent receives the clean question.
      const cleanText = text.trim().slice(TRIGGER_WORD.length).trim() || text.trim();

      log.info({ channelId, senderJid, text: cleanText.slice(0, 50) }, 'Incoming WhatsApp message');
      await notifyBackend('/api/v1/channels/whatsapp/incoming', {
        channel_id: channelId,
        sender_jid: senderJid,
        text: cleanText,
        timestamp: new Date().toISOString(),
      });
    }
  });

  log.info({ channelId }, 'Baileys session started');
}

// ── Routes ─────────────────────────────────────────────────────
app.get('/health', (req, res) => {
  res.json({ ok: true, sessions: sessions.size, timestamp: new Date().toISOString() });
});

app.post('/connect', requireSecret, async (req, res) => {
  const { channel_id, agent_id } = req.body;
  if (!channel_id) return res.status(400).json({ ok: false, error: 'channel_id required' });
  try {
    await startSession(channel_id, agent_id || '');
    res.json({ ok: true, channel_id, status: 'starting' });
  } catch (err) {
    log.error({ err: err.message, channel_id }, 'Failed to start session');
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.post('/send', requireSecret, async (req, res) => {
  const { jid, text, channel_id } = req.body;
  if (!jid || !text) return res.status(400).json({ ok: false, error: 'jid and text required' });

  const session = sessions.get(channel_id);
  if (!session || session.status !== 'authenticated') {
    return res.status(409).json({ ok: false, error: 'WhatsApp session not authenticated' });
  }

  try {
    await session.sock.sendMessage(jid, { text });
    res.json({ ok: true });
  } catch (err) {
    log.error({ err: err.message, jid }, 'Failed to send message');
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.post('/disconnect', requireSecret, async (req, res) => {
  const { channel_id } = req.body;
  const session = sessions.get(channel_id);
  if (session) {
    try {
      await session.sock.logout();
    } catch (_) { /* ignore */ }
    sessions.delete(channel_id);
    // Clean session files
    const sessionDir = path.join(SESSIONS_DIR, channel_id);
    if (fs.existsSync(sessionDir)) fs.rmSync(sessionDir, { recursive: true, force: true });
  }
  res.json({ ok: true });
});

app.get('/status/:channelId', requireSecret, (req, res) => {
  const session = sessions.get(req.params.channelId);
  if (!session) return res.json({ connected: false, status: 'not_started' });
  res.json({
    connected: session.status === 'authenticated',
    status: session.status,
    phone_number: session.phoneNumber || null,
  });
});

// ── Start server ───────────────────────────────────────────────
app.listen(PORT, () => {
  log.info({ port: PORT, backend: BACKEND_URL }, 'JUNO WhatsApp microservice started');
  if (!fs.existsSync(SESSIONS_DIR)) fs.mkdirSync(SESSIONS_DIR, { recursive: true });
});

module.exports = app;
