import sharedReviewPolicy from "./review-policy.json" with { type: "json" };

type SharedReviewPolicy = {
  recommendationLevels: readonly [
    "auto_process_candidate",
    "review_recommended",
    "review_required",
  ];
  reasonSeverities: readonly ["blocking", "non_blocking"];
  confidenceThresholds: {
    auto_process_candidate: {
      minInclusive: 0.95;
    };
    review_recommended: {
      minInclusive: 0.9;
      maxExclusive: 0.95;
    };
    review_required: {
      maxExclusive: 0.9;
    };
  };
  reviewReasons: readonly [
    "low_confidence",
    "medium_confidence",
    "missing_mandatory_field",
    "unsupported_document_type",
    "unsupported_invoice_fiscal_type",
    "conflicting_extracted_values",
    "ambiguous_business_critical_classification",
    "duplicate_looking_document",
    "source_evidence_contradiction",
    "unclear_movement_direction",
    "ambiguous_tax_treatment",
    "ambiguous_iva_treatment",
    "ambiguous_commission_treatment",
    "ambiguous_partner_treatment",
    "provider_warning_blocking",
  ];
  mandatoryFieldGroups: readonly [
    "invoice_identity",
    "invoice_counterparty",
    "invoice_amounts",
    "invoice_tax_summary",
    "movement_direction",
    "payment_reference",
    "partner_operation_context",
  ];
  extractionResultInputs: readonly [
    "overallConfidence",
    "fields[].confidence",
    "missingFields",
    "conflicts",
    "warnings[].severity",
    "documentType",
    "invoiceFiscalType",
  ];
};

const typedReviewPolicy = sharedReviewPolicy as unknown as SharedReviewPolicy;

export const reviewRecommendationLevels = typedReviewPolicy.recommendationLevels;
export type ReviewRecommendationLevel = (typeof reviewRecommendationLevels)[number];

export const reviewReasonSeverities = typedReviewPolicy.reasonSeverities;
export type ReviewReasonSeverity = (typeof reviewReasonSeverities)[number];

export const reviewReasons = typedReviewPolicy.reviewReasons;
export type ReviewReason = (typeof reviewReasons)[number];

export const mandatoryFieldGroups = typedReviewPolicy.mandatoryFieldGroups;
export type MandatoryFieldGroupName = (typeof mandatoryFieldGroups)[number];

export const reviewPolicyExtractionResultInputs = typedReviewPolicy.extractionResultInputs;
export type ReviewPolicyExtractionResultInput = (typeof reviewPolicyExtractionResultInputs)[number];

export const reviewConfidenceThresholds = typedReviewPolicy.confidenceThresholds;

export const reviewRecommendationLevelLabels = {
  auto_process_candidate: "Auto-process candidate",
  review_recommended: "Review recommended",
  review_required: "Review required",
} satisfies Record<ReviewRecommendationLevel, string>;

export const reviewRecommendationLevelDescriptions = {
  auto_process_candidate:
    "Candidate for future automatic processing only if there are no blocking reasons and all mandatory fields are present; this is not an approval.",
  review_recommended:
    "Extraction is usable enough to inspect, but confidence is below the automatic candidate threshold.",
  review_required: "Extraction must stop for human review before business processing.",
} satisfies Record<ReviewRecommendationLevel, string>;

export const reviewReasonSeverity = {
  low_confidence: "blocking",
  medium_confidence: "non_blocking",
  missing_mandatory_field: "blocking",
  unsupported_document_type: "blocking",
  unsupported_invoice_fiscal_type: "blocking",
  conflicting_extracted_values: "blocking",
  ambiguous_business_critical_classification: "blocking",
  duplicate_looking_document: "blocking",
  source_evidence_contradiction: "blocking",
  unclear_movement_direction: "blocking",
  ambiguous_tax_treatment: "blocking",
  ambiguous_iva_treatment: "blocking",
  ambiguous_commission_treatment: "blocking",
  ambiguous_partner_treatment: "blocking",
  provider_warning_blocking: "blocking",
} satisfies Record<ReviewReason, ReviewReasonSeverity>;

export const reviewReasonLabels = {
  low_confidence: "Low confidence",
  medium_confidence: "Medium confidence",
  missing_mandatory_field: "Missing mandatory field",
  unsupported_document_type: "Unsupported document type",
  unsupported_invoice_fiscal_type: "Unsupported invoice fiscal type",
  conflicting_extracted_values: "Conflicting extracted values",
  ambiguous_business_critical_classification: "Ambiguous business-critical classification",
  duplicate_looking_document: "Duplicate-looking document",
  source_evidence_contradiction: "Source evidence contradiction",
  unclear_movement_direction: "Unclear movement direction",
  ambiguous_tax_treatment: "Ambiguous tax treatment",
  ambiguous_iva_treatment: "Ambiguous IVA treatment",
  ambiguous_commission_treatment: "Ambiguous commission treatment",
  ambiguous_partner_treatment: "Ambiguous partner treatment",
  provider_warning_blocking: "Blocking extraction warning",
} satisfies Record<ReviewReason, string>;

export const reviewReasonDescriptions = {
  low_confidence: "Overall confidence is below the review-required threshold.",
  medium_confidence: "Overall confidence is below the automatic candidate threshold.",
  missing_mandatory_field: "A required field group for the interpreted document is incomplete.",
  unsupported_document_type: "The interpreted document type is not eligible for automation in MVP.",
  unsupported_invoice_fiscal_type: "The interpreted invoice fiscal type is not eligible for automation in MVP.",
  conflicting_extracted_values: "The extraction contains incompatible candidate values.",
  ambiguous_business_critical_classification:
    "A business-critical classification cannot be selected confidently.",
  duplicate_looking_document: "The evidence appears to duplicate an existing document or source item.",
  source_evidence_contradiction: "The extracted result contradicts visible source evidence.",
  unclear_movement_direction: "The cash or movement direction is not clear from the evidence.",
  ambiguous_tax_treatment: "Tax treatment is not clear enough for automatic processing.",
  ambiguous_iva_treatment: "IVA treatment is not clear enough for automatic processing.",
  ambiguous_commission_treatment: "Commission treatment is not clear enough for automatic processing.",
  ambiguous_partner_treatment: "Partner withdrawal or contribution treatment is ambiguous.",
  provider_warning_blocking: "A provider-agnostic blocking warning was returned with the extraction.",
} satisfies Record<ReviewReason, string>;

export const mandatoryFieldGroupLabels = {
  invoice_identity: "Invoice identity",
  invoice_counterparty: "Invoice counterparty",
  invoice_amounts: "Invoice amounts",
  invoice_tax_summary: "Invoice tax summary",
  movement_direction: "Movement direction",
  payment_reference: "Payment reference",
  partner_operation_context: "Partner operation context",
} satisfies Record<MandatoryFieldGroupName, string>;

export const mandatoryFieldGroupDescriptions = {
  invoice_identity: "Fields that identify an invoice, such as fiscal type, number, and issue date.",
  invoice_counterparty: "Customer or supplier identity fields required for invoice interpretation.",
  invoice_amounts: "Net, VAT, total, currency, and amount fields visible in the source evidence.",
  invoice_tax_summary: "Tax and IVA summary fields visible enough to support review or processing.",
  movement_direction: "Incoming or outgoing direction for payments, transfers, or cash movements.",
  payment_reference: "Bank, account, transfer, receipt, or counterparty reference when visible.",
  partner_operation_context: "Partner, currency, amount, and FX context for partner movements.",
} satisfies Record<MandatoryFieldGroupName, string>;

