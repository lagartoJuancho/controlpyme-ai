# ControlPyme AI - Product Decisions

## Purpose

This document records all functional, financial, fiscal, and operational decisions that affect ControlPyme AI behavior.

It is the source of truth for product domain decisions and has priority over implicit interpretations, assumptions, prompts, backlog notes, or undocumented implementation behavior.

No decision in this document should be treated as accepted until its status is `Accepted`.

## Status Legend

- Proposed
- Pending Juan
- Accepted
- Rejected
- Superseded

## Decision Template

### DEC-XXX - Title

Status:
Date:
Owner:
Related Domain Concepts:

Context:
Decision:
Consequences:
Open Questions:

---

### DEC-001 - Invoice Types Supported In MVP

Status: Accepted
Date:
Owner: Juan
Related Domain Concepts: Invoice, Document, Sale, Purchase, Tax, VATPeriod

Context:
The MVP must know which invoice and adjustment document types can be extracted, classified, displayed, and included in operational dashboards.

Decision:
- MVP supports Factura A.
- MVP supports Factura B.
- MVP supports Factura C.
- MVP does not support Factura M in automatic processing.
- MVP does not support Factura E in automatic processing.
- Credit notes and debit notes are not automatically processed in MVP.
- If unsupported invoice types, credit notes, or debit notes are detected, they must be routed to review.

Consequences:
Automatic invoice processing is limited to supported MVP invoice types. Unsupported invoice types and adjustment documents must not be silently classified or processed.

Open Questions:
- None.

---

### DEC-002 - Sales Recognition Model

Status: Accepted
Date:
Owner: Juan
Related Domain Concepts: Sale, Invoice, Collection, FinancialMovement, Dashboard

Context:
The system must distinguish between selling, invoicing, and collecting cash. Dashboards depend on when a sale is considered born and how collections coexist with sales.

Decision:
- The sale starts when the invoice is issued.
- The collection starts when money is received.
- Sale and collection are independent concepts and must coexist.

Consequences:
Dashboards must distinguish invoiced sales from collected sales. Reconciliation connects sales and collections but must not collapse them into the same concept.

Open Questions:
- None.

---

### DEC-003 - Collections Model

Status: Accepted
Date:
Owner: Juan
Related Domain Concepts: Collection, Sale, FinancialMovement, BankAccount, Reconciliation

Context:
Collections determine how incoming money is matched to sales and how pending balances are shown.

Decision:
- Partial collections are allowed.
- Overpayments are allowed.
- Grouped payments are allowed.
- Reconciliation must support many-to-many relationships between sales and collections.

Consequences:
The domain must support one sale collected by multiple payments, one collection applied to multiple sales, and overpaid or partially paid states.

Open Questions:
- None.

---

### DEC-004 - Purchase Recognition Model

Status: Accepted
Date:
Owner: Juan
Related Domain Concepts: Purchase, Invoice, Payment, Supplier, FinancialMovement

Context:
The system must distinguish between receiving a supplier invoice and paying it. Cost, expense, cash, and VAT dashboards depend on this distinction.

Decision:
- The purchase starts when the supplier invoice is received.
- The payment starts when money is sent.
- Purchase and payment are independent concepts and must coexist.

Consequences:
Dashboards must distinguish received purchases from paid purchases. Reconciliation connects purchases and payments but must not collapse them into the same concept.

Open Questions:
- None.

---

### DEC-005 - Partner Withdrawal Treatment

Status: Accepted
Date:
Owner: Juan
Related Domain Concepts: Partner, PartnerWithdrawal, PartnerContribution, FinancialMovement, Category, Dashboard

Context:
Partner withdrawals must be separated from operating expenses unless Juan defines a different treatment.

Decision:
- Partner withdrawals are not expenses.
- Partner contributions are supported.
- MVP supports `PartnerWithdrawal`.
- MVP supports `PartnerContribution`.

Consequences:
Partner movements must be modeled separately from operating expenses. Dashboards must distinguish partner withdrawals and partner contributions from business expenses and revenue.

Open Questions:
- None.

---

### DEC-006 - Commission Calculation Model

Status: Accepted
Date:
Owner: Juan
Related Domain Concepts: Commission, Salesperson, Sale, Collection, FinancialMovement

Context:
Commission behavior affects sales dashboards, salesperson reporting, cash planning, and payment obligations.

Decision:
- Commissions are percentage-based.
- Commission calculation base is net amount.
- Commission trigger is collected sale.
- Each sale has one salesperson.
- Internal and external salespeople exist.
- Internal salesperson default commission is 30%.
- External salesperson commission is configurable per salesperson.

Consequences:
Commission calculation depends on collection status, not only invoice issuance. Sales must preserve salesperson assignment and commission configuration at the time the commission is generated.

Open Questions:
- None.

---

### DEC-007 - Salesperson Model

Status: Superseded
Date:
Owner: Juan
Related Domain Concepts: Salesperson, Sale, Commission, User

Context:
The system must model sellers or commercial representatives separately from suppliers and vendors. Salesperson assignment affects commission eligibility and reporting.

Decision:
Superseded by `DEC-006 - Commission Calculation Model` and `DEC-014 - Salesperson Assignment`.

Consequences:
Use `DEC-006` for internal and external salesperson commission behavior. Use `DEC-014` for salesperson assignment cardinality.

Open Questions:
- None.

---

### DEC-008 - VAT Scope For MVP

Status: Accepted
Date:
Owner: Juan
Related Domain Concepts: VATPeriod, Tax, Invoice, Sale, Purchase

Context:
VAT dashboards must be operational estimates and must include only documented VAT concepts.

Decision:
- MVP includes estimated IVA debito from issued invoices.
- MVP includes estimated IVA credito from received invoices.
- Percepciones, retenciones, exenciones, and special VAT treatments may be detected when visible but must not be automatically included in IVA calculations unless later documented.
- All IVA dashboard values must be labeled as operational estimates, not official tax filings.

Consequences:
IVA dashboards must stay clearly labeled as operational estimates. Special VAT treatments can be captured as visible data but cannot affect calculations without a later accepted decision.

Open Questions:
- None.

---

### DEC-009 - Multi Currency Support

Status: Accepted
Date:
Owner: Juan
Related Domain Concepts: FinancialMovement, Invoice, BankAccount, Dashboard

Context:
Currency behavior affects extraction, reconciliation, dashboard totals, VAT estimates, and profitability.

Decision:
- MVP supports ARS and USD.
- Every financial movement preserves its original amount and original currency.
- Currency conversion is not automatic by default.
- A movement may optionally store a reference value in another currency.
- Reference currency value is especially required for partner withdrawals and partner contributions when the real movement is in ARS but Juan wants to track its equivalent USD value.
- FX rate can be provided manually.
- FX rate may later come from a configurable API source.
- FX source and FX date must be traceable when an FX value is used.

Consequences:
- Dashboards must not silently convert all values unless a reference currency and FX source are explicitly available.
- Partner withdrawal and contribution dashboards may show both ARS original value and USD reference value.

Open Questions:
- None.

---

### DEC-010 - Bank Reconciliation Rules

Status: Accepted
Date:
Owner: Juan
Related Domain Concepts: Reconciliation, FinancialMovement, Sale, Purchase, BankAccount

Context:
Reconciliation decides how invoices, payments, transfers, commissions, and withdrawals are matched.

Decision:
- Automatic matching is allowed for high-confidence exact matches.
- Assisted matching is allowed for probable but not certain matches.
- Manual matching is required for ambiguous cases.
- Reconciliation must be explainable.
- Reconciliation decisions must be reversible and auditable.

Consequences:
- The system can propose or apply matches, but must preserve match reason and confidence.
- Ambiguous matches must go to review.

Open Questions:
- None.

---

### DEC-011 - Expense Classification Model

Status: Accepted
Date:
Owner: Juan
Related Domain Concepts: Category, FinancialMovement, Purchase, Tax, Dashboard

Context:
Expense categories affect profitability dashboards, review workflows, and user-facing reporting.

Decision:
- MVP uses a mixed expense classification model.
- Every expense should be classified as Fixed Expense or Variable Expense.
- Expenses may also have a subcategory.
- Subcategories can be predefined or user-defined.
- Tags remain flexible labels and must not replace category classification.

Initial fixed expense examples:
- Rent.
- Internet.
- Salaries.
- Software.
- Accounting.
- Insurance.

Initial variable expense examples:
- Advertising.
- Commissions.
- Travel.
- Fuel.
- Logistics.
- Operational purchases.
- Bank fees.

Consequences:
- Dashboards must be able to separate fixed expenses from variable expenses.
- Future profitability dashboards may calculate contribution margin and operating result.
- Expense category changes must be auditable when they affect reporting.

Open Questions:
- None.

---

### DEC-012 - Document Review Policy

Status: Accepted
Date:
Owner: Juan
Related Domain Concepts: Document, DocumentAttachment, FinancialMovement, Review, Audit

Context:
The system must decide when AI extraction can proceed automatically and when human review is required.

Decision:
- AI extraction may auto-process only when confidence is high and all mandatory fields for the detected document type are present.
- Confidence >= 95% may be auto-accepted if no blocking condition exists.
- Confidence between 90% and 95% must be marked as review-recommended.
- Confidence < 90% must be routed to review.
- Missing mandatory fields always route to review.
- Unsupported document types always route to review.
- Conflicting extracted values always route to review.
- Business-critical classifications always route to review when ambiguous.

Mandatory fields by document type:

Issued invoice:
- Invoice type.
- Invoice number.
- Issue date.
- Customer.
- Net amount.
- VAT amount when applicable.
- Total amount.
- Currency.

Received invoice:
- Invoice type.
- Invoice number when available.
- Issue date.
- Supplier.
- Net amount.
- VAT amount when applicable.
- Total amount.
- Currency.

Bank transfer / collection / payment:
- Date.
- Amount.
- Currency.
- Direction: incoming or outgoing.
- Bank or account reference when visible.
- Counterparty when visible.

Partner withdrawal / contribution:
- Date.
- Partner.
- Amount.
- Original currency.
- USD reference value when required by `DEC-009`.
- FX rate, FX source, and FX date when USD reference value is used.

Commission:
- Salesperson.
- Related sale or explicit commission source.
- Commission base.
- Commission rate.
- Accrued amount or paid amount.
- Currency.
- Status: accrued, paid, pending, adjustment.

Expense:
- Date.
- Amount.
- Currency.
- Fixed or variable classification.
- Subcategory when available.
- Supplier/counterparty when available.

Blocking conditions:
- Unsupported invoice type.
- Credit note or debit note.
- Missing amount.
- Missing date.
- Missing required counterparty.
- Missing partner for partner movement.
- Missing salesperson for commission.
- Missing currency.
- Unclear movement direction.
- Duplicate-looking document with no clear resolution.
- AI result contradicts visible source evidence.
- Tax, IVA, commission, or partner treatment is ambiguous.

Consequences:
- Review queue is mandatory for MVP.
- Auto-processing must be conservative.
- Every review decision must be auditable.
- Dashboard values must distinguish confirmed, estimated, and pending-review data.

Open Questions:
- None.

---

### DEC-013 - Commission Rule Versioning

Status: Accepted
Date:
Owner: Juan
Related Domain Concepts: Commission, Salesperson, Sale, FinancialMovement, Audit

Context:
Commission rules can change over time, but historical sales and commissions must remain explainable and stable.

Decision:
- Commission rules belong to the salesperson.
- Each sale preserves a snapshot of the commission rule applied when the commission is generated.
- Future changes to a salesperson's commission rule must not modify historical sales.

Consequences:
Commission calculations must be historically stable. Any commission generated for a sale must be traceable to the rule snapshot used at that time.

Open Questions:
- None.

---

### DEC-014 - Salesperson Assignment

Status: Accepted
Date:
Owner: Juan
Related Domain Concepts: Salesperson, Sale, Commission

Context:
Salesperson assignment determines commission eligibility and commission calculation. MVP must define whether a sale can have zero, one, or multiple salespeople.

Decision:
- A sale has zero or one salesperson.
- Multiple salespeople per sale are not supported in MVP.

Consequences:
Sales without a salesperson may exist, but they cannot generate salesperson commission until a salesperson is assigned according to documented rules. MVP does not need allocation rules for multiple salespeople.

Open Questions:
- None.

---

### DEC-015 - Company Structure

Status: Accepted
Date:
Owner: Juan
Related Domain Concepts: Company, User, Document, FinancialMovement, Partner, Salesperson, Customer, Supplier, Category, Tag, Tax, Dashboard

Context:
ControlPyme AI must be company-scoped from the beginning, even if the MVP starts with one company.

Decision:
- All operational data belongs to a Company.
- MVP supports one active company per user.
- The domain must not prevent future multi-company support.
- A user may belong to multiple companies in the future.
- Dashboards, documents, financial movements, partners, salespeople, customers, suppliers, categories, tags, taxes, and settings must be company-scoped.

Consequences:
- Every future data model must include company ownership.
- No dashboard or query may mix companies unless a future accepted decision allows consolidation.
- Authentication and permissions must be designed without blocking future multi-company support.

Open Questions:
- None.

---

### DEC-016 - AI Provider Strategy

Status: Accepted
Date:
Owner: Juan
Related Domain Concepts: Document, DocumentAttachment, Extraction, Review, Audit

Context:
The system must extract structured information from WhatsApp images, PDFs, invoices, bank screenshots, transfer receipts, and text messages.

Decision:
- MVP will use cloud AI extraction.
- OCR/local extraction is not required for MVP.
- Initial OCR/document understanding provider: Mistral OCR or equivalent document OCR provider.
- Initial structured extraction provider: Gemini 2.5 Flash or equivalent multimodal LLM.
- Provider choice must remain replaceable behind an abstraction.
- Every extraction must store provider name, model name, prompt version, extraction confidence, and raw structured output.
- Human review policy follows `DEC-012`.

Consequences:
- The worker must be designed around a provider abstraction.
- Extraction results must be auditable and reproducible enough for review.
- No business rule may depend directly on a specific AI provider response shape.
- Provider costs and failures must be observable.

Open Questions:
- None.

---

### DEC-017 - Evidence Retention Policy

Status: Accepted
Date:
Owner: Juan
Related Domain Concepts: Document, DocumentAttachment, Evidence, Review, Audit

Context:
Source evidence is the base of trust for extraction, review, dashboards, audit, and future accounting validation.

Decision:
- Original evidence must be retained indefinitely by default.
- Evidence must not be automatically deleted.
- Evidence deletion, if later supported, must be explicit and audited.
- MVP supports soft delete only for documents and evidence references.
- Extracted fields, movements, corrections, and review decisions must remain traceable to original evidence unless a future legal retention policy overrides it.

Consequences:
- Storage must be treated as critical infrastructure.
- Evidence objects should be immutable.
- Any deletion or visibility restriction must preserve auditability.
- Future privacy or legal retention changes require a new accepted decision.

Open Questions:
- None.
