# ============================================================
# JUNO WhatsApp Microservice — Dockerfile
# Baileys: pure Node.js WebSocket, NO Chromium/Puppeteer needed
# © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
# ============================================================

FROM node:20-alpine
WORKDIR /app

RUN apk add --no-cache curl wget

COPY package*.json ./
RUN npm ci --only=production

COPY index.js ./
RUN mkdir -p /app/sessions

EXPOSE 3001
HEALTHCHECK --interval=10s --timeout=5s --retries=5 \
  CMD wget -q --spider http://localhost:3001/health || exit 1

CMD ["node", "index.js"]
