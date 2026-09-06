# @controlpyme/web

Canonical web deployable shell. Runtime: Node 24, React 19, Vite 7. Static SPA only.

There is no Next.js, Clerk, SSR, Server Actions, or product navigation in this shell.

Auth (WorkOS AuthKit) belongs to EP-14-004. Router, Query, OpenAPI client and product screens belong to later epics.

## Browser config

`@controlpyme/config` is a Node-oriented Zod parser for process env and secret references. It is not browser-safe without shims and is not wired into this SPA.

Browser runtime config wiring deferred to owner issue.

## Browser observability

`@controlpyme/observability` uses OpenTelemetry Node SDK primitives. It is not wired into this SPA. No Sentry browser SDK, remote exporter, or ADOT.

```bash
pnpm --filter @controlpyme/web test
pnpm --filter @controlpyme/web build
pnpm --filter @controlpyme/web preview
```

The shell starts with no `.env` file and no provider credentials.
