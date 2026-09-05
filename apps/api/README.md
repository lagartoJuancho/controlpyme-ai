# @controlpyme/api

Canonical API deployable shell (`cpy-api`). Runtime: Node 24, NestJS 12, Fastify.

Express is not the HTTP adapter. Nest packages may still list Express as a transitive dependency or type helper; that is not runtime authority. This app registers only `FastifyAdapter`.

This shell exposes technical `/health` and `/ready` only. It does not connect to PostgreSQL, providers, or Financial Audit. Product `/api/v1` belongs to later epics.

```bash
pnpm --filter @controlpyme/api test
pnpm --filter @controlpyme/api start
```

Startup uses `@controlpyme/config` (`parseRuntimeConfig`) and `@controlpyme/observability`. Invalid config fails before the server listens. Local/test do not require database or provider credentials.
