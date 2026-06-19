# ControlPyme AI - MVP

## MVP Goal

Deliver a first usable system where Juan can validate the workflow end to end: ingest business documents from WhatsApp, extract structured financial data, classify movements, reconcile obvious matches, and show the first dashboards for a pyme owner.

## MVP Scope

### Intake

- Receive WhatsApp text messages, images, and PDFs through the selected provider.
- Store original files and message metadata.
- Support manual upload from the web app as a fallback.
- Track every source item through processing states.

### Extraction

- Extract data from:
  - Facturas emitidas.
  - Facturas recibidas.
  - Comprobantes bancarios.
  - Transferencias recibidas.
  - Transferencias emitidas.
  - Gastos informales.
  - Comisiones.
  - Retiros de socios.
- Capture confidence per field.
- Route low-confidence or ambiguous records to human review.

### Classification

- Classify records into sales, purchases, bank movements, expenses, commissions, partner withdrawals, taxes, and adjustments.
- Preserve the source evidence and classification reason.
- Allow Juan or an authorized user to correct the classification.

### Reconciliation

- Match issued invoices with received transfers when amount, counterparty, date, and references are compatible.
- Match received invoices with outgoing transfers or bank payments.
- Detect duplicates and unresolved records.
- Keep reconciliation explainable and reversible.

### Dashboards

- Sales: invoiced, collected, pending collection.
- Cash: incoming, outgoing, current period net movement.
- Profitability: income, costs, expenses, estimated margin.
- VAT: estimated debit, credit, and net position based on documented rules.
- Commissions: accrued, paid, pending.
- Partner withdrawals: accumulated by partner and period.

## Out Of Scope For MVP

- Automatic tax filing.
- Multi-company consolidation.
- Payroll and social security processing.
- Inventory management.
- Direct bank integrations unless explicitly added to a documented feature.
- Complex accrual accounting beyond documented MVP rules.

## Acceptance Criteria Policy

Every feature must define acceptance criteria before development starts.

Minimum acceptance criteria must cover:

- User-visible behavior.
- Data required and data produced.
- Error, ambiguity, and low-confidence states.
- Audit trail and source evidence.
- Permissions if applicable.
- Test cases or manual verification steps.

## Definition Of Done

- The active task was read before development.
- Business and accounting assumptions are documented.
- No undocumented business rule was introduced.
- Tests or manual QA evidence are attached to the task.
- Relevant service was deployed after merge.
- Trello card was updated with summary, URLs, and final state.
- No uncommitted changes remain.
