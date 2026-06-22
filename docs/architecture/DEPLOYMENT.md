# ControlPyme AI - Deployment Placeholders

## Purpose

This document records the expected deployment ownership for the ControlPyme AI web, API, and worker runtimes before real platform configuration exists.

It is a planning placeholder. It must help future deployment tasks configure the correct targets, variables, and approval rules without implying that production deployment is already enabled.

## Current Status

- No production deploy exists yet.
- No runtime entrypoints are complete yet.
- CI exists for pull request checks, but it does not deploy.
- Deployment requires explicit approval in a future task.

## Runtime Ownership

- Web: Vercel.
- API: Railway.
- Worker: Railway.
- PostgreSQL: Railway managed Postgres or compatible managed Postgres.
- Redis: Railway managed Redis or compatible managed Redis.
- Evidence Storage: Cloudflare R2 or S3-compatible private bucket.

## Web Deployment Placeholder

The web runtime is expected to deploy as the Next.js application in `apps/web` through Vercel.

Future setup should define the Vercel project, root directory, build command, output settings, environment variables, and deploy approval process in the task that enables web deployment. This repository does not currently include Vercel configuration files.

## API Deployment Placeholder

The API runtime is expected to deploy as the FastAPI application in `apps/api` through Railway.

Future setup should define the Railway service, start command, health checks, environment variables, database access, Redis access, and deploy approval process in the task that creates the API entrypoint and enables API deployment. This repository does not currently include Railway configuration files.

## Worker Deployment Placeholder

The worker runtime is expected to deploy as the Python background worker in `apps/worker` through Railway.

Future setup should define the Railway service, worker start command, queue connection, retry behavior, environment variables, and deploy approval process in the task that creates the worker entrypoint and enables worker deployment. This repository does not currently include Railway configuration files.

## Managed Services

- PostgreSQL should be provisioned as Railway managed Postgres or a compatible managed Postgres service.
- Redis should be provisioned as Railway managed Redis or a compatible managed Redis service.
- Evidence storage should use Cloudflare R2 or another S3-compatible private bucket.
- Secrets should be stored in platform-managed secret stores, not in the repository.
- Local Docker Compose services are development-only and are not production infrastructure.

## Required Variable Categories

### Web / Vercel

- `NEXT_PUBLIC_APP_URL`
- `NEXT_PUBLIC_API_BASE_URL`
- `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`
- `CLERK_SECRET_KEY`
- future `SENTRY_DSN`

### API / Railway

- `ENVIRONMENT`
- `LOG_LEVEL`
- `DATABASE_URL`
- `REDIS_URL`
- `CLERK_ISSUER`
- `CLERK_JWKS_URL`
- `R2_ACCOUNT_ID`
- `R2_BUCKET_NAME`
- `R2_ACCESS_KEY_ID`
- `R2_SECRET_ACCESS_KEY`
- `R2_S3_ENDPOINT`
- `MISTRAL_API_KEY`
- `GEMINI_API_KEY`
- future WhatsApp variables
- future `SENTRY_DSN`

### Worker / Railway

- `ENVIRONMENT`
- `LOG_LEVEL`
- `DATABASE_URL`
- `REDIS_URL`
- `R2_ACCOUNT_ID`
- `R2_BUCKET_NAME`
- `R2_ACCESS_KEY_ID`
- `R2_SECRET_ACCESS_KEY`
- `R2_S3_ENDPOINT`
- `MISTRAL_API_KEY`
- `GEMINI_API_KEY`
- future WhatsApp variables
- future `SENTRY_DSN`

## Deployment Rules

- No secrets in the repository.
- No deploy from CI.
- Docs-only changes require no deploy.
- Runtime-specific changes deploy only affected runtimes after merge approval.
- Shared package changes require checking affected consumers before deployment.
- Deployment is blocked until runtime entrypoints exist.
- Production deploy must be explicitly requested.

## Not In Scope Yet

- No `vercel.json`.
- No Railway configuration.
- No GitHub Actions deploy jobs.
- No production environment creation.
- No production secrets or real credential values.
- No DNS, custom domains, or certificate setup.
- No runtime start commands until runtime entrypoints exist.
- No rollback automation.

## Future Pre-Deploy Checklist

- Confirm Juan explicitly requested deployment setup for the target runtime.
- Confirm the runtime entrypoint exists and can run locally.
- Confirm required variables are present in the target platform secret store.
- Confirm no secrets or real credential values are committed.
- Confirm CI checks pass before merge.
- Confirm deploy approval happens after merge.
- Confirm only affected runtimes are deployed.
- Confirm rollback or redeploy steps are documented for the target platform.
