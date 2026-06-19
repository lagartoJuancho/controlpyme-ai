# Argentina Accounting Rules

## Purpose

This document records accounting and tax assumptions used by ControlPyme AI for Argentine pymes.

It is not legal, tax, or accounting advice. Any rule that affects taxes, VAT, accounting treatment, commissions, partner withdrawals, or legal obligations must be validated by Juan or a qualified accountant before implementation.

## Mandatory Rule

Never invent accounting criteria. If a document, transaction, tax treatment, or classification is unclear, stop and ask Juan. If the work is tracked in Trello, move the card to `Waiting for Juan`.

## MVP Accounting Scope

The MVP may prepare operational estimates and dashboards for:

- Sales invoiced.
- Sales collected.
- Purchases and expenses.
- Cash in and cash out.
- Estimated VAT debit from issued invoices.
- Estimated VAT credit from received invoices.
- Commissions accrued and paid.
- Partner withdrawals accumulated by partner.

The MVP must not submit tax filings or present estimates as official tax declarations.

## Source Evidence Requirements

Every accounting-relevant value must reference source evidence:

- Invoice PDF, image, or text.
- Bank receipt or transfer proof.
- WhatsApp message.
- Manual review correction.
- Documented rule version.

## Invoice Data To Capture

For issued and received invoices, capture when available:

- Invoice type and point of sale.
- Invoice number.
- Issue date.
- Counterparty name.
- Counterparty tax ID.
- Net amount.
- VAT amount.
- Exempt or non-taxed amount.
- Other taxes or perceptions.
- Total amount.
- Currency.
- CAE or equivalent authorization data when available.

## Transfer And Bank Receipt Data To Capture

- Movement date.
- Amount.
- Currency.
- Origin account or holder.
- Destination account or holder.
- Bank or payment platform.
- Reference number.
- Description.
- Fees or commissions if visible.

## VAT Handling Policy

- Treat VAT calculations as estimates until validated by documented accounting rules.
- Do not infer a VAT rate when the source does not show enough evidence.
- If VAT is missing, inconsistent, or ambiguous, create a review item.
- Credit notes and debit notes require explicit documented behavior before automation.
- Perceptions, withholdings, exempt concepts, and non-taxed amounts require documented rules before dashboard inclusion.

## Partner Withdrawals

Partner withdrawals must be tracked separately from expenses.

Required fields:

- Partner.
- Amount.
- Date.
- Source evidence.
- Company.
- Optional reason or description.

Do not classify a partner withdrawal as salary, dividend, loan, capital repayment, or expense unless Juan has documented that rule.

## Commissions

Commission handling must distinguish:

- Commission accrued.
- Commission paid.
- Commission pending.
- Commission reversal or adjustment.

The commission base, rate, timing, and eligible sales must be documented per feature or company rule before automation.

## Unresolved Questions

Ask Juan before implementing rules for:

- Invoice types included in the first release.
- Treatment of credit notes and debit notes.
- VAT rates and special tax treatments.
- Perceptions and withholdings.
- Monotributo vs responsable inscripto behavior.
- Multi-currency movements.
- Exchange rate source.
- Partner contributions and loans.
- Expense categories required by the business.
