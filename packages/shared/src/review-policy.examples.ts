import type {
  MandatoryFieldGroupName,
  ReviewReason,
  ReviewRecommendationLevel,
} from "./review-policy.ts";

export const reviewRecommendationLevelExamples = [
  "auto_process_candidate",
  "review_recommended",
  "review_required",
] satisfies ReviewRecommendationLevel[];

export const blockingReviewReasonExamples = [
  "low_confidence",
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
] satisfies ReviewReason[];

export const nonBlockingReviewReasonExamples = ["medium_confidence"] satisfies ReviewReason[];

export const mandatoryFieldGroupExamples = [
  "invoice_identity",
  "invoice_counterparty",
  "invoice_amounts",
  "invoice_tax_summary",
  "movement_direction",
  "payment_reference",
  "partner_operation_context",
] satisfies MandatoryFieldGroupName[];

