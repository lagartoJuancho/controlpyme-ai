# syntax=docker/dockerfile:1.7
# Single multi-target Dockerfile for cpy-api, cpy-worker and cpy-scheduler.
# Shared toolchain/deps/compile stages; each final target copies only its pnpm-deploy payload.
# Runtime is Node 24 Alpine (digest-pinned linux/amd64), not bookworm-slim: official
# 24.20.0-bookworm-slim reports 60 HIGH/CRITICAL OS findings with no Debian fix.
# Alpine + apk upgrade + removal of bundled npm/yarn/corepack is the fail-closed path.

FROM node:24.20.0-alpine@sha256:4caaaf42195bcd6f6f3559a413b20cb8f8ad089e231ee874cf7701643966689f AS toolchain
USER root
WORKDIR /src
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable && corepack prepare pnpm@11.22.0 --activate

FROM toolchain AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/package.json
COPY apps/worker/package.json apps/worker/package.json
COPY apps/scheduler/package.json apps/scheduler/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/config/package.json packages/config/package.json
COPY packages/observability/package.json packages/observability/package.json
COPY packages/contracts/package.json packages/contracts/package.json
COPY packages/shared-kernel/package.json packages/shared-kernel/package.json
RUN pnpm install --frozen-lockfile --ignore-scripts

FROM deps AS compiled
COPY tsconfig.base.json ./
COPY packages/config packages/config
COPY packages/observability packages/observability
COPY apps/api apps/api
COPY apps/worker apps/worker
COPY apps/scheduler apps/scheduler
COPY scripts/artifacts-lib.mjs scripts/artifacts-payload.mjs scripts/
COPY quality/artifacts-policy.json quality/artifacts-policy.json
RUN node scripts/artifacts-payload.mjs --in-place --out /payload

FROM node:24.20.0-alpine@sha256:4caaaf42195bcd6f6f3559a413b20cb8f8ad089e231ee874cf7701643966689f AS runtime
ARG GIT_SHA=unknown
ARG SOURCE_DATE_EPOCH=0
USER root
RUN apk upgrade --no-cache \
    && rm -rf /usr/local/lib/node_modules/npm \
              /usr/local/lib/node_modules/corepack \
              /opt/yarn-v1.22.22 \
    && rm -rf /root/.npm /tmp/* /var/cache/apk/*
LABEL org.opencontainers.image.source="https://github.com/lagartoJuancho/controlpyme-ai" \
      org.opencontainers.image.revision="${GIT_SHA}"
ENV NODE_ENV=production \
    LOG_LEVEL=info \
    TELEMETRY_MODE=disabled \
    ERROR_TRACKING_MODE=disabled
WORKDIR /app

FROM runtime AS cpy-api
ARG GIT_SHA=unknown
LABEL org.opencontainers.image.title="cpy-api" \
      org.opencontainers.image.revision="${GIT_SHA}"
COPY --from=compiled --chown=node:node /payload/cpy-api/ /app/
USER node
ENV SERVICE_NAME=cpy-api \
    HTTP_HOST=0.0.0.0 \
    HTTP_PORT=3001
EXPOSE 3001
CMD ["node", "dist/main.js"]

FROM runtime AS cpy-worker
ARG GIT_SHA=unknown
LABEL org.opencontainers.image.title="cpy-worker" \
      org.opencontainers.image.revision="${GIT_SHA}"
COPY --from=compiled --chown=node:node /payload/cpy-worker/ /app/
USER node
ENV SERVICE_NAME=cpy-worker
CMD ["node", "dist/main.js"]

FROM runtime AS cpy-scheduler
ARG GIT_SHA=unknown
LABEL org.opencontainers.image.title="cpy-scheduler" \
      org.opencontainers.image.revision="${GIT_SHA}"
COPY --from=compiled --chown=node:node /payload/cpy-scheduler/ /app/
USER node
ENV SERVICE_NAME=cpy-scheduler
CMD ["node", "dist/main.js"]
