# ControlPyme AI - MVP Implementation Plan

## Purpose

This document converts `docs/product/MVP_SCOPE_V1.md` into an executable MVP roadmap.

It is designed for the Trello workflow:

`Ready -> In Progress -> Review -> Testing -> Done`

Each task is intended to fit in one ideal day or less and can become a Trello card with a branch:

`feat/<task-id>-<slug>`

## Planning Rules

- Do not start development without reading the active Trello card.
- Do not change product, accounting, tax, commission, or partner movement behavior without updating `docs/product/DECISIONS.md`.
- Each task must have explicit dependencies and verifiable acceptance criteria.
- Each task should be independently reviewable.
- If a task is blocked by business, functional, legal, accounting, or provider uncertainty, move it to `Waiting for Juan` / `Blocked`.

## Estimate Legend

- XS: very small, focused change.
- S: small task, expected under one ideal day.
- M: medium task, still one ideal day if scope is respected.
- L: large one-day task, should not expand without splitting.

## Recommended Execution Order

1. EPIC-001 Foundation.
2. EPIC-002 Manual Upload.
3. EPIC-003 Document Domain.
4. EPIC-004 Evidence Storage.
5. EPIC-005 Review Queue.
6. EPIC-006 AI Extraction.
7. EPIC-007 Financial Movements.
8. EPIC-008 Dashboard.
9. EPIC-009 Commissions.
10. EPIC-010 Reconciliation.
11. EPIC-011 WhatsApp Integration.

---

## EPIC-001 Foundation

### Feature: Repository Runtime Foundation

#### TASK-001 - Initialize monorepo app manifests

**Description:** Create minimal project manifests for `apps/web`, `apps/api`, `apps/worker`, and `packages/shared` without implementing business features.

**Dependencies:** None.

**Acceptance Criteria:**
- Each app/package has a minimal manifest appropriate to the selected stack.
- No business logic is implemented.
- Root documentation still matches repository layout.
- Local install commands are documented or discoverable.

**Estimate:** S

#### TASK-002 - Add root developer command documentation

**Description:** Document the standard local commands for web, API, worker, tests, linting, and formatting.

**Dependencies:** TASK-001.

**Acceptance Criteria:**
- A developer can identify how to run each runtime locally.
- Commands do not require production credentials.
- Missing provider credentials have documented fallback behavior.

**Estimate:** XS

#### TASK-003 - Define environment variable templates

**Description:** Add safe `.env.example` templates for web, API, and worker.

**Dependencies:** TASK-001.

**Acceptance Criteria:**
- Templates contain placeholder names only.
- No secrets are committed.
- Required variables for database, queue, storage, auth, AI, and WhatsApp are represented.

**Estimate:** S

#### TASK-004 - Add local development services

**Description:** Add local development configuration for PostgreSQL and Redis.

**Dependencies:** TASK-001, TASK-003.

**Acceptance Criteria:**
- PostgreSQL and Redis can be started locally.
- No application code depends on production services for local boot.
- Local service names and ports are documented.

**Estimate:** M

#### TASK-005 - Set up shared formatting and linting baseline

**Description:** Add basic formatting and linting setup for frontend and Python runtimes.

**Dependencies:** TASK-001.

**Acceptance Criteria:**
- Formatting/linting can run locally.
- Generated or vendor folders are ignored.
- Baseline checks do not require business implementation.

**Estimate:** M

#### TASK-006 - Configure basic CI checks

**Description:** Add CI workflow for install, lint, and test placeholders across app boundaries.

**Dependencies:** TASK-001, TASK-005.

**Acceptance Criteria:**
- CI runs on pull requests.
- CI does not deploy.
- CI fails on lint/test failures.
- CI avoids requiring unavailable production secrets.

**Estimate:** M

#### TASK-007 - Create initial deployment placeholders

**Description:** Document or configure placeholder deployment targets for web, API, and worker without deploying business functionality.

**Dependencies:** TASK-001, TASK-003.

**Acceptance Criteria:**
- Web/API/worker deployment responsibilities are explicit.
- Required platform variables are listed.
- No production deploy is performed unless explicitly requested.

**Estimate:** S

---

## EPIC-002 Manual Upload

### Feature: First Intake Channel

#### TASK-008 - Create basic authenticated workspace shell

**Description:** Build the minimum UI shell needed to access MVP screens after login.

**Dependencies:** TASK-001, TASK-003.

**Acceptance Criteria:**
- Authenticated user can access a workspace route.
- Unauthenticated user cannot access workspace routes.
- Workspace is scoped to one active company placeholder.

**Estimate:** M

#### TASK-009 - Create manual upload screen

**Description:** Add the first intake screen for manual file upload.

**Dependencies:** TASK-008.

**Acceptance Criteria:**
- User can select a supported file from the browser.
- UI explains accepted MVP evidence types.
- Upload action has loading, success, and error states.

**Estimate:** M

#### TASK-010 - Register uploaded source document

**Description:** Persist a source document record for uploaded evidence.

**Dependencies:** TASK-009, TASK-004.

**Acceptance Criteria:**
- Uploaded evidence creates a document/source record.
- Record is company-scoped.
- Record starts with a clear processing status.
- No AI extraction is required yet.

**Estimate:** M

#### TASK-011 - Add upload validation

**Description:** Validate file type, size, and required metadata for manual upload.

**Dependencies:** TASK-010.

**Acceptance Criteria:**
- Unsupported files are rejected with a clear message.
- Oversized files are rejected with a clear message.
- Validation result is visible to the user.

**Estimate:** S

#### TASK-012 - Show upload history

**Description:** Display recent manually uploaded documents and their processing status.

**Dependencies:** TASK-010.

**Acceptance Criteria:**
- User sees uploaded documents in reverse chronological order.
- Each row shows status, date, filename/type, and source channel.
- Empty state is handled.

**Estimate:** S

---

## EPIC-003 Document Domain

### Feature: Document And Processing Lifecycle

#### TASK-013 - Define shared document statuses

**Description:** Add shared definitions for document lifecycle states.

**Dependencies:** TASK-001.

**Acceptance Criteria:**
- Statuses cover uploaded, stored, processing, processed, review-recommended, review-required, failed, and rejected.
- Web, API, and worker can reference the same definitions.
- Status names align with `DEC-012`.

**Estimate:** S

#### TASK-014 - Define supported document type constants

**Description:** Add shared MVP document type definitions.

**Dependencies:** TASK-013.

**Acceptance Criteria:**
- Factura A, B, and C are supported invoice types.
- Factura M, Factura E, credit notes, and debit notes are represented as unsupported/review-required types.
- Bank transfer, expense, commission, partner withdrawal, and partner contribution are represented.

**Estimate:** S

#### TASK-015 - Define extraction result shape

**Description:** Define the shared structure for extracted fields, confidence, provider metadata, and raw structured output references.

**Dependencies:** TASK-013, TASK-014.

**Acceptance Criteria:**
- Provider name, model name, prompt version, confidence, and raw output are represented.
- Field-level confidence is supported.
- Shape can represent missing/conflicting fields.

**Estimate:** M

#### TASK-016 - Define review policy constants

**Description:** Encode review thresholds and blocking condition names from `DEC-012` as shared constants.

**Dependencies:** TASK-015.

**Acceptance Criteria:**
- `>=95%`, `90%-95%`, and `<90%` thresholds are represented.
- Blocking condition names match `DEC-012`.
- No provider-specific behavior is included.

**Estimate:** S

#### TASK-017 - Define audit event categories

**Description:** Define audit event categories for document processing, review decisions, corrections, movement creation, and reconciliation.

**Dependencies:** TASK-013.

**Acceptance Criteria:**
- Audit categories cover MVP workflows.
- Categories are reusable by API and worker.
- No audit event storage implementation is required in this task.

**Estimate:** S

#### TASK-018 - Add document detail read model

**Description:** Create the minimum backend read shape needed by the evidence/document detail screen.

**Dependencies:** TASK-010, TASK-013, TASK-015.

**Acceptance Criteria:**
- Detail includes document metadata, status, source channel, extraction summary, and evidence reference.
- Detail is company-scoped.
- Missing extraction data is handled.

**Estimate:** M

---

## EPIC-004 Evidence Storage

### Feature: Immutable Evidence Handling

#### TASK-019 - Configure storage abstraction

**Description:** Add a storage adapter boundary for private evidence objects.

**Dependencies:** TASK-003.

**Acceptance Criteria:**
- Storage interface can put, read metadata, and create controlled access references.
- Implementation can be backed by S3-compatible storage.
- Business code does not depend on a specific provider response shape.

**Estimate:** M

#### TASK-020 - Store uploaded evidence object

**Description:** Persist manual upload files into evidence storage.

**Dependencies:** TASK-010, TASK-019.

**Acceptance Criteria:**
- Uploaded file is stored outside the database.
- Document record keeps a storage reference.
- Original filename/media type are preserved when available.

**Estimate:** M

#### TASK-021 - Generate secure evidence access for review

**Description:** Provide controlled access to original evidence for authenticated review/detail screens.

**Dependencies:** TASK-020.

**Acceptance Criteria:**
- Evidence access requires authenticated company-scoped user.
- Access link or stream is short-lived or controlled.
- Evidence is not publicly exposed.

**Estimate:** M

#### TASK-022 - Add evidence metadata display

**Description:** Show evidence metadata on the document detail screen.

**Dependencies:** TASK-018, TASK-021.

**Acceptance Criteria:**
- User can see filename/type/source channel/upload date.
- User can open or preview evidence when supported.
- Missing preview has a safe fallback.

**Estimate:** S

#### TASK-023 - Implement soft delete for document reference

**Description:** Add soft delete behavior for document/evidence references without deleting original evidence.

**Dependencies:** TASK-020.

**Acceptance Criteria:**
- Soft-deleted document no longer appears in default lists.
- Original evidence is not deleted.
- Action is auditable.

**Estimate:** M

---

## EPIC-005 Review Queue

### Feature: Human Review Workflow

#### TASK-024 - Create review queue list

**Description:** Display documents that require review or are review-recommended.

**Dependencies:** TASK-012, TASK-013, TASK-016.

**Acceptance Criteria:**
- Review queue lists review-required and review-recommended documents.
- User can filter by status.
- Empty state is handled.

**Estimate:** M

#### TASK-025 - Create review detail screen

**Description:** Show evidence and extracted fields together for review.

**Dependencies:** TASK-018, TASK-021, TASK-024.

**Acceptance Criteria:**
- Reviewer can see source evidence.
- Reviewer can see extracted fields and confidence when available.
- Reviewer can see review reason/blocking condition.

**Estimate:** M

#### TASK-026 - Confirm extraction review decision

**Description:** Allow reviewer to confirm extracted data.

**Dependencies:** TASK-025, TASK-017.

**Acceptance Criteria:**
- Confirm action changes document status.
- Confirm action records reviewer and timestamp.
- Confirmed document is ready for movement creation.

**Estimate:** M

#### TASK-027 - Correct extraction fields

**Description:** Allow reviewer to correct extracted field values before confirmation.

**Dependencies:** TASK-025, TASK-026.

**Acceptance Criteria:**
- Reviewer can edit MVP-required fields.
- Prior and new values are auditable.
- Corrected fields are used downstream.

**Estimate:** L

#### TASK-028 - Reject document processing

**Description:** Allow reviewer to reject a document from processing.

**Dependencies:** TASK-025, TASK-017.

**Acceptance Criteria:**
- Reviewer can mark document as rejected.
- Rejected documents do not create financial movements.
- Rejection reason is required and auditable.

**Estimate:** S

#### TASK-029 - Add review status indicators to upload history

**Description:** Surface review state in upload/document lists.

**Dependencies:** TASK-024, TASK-026, TASK-028.

**Acceptance Criteria:**
- Lists show processed, review-recommended, review-required, confirmed, and rejected states.
- User can navigate from list item to review/detail screen.
- Pending-review data is visually distinct.

**Estimate:** S

---

## EPIC-006 AI Extraction

### Feature: Cloud AI Processing Pipeline

#### TASK-030 - Create extraction provider interface

**Description:** Define provider abstraction for OCR/document understanding and structured extraction.

**Dependencies:** TASK-015, TASK-019.

**Acceptance Criteria:**
- Interface separates OCR/document understanding from structured extraction.
- Provider metadata is required.
- Interface is independent of Mistral/Gemini response shapes.

**Estimate:** M

#### TASK-031 - Add worker job skeleton for document extraction

**Description:** Add the worker job flow for processing a stored document.

**Dependencies:** TASK-004, TASK-013, TASK-030.

**Acceptance Criteria:**
- Job can be queued for a stored document.
- Job updates processing status.
- Job failure is visible and retryable.

**Estimate:** M

#### TASK-032 - Add Mistral OCR adapter

**Description:** Add initial OCR/document understanding adapter behind the provider interface.

**Dependencies:** TASK-030, TASK-031.

**Acceptance Criteria:**
- Adapter stores provider name/model metadata.
- Adapter returns normalized OCR/document output.
- Provider errors are captured without losing document state.

**Estimate:** L

#### TASK-033 - Add Gemini structured extraction adapter

**Description:** Add initial structured extraction adapter behind the provider interface.

**Dependencies:** TASK-030, TASK-032.

**Acceptance Criteria:**
- Adapter stores provider name/model/prompt version metadata.
- Adapter returns raw structured output and normalized extraction result.
- Provider errors are captured without losing document state.

**Estimate:** L

#### TASK-034 - Apply review policy to extraction result

**Description:** Evaluate extraction confidence, mandatory fields, unsupported types, and blocking conditions.

**Dependencies:** TASK-016, TASK-033.

**Acceptance Criteria:**
- `>=95%` can be auto-accepted only without blocking conditions.
- `90%-95%` becomes review-recommended.
- `<90%` becomes review-required.
- Missing mandatory fields and unsupported types always route to review.

**Estimate:** M

#### TASK-035 - Store extraction result and raw output

**Description:** Persist normalized extraction output and raw provider output reference.

**Dependencies:** TASK-015, TASK-033, TASK-034.

**Acceptance Criteria:**
- Raw output is retained for review.
- Normalized fields are available to review/detail screens.
- Provider metadata is stored.

**Estimate:** M

#### TASK-036 - Run extraction from manual upload

**Description:** Connect manual upload to the worker extraction job.

**Dependencies:** TASK-020, TASK-031, TASK-035.

**Acceptance Criteria:**
- Manual upload triggers extraction.
- User sees status progression.
- Result appears as processed, review-recommended, or review-required.

**Estimate:** M

---

## EPIC-007 Financial Movements

### Feature: Movement Creation And Classification

#### TASK-037 - Define shared financial movement types

**Description:** Define MVP movement types for sales, collections, purchases, payments, expenses, partner movements, IVA estimates, and commissions.

**Dependencies:** TASK-014.

**Acceptance Criteria:**
- Movement types align with `DOMAIN_MODEL.md` and `DECISIONS.md`.
- Partner withdrawals/contributions are distinct from expenses/revenue.
- IVA estimate movements are clearly marked as estimates.

**Estimate:** S

#### TASK-038 - Create movement from confirmed issued invoice

**Description:** Convert confirmed supported issued invoice into invoiced sale movement and IVA debit estimate data.

**Dependencies:** TASK-026, TASK-034, TASK-037.

**Acceptance Criteria:**
- Factura A/B/C issued invoice creates invoiced sale.
- IVA debit estimate is captured when applicable.
- Movement links to source evidence.

**Estimate:** M

#### TASK-039 - Create movement from confirmed received invoice

**Description:** Convert confirmed supported received invoice into purchase movement and IVA credit estimate data.

**Dependencies:** TASK-026, TASK-034, TASK-037.

**Acceptance Criteria:**
- Supported received invoice creates purchase movement.
- IVA credit estimate is captured when applicable.
- Movement links to source evidence.

**Estimate:** M

#### TASK-040 - Create collection/payment movements

**Description:** Convert confirmed bank transfer, collection, or payment documents into cash movements.

**Dependencies:** TASK-026, TASK-037.

**Acceptance Criteria:**
- Incoming and outgoing direction is required.
- Amount and original currency are preserved.
- Movement links to source evidence.

**Estimate:** M

#### TASK-041 - Create fixed/variable expense movements

**Description:** Convert confirmed expense documents into fixed or variable expense movements.

**Dependencies:** TASK-026, TASK-037.

**Acceptance Criteria:**
- Expense requires fixed or variable classification.
- Optional subcategory is preserved.
- Tags do not replace category classification.

**Estimate:** M

#### TASK-042 - Create partner withdrawal/contribution movements

**Description:** Convert confirmed partner movement documents into withdrawal or contribution movements.

**Dependencies:** TASK-026, TASK-037.

**Acceptance Criteria:**
- Partner is required.
- Original currency is preserved.
- USD reference value and FX metadata are captured when used.
- Movement is not classified as expense or revenue.

**Estimate:** M

#### TASK-043 - Add movement list screen

**Description:** Display confirmed and pending-review financial movements.

**Dependencies:** TASK-038, TASK-039, TASK-040, TASK-041, TASK-042.

**Acceptance Criteria:**
- User sees movements with type, date, amount, currency, status, and source link.
- Pending-review/estimated states are visible.
- User can filter by movement type.

**Estimate:** M

#### TASK-044 - Add movement audit trail view

**Description:** Show basic audit history for movement creation and review corrections.

**Dependencies:** TASK-017, TASK-043.

**Acceptance Criteria:**
- User can see who/what created or changed a movement.
- Source document is linked.
- Empty audit state is handled.

**Estimate:** S

---

## EPIC-008 Dashboard

### Feature: Basic Financial Dashboard

#### TASK-045 - Create dashboard data aggregation

**Description:** Aggregate confirmed movement data for the MVP dashboard metrics.

**Dependencies:** TASK-043.

**Acceptance Criteria:**
- Aggregation includes only V1 dashboard metrics.
- Confirmed, estimated, and pending-review data are distinguishable.
- No forecasting or complex KPIs are included.

**Estimate:** M

#### TASK-046 - Build dashboard layout

**Description:** Add basic dashboard screen with V1 metric cards.

**Dependencies:** TASK-045.

**Acceptance Criteria:**
- Screen shows all V1 dashboard metrics.
- Empty states are clear.
- IVA metrics are labeled as operational estimates.

**Estimate:** M

#### TASK-047 - Add sales dashboard section

**Description:** Show Ventas Facturadas and Ventas Cobradas with drill-down links.

**Dependencies:** TASK-038, TASK-040, TASK-046.

**Acceptance Criteria:**
- Invoiced and collected sales are shown separately.
- User can drill into underlying movements.
- Values respect selected period.

**Estimate:** S

#### TASK-048 - Add purchases and expenses dashboard section

**Description:** Show Compras, Gastos, Gastos Fijos, Gastos Variables, and Resultado Operativo.

**Dependencies:** TASK-039, TASK-041, TASK-046.

**Acceptance Criteria:**
- Fixed and variable expenses are separated.
- Operating result is derived from MVP-defined values only.
- User can drill into underlying movements.

**Estimate:** M

#### TASK-049 - Add IVA estimate dashboard section

**Description:** Show IVA Debito Estimado, IVA Credito Estimado, and IVA Neto Estimado.

**Dependencies:** TASK-038, TASK-039, TASK-046.

**Acceptance Criteria:**
- IVA values are labeled as estimates.
- Special tax treatments are excluded unless documented.
- User can drill into source invoice movements.

**Estimate:** S

#### TASK-050 - Add partner movements dashboard section

**Description:** Show Retiros de Socios and Aportes de Socios.

**Dependencies:** TASK-042, TASK-046.

**Acceptance Criteria:**
- Withdrawals and contributions are shown separately.
- Original currency is visible where relevant.
- USD reference value is shown when available.

**Estimate:** S

---

## EPIC-009 Commissions

### Feature: Basic Commission Tracking

#### TASK-051 - Create salesperson management basics

**Description:** Add minimal ability to register internal/external salesperson and commission configuration.

**Dependencies:** TASK-008, TASK-037.

**Acceptance Criteria:**
- User can create salesperson.
- Salesperson can be internal or external.
- Internal default commission is represented as 30%.
- External commission can be configured.

**Estimate:** M

#### TASK-052 - Register commission manually

**Description:** Add basic workflow to register commission for a salesperson.

**Dependencies:** TASK-051, TASK-037.

**Acceptance Criteria:**
- User can create accrued/paid/pending/adjustment commission.
- Commission stores salesperson, amount, currency, base/rate when available.
- Commission links to sale or explicit commission source when available.

**Estimate:** M

#### TASK-053 - Preserve commission rule snapshot

**Description:** Store rule snapshot used when commission is generated or registered.

**Dependencies:** TASK-051, TASK-052.

**Acceptance Criteria:**
- Commission record preserves applied rule data.
- Later salesperson rule changes do not alter existing commission snapshot.
- Snapshot is visible in commission detail.

**Estimate:** M

#### TASK-054 - Add basic commissions view

**Description:** Show accumulated commissions by salesperson and status.

**Dependencies:** TASK-052, TASK-053.

**Acceptance Criteria:**
- User can see accumulated commission totals.
- Totals can be grouped by salesperson.
- No advanced salesperson metrics are included.

**Estimate:** S

---

## EPIC-010 Reconciliation

### Feature: Suggested And Manual Matching

#### TASK-055 - Define reconciliation match model

**Description:** Define shared reconciliation concepts for suggested, assisted, manual, accepted, rejected, and reversed matches.

**Dependencies:** TASK-037.

**Acceptance Criteria:**
- Match reason and confidence are represented.
- Reversible/auditable states are represented.
- Many-to-many sales/collections matching is supported conceptually.

**Estimate:** S

#### TASK-056 - Generate exact match suggestions

**Description:** Suggest high-confidence exact matches between compatible movements.

**Dependencies:** TASK-040, TASK-055.

**Acceptance Criteria:**
- Exact amount/date/counterparty candidates can be suggested.
- Suggestions include match reason and confidence.
- Ambiguous matches are not auto-applied.

**Estimate:** M

#### TASK-057 - Add manual match workflow

**Description:** Allow reviewer/admin to manually match compatible movements.

**Dependencies:** TASK-043, TASK-055.

**Acceptance Criteria:**
- User can select movements to match.
- Manual match records user, timestamp, and reason.
- Matched movements show reconciliation status.

**Estimate:** M

#### TASK-058 - Add reconciliation reversal

**Description:** Allow accepted reconciliation match to be reversed.

**Dependencies:** TASK-057.

**Acceptance Criteria:**
- User can reverse a match.
- Reversal is audited.
- Movement reconciliation status updates correctly.

**Estimate:** S

---

## EPIC-011 WhatsApp Integration

### Feature: WhatsApp Intake After Core Pipeline

#### TASK-059 - Configure WhatsApp provider credentials

**Description:** Add safe configuration path for Meta WhatsApp Cloud API credentials.

**Dependencies:** TASK-003.

**Acceptance Criteria:**
- Required variables are documented.
- No credentials are committed.
- Missing credentials produce a safe startup/configuration error.

**Estimate:** S

#### TASK-060 - Receive WhatsApp webhook event

**Description:** Add webhook intake for WhatsApp messages and attachments.

**Dependencies:** TASK-059, TASK-010.

**Acceptance Criteria:**
- Incoming webhook can create a source document record.
- Source channel is `whatsapp`.
- Unsupported event shapes fail safely.

**Estimate:** M

#### TASK-061 - Download WhatsApp media evidence

**Description:** Fetch WhatsApp media and store it through the evidence storage pipeline.

**Dependencies:** TASK-020, TASK-060.

**Acceptance Criteria:**
- WhatsApp media is stored as original evidence.
- Document record links to stored evidence.
- Provider/media errors are visible in processing status.

**Estimate:** M

#### TASK-062 - Trigger extraction from WhatsApp intake

**Description:** Reuse the manual upload ingestion/extraction/review pipeline for WhatsApp documents.

**Dependencies:** TASK-036, TASK-061.

**Acceptance Criteria:**
- WhatsApp evidence triggers extraction job.
- Result appears in processed/review queue states.
- Pipeline behavior matches manual upload behavior.

**Estimate:** M

#### TASK-063 - Add WhatsApp ingestion status to UI

**Description:** Show WhatsApp source documents in ingestion status and document lists.

**Dependencies:** TASK-012, TASK-062.

**Acceptance Criteria:**
- WhatsApp documents appear in recent document lists.
- Source channel is visible.
- User can open evidence/detail/review from the list.

**Estimate:** S

---

## Trello Card Candidates

All implementation tasks in this document are candidates for Trello cards because each has a stable ID, explicit dependencies, acceptance criteria, and estimate.

Recommended card naming format:

`TASK-XXX - Title`

Recommended branch naming format:

`feat/task-xxx-short-slug`

Initial cards to create first:

- TASK-001 - Initialize monorepo app manifests.
- TASK-002 - Add root developer command documentation.
- TASK-003 - Define environment variable templates.
- TASK-004 - Add local development services.
- TASK-005 - Set up shared formatting and linting baseline.
- TASK-006 - Configure basic CI checks.
- TASK-007 - Create initial deployment placeholders.

First executable vertical slice cards:

- TASK-008 - Create basic authenticated workspace shell.
- TASK-009 - Create manual upload screen.
- TASK-010 - Register uploaded source document.
- TASK-019 - Configure storage abstraction.
- TASK-020 - Store uploaded evidence object.
- TASK-030 - Create extraction provider interface.
- TASK-031 - Add worker job skeleton for document extraction.
- TASK-036 - Run extraction from manual upload.
- TASK-024 - Create review queue list.
- TASK-026 - Confirm extraction review decision.
- TASK-037 - Define shared financial movement types.
- TASK-043 - Add movement list screen.
- TASK-045 - Create dashboard data aggregation.
- TASK-046 - Build dashboard layout.

## Task Count

- Epics: 11.
- Tasks: 63.

## Notes For Trello Sync

- New cards should start in `Ready` only when dependencies are satisfied.
- Blocked cards should move to `Blocked` and explain the missing decision or provider access.
- Cards should move to `Review` after implementation and local verification.
- Cards should move to `Testing` when deployed or ready for product validation.
- Cards should move to `Done` only after acceptance criteria are verified.
