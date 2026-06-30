export const reviewRejectionReasons = [
  "unsupported_document",
  "unreadable_document",
  "duplicate_document",
  "wrong_company",
  "missing_required_information",
  "invalid_document",
  "other",
] as const;

export type ReviewRejectionReason = (typeof reviewRejectionReasons)[number];

export const reviewRejectionReasonLabels = {
  unsupported_document: "Unsupported document",
  unreadable_document: "Unreadable document",
  duplicate_document: "Duplicate document",
  wrong_company: "Wrong company",
  missing_required_information: "Missing required information",
  invalid_document: "Invalid document",
  other: "Other",
} satisfies Record<ReviewRejectionReason, string>;
