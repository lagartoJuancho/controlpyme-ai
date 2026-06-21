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

## Bootstrap Commands

Install JavaScript workspace dependencies:

```bash
npm install
```

Run web commands:

```bash
npm run web:dev
npm run web:build
npm run web:lint
npm run web:typecheck
```

Install Python app dependencies from each app directory:

```bash
python -m venv .venv
source .venv/bin/activate
pip install -e ".[dev]"
```

The API and worker manifests are intentionally minimal. Runtime entrypoints, database configuration, providers, and business logic are added in later tasks.
