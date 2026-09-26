# syntax=docker/dockerfile:1.7.1@sha256:a57df69d0ea827fb7266491f2813635de6f17269be881f696fbfdf2d83dda33e
# Single multi-target Dockerfile for cpy-api, cpy-worker and cpy-scheduler.
# Shared toolchain/deps/compile stages on digest-pinned Node 24 Alpine.
# Runtime is digest-pinned distroless Node 24 (linux/amd64): no live apk/apt upgrade.
# Official node:24.20.0-alpine reports HIGH openssl/npm findings without a mutable upgrade;
# distroless nodejs24-debian13:nonroot scans clean at HIGH/CRITICAL without OS package mutation.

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
COPY packages/access/package.json packages/access/package.json
COPY packages/config/package.json packages/config/package.json
COPY packages/observability/package.json packages/observability/package.json
COPY packages/contracts/package.json packages/contracts/package.json
COPY packages/shared-kernel/package.json packages/shared-kernel/package.json
COPY packages/persistence/package.json packages/persistence/package.json
RUN pnpm install --frozen-lockfile --ignore-scripts

FROM deps AS compiled
ARG SOURCE_DATE_EPOCH=0
ENV SOURCE_DATE_EPOCH=${SOURCE_DATE_EPOCH}
COPY tsconfig.base.json ./
COPY packages/access packages/access
COPY packages/config packages/config
COPY packages/observability packages/observability
COPY packages/contracts packages/contracts
COPY packages/shared-kernel packages/shared-kernel
COPY packages/persistence packages/persistence
COPY apps/api apps/api
COPY apps/worker apps/worker
COPY apps/scheduler apps/scheduler
COPY scripts/artifacts-lib.mjs scripts/artifacts-payload.mjs scripts/
COPY quality/artifacts-policy.json quality/artifacts-policy.json
RUN node scripts/artifacts-payload.mjs --in-place --out /payload

FROM gcr.io/distroless/nodejs24-debian13:nonroot@sha256:23a384b4596ec311f78ac9c46af2b8cc0ed403d1f9c3c249111266d7f56319db AS runtime
ARG GIT_SHA=unknown
ARG SOURCE_DATE_EPOCH=0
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
COPY --from=compiled --chown=65532:65532 /payload/cpy-api/ /app/
USER 65532
ENV SERVICE_NAME=cpy-api \
    HTTP_HOST=0.0.0.0 \
    HTTP_PORT=3001
EXPOSE 3001
# Distroless ENTRYPOINT is /nodejs/bin/node; CMD is the script path only.
CMD ["dist/main.js"]

FROM runtime AS cpy-worker
ARG GIT_SHA=unknown
LABEL org.opencontainers.image.title="cpy-worker" \
      org.opencontainers.image.revision="${GIT_SHA}"
COPY --from=compiled --chown=65532:65532 /payload/cpy-worker/ /app/
USER 65532
ENV SERVICE_NAME=cpy-worker
CMD ["dist/main.js"]

FROM runtime AS cpy-scheduler
ARG GIT_SHA=unknown
LABEL org.opencontainers.image.title="cpy-scheduler" \
      org.opencontainers.image.revision="${GIT_SHA}"
COPY --from=compiled --chown=65532:65532 /payload/cpy-scheduler/ /app/
USER 65532
ENV SERVICE_NAME=cpy-scheduler
CMD ["dist/main.js"]
