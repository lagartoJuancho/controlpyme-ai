# @controlpyme/scheduler

Canonical scheduler deployable shell (`cpy-scheduler`). Runtime: Node 24, NestJS 12 application context. No HTTP server, cron, due-work queries, leases, or financial dates.

```bash
pnpm --filter @controlpyme/scheduler test
pnpm --filter @controlpyme/scheduler smoke
pnpm --filter @controlpyme/scheduler start
```

`start` stays alive until SIGTERM/SIGINT. `smoke` reaches technical ready and exits 0. This shell does not know which jobs exist or when they are due. Startup uses `@controlpyme/config` and `@controlpyme/observability`. Local/test do not require database or provider credentials.
