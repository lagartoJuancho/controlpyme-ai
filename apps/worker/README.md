# @controlpyme/worker

Canonical worker deployable shell (`cpy-worker`). Runtime: Node 24, NestJS 12 application context. No HTTP server, Fastify, Express, SQS, Redis, or jobs.

```bash
pnpm --filter @controlpyme/worker test
pnpm --filter @controlpyme/worker smoke
pnpm --filter @controlpyme/worker start
```

`start` stays alive until SIGTERM/SIGINT. `smoke` reaches technical ready and exits 0 without remaining running. Startup uses `@controlpyme/config` and `@controlpyme/observability`. Invalid config fails before the process is ready. Local/test do not require database, SQS, or provider credentials.
