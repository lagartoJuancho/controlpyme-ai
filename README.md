# ControlPyme AI

ControlPyme AI is a web system for Argentine pyme owners to send business evidence through WhatsApp or manual upload and get daily financial visibility without relying on Excel.

## Repository Layout

- `apps/web`: Next.js web app.
- `apps/api`: FastAPI backend.
- `apps/worker`: Python background worker.
- `packages/shared`: shared frontend/domain package placeholder.
- `docs/product`: product scope, decisions, backlog, and implementation plan.
- `docs/architecture`: architecture and tech stack decisions.
- `docs/accounting`: Argentina accounting guardrails.
- `.cursor`: Cursor rules and workflow skills.

Deployment placeholders are documented in `docs/architecture/DEPLOYMENT.md`.

## Development Commands

These commands reflect the current bootstrap manifests. Do not add provider credentials or production secrets for local setup.

### JavaScript Workspaces

Install root workspace dependencies:

```bash
npm install
```

Run the Next.js web workspace:

```bash
npm run web:dev
npm run web:build
npm run web:lint
npm run web:typecheck
```

Check the shared package manifest:

```bash
npm run shared:check
```

Run aggregate baseline checks:

```bash
npm run lint
npm run typecheck
npm run test
npm run check
```

Run Python runtime checks from the root:

```bash
npm run python:lint
npm run python:format:check
npm run python:typecheck
npm run python:test
```

These baseline checks do not require Docker, database, Redis, or external provider credentials. Prettier configuration is present for editor consistency; a JavaScript formatting command should be added when Prettier is explicitly introduced as a project dependency.

### Local Services

PostgreSQL and Redis run locally through Docker Compose for development only. These services are not production infrastructure.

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

The API runtime command is intentionally not documented yet because no FastAPI application entrypoint exists in the repository. Add the `uvicorn ...` command in the same task that creates the API app module.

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

The worker runtime command is intentionally not documented yet because no worker entrypoint or queue bootstrap exists in the repository. Add the worker run command in the task that creates the first worker process.

### Provider Credentials

Current bootstrap commands do not require Clerk, Railway, Vercel, R2, Mistral, Gemini, WhatsApp, database, or Redis credentials.

When provider integrations are introduced, missing credentials should fail locally with explicit setup instructions or use documented mock/sandbox behavior. Do not silently call production services from local development commands.
