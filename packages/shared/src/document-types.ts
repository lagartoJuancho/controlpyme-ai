import sharedDocumentTypes from "./document-types.json" with { type: "json" };

type SharedDocumentTypes = {
  evidenceTypeHints: readonly ["invoice", "ticket", "bank_statement", "receipt", "unknown"];
  documentTypes: readonly [
    "issued_invoice",
    "received_invoice",
    "credit_note",
    "debit_note",
    "bank_transfer",
    "bank_statement",
    "expense_receipt",
    "commission_evidence",
    "partner_withdrawal_evidence",
    "partner_contribution_evidence",
    "unknown",
  ];
  invoiceFiscalTypes: readonly ["factura_a", "factura_b", "factura_c", "factura_m", "factura_e"];
};

const typedDocumentTypes = sharedDocumentTypes as unknown as SharedDocumentTypes;

export const evidenceTypeHints = typedDocumentTypes.evidenceTypeHints;
export type EvidenceTypeHint = (typeof evidenceTypeHints)[number];

export const documentTypes = typedDocumentTypes.documentTypes;
export type DocumentType = (typeof documentTypes)[number];

export const invoiceFiscalTypes = typedDocumentTypes.invoiceFiscalTypes;
export type InvoiceFiscalType = (typeof invoiceFiscalTypes)[number];

export type AutomationSupport = "supported" | "unsupported_for_automation" | "future_vocabulary";
export type ReviewRequirement = "review_required" | "review_when_blocked" | "not_applicable_yet";

export const evidenceTypeHintLabels = {
  invoice: "Invoice",
  ticket: "Ticket",
  bank_statement: "Bank statement",
  receipt: "Receipt",
  unknown: "Unknown",
} satisfies Record<EvidenceTypeHint, string>;

export const evidenceTypeHintDescriptions = {
  invoice: "Intake hint for evidence that the user or channel reports as an invoice.",
  ticket: "Intake hint for ticket-like evidence.",
  bank_statement: "Intake hint for bank or account statement evidence.",
  receipt: "Intake hint for payment, transfer, or collection receipt evidence.",
  unknown: "Intake hint when the evidence category is not known.",
} satisfies Record<EvidenceTypeHint, string>;

export const documentTypeLabels = {
  issued_invoice: "Issued invoice",
  received_invoice: "Received invoice",
  credit_note: "Credit note",
  debit_note: "Debit note",
  bank_transfer: "Bank transfer",
  bank_statement: "Bank statement",
  expense_receipt: "Expense receipt",
  commission_evidence: "Commission evidence",
  partner_withdrawal_evidence: "Partner withdrawal evidence",
  partner_contribution_evidence: "Partner contribution evidence",
  unknown: "Unknown",
} satisfies Record<DocumentType, string>;

export const documentTypeDescriptions = {
  issued_invoice: "Future interpreted document type for an invoice issued by the company.",
  received_invoice: "Future interpreted document type for an invoice received from a supplier.",
  credit_note: "Future interpreted document type for credit notes; requires review in MVP.",
  debit_note: "Future interpreted document type for debit notes; requires review in MVP.",
  bank_transfer: "Future interpreted document type for transfer, collection, or payment evidence.",
  bank_statement: "Future interpreted document type for bank or account statements.",
  expense_receipt: "Future interpreted document type for business expense receipts.",
  commission_evidence: "Future interpreted document type for commission-related evidence.",
  partner_withdrawal_evidence: "Future interpreted document type for partner withdrawal evidence.",
  partner_contribution_evidence: "Future interpreted document type for partner contribution evidence.",
  unknown: "Future interpreted document type when classification is unknown.",
} satisfies Record<DocumentType, string>;

export const documentTypeSupport = {
  issued_invoice: {
    automationSupport: "future_vocabulary",
    reviewRequirement: "not_applicable_yet",
  },
  received_invoice: {
    automationSupport: "future_vocabulary",
    reviewRequirement: "not_applicable_yet",
  },
  credit_note: {
    automationSupport: "unsupported_for_automation",
    reviewRequirement: "review_required",
  },
  debit_note: {
    automationSupport: "unsupported_for_automation",
    reviewRequirement: "review_required",
  },
  bank_transfer: {
    automationSupport: "future_vocabulary",
    reviewRequirement: "not_applicable_yet",
  },
  bank_statement: {
    automationSupport: "future_vocabulary",
    reviewRequirement: "not_applicable_yet",
  },
  expense_receipt: {
    automationSupport: "future_vocabulary",
    reviewRequirement: "not_applicable_yet",
  },
  commission_evidence: {
    automationSupport: "future_vocabulary",
    reviewRequirement: "not_applicable_yet",
  },
  partner_withdrawal_evidence: {
    automationSupport: "future_vocabulary",
    reviewRequirement: "not_applicable_yet",
  },
  partner_contribution_evidence: {
    automationSupport: "future_vocabulary",
    reviewRequirement: "not_applicable_yet",
  },
  unknown: {
    automationSupport: "unsupported_for_automation",
    reviewRequirement: "review_required",
  },
} satisfies Record<
  DocumentType,
  {
    automationSupport: AutomationSupport;
    reviewRequirement: ReviewRequirement;
  }
>;

export const invoiceFiscalTypeLabels = {
  factura_a: "Factura A",
  factura_b: "Factura B",
  factura_c: "Factura C",
  factura_m: "Factura M",
  factura_e: "Factura E",
} satisfies Record<InvoiceFiscalType, string>;

export const invoiceFiscalTypeSupport = {
  factura_a: {
    automationSupport: "supported",
    reviewRequirement: "review_when_blocked",
  },
  factura_b: {
    automationSupport: "supported",
    reviewRequirement: "review_when_blocked",
  },
  factura_c: {
    automationSupport: "supported",
    reviewRequirement: "review_when_blocked",
  },
  factura_m: {
    automationSupport: "unsupported_for_automation",
    reviewRequirement: "review_required",
  },
  factura_e: {
    automationSupport: "unsupported_for_automation",
    reviewRequirement: "review_required",
  },
} satisfies Record<
  InvoiceFiscalType,
  {
    automationSupport: AutomationSupport;
    reviewRequirement: ReviewRequirement;
  }
>;
