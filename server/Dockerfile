# syntax=docker/dockerfile:1.7
# Production Multi-Stage Dockerfile for MasterHRMS Express API (CHK-12.06)
# Non-root USER node, dumb-init PID 1 signal forwarding, pruned prod deps, HEALTHCHECK.

FROM node:22-alpine AS builder
WORKDIR /app

RUN apk add --no-cache openssl libc6-compat

COPY package.json package-lock.json* ./
COPY server/package.json ./server/package.json
COPY scripts/validate_schema_encoding.cjs ./scripts/validate_schema_encoding.cjs
COPY server/prisma ./server/prisma

RUN npm ci --workspace=hrms-server --include-workspace-root=false --no-audit --no-fund || (cd server && npm ci --no-audit --no-fund)

COPY server ./server
WORKDIR /app/server
RUN npm run build
RUN npm prune --omit=dev

FROM node:22-alpine AS runner
WORKDIR /app/server

RUN apk add --no-cache dumb-init openssl curl python3 py3-pip

COPY --from=builder /app/server/scripts/requirements.txt ./scripts/requirements.txt
RUN python3 -m venv /opt/traces-venv \
  && /opt/traces-venv/bin/pip install --no-cache-dir -r ./scripts/requirements.txt

ENV NODE_ENV=production \
    PORT=4000 \
    HOST=0.0.0.0 \
    SHUTDOWN_TIMEOUT_MS=30000 \
    TRACES_PYTHON_BIN=/opt/traces-venv/bin/python

COPY --from=builder --chown=node:node /app/server/package.json ./package.json
COPY --from=builder --chown=node:node /app/server/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/server/dist ./dist
COPY --from=builder --chown=node:node /app/server/prisma ./prisma
COPY --from=builder --chown=node:node /app/server/public ./public
COPY --from=builder --chown=node:node /app/server/scripts/traces_part_a_merge.py ./scripts/traces_part_a_merge.py

USER node
EXPOSE 4000

HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=3 \
  CMD curl -fsS http://127.0.0.1:4000/health/live || exit 1

ENTRYPOINT ["/usr/bin/dumb-init", "--"]
CMD ["node", "dist/index.js"]
