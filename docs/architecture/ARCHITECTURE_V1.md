# ControlPyme AI - Architecture V1

## Architecture Goals

Architecture V1 must support the smallest reliable system that validates the MVP scope:

- Receive business evidence from WhatsApp and manual upload.
- Preserve original evidence indefinitely by default.
- Extract structured financial data with cloud AI.
- Route uncertain or unsupported cases to review.
- Create auditable financial movements.
- Show a basic financial dashboard for daily owner decisions.

The architecture optimizes for:

- MVP scope: enough capability to validate the product without building V2 infrastructure.
- Domain decisions: company scope, evidence retention, review policy, ARS/USD handling, IVA estimates, commissions, partner movements, and reconciliation rules.
- Operational simplicity: few moving parts, clear ownership, and easy debugging.
- Low maintenance cost: avoid premature service decomposition and avoid provider lock-in where product decisions require replaceability.

## Non Goals

V1 does not attempt to solve:

- Multi-company UX.
- Advanced roles and permissions.
- Automated bank integrations.
- External accounting integrations.
- Mobile app architecture.
- Forecasting or advanced reporting.
- Complex tax treatments.
- Credit note, debit note, Factura E, or Factura M automation.
- High-scale event streaming.
- Microservices.
- Real-time collaboration.
- Full accounting ledger replacement.

V1 must not define SQL tables, API endpoints, or implementation code in this document.

## System Context

ControlPyme AI V1 is a web system with three runtime responsibilities:

- Web app: owner/admin experience, review queue, upload, evidence viewing, and dashboards.
- API: authenticated business boundary, persistence authority, validation, ingestion callbacks, and dashboard reads.
- Worker: asynchronous extraction, classification, movement proposal, reconciliation suggestion, and review routing.

External systems:

- WhatsApp provider for inbound messages and attachments.
- Object storage for original evidence.
- Cloud AI providers for OCR/document understanding and structured extraction.
- Deployment platform for web, API, and worker.
- Observability tools for logs, errors, job status, and provider failures.

Core architectural boundary:

- The API is the authority for writes.
- The worker performs asynchronous processing but must persist outcomes through controlled application logic.
- The web app never directly mutates financial state without API validation.
- Dashboards read confirmed, estimated, and pending-review state explicitly.

## Main Components

### Web App

Responsibilities:

- Basic authentication UI.
- Manual upload UI.
- Evidence/document detail view.
- Review queue UI.
- Financial movement list.
- Basic financial dashboard.
- Sales, purchases/expenses, partner movements, IVA estimate, and basic commissions views.

Boundaries:

- Does not run AI extraction.
- Does not implement hidden business rules.
- Does not directly access object storage except through controlled access patterns.
- Does not calculate authoritative financial movements client-side.

Justification:

The MVP must validate owner trust and review workflows quickly. A single web app keeps UX work simple and avoids splitting admin/review/dashboard experiences too early.

### API

Responsibilities:

- Own authentication-aware business operations.
- Enforce company scope.
- Validate writes.
- Persist documents, extraction results, review decisions, financial movements, reconciliation decisions, audit events, and dashboard state.
- Receive WhatsApp provider callbacks.
- Coordinate manual upload registration.
- Expose data needed by the web app.

Boundaries:

- Does not perform long-running OCR or LLM extraction inline.
- Does not trust client-submitted financial totals without validation.
- Does not hide review-required conditions.
- Does not perform provider-specific AI parsing directly in request/response paths.

Justification:

The API centralizes correctness and auditability while keeping slow or failure-prone work out of synchronous user requests.

### Worker

Responsibilities:

- Process document and message ingestion jobs asynchronously.
- Call OCR/document understanding provider.
- Call structured extraction provider.
- Store extraction metadata: provider name, model name, prompt version, confidence, and raw structured output.
- Apply documented classification and review policy.
- Propose or create financial movements when safe.
- Propose reconciliation matches.
- Route uncertain cases to review.

Boundaries:

- Does not own user-facing state transitions without auditable persistence.
- Does not bypass review policy.
- Does not rely on provider-specific response shape as a business rule.
- Does not delete evidence.

Justification:

AI extraction, file processing, and reconciliation can fail, retry, or take time. A worker gives V1 resilience without introducing multiple services.

### Shared Domain Package

Responsibilities:

- Shared domain vocabulary.
- Validation schemas.
- Status enums.
- Money and currency primitives.
- Document type definitions.
- Review and movement categories.

Boundaries:

- Contains pure domain definitions and helpers only.
- Does not call databases, providers, APIs, or external services.

Justification:

Shared definitions reduce drift between web, API, and worker while preserving a simple monorepo structure.

## Frontend

The frontend should be optimized for review speed and owner trust.

Responsibilities:

- Show source evidence next to extracted values.
- Clearly label confirmed, estimated, and pending-review data.
- Let users filter and inspect basic dashboard numbers.
- Make review decisions explicit and auditable.
- Avoid implying official tax filing status for IVA estimates.

Key V1 screens:

- Login.
- Workspace home.
- Manual upload.
- Ingestion status.
- Evidence/document detail.
- Review queue.
- Financial movements.
- Basic financial dashboard.
- Sales detail.
- Purchases and expenses detail.
- Partner movements detail.
- IVA estimate view.
- Basic commissions view.

Limits:

- No multi-company switcher.
- No advanced role management UI.
- No advanced reporting builder.
- No salesperson performance dashboard.
- No mobile-specific app.

Trade-off:

The frontend will be functionally direct rather than highly configurable. This lowers MVP cost and makes validation faster, but some V2 workflows will require redesign.

## Backend

The backend owns correctness, company isolation, and auditability.

Responsibilities:

- Company-scoped access control.
- Source document lifecycle.
- Evidence references.
- Extraction result persistence.
- Review decisions.
- Financial movement lifecycle.
- Reconciliation decisions.
- Dashboard read models or query logic.
- Audit events.

Limits:

- No direct bank API integration in V1.
- No external accounting integration in V1.
- No official tax filing behavior.
- No provider-specific business rules.

Design direction:

- Use a transactional persistence layer for domain state.
- Use object storage for original evidence.
- Use asynchronous jobs for extraction and processing.
- Keep API and worker in the same product boundary for V1 to reduce operational complexity.

Trade-off:

A single backend boundary is simpler to operate and debug, but it requires discipline around module boundaries so extraction, review, financial processing, and dashboards do not become tangled.

## Worker

The worker is the reliability boundary for slow, external, and retryable work.

Responsibilities:

- Fetch source evidence metadata.
- Prepare files or text for extraction.
- Call OCR/document provider.
- Call structured extraction provider.
- Normalize raw extraction output into domain concepts.
- Apply review policy from `DEC-012`.
- Persist processing state transitions.
- Emit or persist domain events for audit and observability.

Limits:

- No direct user interaction.
- No irreversible deletion.
- No aggressive auto-reconciliation for ambiguous cases.
- No automatic processing for unsupported invoice types.

Required properties:

- Idempotent jobs.
- Explicit retry policy.
- Failure state visible in the UI.
- Provider errors observable.
- Raw extraction output retained for review.

Trade-off:

Asynchronous processing adds operational complexity compared with inline processing, but it is necessary because WhatsApp files, OCR, LLM calls, and retries are not reliable enough for synchronous request handling.

## AI Extraction Pipeline

V1 uses cloud AI extraction because the MVP must validate behavior quickly across images, PDFs, screenshots, transfer receipts, and text messages.

Pipeline:

1. Source evidence is received from WhatsApp or manual upload.
2. Original evidence is stored.
3. Worker sends the document to OCR/document understanding.
4. Worker sends extracted content and/or media context to structured extraction.
5. Worker stores provider name, model name, prompt version, confidence, raw structured output, and normalized extraction.
6. Worker applies mandatory field checks and blocking conditions.
7. Result becomes auto-accepted, review-recommended, or routed to review.

Provider strategy:

- Initial OCR/document understanding provider: Mistral OCR or equivalent.
- Initial structured extraction provider: Gemini 2.5 Flash or equivalent multimodal LLM.
- Provider implementation must remain replaceable behind an abstraction.

Limits:

- No business rule can depend directly on a provider-specific response shape.
- AI confidence does not override mandatory fields.
- Unsupported types, credit notes, debit notes, Factura E, and Factura M go to review.
- Ambiguous tax, IVA, commission, or partner treatment goes to review.

Justification:

Cloud AI reduces MVP build cost and supports diverse real-world documents. The abstraction prevents early provider lock-in and supports future cost/quality changes.

## Evidence Storage

Evidence is the base of trust for the system.

Responsibilities:

- Store original WhatsApp files, PDFs, images, screenshots, and uploaded files.
- Retain original evidence indefinitely by default.
- Support evidence access for review and audit.
- Preserve traceability from extracted fields and movements to original evidence.

Limits:

- No automatic evidence deletion.
- No hard delete in V1.
- Soft delete only for documents and evidence references.
- Evidence objects should be treated as immutable.

Justification:

The MVP is only useful if the owner trusts dashboard numbers. Evidence retention lets users verify extraction, corrections, review decisions, and dashboard totals.

## Authentication

V1 authentication is basic but must not block future multi-company support.

Responsibilities:

- Authenticate owner/admin users.
- Scope access to one active company per user in MVP.
- Preserve the domain assumption that a user may belong to multiple companies in the future.

Limits:

- No advanced roles in V1.
- No salesperson self-service portal.
- No external accountant access.
- No multi-company switcher.

Justification:

Basic auth is enough to validate MVP usage. Company-scoped design prevents future rework when multi-company support is added.

## Financial Processing Flow

Financial processing converts reviewed or safe extracted documents into financial movements.

Flow:

1. Document is extracted.
2. Review policy is applied.
3. If safe, a movement is created or proposed.
4. If not safe, review is required.
5. Confirmed movement updates dashboard state.
6. Movement remains traceable to evidence and extraction metadata.

Supported movement areas:

- Invoiced sales.
- Collections.
- Purchases.
- Payments.
- Fixed expenses.
- Variable expenses.
- Partner withdrawals.
- Partner contributions.
- IVA debit estimates.
- IVA credit estimates.
- Basic commissions.

Limits:

- No official accounting ledger replacement.
- No automatic complex tax treatment.
- No automatic credit/debit note processing.
- No silent currency conversion.

Justification:

The dashboard needs normalized movements, but V1 should only normalize enough to validate daily owner visibility.

## Review Flow

Review is mandatory in V1.

Review entry conditions:

- Confidence below accepted threshold.
- Missing mandatory field.
- Unsupported document type.
- Conflicting extracted values.
- Duplicate-looking document.
- AI result contradicts visible source evidence.
- Ambiguous tax, IVA, commission, or partner treatment.
- Ambiguous reconciliation.

Responsibilities:

- Show original evidence and extracted values together.
- Allow confirm, correction, or rejection.
- Preserve reviewer, timestamp, prior value, new value, and reason where applicable.
- Update financial movement and dashboard state after confirmation.

Limits:

- No hidden acceptance of review-required data.
- No untraceable manual edits.
- No review bypass for business-critical ambiguity.

Justification:

The MVP depends on trust more than automation rate. Review creates a safe path for real-world messy documents without blocking product validation.

## Dashboard Flow

Dashboards are read experiences over confirmed, estimated, and pending-review financial data.

V1 dashboard metrics:

- Ventas Facturadas.
- Ventas Cobradas.
- Compras.
- Gastos.
- Gastos Fijos.
- Gastos Variables.
- Resultado Operativo.
- IVA Debito Estimado.
- IVA Credito Estimado.
- IVA Neto Estimado.
- Retiros de Socios.
- Aportes de Socios.

Responsibilities:

- Show only V1 metrics.
- Let the owner trace values to underlying movements and evidence.
- Label IVA values as operational estimates.
- Distinguish pending-review data from confirmed data.
- Avoid complex KPIs and forecasting.

Limits:

- No projected cash flow.
- No advanced salesperson metrics.
- No advanced reporting.
- No official tax reports.

Justification:

The dashboard exists to validate daily visibility, not to become a full BI layer in V1.

## Deployment Strategy

V1 should deploy the three runtime areas separately enough to reflect operational reality:

- Web deploy for frontend changes.
- API deploy for backend changes.
- Worker deploy for extraction/processing changes.

Deployment responsibilities:

- Keep environments simple.
- Support a pilot environment.
- Make deploy status visible to the team.
- Keep rollback path understandable.

Limits:

- No complex multi-region deployment.
- No heavy environment matrix.
- No independent microservice release train.

Justification:

Separate deploys for web, API, and worker match the repository layout and existing workflow rules while avoiding unnecessary distributed-system complexity.

## Observability

V1 observability must answer whether documents are flowing and where they fail.

Must observe:

- WhatsApp ingestion success/failure.
- Manual upload success/failure.
- Evidence storage failures.
- Worker job state.
- OCR/provider calls.
- LLM extraction calls.
- Extraction confidence distribution.
- Review queue volume.
- Auto-accepted vs review-recommended vs review-required counts.
- Reconciliation suggestions and accepted/rejected matches.
- Dashboard calculation failures.
- Provider cost and failure signals where available.

Limits:

- No advanced monitoring platform requirement in V1.
- No exhaustive business analytics instrumentation.
- No alert noise for non-critical pilot events.

Justification:

Operational visibility is required to validate the MVP and debug provider or extraction issues, but advanced monitoring can wait until usage patterns are proven.

## Security

Security V1 focuses on protecting financial evidence and company data.

Responsibilities:

- Authenticate users.
- Enforce company scope.
- Protect access to original evidence.
- Avoid exposing provider raw outputs to unauthorized users.
- Audit review decisions and business-critical corrections.
- Keep secrets out of the repository.
- Treat evidence storage as critical infrastructure.

Limits:

- No advanced enterprise SSO in V1.
- No fine-grained role matrix beyond basic owner/admin needs.
- No public evidence URLs without controlled access.

Justification:

The product handles sensitive financial documents. Even in MVP, weak evidence access or company isolation would invalidate trust.

## Risks

- AI extraction quality may be insufficient for daily trust.
- Review queue may become too large if confidence thresholds are conservative.
- WhatsApp provider behavior may constrain file formats, retries, or metadata.
- Evidence storage costs may grow due to indefinite retention.
- Object storage access mistakes could expose sensitive documents.
- Provider-specific extraction output may leak into business rules if abstraction boundaries are weak.
- Dashboard calculations may become confusing if confirmed, estimated, and pending-review states are not clearly separated.
- Bank reconciliation may be harder than expected because real payments are partial, grouped, or overpaid.
- Multi-currency partner references may create audit issues if FX source/date are not captured consistently.
- Keeping everything in one backend boundary reduces operational cost but increases need for clear internal modules.

## Future Architecture Evolution

V2 architecture candidates:

- Multi-company UX and company switcher.
- Advanced roles and external accountant access.
- Automated bank API integrations.
- Accounting exports or external accounting integrations.
- Dedicated reconciliation module with stronger match explanation.
- Configurable AI provider management.
- Automated FX provider integration.
- Advanced reporting and forecasting read models.
- Salesperson analytics.
- Notification system.
- Stronger observability and alerting.
- Dedicated audit explorer.

Evolution rule:

Do not split services or introduce specialized infrastructure until V1 usage proves the operational bottleneck. Prefer clear module boundaries first, then extract components only when scale, reliability, or team ownership requires it.

## Decisions Requiring Juan Validation

Product decisions are currently accepted in `docs/product/DECISIONS.md`. Before implementation starts, Juan still needs to validate operational choices that are not product-domain decisions:

- Final WhatsApp provider and account access.
- Final evidence storage provider.
- Final authentication provider.
- Final deployment platform and pilot environment.
- AI provider credentials, budget, and fallback policy.
- Expected operational SLA for document processing.
- Who performs review during the pilot and how often.
- Whether Mistral OCR and Gemini 2.5 Flash are approved for the pilot data privacy expectations.
