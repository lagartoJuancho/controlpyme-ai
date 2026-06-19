---
name: accounting-rules-argentina
description: Applies documented Argentine pyme accounting guardrails for VAT, invoices, expenses, commissions, transfers, and partner withdrawals. Use when a task touches accounting, taxes, or financial classification.
---

# Accounting Rules Argentina

## Instructions

1. Read `docs/accounting/ARGENTINA_RULES.md`.
2. Use only documented accounting behavior.
3. Treat VAT values as estimates unless official handling is documented.
4. Preserve source evidence for every accounting-relevant value.
5. Stop and ask Juan for any unclear tax, legal, accounting, or business treatment.

## Never Infer Without Documentation

- VAT rate or VAT treatment.
- Credit note or debit note behavior.
- Withholdings, perceptions, exemptions, or non-taxed treatment.
- Partner withdrawal legal/accounting nature.
- Commission base, timing, rate, or eligibility.
- Exchange rate source or multi-currency treatment.

## Blocking Process

When blocked by accounting uncertainty:

1. State the exact question.
2. Move the task to `Waiting for Juan` if Trello is involved.
3. Wait for Juan's answer.
4. Document the final rule before coding.
