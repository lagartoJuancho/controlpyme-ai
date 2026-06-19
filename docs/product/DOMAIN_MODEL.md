# ControlPyme AI - Domain Model

## Core Concepts

### Company

The pyme using the system. All documents, movements, users, dashboards, and rules are scoped to a company.

### User

A person with access to the company workspace. Expected roles include owner, admin, accountant, partner, and reviewer.

### Source Item

The original evidence received by the system: WhatsApp message, image, PDF, screenshot, or manual upload. Source items must be immutable after ingestion except for processing metadata.

Key attributes:

- Source channel.
- Sender.
- Received timestamp.
- File or message content reference.
- Processing status.
- Extraction confidence.

### Extracted Document

Structured interpretation of a source item. A single source item can produce zero, one, or multiple extracted documents.

Document types:

- Issued invoice.
- Received invoice.
- Bank receipt.
- Incoming transfer.
- Outgoing transfer.
- Expense.
- Commission.
- Partner withdrawal.
- Tax or fee.
- Unknown.

### Financial Movement

Normalized business event used by dashboards and reconciliation. Movements represent money or obligations, not necessarily cash.

Movement categories:

- Sale.
- Purchase.
- Cash in.
- Cash out.
- Expense.
- Commission accrued.
- Commission paid.
- Partner withdrawal.
- Tax debit.
- Tax credit.
- Adjustment.

### Counterparty

Customer, supplier, bank account holder, partner, employee, platform, tax authority, or unknown entity related to a document or movement.

### Reconciliation Match

A relationship between movements or documents that explains how obligations and cash movements connect.

Examples:

- Issued invoice matched to one or more incoming transfers.
- Received invoice matched to outgoing payment.
- Commission accrued matched to commission payment.
- Duplicate source items grouped into one canonical record.

### Partner Withdrawal

A movement where a partner removes money from the company. It must be tracked by partner, date, source evidence, amount, and optional reason.

### Review Queue Item

A work item generated when the system cannot safely extract, classify, or reconcile a source item.

Review reasons:

- Low extraction confidence.
- Missing required fields.
- Ambiguous document type.
- Conflicting amounts or dates.
- Accounting treatment not documented.
- Possible duplicate.

## Important Invariants

- Every extracted document must reference at least one source item.
- Every dashboard number must be traceable to financial movements.
- Every financial movement generated automatically must reference its extraction and classification rule.
- Corrections must not erase history; they create an audit event.
- Unknown accounting treatment must not be guessed. Ask Juan and document the decision.

## Open Domain Questions

These questions must be answered with Juan before implementing dependent behavior:

- Which invoice types are in MVP: A, B, C, M, E, credit notes, debit notes?
- Which VAT treatments are supported in the first version?
- How should partially paid invoices be shown in dashboards?
- How should partner capital contributions be modeled relative to withdrawals?
- Which commission schemes are supported first?
- What is the source of truth for bank account names and partner identities?
