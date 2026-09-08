# ControlPyme AI

ControlPyme AI is a web system for Argentine pyme owners to send business evidence through WhatsApp or manual upload and get daily financial visibility without relying on Excel.

The closed baseline **CPY-BASE-01…14 v0.1** is architecture and execution authority.

Canonical runtimes:

- Web: React + Vite SPA
- API: NestJS + Fastify
- Worker: NestJS application context
- Scheduler: NestJS application context

Next.js and Clerk are not current stack. Auth arrives with WorkOS in EP-14-004. Router, Query, and product UI arrive later. FastAPI and the Python worker are not active runtimes.

## Canonical toolchain

Issue `#12` / `EP-14-002` establishes the root toolchain:

- Node.js 24 LTS
- Corepack
- pnpm workspaces (single `pnpm-lock.yaml`)
- Turborepo
- TypeScript `strict` via `tsconfig.base.json`

npm is not a second package-manager authority. `package-lock.json` is retired.

From a clean checkout:

```bash
# Node 24 (nvm, fnm, or any version manager that honors .nvmrc)
corepack enable
pnpm install --frozen-lockfile
pnpm format
pnpm lint
pnpm architecture
pnpm typecheck
pnpm test
pnpm coverage
pnpm build
pnpm security:secrets
pnpm security:dependencies
```

Root scripts compose Turbo JS/TS tasks. `pnpm architecture` is an explicit D-ARCH-400 gate. `pnpm coverage` enforces global 80% lines / 75% branches. Financial Domain 90/85 is configured for `backend/<module>/domain` and applies when that code exists.

`pnpm check` runs the local reproducible gates above except GitHub-hosted CodeQL, Docker artifact builds, and Trivy. See `quality/security-gates.md` and `quality/artifacts.md`.

A Node major other than 24 is rejected by `engines`, `.npmrc` `engine-strict`, and CI.

## Canonical layout

- `apps/web`: canonical React 19 + Vite 7 static SPA shell. No auth, router, or product UI yet. Browser runtime config and observability wiring are deferred; `@controlpyme/config` and `@controlpyme/observability` are Node-oriented and are not imported by the SPA.
- `apps/api`: canonical NestJS 12 + Fastify API shell (`cpy-api`). Technical `/health` and `/ready` only; no product `/api/v1` yet.
- `apps/worker`: canonical NestJS 12 application context (`cpy-worker`). No HTTP, SQS, or jobs yet.
- `apps/scheduler`: canonical NestJS 12 application context (`cpy-scheduler`). No cron, due-work, or leases yet.
- `packages/contracts`, `packages/shared-kernel`, `packages/config`, `packages/observability`: canonical packages. Import only through public `exports`. Config is Zod-validated runtime env; observability is OpenTelemetry. API, worker and scheduler consume config and observability.
- `backend`: modular-monolith module root (`backend/<module>/{domain,application,infrastructure,interfaces}`). Empty of product modules in `#13`; architecture fixtures live under `tests/architecture/fixtures/`.
- `tests`, `evals`, `performance`, `infra`: canonical top-level areas.

## Development Commands

These commands reflect the current manifests. Do not add provider credentials or production secrets for local setup.

### JavaScript / TypeScript workspaces

```bash
corepack enable
pnpm install --frozen-lockfile
```

Run the React + Vite web workspace. The shell does not need a `.env` file:

```bash
pnpm web:dev
pnpm web:build
pnpm web:preview
pnpm web:lint
pnpm web:typecheck
```

Run aggregate checks:

```bash
pnpm format
pnpm lint
pnpm architecture
pnpm typecheck
pnpm test
pnpm coverage
pnpm build
pnpm security:secrets
pnpm security:dependencies
pnpm check
```

`pnpm build` builds every canonical workspace, including the Vite static SPA.

PR CI against `develop` runs the same scripts plus GitHub CodeQL (JavaScript/TypeScript only), PostgreSQL 18 smoke, immutable artifact build/smoke, and Trivy on the three runtime images. GitHub-native dependency review is unavailable on this private repository; `pnpm audit --audit-level=high` is the fail-closed dependency gate. IaC validation and ZAP remain deferred until OpenTofu and staging exist.

Immutable artifacts (Docker required):

```bash
pnpm artifacts:build
pnpm artifacts:smoke
pnpm artifacts:verify
pnpm security:containers
```

See `quality/artifacts.md`.

These baseline checks do not require Docker, database, or external provider credentials. Redis is not part of the MVP. There is no remaining Python worker runtime.

### Local Services

Local development uses PostgreSQL 18 through Docker Compose. Redis is not an MVP dependency (D-ARCH-347) and is not started.

Copy `.env.example` if you need a local env file. It contains no production secrets. `packages/config` validates `local` / `test` / `staging` / `production` and treats secret ids as `SecretReference` values, not credentials. Financial configuration is a separate surface and is not loaded from this file.

Technical telemetry (OpenTelemetry logs/metrics/traces/errors) is not Financial Audit.

Start local PostgreSQL 18:

```bash
docker compose up -d postgres
```

Inspect service status:

```bash
docker compose ps
```

Follow service logs:

```bash
docker compose logs -f postgres
```

Stop local services:

```bash
docker compose down
```

Isolated smoke (does not reuse a developer stack):

```bash
node ./scripts/postgres-smoke.mjs
```

Local ports:

- PostgreSQL: `localhost:5432`

Local credentials in Compose (`controlpyme` / `controlpyme`) are dummy development values only. Production secrets are not stored in the repo.

### API

The API is a TypeScript workspace: Node 24, NestJS 12, Fastify. Express is not the HTTP adapter.

```bash
pnpm --filter @controlpyme/api test
pnpm --filter @controlpyme/api start
```

Startup parses `@controlpyme/config` before listening and uses `@controlpyme/observability` in disabled/no-op mode by default. Invalid config fails before the process accepts traffic. Local/test does not require PostgreSQL, AWS, WorkOS, OpenAI, Meta, or Sentry credentials.

FastAPI is no longer the API runtime.

### Worker

The worker is a TypeScript NestJS 12 application context. It does not open an HTTP port and does not consume SQS or run jobs yet.

```bash
pnpm --filter @controlpyme/worker test
pnpm --filter @controlpyme/worker smoke
pnpm --filter @controlpyme/worker start
```

`smoke` starts the process, reaches technical ready, shuts down, and exits 0. `start` stays alive until SIGTERM/SIGINT.

### Scheduler

The scheduler is the same NestJS 12 application-context pattern. It does not implement cron, due-work queries, leases, or financial dates.

```bash
pnpm --filter @controlpyme/scheduler test
pnpm --filter @controlpyme/scheduler smoke
pnpm --filter @controlpyme/scheduler start
```

### Provider Credentials

Current bootstrap commands do not require WorkOS, Railway, Vercel, R2, Mistral, Gemini, WhatsApp, or production database credentials. Local/test config is valid without productive secrets. The web shell has no auth runtime.

When provider integrations are introduced, missing credentials should fail locally with explicit setup instructions or use documented mock/sandbox behavior. Do not silently call production services from local development commands.

Deployment placeholders are documented in `docs/architecture/DEPLOYMENT.md`.
