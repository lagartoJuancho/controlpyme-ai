---
name: ai-document-extraction
description: Guides OCR, LLM extraction, classification, confidence handling, and human review for invoices, bank receipts, transfers, expenses, commissions, and partner withdrawals. Use for document extraction workflows.
---

# AI Document Extraction

## Instructions

1. Preserve the original source item and metadata.
2. Extract text and structured fields with per-field confidence.
3. Classify document type only when evidence is sufficient.
4. Create review items for ambiguity, missing required fields, conflicting values, or low confidence.
5. Keep prompts and extraction rules versioned or documented.
6. Never invent missing amounts, dates, VAT, counterparties, or accounting treatment.

## Required Output Shape

Each extraction should produce:

- Source item reference.
- Document type.
- Extracted fields.
- Confidence per field.
- Overall confidence.
- Evidence snippets or coordinates when available.
- Errors or ambiguity reasons.

## Review Triggers

- Unreadable image or PDF.
- Multiple possible document types.
- Amounts do not add up.
- VAT or taxes are unclear.
- Counterparty cannot be identified.
- Possible duplicate.
- Accounting treatment is not documented.
