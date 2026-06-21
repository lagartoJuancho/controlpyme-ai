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

Status: Pending Juan
Date:
Owner: Juan
Related Domain Concepts: Invoice, Document, Sale, Purchase, Tax, VATPeriod

Context:
The MVP must know which invoice and adjustment document types can be extracted, classified, displayed, and included in operational dashboards.

Decision:
Pending Juan.

Consequences:
Until accepted, the system must not assume support for any specific invoice type, credit note, or debit note behavior.

Open Questions:
- Is Factura A supported in MVP?
- Is Factura B supported in MVP?
- Is Factura C supported in MVP?
- Is Factura M supported in MVP?
- Is Factura E supported in MVP?
- Are Notas de Credito supported in MVP?
- Are Notas de Debito supported in MVP?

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

Status: Pending Juan
Date:
Owner: Juan
Related Domain Concepts: VATPeriod, Tax, Invoice, Sale, Purchase

Context:
VAT dashboards must be operational estimates and must include only documented VAT concepts.

Decision:
Pending Juan.

Consequences:
Until accepted, VAT-related values must be treated as incomplete estimates and unclear cases must go to review.

Open Questions:
- Is IVA debito included in MVP?
- Is IVA credito included in MVP?
- Are percepciones included in MVP?
- Are retenciones included in MVP?
- Are exenciones included in MVP?

---

### DEC-009 - Multi Currency Support

Status: Pending Juan
Date:
Owner: Juan
Related Domain Concepts: FinancialMovement, Invoice, BankAccount, Dashboard

Context:
Currency behavior affects extraction, reconciliation, dashboard totals, VAT estimates, and profitability.

Decision:
Pending Juan.

Consequences:
Until accepted, MVP should not assume conversion rules, exchange rate sources, or multi-currency dashboard behavior.

Open Questions:
- Is MVP ARS-only?
- Is USD supported in MVP?
- Is exchange rate entry manual?
- Is exchange rate lookup automatic?

---

### DEC-010 - Bank Reconciliation Rules

Status: Pending Juan
Date:
Owner: Juan
Related Domain Concepts: Reconciliation, FinancialMovement, Sale, Purchase, BankAccount

Context:
Reconciliation decides how invoices, payments, transfers, commissions, and withdrawals are matched.

Decision:
Pending Juan.

Consequences:
Until accepted, reconciliation proposals must remain conservative and explainable.

Open Questions:
- Is automatic matching allowed?
- Is assisted matching allowed?
- Is manual matching required?

---

### DEC-011 - Expense Classification Model

Status: Pending Juan
Date:
Owner: Juan
Related Domain Concepts: Category, FinancialMovement, Purchase, Tax, Dashboard

Context:
Expense categories affect profitability dashboards, review workflows, and user-facing reporting.

Decision:
Pending Juan.

Consequences:
Until accepted, expense classification must not enforce a category model beyond documented defaults.

Open Questions:
- Are mandatory categories required?
- Are free-form categories allowed?
- Is a mixed category model required?

---

### DEC-012 - Document Review Policy

Status: Pending Juan
Date:
Owner: Juan
Related Domain Concepts: Document, DocumentAttachment, FinancialMovement, Review, Audit

Context:
The system must decide when AI extraction can proceed automatically and when human review is required.

Decision:
Pending Juan.

Consequences:
Until accepted, low-confidence, ambiguous, or business-critical extraction results must be routed to review instead of being silently accepted.

Open Questions:
- What confidence level requires review?
- Which fields are mandatory per document type?
- Which situations block processing?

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
