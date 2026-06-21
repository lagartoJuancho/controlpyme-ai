# ControlPyme AI - MVP Backlog

## Purpose

This backlog is the initial product roadmap for the ControlPyme AI MVP. It organizes the product into epics, features, user stories, and high-level technical task areas.

This document is not an implementation plan. Detailed engineering tasks must be created later from active tasks with explicit acceptance criteria.

## Product Guardrails

- Do not implement business functionality before reading the active task.
- Do not change business rules without documenting the change.
- Do not invent accounting, legal, tax, VAT, commission, or partner withdrawal criteria.
- If there is functional, accounting, legal, or business doubt, stop and ask Juan.
- If a tracked task is blocked by Juan's decision, move it to `Waiting for Juan`.
- Every dashboard number must be traceable to source evidence.
- MVP tax and VAT outputs are estimates unless explicitly documented otherwise.

---

## Epic 1: Foundation

### Feature: Project Operating System

#### User Story: Establish MVP working structure

**Description:** As Juan and the product team, we need a documented working structure for product, architecture, accounting rules, Cursor rules, and development workflow.

**Business Value:** Prevents loss of context and reduces the risk of building undocumented financial behavior.

**Acceptance Criteria:**

- Given a new task, when an agent or developer starts work, then product, architecture, accounting, and Cursor workflow docs are available.
- Given a feature request, when it changes business behavior, then documentation must be updated before or with implementation.
- Given uncertainty, when the answer affects product, accounting, legal, or business behavior, then the team stops and asks Juan.
- Given a completed task, when it is ready to close, then no uncommitted changes remain.

**Dependencies:**

- Initial repository structure.
- Cursor rules and skills.
- Product vision, MVP, domain model, architecture, accounting, and workflow docs.

**Technical Tasks:**

- Maintain documentation structure.
- Maintain Cursor rules and skills.
- Define task intake and Definition of Done.

### Feature: Shared Domain Language

#### User Story: Define common financial vocabulary

**Description:** As the team, we need shared definitions for source items, extracted documents, financial movements, counterparties, reconciliation matches, review items, commissions, taxes, and partner withdrawals.

**Business Value:** Keeps product, engineering, AI extraction, dashboards, and accounting review aligned.

**Acceptance Criteria:**

- Given a new feature, when it introduces or uses a domain concept, then it follows `docs/product/DOMAIN_MODEL.md`.
- Given a dashboard metric, when a user reviews it, then its underlying movement type is clear.
- Given a low-confidence or ambiguous source item, when it cannot be safely processed, then it becomes a review item.

**Dependencies:**

- Domain model documentation.
- Accounting guardrails.

**Technical Tasks:**

- Define shared terminology.
- Later create shared schemas and enums.

---

## Epic 2: Authentication

### Feature: Secure Access

#### User Story: Login to company workspace

**Description:** As a pyme owner, I want to log in securely to my company workspace so that only authorized users can see financial information.

**Business Value:** Protects sensitive company data and enables controlled access to dashboards and review workflows.

**Acceptance Criteria:**

- Given a registered user, when they log in with valid credentials, then they access their company workspace.
- Given invalid credentials, when login fails, then no financial data is exposed.
- Given an authenticated session, when the user returns, then session behavior follows the documented security policy.
- Given logout, when the user confirms, then the session is closed.

**Dependencies:**

- Company and user model.
- Authentication provider decision.
- Security policy.

**Technical Tasks:**

- Choose authentication approach.
- Define user and company access model.
- Add authenticated route boundaries.

#### User Story: Role-based access

**Description:** As Juan, I want user roles for owner, admin, accountant, partner, salesperson, and reviewer so that each person sees only the workflows they need.

**Business Value:** Enables collaboration without exposing all financial or partner data to every user.

**Acceptance Criteria:**

- Given a user role, when the user opens the app, then visible modules match their permissions.
- Given a restricted dashboard, when an unauthorized user attempts access, then access is denied.
- Given a review action, when the user lacks permission, then the action cannot be completed.
- Given a salesperson also accesses the system, when they log in, then their permissions are defined separately from commission attribution.

**Dependencies:**

- Authentication.
- Role definitions.
- Product decision on MVP roles.
- Product decision on whether salespeople access the system in MVP.

**Technical Tasks:**

- Define permission matrix.
- Add authorization boundaries.
- Add role-aware navigation.

---

## Epic 3: WhatsApp Ingestion

### Feature: WhatsApp Source Intake

#### User Story: Receive documents from WhatsApp

**Description:** As a pyme owner, I want to send photos, PDFs, and messages by WhatsApp so that I do not need to manually load financial data.

**Business Value:** Reduces manual entry and fits the owner's current workflow.

**Acceptance Criteria:**

- Given a WhatsApp message with a supported file or text, when it arrives, then the system creates a source item.
- Given a source item, when it is stored, then sender, timestamp, channel, and source reference are preserved.
- Given an unsupported or unreadable message, when ingestion fails, then the system records the failure state.
- Given duplicate-looking input, when it is received, then it is preserved and later evaluated for duplication.

**Dependencies:**

- WhatsApp provider selection.
- Source item model.
- Document storage.

**Technical Tasks:**

- Define WhatsApp provider integration.
- Define source item lifecycle.
- Define ingestion failure states.

#### User Story: Track processing state

**Description:** As an admin, I want to see whether each WhatsApp item is pending, processing, processed, failed, or waiting for review.

**Business Value:** Gives operational visibility and prevents documents from disappearing silently.

**Acceptance Criteria:**

- Given a received source item, when processing has not started, then status is pending.
- Given processing, when extraction is running, then status reflects active processing.
- Given successful extraction and classification, when processing completes, then status is processed or waiting for review.
- Given a failure, when processing cannot continue, then the failure is visible with a reason.

**Dependencies:**

- Ingestion lifecycle.
- Worker processing.
- Review queue.

**Technical Tasks:**

- Define processing statuses.
- Define status visibility in admin/review views.

---

## Epic 4: Document Storage

### Feature: Evidence Storage

#### User Story: Store original evidence immutably

**Description:** As Juan, I want the original file or message preserved so that every extracted value can be audited later.

**Business Value:** Builds trust in dashboards and allows corrections, reviews, and accounting validation.

**Acceptance Criteria:**

- Given a source item, when it is ingested, then the original evidence is stored.
- Given an extracted field, when a user reviews it, then the source item is accessible.
- Given a correction, when it is applied, then the original evidence remains unchanged.
- Given a missing file, when the system tries to show evidence, then an error state is shown and logged.

**Dependencies:**

- Storage provider decision.
- Source item model.
- Access permissions.

**Technical Tasks:**

- Choose storage approach.
- Define immutable evidence references.
- Define file access policy.

#### User Story: Support manual upload fallback

**Description:** As an admin, I want to upload a document manually from the web app so that I can process documents not sent by WhatsApp.

**Business Value:** Provides a fallback path and helps validate the extraction pipeline before WhatsApp is fully reliable.

**Acceptance Criteria:**

- Given a supported file, when the user uploads it, then a source item is created.
- Given upload success, when processing starts, then the file follows the same extraction workflow as WhatsApp items.
- Given an unsupported file, when upload is attempted, then the user receives a clear error.

**Dependencies:**

- Web app upload UI.
- Document storage.
- Extraction pipeline.

**Technical Tasks:**

- Define upload constraints.
- Route uploads into source item lifecycle.

---

## Epic 5: AI Extraction

### Feature: Document Classification And Field Extraction

#### User Story: Extract structured data from business documents

**Description:** As Juan, I want the system to extract data from invoices, bank receipts, transfers, expenses, commissions, and partner withdrawals.

**Business Value:** Reduces manual entry and creates the financial dataset used by dashboards.

**Acceptance Criteria:**

- Given a supported source item, when extraction runs, then document type and key fields are proposed.
- Given each extracted field, when stored, then confidence and source evidence are preserved.
- Given low confidence, missing fields, or conflicting values, when extraction completes, then a review item is created.
- Given unsupported documents, when extraction cannot classify them, then they are marked unknown and routed to review.

**Dependencies:**

- Source item storage.
- AI/OCR provider decision.
- Review queue.
- Accounting rule documentation.

**Technical Tasks:**

- Define extraction result schema.
- Define confidence thresholds.
- Define prompt and model version tracking.

#### User Story: Human review for uncertain extraction

**Description:** As a reviewer, I want to correct or confirm uncertain extractions so that financial movements are based on reliable data.

**Business Value:** Prevents incorrect dashboards caused by AI uncertainty.

**Acceptance Criteria:**

- Given a low-confidence extraction, when it enters review, then the reviewer sees source evidence and proposed fields.
- Given a correction, when the reviewer saves it, then the correction is audited.
- Given a confirmed extraction, when review is completed, then downstream classification can proceed.
- Given an unresolved accounting doubt, when the reviewer cannot decide, then the item remains blocked for Juan.

**Dependencies:**

- Review queue.
- Evidence storage.
- Audit events.

**Technical Tasks:**

- Define review states.
- Define correction and confirmation workflow.

---

## Epic 6: Financial Movements

### Feature: Normalized Movement Ledger

#### User Story: Convert extracted documents into financial movements

**Description:** As Juan, I want extracted documents normalized into financial movements so that dashboards can use one consistent data model.

**Business Value:** Enables sales, purchases, cash, profitability, VAT, commissions, and withdrawals reporting.

**Acceptance Criteria:**

- Given a confirmed extracted document, when classification is clear, then the system creates the appropriate financial movement.
- Given a movement, when it is viewed, then its source item and classification reason are traceable.
- Given unclear classification, when rules are insufficient, then the item goes to review instead of being guessed.
- Given a correction, when it changes movement data, then an audit event is created.

**Dependencies:**

- AI extraction.
- Domain model.
- Accounting rules.
- Review queue.

**Technical Tasks:**

- Define movement categories.
- Define lifecycle for proposed, confirmed, edited, voided, and reconciled movements.

#### User Story: Manual correction of movements

**Description:** As a reviewer, I want to correct financial movements so that dashboards reflect verified business data.

**Business Value:** Allows human oversight and improves the dataset over time.

**Acceptance Criteria:**

- Given an existing movement, when an authorized reviewer edits it, then previous values remain auditable.
- Given a movement generated from AI, when corrected, then downstream dashboards update accordingly.
- Given an unauthorized user, when they attempt correction, then the action is blocked.

**Dependencies:**

- Authentication and roles.
- Audit events.
- Dashboard recalculation.

**Technical Tasks:**

- Define correction permissions.
- Define audit event model.

---

## Epic 7: Sales

### Feature: Issued Invoice And Collection Tracking

#### User Story: Track issued invoices

**Description:** As a pyme owner, I want to see issued invoices and their optional salesperson so that I understand invoiced sales for the period and potential commission impact.

**Business Value:** Gives visibility into revenue generated, independent of collections.

**Acceptance Criteria:**

- Given an issued invoice source item, when it is extracted and confirmed, then it appears as a sale movement.
- Given invoice totals, when shown, then net, VAT, other taxes, total, date, and counterparty are shown when available.
- Given a salesperson is identified or assigned, when the sale is shown, then salesperson and commission eligibility are visible.
- Given incomplete invoice data, when required fields are missing, then the item goes to review.
- Given the sales dashboard, when the owner filters by period, then issued invoices for that period are included.

**Dependencies:**

- AI extraction.
- Financial movements.
- IVA rules.
- Salesperson and commission rule decisions when commission tracking applies.

**Technical Tasks:**

- Define issued invoice required fields.
- Define sales movement mapping.
- Define salesperson assignment and commission eligibility at product level.

#### User Story: Track collected sales

**Description:** As a pyme owner, I want to know which sales were collected so that I can distinguish invoiced revenue from cash received.

**Business Value:** Improves cash visibility and helps follow up on pending collections.

**Acceptance Criteria:**

- Given an issued invoice and matching incoming transfer, when reconciliation is accepted, then the invoice is marked collected or partially collected.
- Given no matching payment, when the period is reviewed, then the invoice remains pending collection.
- Given partial collection, when supported by documented rules, then the pending balance is visible.

**Dependencies:**

- Bank reconciliation.
- Incoming transfer extraction.
- Product decision on partial payments.

**Technical Tasks:**

- Define collection statuses.
- Define sales collection reporting.

---

## Epic 8: Purchases

### Feature: Received Invoice And Expense Tracking

#### User Story: Track received invoices

**Description:** As a pyme owner, I want to capture supplier invoices so that purchases, expenses, and VAT credit estimates can be reviewed.

**Business Value:** Improves visibility into costs and supports estimated profitability and IVA dashboards.

**Acceptance Criteria:**

- Given a received invoice, when extraction is confirmed, then it creates a purchase or expense movement.
- Given invoice VAT data, when available and documented, then it can contribute to VAT credit estimates.
- Given unclear invoice type or tax treatment, when classification is ambiguous, then it goes to review.

**Dependencies:**

- AI extraction.
- Accounting rules.
- IVA rules.
- Financial movements.

**Technical Tasks:**

- Define received invoice required fields.
- Define purchase and expense mapping.

#### User Story: Track informal expenses

**Description:** As a pyme owner, I want to capture informal expenses from messages or receipts so that day-to-day spending is not lost.

**Business Value:** Improves cash and profitability visibility even when expenses are not formal invoices.

**Acceptance Criteria:**

- Given a text message or receipt describing an expense, when extraction is clear, then an expense movement is proposed.
- Given missing amount, date, or category, when required data is unclear, then the item goes to review.
- Given an informal expense, when displayed, then it is not treated as VAT credit unless documented.

**Dependencies:**

- WhatsApp ingestion.
- AI extraction.
- Accounting rules.

**Technical Tasks:**

- Define expense categories.
- Define informal expense handling.

---

## Epic 9: Bank Reconciliation

### Feature: Match Documents With Transfers

#### User Story: Reconcile issued invoices with incoming transfers

**Description:** As Juan, I want the system to propose matches between issued invoices and received transfers so that collections are tracked automatically.

**Business Value:** Reduces manual follow-up and improves sales cash visibility.

**Acceptance Criteria:**

- Given an issued invoice and an incoming transfer with compatible amount, counterparty, date, or reference, when reconciliation runs, then a candidate match is proposed.
- Given a high-confidence match, when rules allow, then it can be accepted or routed for confirmation according to product policy.
- Given multiple possible matches, when ambiguity exists, then the system creates a review item.
- Given an accepted match, when viewed, then explanation and source evidence are visible.

**Dependencies:**

- Sales movements.
- Incoming transfer extraction.
- Reconciliation rule policy.

**Technical Tasks:**

- Define match signals.
- Define confidence and review thresholds.

#### User Story: Reconcile received invoices with outgoing payments

**Description:** As Juan, I want received invoices matched to outgoing bank movements so that paid and unpaid obligations are clear.

**Business Value:** Helps understand supplier payment status and cash outflows.

**Acceptance Criteria:**

- Given a received invoice and outgoing payment, when compatible data exists, then a candidate match is proposed.
- Given no payment, when the invoice remains open, then it is visible as pending payment if supported by the MVP flow.
- Given uncertain matches, when multiple possibilities exist, then review is required.

**Dependencies:**

- Purchases.
- Outgoing transfer extraction.
- Financial movements.

**Technical Tasks:**

- Define payment status model.
- Define reconciliation review actions.

---

## Epic 10: Partner Withdrawals

### Feature: Partner Withdrawal Tracking

#### User Story: Record partner withdrawals

**Description:** As a managing partner, I want withdrawals tracked by partner so that accumulated balances are visible and separated from expenses.

**Business Value:** Prevents confusion between business spending and partner cash withdrawals.

**Acceptance Criteria:**

- Given a withdrawal source item, when extraction is confirmed, then a partner withdrawal movement is created.
- Given a withdrawal, when displayed, then partner, amount, date, source evidence, and description are visible.
- Given missing partner identity, when the withdrawal cannot be assigned, then it goes to review.
- Given a withdrawal, when dashboards calculate expenses, then it is not treated as an expense unless Juan documents otherwise.

**Dependencies:**

- Partner identity source of truth.
- AI extraction.
- Accounting rules.
- Financial movements.

**Technical Tasks:**

- Define partner catalog.
- Define withdrawal movement mapping.

#### User Story: View accumulated withdrawals by partner

**Description:** As Juan, I want to see accumulated withdrawals by partner and period so that partner balances are transparent.

**Business Value:** Supports internal accountability and owner decision-making.

**Acceptance Criteria:**

- Given confirmed withdrawals, when filtered by period, then totals by partner are shown.
- Given source evidence, when a withdrawal is opened, then the original document or message is accessible.
- Given corrections, when withdrawal data changes, then dashboard totals update and audit history remains.

**Dependencies:**

- Partner withdrawal movements.
- Dashboards.
- Audit events.

**Technical Tasks:**

- Define withdrawal dashboard metrics.
- Define partner filters.

---

## Epic 11: Commissions

### Feature: Commission Tracking

#### User Story: Record commissions accrued

**Description:** As a pyme owner, I want commissions accrued for salespeople from sales or messages tracked separately so that pending commission obligations are visible.

**Business Value:** Avoids missed or duplicated commission payments.

**Acceptance Criteria:**

- Given a sale has a salesperson and documented commission eligibility, when commission rules apply, then a commission accrued movement is created.
- Given a commission source item, when extraction and classification are clear, then salesperson, related sale, base, rate, accrued amount, paid amount, pending amount, and status are captured when available.
- Given unclear salesperson, commission base, rate, timing, payment trigger, or eligible sale, when rules are missing, then the item goes to review and Juan is asked if needed.
- Given a commission, when shown, then source evidence, salesperson, related sale, and calculation basis are visible if available.

**Dependencies:**

- Commission rules documented by Juan.
- Sales movements if commissions depend on sales.
- Salesperson identity and assignment rules.
- Product decision on whether commissions are based on invoiced sales, collected sales, net amount, total amount, margin, or another base.
- AI extraction.

**Technical Tasks:**

- Define commission rule model.
- Define accrued commission movement mapping.
- Define salesperson attribution and commission eligibility policy.

#### User Story: Track commissions paid and pending

**Description:** As a pyme owner, I want to compare accrued commissions against payments by salesperson so that pending commissions are clear.

**Business Value:** Supports cash planning and avoids disputes.

**Acceptance Criteria:**

- Given accrued and paid commission movements, when matched, then pending amount updates.
- Given unmatched commission payments, when ambiguity exists, then they appear in review.
- Given the commissions dashboard, when filtered by period and salesperson, then accrued, paid, and pending totals are shown.

**Dependencies:**

- Commission accrued movements.
- Salesperson records.
- Outgoing transfer extraction.
- Bank reconciliation.

**Technical Tasks:**

- Define commission payment statuses.
- Define commission reconciliation behavior.

---

## Epic 12: Taxes

### Feature: Tax And Fee Classification

#### User Story: Identify taxes and bank fees

**Description:** As Juan, I want tax, fee, perception, withholding, and bank charge movements identified when evidence is clear so that they do not distort sales or expenses.

**Business Value:** Improves accuracy of cash and profitability dashboards.

**Acceptance Criteria:**

- Given a bank receipt or invoice with visible taxes or fees, when extraction is clear, then tax or fee components are captured.
- Given unclear tax treatment, when rules are not documented, then the item goes to review.
- Given a fee, when dashboard metrics are calculated, then it is categorized consistently with documented rules.

**Dependencies:**

- Accounting rules.
- AI extraction.
- Financial movements.

**Technical Tasks:**

- Define tax and fee categories.
- Define review triggers for unclear tax treatment.

#### User Story: Keep tax estimates separate from official obligations

**Description:** As a pyme owner, I want tax-related dashboard values clearly labeled as estimates so that I do not confuse them with official tax filings.

**Business Value:** Reduces legal and accounting risk.

**Acceptance Criteria:**

- Given tax dashboard values, when shown, then labels make clear they are operational estimates.
- Given undocumented tax treatment, when a record is processed, then it does not silently affect estimates.
- Given a tax value, when reviewed, then source evidence is accessible.

**Dependencies:**

- Accounting documentation.
- Dashboard copy.
- Review queue.

**Technical Tasks:**

- Define estimate labeling.
- Define tax dashboard inclusion rules.

---

## Epic 13: IVA

### Feature: IVA Estimate Dashboard Inputs

#### User Story: Estimate IVA debit from issued invoices

**Description:** As a pyme owner, I want an estimated IVA debit from issued invoices so that I can anticipate tax exposure.

**Business Value:** Helps the owner plan cash needs before accounting close.

**Acceptance Criteria:**

- Given an issued invoice with documented IVA fields, when it is confirmed, then IVA debit estimate can include it.
- Given missing, inconsistent, or undocumented IVA data, when processed, then the invoice goes to review or is excluded according to documented rules.
- Given the IVA view, when values are shown, then they are labeled as estimates.

**Dependencies:**

- Issued invoice extraction.
- Accounting rules.
- IVA treatment decisions from Juan.

**Technical Tasks:**

- Define IVA debit inclusion criteria.
- Define IVA estimate labels.

#### User Story: Estimate IVA credit from received invoices

**Description:** As a pyme owner, I want an estimated IVA credit from received invoices so that I can understand possible IVA offset.

**Business Value:** Improves visibility of estimated tax position.

**Acceptance Criteria:**

- Given a received invoice with documented IVA fields, when it is confirmed, then IVA credit estimate can include it.
- Given non-invoice expenses, when VAT credit is not documented, then they do not affect IVA credit.
- Given unclear invoice type or VAT treatment, when processed, then review is required.

**Dependencies:**

- Received invoice extraction.
- Accounting rules.
- IVA treatment decisions from Juan.

**Technical Tasks:**

- Define IVA credit inclusion criteria.
- Define exclusions and review triggers.

---

## Epic 14: Dashboards

### Feature: Owner Financial Dashboard

#### User Story: View sales, cash, and profitability overview

**Description:** As a pyme owner, I want a dashboard with sales, collections, cash in/out, expenses, and estimated margin so that I can understand business health quickly.

**Business Value:** Provides weekly decision support without spreadsheets.

**Acceptance Criteria:**

- Given confirmed movements, when the dashboard loads, then sales, collected sales, cash in, cash out, expenses, and estimated margin are shown.
- Given a period filter, when changed, then all metrics update consistently.
- Given salesperson data exists, when the owner filters sales, then sales by salesperson and commission eligibility can be reviewed.
- Given any metric, when opened or drilled into, then underlying movements and source evidence are reachable.
- Given incomplete or review-pending data, when shown, then the dashboard indicates that numbers may be incomplete.

**Dependencies:**

- Financial movements.
- Sales.
- Salesperson attribution.
- Purchases.
- Bank reconciliation.
- Review statuses.

**Technical Tasks:**

- Define dashboard metrics.
- Define filters and drill-down behavior.
- Define incomplete-data indicators.

#### User Story: View focused dashboards

**Description:** As a pyme owner, I want focused dashboards for IVA, commissions, and partner withdrawals so that specialized financial areas are visible.

**Business Value:** Supports cash planning, partner transparency, and commission management.

**Acceptance Criteria:**

- Given confirmed IVA inputs, when the IVA dashboard opens, then estimated debit, credit, and net position are shown.
- Given commission movements, when the commission dashboard opens, then accrued, paid, and pending totals are shown by period and salesperson when available.
- Given partner withdrawals, when the withdrawals dashboard opens, then totals by partner and period are shown.
- Given estimates, when shown, then uncertainty and review-pending data are clearly labeled.

**Dependencies:**

- IVA.
- Commissions.
- Partner withdrawals.
- Accounting rules.

**Technical Tasks:**

- Define focused dashboard layouts.
- Define export or drill-down needs for later scope.

---

## Epic 15: Deployments

### Feature: Safe Release Workflow

#### User Story: Deploy affected services after merge

**Description:** As Juan, I want every merged change deployed to the affected runtime so that completed work reaches the environment consistently.

**Business Value:** Keeps product progress visible and reduces uncertainty about what is live.

**Acceptance Criteria:**

- Given a backend change is merged, when release starts, then backend is deployed.
- Given a frontend change is merged, when release starts, then frontend is deployed.
- Given a worker change is merged, when release starts, then worker is deployed.
- Given shared package changes, when release starts, then affected consumers are deployed.
- Given a deploy completes, when the task is updated, then URLs and validation notes are recorded.

**Dependencies:**

- Deployment targets.
- Git workflow.
- Trello workflow.

**Technical Tasks:**

- Define deploy environments.
- Define deploy commands or pipelines.
- Define post-deploy verification.

#### User Story: Track release status in Trello

**Description:** As Juan, I want Trello cards updated after merge and deploy so that task status reflects reality.

**Business Value:** Prevents confusion about completed, deployed, blocked, or waiting work.

**Acceptance Criteria:**

- Given a PR merge, when deployment is required, then the Trello card remains open until deploy verification is complete.
- Given deploy success, when updating Trello, then the summary, validation, URLs, and final state are included.
- Given deploy failure, when updating Trello, then the error and next action are documented.

**Dependencies:**

- Trello workflow.
- Deploy workflow.
- Access to deployment URLs.

**Technical Tasks:**

- Define Trello update format.
- Define release status policy.

---

## Epic 16: Monitoring

### Feature: Operational Visibility

#### User Story: Monitor ingestion and processing health

**Description:** As Juan, I want visibility into ingestion, extraction, worker processing, and failures so that documents do not get stuck silently.

**Business Value:** Increases trust in automation and reduces support time.

**Acceptance Criteria:**

- Given source items are ingested, when processing fails or stalls, then the failure is observable.
- Given worker jobs run, when errors occur, then logs include enough context to diagnose source item and stage.
- Given review volume increases, when items accumulate, then Juan can see pending work.

**Dependencies:**

- Ingestion lifecycle.
- Worker processing.
- Review queue.
- Observability tooling decision.

**Technical Tasks:**

- Define health checks.
- Define error logging and alert categories.
- Define review queue metrics.

#### User Story: Audit business-critical changes

**Description:** As Juan, I want corrections and business-critical actions audited so that financial data changes can be reviewed later.

**Business Value:** Supports trust, accountability, and future accounting review.

**Acceptance Criteria:**

- Given a user correction, when it changes extracted data or a financial movement, then an audit event is created.
- Given a reconciliation change, when accepted, rejected, or reversed, then the action is audited.
- Given an accounting rule change, when documented and implemented, then the rule version or decision is traceable.

**Dependencies:**

- Authentication and roles.
- Financial movements.
- Reconciliation.
- Accounting documentation.

**Technical Tasks:**

- Define audit event categories.
- Define retention and visibility policy.

---

## MVP Sequencing Proposal

1. Foundation and Authentication.
2. Document Storage and Manual Upload.
3. WhatsApp Ingestion.
4. AI Extraction and Review Queue.
5. Financial Movements.
6. Sales and Purchases.
7. Bank Reconciliation.
8. Partner Withdrawals and Commissions.
9. Taxes and IVA estimates.
10. Dashboards.
11. Deployments and Monitoring.

## Decisions Needed From Juan Before Detailed Tasks

- WhatsApp provider.
- Authentication approach and MVP roles.
- Deployment targets for web, API, and worker.
- Storage provider for source evidence.
- OCR and AI extraction provider.
- MVP invoice types.
- IVA treatments supported in the first version.
- Partial payment behavior.
- Partner identity source of truth.
- Salesperson identity source of truth.
- Whether salespeople are internal, external, or both.
- Whether each sale has one salesperson or can have multiple salespeople.
- Commission rules for the first supported company.
- Whether commissions are calculated from invoiced sales, collected sales, net amount, total amount including IVA, margin, or another base.
- Whether commissions are paid by period, invoice, collection, or manual decision.
- Whether commission rules vary by salesperson, customer, product, category, or company rule.
- Trello board columns and final state names.
