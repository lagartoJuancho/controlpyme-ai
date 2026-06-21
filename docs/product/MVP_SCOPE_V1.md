# ControlPyme AI - MVP Scope V1

## Product Goal

Validate whether a pyme owner can manage daily financial visibility by sending receipts, invoices, transfers, and business messages through WhatsApp, without depending on Excel for daily tracking.

The MVP must answer this question:

"Can a pyme owner manage daily numbers by sending documents through WhatsApp and get useful financial visibility without relying on Excel?"

## Validation Hypothesis

If ControlPyme AI can ingest real documents from WhatsApp, preserve evidence, extract usable financial data, route uncertain cases to review, and show a basic daily financial dashboard, then the owner will use the product weekly as a replacement for manual spreadsheet tracking.

The MVP is successful if the owner trusts the system enough to review business numbers there before updating or opening Excel.

## Target User

Primary user:

- Owner or managing partner of an Argentine pyme.

Secondary MVP users:

- Administrative assistant who uploads or reviews documents.
- Juan as reviewer and product validator.

Explicitly not optimized for V1:

- External accountant.
- Multi-company operator.
- Sales manager.
- Salesperson self-service user.
- Mobile app user.

## Problems Solved

- Business documents arrive by WhatsApp but are not converted into structured daily visibility.
- Sales, collections, purchases, expenses, partner withdrawals, and partner contributions are scattered across chats, PDFs, screenshots, and informal messages.
- The owner depends on Excel to understand daily business numbers.
- Evidence is hard to trace after values are copied into spreadsheets.
- IVA position is hard to estimate during the month.
- Manual classification is slow and error-prone.
- Ambiguous documents need a controlled review path instead of being guessed by AI.

## Success Metrics

- Administrative load time: reduce weekly manual loading and spreadsheet update time by at least 50% for the pilot company.
- Document processing rate: at least 80% of supported MVP documents become confirmed financial movements after extraction or review.
- Auto-processing usefulness: at least 50% of supported documents are auto-accepted or review-recommended without full manual re-entry.
- Review load visibility: 100% of low-confidence, unsupported, duplicate-looking, or ambiguous documents appear in review.
- Weekly usage: owner or admin uses the system at least 3 days per week during the pilot.
- Excel replacement: owner can answer daily questions about invoiced sales, collected sales, purchases, expenses, IVA estimates, partner withdrawals, and partner contributions without opening Excel.
- Evidence trust: 100% of dashboard values can be traced to source evidence or reviewed manual input.
- Time to insight: a newly received supported document appears as processed, review-recommended, or in review within the operational SLA defined for the pilot.

## In Scope

### Access And Company Scope

- Basic authentication.
- One active company per user.
- Company-scoped operational data.
- Basic owner/admin access sufficient to use the MVP.

### Intake

- WhatsApp ingestion for text messages, images, PDFs, bank screenshots, transfer receipts, invoices, expenses, commissions, partner withdrawals, and partner contributions.
- Manual upload as a fallback.
- Source evidence retention.
- Processing states for received documents.

### Evidence Storage

- Original evidence retained indefinitely by default.
- Evidence references visible during review.
- Soft delete only for documents and evidence references.
- No automatic evidence deletion.

### AI Extraction

- Cloud AI extraction.
- OCR/document understanding provider such as Mistral OCR or equivalent.
- Structured extraction provider such as Gemini 2.5 Flash or equivalent multimodal LLM.
- Provider abstraction as a product requirement, without defining architecture here.
- Extraction metadata: provider, model, prompt version, confidence, and raw structured output.
- Supported automatic invoice types: Factura A, Factura B, Factura C.
- Unsupported invoice types and adjustment documents routed to review.

### Review Queue

- Mandatory review queue.
- Auto-process only when confidence is high, mandatory fields exist, and no blocking condition exists.
- Confidence `>= 95%` may be auto-accepted if no blocking condition exists.
- Confidence `90%` to `95%` is review-recommended.
- Confidence `< 90%` goes to review.
- Missing mandatory fields, unsupported types, conflicting values, ambiguous business-critical classifications, duplicates, and source contradictions go to review.
- Review decisions are auditable.

### Financial Movements

- Normalize documents into confirmed or review-pending financial movements.
- Preserve original amount and original currency.
- Support ARS and USD.
- Optional reference currency value with traceable FX source/date when used.
- Distinguish confirmed, estimated, and pending-review data.

### Sales

- Sale is born when an issued invoice is received or registered.
- Collection is born when money is received.
- Sales and collections coexist as independent concepts.
- Support invoiced sales and collected sales in dashboards.
- Support partial collections, overpayments, and grouped payments at the domain level.

### Purchases And Expenses

- Purchase is born when a supplier invoice is received.
- Payment is born when money is sent.
- Purchases and payments coexist as independent concepts.
- Mixed expense model:
  - Fixed Expense.
  - Variable Expense.
  - Optional subcategory.
  - Tags as flexible labels, not category replacement.

### Partner Movements

- Partner withdrawals.
- Partner contributions.
- Partner movements are not expenses or revenue by default.
- ARS original value plus optional USD reference value when required by business tracking.

### IVA Estimado

- Estimated IVA debito from issued invoices.
- Estimated IVA credito from received invoices.
- IVA dashboard values labeled as operational estimates, not official tax filings.
- Percepciones, retenciones, exenciones, and special treatments may be detected when visible but are excluded from automatic IVA calculations unless later documented.

### Dashboard Financiero Basico

The MVP dashboard shows only:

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

### Commissions

- Register salesperson.
- Register commission.
- Show accumulated commission.
- One sale has zero or one salesperson.
- Internal and external salespeople exist.
- Commission rules belong to the salesperson.
- Each commission must preserve the rule snapshot used when generated.
- No complex automation beyond the minimum needed to register and display accumulated values.

### Bank Reconciliation

- Suggested matching.
- Assisted matching.
- Manual matching.
- Automatic matching only for high-confidence exact matches if safe.
- Ambiguous matches go to review.
- Reconciliation must be explainable, reversible, and auditable.

## Out Of Scope

- Multi-company UX.
- Advanced roles.
- External accounting integrations.
- Automated bank APIs.
- Notifications.
- Advanced monitoring.
- Credit note automation.
- Debit note automation.
- Factura E automation.
- Factura M automation.
- Complex tax treatments.
- Advanced reporting.
- Forecasting.
- Mobile app.
- Official tax filing.
- Payroll.
- Inventory.
- Direct payment execution.
- Salesperson self-service portal.
- Advanced salesperson metrics.
- Projected cash flow.
- Complex KPIs.

## MVP User Journey

1. Owner or admin logs in.
2. Owner sends a document, screenshot, PDF, or message through WhatsApp.
3. The system stores the original evidence.
4. The system extracts structured data using cloud AI.
5. The system classifies the document into a supported financial concept or routes it to review.
6. If confidence is high and no blocking condition exists, the system creates or updates the relevant financial movement.
7. If the document is ambiguous, unsupported, incomplete, duplicate-looking, or business-critical with unclear treatment, it appears in the review queue.
8. Juan or an authorized admin reviews the source evidence and confirms, corrects, or rejects the extracted data.
9. Confirmed movements update the financial dashboard.
10. The owner checks daily numbers without opening Excel.

## MVP Screens

- Login screen.
- Basic company workspace shell.
- WhatsApp ingestion status screen.
- Manual upload screen.
- Evidence/document detail screen.
- Review queue screen.
- Financial movement list.
- Basic financial dashboard.
- Sales detail view.
- Purchases and expenses detail view.
- Partner movements detail view.
- IVA estimate view.
- Basic commissions view.

Not included in V1 screens:

- Multi-company switcher.
- Advanced role management.
- Accounting export center.
- Advanced reporting builder.
- Forecasting dashboard.
- Mobile app.
- Salesperson performance dashboard.

## MVP Workflows

### WhatsApp Document Intake

- Receive message or attachment.
- Store source evidence.
- Create processing state.
- Run extraction.
- Auto-accept, mark review-recommended, or route to review based on `DEC-012`.

### Manual Upload

- Upload supported file.
- Store evidence.
- Process through the same extraction and review flow as WhatsApp.

### Review Queue

- View source evidence and extracted fields.
- Confirm, correct, or reject extraction.
- Assign category, counterparty, partner, salesperson, or movement type when required.
- Preserve audit trail.

### Financial Movement Creation

- Convert confirmed documents into financial movements.
- Preserve original amount and currency.
- Preserve evidence reference.
- Mark data as confirmed, estimated, or pending review.

### Sales And Collections

- Register invoiced sales from issued invoices.
- Register collections from incoming money movements.
- Support suggested/manual matching between sales and collections.
- Show invoiced and collected sales separately.

### Purchases, Payments, And Expenses

- Register purchases from received invoices.
- Register payments from outgoing money movements.
- Classify expenses as fixed or variable.
- Show purchases and expenses separately where needed.

### Partner Withdrawals And Contributions

- Register partner withdrawal or contribution.
- Preserve original currency.
- Add USD reference value when required by `DEC-009`.
- Show totals by partner movement type.

### IVA Estimates

- Calculate estimated IVA debito from supported issued invoices.
- Calculate estimated IVA credito from supported received invoices.
- Exclude unsupported special tax treatments from automatic calculation.
- Label all values as operational estimates.

### Commissions

- Register salesperson.
- Register commission.
- Show accumulated commission.
- Preserve commission rule snapshot when used.
- Avoid complex automated rules in V1.

### Bank Reconciliation

- Show suggested matches.
- Allow assisted or manual matching.
- Require review for ambiguous cases.
- Preserve match reason and confidence.

## MVP Risks

- WhatsApp document quality may be too inconsistent for reliable extraction.
- AI extraction confidence may require more review than expected.
- The review queue may become the actual product bottleneck.
- Owners may still use Excel if dashboard values are not trusted quickly.
- IVA estimates may be misunderstood as official tax values unless labels are clear.
- Unsupported invoice types, credit notes, and debit notes may appear frequently in real data.
- Multi-currency partner tracking may create confusion if FX source/date are not clear.
- Commissions may require more automation than V1 intentionally includes.
- Bank reconciliation may be harder than expected because real payments can be grouped, partial, or overpaid.
- Evidence storage costs may grow due to indefinite retention.
- Provider costs and failures may affect perceived reliability.

## V2 Candidates

- Multi-company UX.
- Advanced roles and permissions.
- External accountant access.
- External accounting integrations.
- Automated bank APIs.
- Notifications.
- Advanced monitoring.
- Credit note automation.
- Debit note automation.
- Factura E automation.
- Factura M automation.
- Complex tax treatments.
- Advanced reporting.
- Forecasting.
- Projected cash flow.
- Mobile app.
- Salesperson metrics and performance dashboard.
- Automated commission calculation beyond V1.
- Accounting exports.
- Configurable AI provider management.
- Automated FX provider integration.

## Epic Inclusion Matrix

- Foundation: Included.
- Authentication: Included for basic authentication; advanced roles are excluded.
- WhatsApp Ingestion: Included.
- Document Storage: Included.
- AI Extraction: Included.
- Financial Movements: Included.
- Sales: Included.
- Purchases: Included.
- Bank Reconciliation: Partial.
- Partner Withdrawals: Included, including partner contributions.
- Commissions: Partial.
- Taxes: Partial, limited to detected values and IVA-related estimates explicitly allowed by decisions.
- IVA: Included as estimated IVA debito, IVA credito, and IVA neto.
- Dashboards: Included for the basic financial dashboard only.
- Deployments: Partial, only what is needed to run and validate the MVP.
- Monitoring: Partial, limited to operational visibility required to detect ingestion, extraction, review, and provider failures.

## Dependencies Critical To Start Development

- Confirm WhatsApp provider and integration access.
- Confirm authentication approach for basic access.
- Confirm storage provider for original evidence.
- Confirm AI provider access for OCR/document understanding and structured extraction.
- Confirm pilot company and initial users.
- Confirm initial source document samples for Factura A, Factura B, Factura C, transfers, expenses, partner movements, and commissions.
- Confirm review owner and review operating process.
- Confirm deployment environment for web, API, and worker.
- Confirm Trello workflow for task tracking.
- Confirm accepted decisions in `docs/product/DECISIONS.md` remain the product source of truth.
