# ControlPyme AI - Tech Stack V1

## Decision Criteria

The V1 stack must optimize for:

- Operational simplicity.
- Low initial cost.
- Fast development.
- Good Cursor developer experience.
- Ability to scale without rewriting the product.
- Compatibility with web, API, and worker runtimes.
- Safe handling of sensitive evidence.
- Asynchronous AI extraction.

This document defines recommended operational choices for V1. It does not install dependencies, create code, define SQL tables, or define endpoints.

## Recommended Stack Summary

- Frontend: Next.js.
- Backend: FastAPI.
- Database: PostgreSQL.
- ORM / migrations: SQLAlchemy + Alembic.
- Worker: separate Python worker.
- Queue / background jobs: Redis + RQ for V1.
- Evidence storage: Cloudflare R2 or S3-compatible private object storage.
- Authentication: Clerk for V1.
- WhatsApp provider: Meta WhatsApp Cloud API.
- AI/OCR providers: Mistral OCR plus Gemini 2.5 Flash.
- Deployment platform: Railway for API, worker, PostgreSQL, and Redis; Vercel for Next.js web.
- Observability: provider/platform logs plus Sentry for application errors.
- Secrets management: platform-managed secrets for V1.
- Local development: Docker Compose for PostgreSQL and Redis, local env files, and separate app commands.

## 1. Frontend

### Recommended Choice

Next.js.

### Alternatives Considered

- Vite + React.
- Remix.
- Plain server-rendered templates.

### Why This Fits MVP V1

Next.js gives a fast path to a production web app with dashboard screens, review flows, upload screens, and authenticated workspace UI. It has strong Cursor DX, broad ecosystem support, straightforward deployment on Vercel, and enough flexibility for future product growth.

The MVP needs owner-facing dashboards and review screens more than complex frontend architecture. Next.js lets the team move quickly without committing to a custom frontend platform.

### Risks

- Next.js can become complex if server/client boundaries are not managed carefully.
- If backend logic leaks into frontend server actions, business rules may become fragmented.
- Vercel plus separate API deployment adds one extra platform boundary.

### Migration Path If It Fails

- Keep UI components and domain-facing client code isolated.
- Move to Vite + React if server features are not needed.
- Keep API-owned business rules so frontend replacement does not affect domain behavior.

## 2. Backend

### Recommended Choice

FastAPI.

### Alternatives Considered

- Django.
- NestJS.
- Next.js API routes.
- Flask.

### Why This Fits MVP V1

FastAPI fits the AI-heavy and worker-heavy nature of the product because the backend and worker can share Python domain code, validation patterns, AI SDKs, PDF/OCR utilities, and operational tooling.

It is lightweight enough for MVP, explicit enough for financial workflows, and strong for typed request/response validation without forcing a large framework.

### Risks

- FastAPI does not provide as many built-in admin/auth/batteries as Django.
- The team must keep module boundaries disciplined.
- Async Python patterns can become inconsistent if not standardized.

### Migration Path If It Fails

- Move to Django if the product needs a large built-in admin and tighter all-in-one backend conventions.
- Extract stable business services into Python modules before changing the HTTP framework.
- Keep API contracts and domain logic separated from framework-specific handlers.

## 3. Database

### Recommended Choice

PostgreSQL.

### Alternatives Considered

- MySQL.
- SQLite.
- MongoDB.
- Supabase Postgres as a managed Postgres option.

### Why This Fits MVP V1

ControlPyme AI has relational financial data: companies, documents, movements, invoices, sales, purchases, partner movements, commissions, review decisions, reconciliation matches, and audit records. PostgreSQL is the most conservative fit for consistency, reporting, transactions, and future analytics.

PostgreSQL also supports JSON fields when storing raw provider outputs or flexible extraction metadata, without giving up relational integrity.

### Risks

- Reporting queries can become complex without careful modeling.
- Poor indexing can hurt dashboard performance later.
- JSON fields can be abused and hide domain structure.

### Migration Path If It Fails

- PostgreSQL is portable across Railway, Supabase, Neon, RDS, Cloud SQL, and self-hosted options.
- Add read models or materialized views if dashboards become heavy.
- Move large raw extraction payloads to object storage if database storage grows too much.

## 4. ORM / Migrations

### Recommended Choice

SQLAlchemy + Alembic.

### Alternatives Considered

- SQLModel.
- Prisma.
- Django ORM.
- Raw SQL migrations.

### Why This Fits MVP V1

SQLAlchemy and Alembic are mature, explicit, and well suited for a FastAPI backend. They support controlled migrations, transaction management, and modeling financial concepts without tying the project to a full framework.

This stack also keeps the backend and worker in Python, avoiding cross-language domain drift.

### Risks

- SQLAlchemy has a learning curve.
- Poor migration discipline can create production risk.
- ORM models can become too coupled to domain language if not separated carefully.

### Migration Path If It Fails

- Adopt SQLModel if the team wants tighter Pydantic integration.
- Move complex reads to explicit SQL while keeping Alembic migrations.
- If moving to Django later, migrate schema gradually and preserve PostgreSQL as the source of truth.

## 5. Worker

### Recommended Choice

Separate Python worker in `apps/worker`.

### Alternatives Considered

- Run background tasks inside the API process.
- Serverless functions.
- Celery worker from day one.
- Temporal.

### Why This Fits MVP V1

AI extraction, OCR, file processing, review routing, and reconciliation suggestions are slow and retryable. A separate worker keeps API requests responsive and maps directly to `ARCHITECTURE_V1.md`.

Keeping the worker in Python lets it reuse AI SDKs and shared domain logic with FastAPI.

### Risks

- A separate worker adds deployment and monitoring overhead.
- Job idempotency must be designed from the beginning.
- Local development needs one more process.

### Migration Path If It Fails

- If volume is low, some tasks can temporarily run manually or synchronously for pilot debugging.
- If volume grows, move from RQ to Celery, Dramatiq, or Temporal without changing the worker's domain responsibilities.
- Keep job payloads stable and small to ease queue migration.

## 6. Queue / Background Jobs

### Recommended Choice

Redis + RQ for V1.

### Alternatives Considered

- Celery + Redis.
- Celery + RabbitMQ.
- Dramatiq.
- Temporal.
- Cloud task queues.

### Why This Fits MVP V1

RQ is simple, Python-native, easy to debug, and enough for MVP workloads: ingestion jobs, extraction jobs, retryable provider calls, review routing, and reconciliation suggestions.

Celery is more powerful, but V1 does not yet need complex routing, scheduling, chords, or high-volume distributed workflows.

### Risks

- RQ is less feature-rich than Celery.
- Long-running jobs and retries need careful timeout configuration.
- Redis persistence and job observability must be configured deliberately.

### Migration Path If It Fails

- Migrate to Celery if scheduling, routing, rate limiting, or high-throughput workflows become necessary.
- Migrate to Temporal if workflows require durable multi-step orchestration and human-in-the-loop state machines.
- Keep job handlers idempotent and queue-agnostic to reduce migration cost.

## 7. Evidence Storage

### Recommended Choice

Cloudflare R2 or another S3-compatible private object storage.

### Alternatives Considered

- AWS S3.
- Supabase Storage.
- Google Cloud Storage.
- Local filesystem.

### Why This Fits MVP V1

The product must retain original evidence indefinitely by default. R2 is S3-compatible, cost-effective, private-bucket friendly, and avoids high egress costs for review-heavy workflows. S3-compatible APIs keep migration paths open.

Storage should be independent from the database because evidence files can grow quickly and must be treated as immutable critical infrastructure.

### Risks

- R2 introduces another provider if deployment uses Railway/Vercel.
- Access control must be implemented carefully to avoid exposing sensitive documents.
- Signed URL handling must be audited and short-lived.

### Migration Path If It Fails

- Move to AWS S3 or Google Cloud Storage using compatible object storage abstractions.
- If Supabase becomes the main platform, evaluate Supabase Storage later.
- Store only storage references in the database so object migration does not rewrite financial records.

## 8. Authentication

### Recommended Choice

Clerk for V1.

### Alternatives Considered

- Supabase Auth.
- Auth.js.
- Custom auth.

### Why This Fits MVP V1

The MVP needs basic authentication quickly, with one active company per user and a path to future multi-company membership. Clerk offers strong developer experience, hosted auth UI options, session management, and future organization support without building auth from scratch.

Using Clerk avoids spending MVP effort on password flows, email verification, session security, and account recovery.

### Risks

- Vendor dependency.
- Cost may grow with users.
- Backend JWT verification and company membership mapping must be implemented carefully.

### Migration Path If It Fails

- Move to Supabase Auth if the team consolidates around Supabase services.
- Move to Auth.js if auth needs to be owned closer to the Next.js app.
- Keep an internal `User` and company membership model so auth provider migration does not rewrite domain records.

## 9. WhatsApp Provider

### Recommended Choice

Meta WhatsApp Cloud API.

### Alternatives Considered

- Twilio WhatsApp.
- Other WhatsApp BSPs.
- Manual upload only.

### Why This Fits MVP V1

WhatsApp-first intake is core to the product. Meta WhatsApp Cloud API is the direct provider path, avoids an additional messaging abstraction vendor, and should have lower long-term per-message dependency than Twilio.

The MVP should validate the real intake channel rather than relying only on manual upload.

Implementation order note:
Meta WhatsApp Cloud API is the target WhatsApp provider for V1, but WhatsApp integration must not block the MVP core validation. The first executable vertical slice should use Manual Upload as the intake channel, then reuse the same ingestion/extraction/review/movement/dashboard pipeline for WhatsApp.

### Risks

- Meta setup, business verification, templates, and webhook configuration can slow initial progress.
- Developer experience may be rougher than Twilio.
- Sandbox/testing experience may require extra setup.

### Migration Path If It Fails

- Use Twilio WhatsApp for faster setup if Meta onboarding blocks the pilot.
- Keep inbound message normalization provider-agnostic.
- Preserve manual upload as fallback so product validation can continue even if WhatsApp setup is delayed.

## 10. AI/OCR Providers

### Recommended Choice

- OCR/document understanding: Mistral OCR or equivalent document OCR provider.
- Structured extraction: Gemini 2.5 Flash or equivalent multimodal LLM.

### Alternatives Considered

- Google Document AI.
- Azure Document Intelligence.
- AWS Textract.
- OpenAI multimodal models.
- Local OCR with Tesseract.

### Why This Fits MVP V1

The MVP must handle WhatsApp images, PDFs, invoices, bank screenshots, transfer receipts, and text messages quickly. Cloud AI avoids building local OCR infrastructure and aligns with `DEC-016`.

Gemini 2.5 Flash is a strong fit for fast structured extraction at MVP cost levels, while Mistral OCR or equivalent can handle document understanding before structured normalization.

### Risks

- Provider output quality may vary across Argentine invoices and real WhatsApp screenshots.
- Provider costs can grow with document volume.
- Data privacy expectations must be approved by Juan.
- Model changes can affect extraction consistency.

### Migration Path If It Fails

- Keep provider adapters replaceable.
- Store provider name, model name, prompt version, confidence, and raw structured output.
- Swap OCR provider independently from structured extraction provider.
- Add specialized document providers later for invoices or bank receipts if generic extraction underperforms.

## 11. Deployment Platform

### Recommended Choice

- Vercel for Next.js web.
- Railway for FastAPI API, Python worker, PostgreSQL, and Redis.

### Alternatives Considered

- Render.
- Fly.io.
- Google Cloud Run.
- Supabase + Vercel.
- Railway for all runtimes.

### Why This Fits MVP V1

Vercel gives the fastest and lowest-maintenance path for Next.js. Railway gives a simple operational surface for API, worker, PostgreSQL, and Redis in one place, with straightforward environment variables and deploys.

This split keeps frontend deployment optimized while keeping backend infrastructure simple.

### Risks

- Two deployment platforms increase operational surface.
- Railway managed Postgres/Redis may need migration if scale or compliance needs grow.
- Network and secrets must be configured carefully across platforms.

### Migration Path If It Fails

- Move API and worker to Render, Fly.io, or Google Cloud Run.
- Move Postgres to Supabase, Neon, RDS, or Cloud SQL.
- Move web to Railway if single-platform simplicity becomes more important than Vercel optimization.

## 12. Observability

### Recommended Choice

- Platform logs and metrics for V1.
- Sentry for application errors.
- Structured application logs for ingestion, extraction, worker jobs, review routing, and provider calls.

### Alternatives Considered

- Datadog.
- Grafana Cloud.
- OpenTelemetry from day one.
- Platform logs only.

### Why This Fits MVP V1

The MVP needs to answer where documents fail: WhatsApp, storage, worker, OCR, LLM, review, or dashboard. Platform logs plus Sentry provide enough visibility without adding a heavy observability stack.

Structured logs preserve a migration path to OpenTelemetry or Datadog later.

### Risks

- Platform logs may be insufficient for long-term debugging.
- Without metrics discipline, review bottlenecks and provider cost can be hard to see.
- Sentry needs careful PII/sensitive-data scrubbing.

### Migration Path If It Fails

- Add OpenTelemetry instrumentation.
- Add Grafana Cloud, Datadog, or another observability platform.
- Promote structured logs into metrics and dashboards.

## 13. Secrets Management

### Recommended Choice

Platform-managed secrets for V1.

### Alternatives Considered

- Doppler.
- 1Password Secrets Automation.
- AWS/GCP secret managers.
- Local `.env` only.

### Why This Fits MVP V1

V1 needs secrets for database, Redis, object storage, WhatsApp, AI providers, Clerk, and deployment. Platform-managed secrets are enough for a small team and avoid adding a dedicated secrets vendor before operational complexity requires it.

Local `.env` files are acceptable for development only and must not be committed.

### Risks

- Secrets duplicated across Vercel and Railway can drift.
- Manual rotation can be error-prone.
- Lack of centralized audit may become a problem later.

### Migration Path If It Fails

- Move to Doppler or 1Password Secrets Automation for centralized management.
- Move to cloud-native secret managers if deployment consolidates into one cloud.
- Keep environment variable names consistent to reduce migration cost.

## 14. Local Development Strategy

### Recommended Choice

- Local Next.js app.
- Local FastAPI app.
- Local Python worker.
- Docker Compose for PostgreSQL and Redis.
- Local `.env` files based on committed `.env.example` templates.
- Mock or sandbox providers where possible.
- Manual Upload is the first local-development intake path. WhatsApp webhooks can be added after the core document-processing pipeline works end-to-end.

### Alternatives Considered

- Fully cloud development environments.
- Local everything including object storage and provider emulators.
- Single Docker Compose for all app runtimes.

### Why This Fits MVP V1

Cursor DX is strongest when developers can run focused processes locally and inspect code quickly. Docker Compose for stateful dependencies keeps setup repeatable while avoiding containerizing every app process too early.

Provider calls can be mocked or sandboxed for normal development, with real provider tests reserved for integration verification.

### Risks

- Local and production environments can drift.
- External provider behavior may not be fully reproducible locally.
- Multiple terminal processes can be confusing without scripts.

### Migration Path If It Fails

- Add a root task runner for consistent commands.
- Add full Docker Compose app runtime if onboarding becomes painful.
- Add recorded provider fixtures for repeatable extraction tests.

## Stack Decisions Juan Must Approve Before Implementation

- Use Clerk for authentication.
- Use Meta WhatsApp Cloud API as the first WhatsApp provider.
- Use Cloudflare R2 or another S3-compatible private storage provider for evidence.
- Use Railway for API, worker, PostgreSQL, and Redis.
- Use Vercel for Next.js web.
- Approve Mistral OCR and Gemini 2.5 Flash for pilot data privacy, budget, and availability.
- Confirm Redis + RQ is sufficient for MVP queue reliability.
- Confirm Sentry is acceptable for error tracking with strict sensitive-data scrubbing.

## Main Rejected Or Deferred Choices

- Supabase-only stack: attractive for speed, but API/worker and provider abstraction are clearer with FastAPI plus Postgres directly.
- Next.js API-only backend: too limiting for Python AI/OCR workflows and worker reuse.
- Celery from day one: powerful but heavier than V1 needs.
- Temporal from day one: excellent for durable workflows but too much operational cost for MVP validation.
- Automated bank APIs: explicitly out of MVP scope.
- Local OCR-first approach: slows MVP and conflicts with accepted cloud AI extraction strategy.
- Custom auth: unnecessary risk and maintenance for V1.
