# ControlPyme AI

ControlPyme AI is a web system for Argentine pyme owners to send business evidence through WhatsApp or manual upload and get daily financial visibility without relying on Excel.

The closed baseline **CPY-BASE-01…14 v0.1** is architecture and execution authority. Inherited bootstrap code (Next.js, FastAPI, Python worker, Clerk, Redis, npm) is current-state evidence, not the target stack.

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
pnpm typecheck
pnpm test
pnpm build
```

Root scripts compose Turbo JS/TS tasks with transitional Python checks. Use `pnpm lint:js`, `pnpm typecheck:js`, and `pnpm test:js` when you only need the canonical JS/TS graph. `pnpm architecture` runs the D-ARCH-400 dependency-cruiser gate on production packages.

A Node major other than 24 is rejected by `engines`, `.npmrc` `engine-strict`, and CI.

## Canonical layout

- `apps/web`: LEGACY/TRANSITIONAL Next.js app until `#17`.
- `apps/api`: LEGACY/TRANSITIONAL FastAPI app until `#15`.
- `apps/worker`: LEGACY/TRANSITIONAL Python worker until `#16`.
- `apps/scheduler`: TypeScript scheduler shell; runtime belongs to `#16`.
- `packages/contracts`, `packages/shared-kernel`, `packages/config`, `packages/observability`: canonical package boundaries from `#13`. Import only through public `exports`. Config/observability runtime belongs to `#14`.
- `packages/shared`: LEGACY/TRANSITIONAL. Temporary consumer: `apps/web` until `#17`. Not architecture authority.
- `backend`: modular-monolith module root (`backend/<module>/{domain,application,infrastructure,interfaces}`). Empty of product modules in `#13`; architecture fixtures live under `tests/architecture/fixtures/`.
- `tests`, `evals`, `performance`, `infra`: canonical top-level areas.

## Development Commands

These commands reflect the current manifests. Do not add provider credentials or production secrets for local setup.

### JavaScript / TypeScript workspaces

```bash
corepack enable
pnpm install --frozen-lockfile
```

Run the legacy Next.js web workspace:

```bash
pnpm web:dev
pnpm web:build
pnpm web:lint
pnpm web:typecheck
```

Check the legacy shared package:

```bash
pnpm shared:check
```

Run aggregate checks:

```bash
pnpm format
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm check
```

`pnpm build` builds canonical TypeScript workspaces. It excludes `@controlpyme/web` because the Next.js app remains a transitional runtime until `#17`. Use `pnpm web:build` for that legacy build.

Python runtime checks from the root:

```bash
pnpm python:lint
pnpm python:format:check
pnpm python:typecheck
pnpm python:test
```

These baseline checks do not require Docker, database, Redis, or external provider credentials.

### Local Services

PostgreSQL and Redis run locally through Docker Compose for development only. Redis is a leftover of the previous bootstrap and is not an MVP architecture dependency. These services are not production infrastructure.

Start local services:

```bash
docker compose up -d postgres redis
```

Inspect service status:

```bash
docker compose ps
```

Follow service logs:

```bash
docker compose logs -f postgres redis
```

Stop local services:

```bash
docker compose down
```

Local ports:

- PostgreSQL: `localhost:5432`
- Redis: `localhost:6379`

### API

Install the API app dependencies from `apps/api`:

```bash
cd apps/api
python -m venv .venv
source .venv/bin/activate
pip install -e ".[dev]"
```

Run API quality checks from `apps/api` after dependencies are installed:

```bash
pytest
ruff check .
ruff format --check .
mypy .
```

This FastAPI runtime is transitional until `#15`.

### Worker

Install the worker app dependencies from `apps/worker`:

```bash
cd apps/worker
python -m venv .venv
source .venv/bin/activate
pip install -e ".[dev]"
```

Run worker quality checks from `apps/worker` after dependencies are installed:

```bash
pytest
ruff check .
ruff format --check .
mypy .
```

This Python worker is transitional until `#16`.

### Provider Credentials

Current bootstrap commands do not require Clerk, Railway, Vercel, R2, Mistral, Gemini, WhatsApp, database, or Redis credentials.

When provider integrations are introduced, missing credentials should fail locally with explicit setup instructions or use documented mock/sandbox behavior. Do not silently call production services from local development commands.

Deployment placeholders are documented in `docs/architecture/DEPLOYMENT.md`.
