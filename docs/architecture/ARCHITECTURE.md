# ControlPyme AI - Architecture

## Repository Layout

- `apps/web`: web application for dashboards, review queues, configuration, and operational workflows.
- `apps/api`: backend API for authentication, company data, ingestion callbacks, extraction results, reconciliation, dashboards, and integrations.
- `apps/worker`: asynchronous processing for document extraction, OCR, classification, reconciliation, notifications, and scheduled jobs.
- `packages/shared`: shared domain types, validation schemas, constants, and pure utilities.
- `docs/product`: product vision, MVP scope, and domain model.
- `docs/architecture`: system design and technical decisions.
- `docs/accounting`: documented accounting and tax assumptions for Argentina.
- `docs/cursor`: AI workflow, task rules, and development process.

## System Responsibilities

### Web App

- Provide dashboards for owner-facing financial visibility.
- Provide review screens for uncertain extraction, classification, and reconciliation.
- Show source evidence next to derived values.
- Manage company settings, users, counterparties, partners, and rules where applicable.

### API

- Own authenticated business operations.
- Validate all writes against shared schemas.
- Persist source items, extracted documents, financial movements, reconciliation matches, review items, and audit events.
- Expose dashboard query endpoints.
- Receive webhooks from WhatsApp, file providers, and deployment integrations.

### Worker

- Process source items asynchronously.
- Run OCR and document extraction.
- Classify extracted documents.
- Create candidate financial movements.
- Propose reconciliation matches.
- Generate review queue items when confidence or rules are insufficient.

### Shared Package

- Centralize domain types and validation.
- Keep business constants consistent across apps.
- Avoid duplicating classification enums, money types, document types, and status definitions.

## Data Flow

1. A source item arrives from WhatsApp or manual upload.
2. The API stores the source item and emits a processing job.
3. The worker extracts text and structured fields.
4. The worker classifies the document and creates proposed movements.
5. The worker reconciles obvious matches or creates review items.
6. The web app displays dashboards and review queues.
7. User corrections create audit events and update derived state.

## Architectural Principles

- Source evidence is immutable.
- Derived records must be reproducible or auditable.
- Business rules live in documented code and docs, not hidden prompts.
- Low-confidence automation must stop for review.
- Accounting behavior must be deterministic once rules are documented.
- The API is the authority for writes; workers propose and persist through controlled application services.
- Background jobs must be idempotent.

## Initial Technical Decisions To Make Later

Do not implement these until a dedicated task defines acceptance criteria:

- Frontend framework and routing.
- API framework.
- Database and migration tool.
- Queue and background job runtime.
- Object storage provider.
- WhatsApp provider.
- OCR and LLM extraction provider.
- Deployment targets.
- Observability stack.

## Required Operational Events

The system should eventually record audit or domain events for:

- Source item received.
- Extraction completed or failed.
- Classification completed or failed.
- Movement created, edited, voided, or reviewed.
- Reconciliation proposed, accepted, rejected, or reversed.
- Accounting rule changed.
- User correction applied.
- Deployment completed.
