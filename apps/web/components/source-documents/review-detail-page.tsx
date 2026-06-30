import {
  documentProcessingStatusLabels,
  documentStorageStatusLabels,
  evidenceTypeHintLabels,
  reviewReasonLabels,
  reviewRecommendationLevelDescriptions,
  reviewRecommendationLevelLabels,
  reviewRejectionReasonLabels,
} from "@controlpyme/shared";
import Link from "next/link";
import React from "react";

import type { SourceDocumentDetailResult } from "../../lib/source-documents/detail";
import { formatFileSize, formatMetadataTimestamp, sourceChannelLabel } from "../../lib/upload/formatters";
import { EvidenceMetadataSection } from "./evidence-metadata-section";

type SourceDocumentDetailPageViewProps = {
  apiBaseUrl: string | null;
  result: SourceDocumentDetailResult;
  reviewCorrectionElement?: React.ReactNode;
  reviewConfirmationElement?: React.ReactNode;
  reviewRejectionElement?: React.ReactNode;
  softDeleteElement?: React.ReactNode;
};

function sectionStyle(background = "#ffffff"): React.CSSProperties {
  return {
    background,
    border: "1px solid #e2e8f0",
    borderRadius: "16px",
    display: "grid",
    gap: "16px",
    maxWidth: "920px",
    padding: "24px",
  };
}

function dataListStyle(): React.CSSProperties {
  return {
    display: "grid",
    gap: "12px",
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
    margin: 0,
  };
}

function missingValueLabel(value: string | number | null): string {
  if (value === null) {
    return "Not available yet";
  }

  return String(value);
}

function confidenceLabel(value: number | null): string {
  if (value === null) {
    return "Not available yet";
  }

  return `${Math.round(value * 100)}%`;
}

export function detailStatusMessage(
  status: "not_configured" | "not_found" | "unavailable",
): string {
  if (status === "not_configured") {
    return "Document detail API is not configured yet. Set NEXT_PUBLIC_API_BASE_URL to load review detail.";
  }

  if (status === "not_found") {
    return "Document detail was not found for the active company.";
  }

  return "Document detail is temporarily unavailable.";
}

function DocumentSummarySection({ detail }: { detail: SourceDocumentDetailResult["detail"] }) {
  if (!detail) {
    return null;
  }

  return (
    <section aria-labelledby="document-summary-title" style={sectionStyle()}>
      <div>
        <p style={{ color: "#475569", margin: 0 }}>Document summary</p>
        <h2 id="document-summary-title" style={{ fontSize: "1.25rem", margin: "8px 0" }}>
          Source document
        </h2>
        <p style={{ color: "#64748b", margin: 0 }}>
          Core metadata persisted with the source document reference.
        </p>
      </div>

      <dl style={dataListStyle()}>
        <div>
          <dt style={{ color: "#64748b" }}>Document ID</dt>
          <dd style={{ margin: 0 }}>{detail.id}</dd>
        </div>
        <div>
          <dt style={{ color: "#64748b" }}>Original filename</dt>
          <dd style={{ margin: 0 }}>{detail.originalFilename}</dd>
        </div>
        <div>
          <dt style={{ color: "#64748b" }}>Source channel</dt>
          <dd style={{ margin: 0 }}>{sourceChannelLabel(detail.sourceChannel)}</dd>
        </div>
        <div>
          <dt style={{ color: "#64748b" }}>Evidence hint</dt>
          <dd style={{ margin: 0 }}>{evidenceTypeHintLabels[detail.evidenceTypeHint]}</dd>
        </div>
        <div>
          <dt style={{ color: "#64748b" }}>Content type</dt>
          <dd style={{ margin: 0 }}>{detail.contentType}</dd>
        </div>
        <div>
          <dt style={{ color: "#64748b" }}>File size</dt>
          <dd style={{ margin: 0 }}>{formatFileSize(detail.fileSizeBytes)}</dd>
        </div>
        <div>
          <dt style={{ color: "#64748b" }}>Received at</dt>
          <dd style={{ margin: 0 }}>{formatMetadataTimestamp(detail.receivedAt)}</dd>
        </div>
        <div>
          <dt style={{ color: "#64748b" }}>Uploaded by user</dt>
          <dd style={{ margin: 0 }}>{detail.uploadedByUserId}</dd>
        </div>
      </dl>
    </section>
  );
}

function ProcessingStatusSection({ detail }: { detail: SourceDocumentDetailResult["detail"] }) {
  if (!detail) {
    return null;
  }

  return (
    <section aria-labelledby="processing-status-title" style={sectionStyle()}>
      <div>
        <p style={{ color: "#475569", margin: 0 }}>Processing status</p>
        <h2 id="processing-status-title" style={{ fontSize: "1.25rem", margin: "8px 0" }}>
          Current document state
        </h2>
      </div>

      <dl style={dataListStyle()}>
        <div>
          <dt style={{ color: "#64748b" }}>Processing status</dt>
          <dd style={{ margin: 0 }}>
            {documentProcessingStatusLabels[detail.processingStatus]}
          </dd>
        </div>
        <div>
          <dt style={{ color: "#64748b" }}>Storage status</dt>
          <dd style={{ margin: 0 }}>{documentStorageStatusLabels[detail.storageStatus]}</dd>
        </div>
      </dl>
    </section>
  );
}

function ExtractionSummarySection({ detail }: { detail: SourceDocumentDetailResult["detail"] }) {
  if (!detail) {
    return null;
  }

  const extraction = detail.extraction;

  return (
    <section aria-labelledby="extraction-summary-title" style={sectionStyle()}>
      <div>
        <p style={{ color: "#475569", margin: 0 }}>Extraction summary</p>
        <h2 id="extraction-summary-title" style={{ fontSize: "1.25rem", margin: "8px 0" }}>
          Extracted fields and confidence
        </h2>
      </div>

      {extraction.status === "not_available" ? (
        <p
          style={{
            background: "#f8fafc",
            border: "1px solid #e2e8f0",
            borderRadius: "12px",
            color: "#64748b",
            margin: 0,
            padding: "16px",
          }}
        >
          Extraction has not run for this document yet. Extracted fields and confidence will appear
          after the extraction runtime is available.
        </p>
      ) : null}

      <dl style={dataListStyle()}>
        <div>
          <dt style={{ color: "#64748b" }}>Extraction status</dt>
          <dd style={{ margin: 0 }}>{extraction.status}</dd>
        </div>
        <div>
          <dt style={{ color: "#64748b" }}>Field count</dt>
          <dd style={{ margin: 0 }}>{extraction.summary.fieldCount}</dd>
        </div>
        <div>
          <dt style={{ color: "#64748b" }}>Document type</dt>
          <dd style={{ margin: 0 }}>{missingValueLabel(extraction.summary.documentType)}</dd>
        </div>
        <div>
          <dt style={{ color: "#64748b" }}>Invoice fiscal type</dt>
          <dd style={{ margin: 0 }}>{missingValueLabel(extraction.summary.invoiceFiscalType)}</dd>
        </div>
        <div>
          <dt style={{ color: "#64748b" }}>Overall confidence</dt>
          <dd style={{ margin: 0 }}>{confidenceLabel(extraction.summary.overallConfidence)}</dd>
        </div>
      </dl>
    </section>
  );
}

function ReviewEvaluationSection({ detail }: { detail: SourceDocumentDetailResult["detail"] }) {
  if (!detail) {
    return null;
  }

  const review = detail.review;
  const recommendation = review.recommendationLevel;

  return (
    <section aria-labelledby="review-evaluation-title" style={sectionStyle()}>
      <div>
        <p style={{ color: "#475569", margin: 0 }}>Review evaluation</p>
        <h2 id="review-evaluation-title" style={{ fontSize: "1.25rem", margin: "8px 0" }}>
          Recommendation and blocking conditions
        </h2>
      </div>

      {review.status === "not_evaluated" ? (
        <p
          style={{
            background: "#f8fafc",
            border: "1px solid #e2e8f0",
            borderRadius: "12px",
            color: "#64748b",
            margin: 0,
            padding: "16px",
          }}
        >
          Review policy has not evaluated this document yet. Review reasons and blocking conditions
          will appear after extraction and review evaluation are available.
        </p>
      ) : null}

      <dl style={dataListStyle()}>
        <div>
          <dt style={{ color: "#64748b" }}>Review status</dt>
          <dd style={{ margin: 0 }}>{review.status}</dd>
        </div>
        <div>
          <dt style={{ color: "#64748b" }}>Recommendation</dt>
          <dd style={{ margin: 0 }}>
            {recommendation ? reviewRecommendationLevelLabels[recommendation] : "Not available yet"}
          </dd>
        </div>
      </dl>

      {recommendation ? (
        <p style={{ color: "#64748b", margin: 0 }}>
          {reviewRecommendationLevelDescriptions[recommendation]}
        </p>
      ) : null}
    </section>
  );
}

function ReviewRejectionSection({ detail }: { detail: SourceDocumentDetailResult["detail"] }) {
  if (!detail?.reviewRejection) {
    return null;
  }

  const reviewRejection = detail.reviewRejection;

  return (
    <section aria-labelledby="review-rejection-decision-title" style={sectionStyle("#fff7ed")}>
      <div>
        <p style={{ color: "#9a3412", margin: 0 }}>Review rejection</p>
        <h2 id="review-rejection-decision-title" style={{ fontSize: "1.25rem", margin: "8px 0" }}>
          Document rejected
        </h2>
        <p style={{ color: "#9a3412", margin: 0 }}>
          This terminal review decision prevents future financial movement creation while keeping
          evidence traceable.
        </p>
      </div>

      <dl style={dataListStyle()}>
        <div>
          <dt style={{ color: "#9a3412" }}>Rejection reason</dt>
          <dd style={{ margin: 0 }}>
            {reviewRejectionReasonLabels[reviewRejection.rejectionReason]}
          </dd>
        </div>
        <div>
          <dt style={{ color: "#9a3412" }}>Rejected at</dt>
          <dd style={{ margin: 0 }}>{formatMetadataTimestamp(reviewRejection.rejectedAt)}</dd>
        </div>
        <div>
          <dt style={{ color: "#9a3412" }}>Rejected by user</dt>
          <dd style={{ margin: 0 }}>{reviewRejection.rejectedByUserId}</dd>
        </div>
        <div>
          <dt style={{ color: "#9a3412" }}>Audit event</dt>
          <dd style={{ margin: 0 }}>{reviewRejection.auditEventName}</dd>
        </div>
      </dl>

      {reviewRejection.rejectionNote ? (
        <p style={{ color: "#9a3412", margin: 0 }}>{reviewRejection.rejectionNote}</p>
      ) : null}
    </section>
  );
}

function ReviewSignalsSection({ detail }: { detail: SourceDocumentDetailResult["detail"] }) {
  if (!detail) {
    return null;
  }

  const hasWarnings = detail.warnings.length > 0;
  const hasConflicts = detail.conflicts.length > 0;
  const hasMissingFields = detail.missingFields.length > 0;
  const hasReasons = detail.review.reasons.length > 0;
  const hasBlockingReasons = detail.review.blockingReasons.length > 0;

  if (!hasWarnings && !hasConflicts && !hasMissingFields && !hasReasons && !hasBlockingReasons) {
    return null;
  }

  return (
    <section aria-labelledby="review-signals-title" style={sectionStyle()}>
      <div>
        <p style={{ color: "#475569", margin: 0 }}>Review signals</p>
        <h2 id="review-signals-title" style={{ fontSize: "1.25rem", margin: "8px 0" }}>
          Warnings, conflicts, missing fields, and reasons
        </h2>
      </div>

      {hasReasons ? (
        <div>
          <h3 style={{ fontSize: "1rem", margin: "0 0 8px" }}>Review reasons</h3>
          <ul style={{ margin: 0 }}>
            {detail.review.reasons.map((reason) => (
              <li key={reason}>{reviewReasonLabels[reason]}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {hasBlockingReasons ? (
        <div>
          <h3 style={{ fontSize: "1rem", margin: "0 0 8px" }}>Blocking reasons</h3>
          <ul style={{ margin: 0 }}>
            {detail.review.blockingReasons.map((reason) => (
              <li key={reason}>{reviewReasonLabels[reason]}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {hasWarnings ? (
        <div>
          <h3 style={{ fontSize: "1rem", margin: "0 0 8px" }}>Warnings</h3>
          <ul style={{ margin: 0 }}>
            {detail.warnings.map((warning) => (
              <li key={`${warning.code}-${warning.fieldKey ?? "document"}`}>
                {warning.message} ({warning.severity})
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {hasConflicts ? (
        <div>
          <h3 style={{ fontSize: "1rem", margin: "0 0 8px" }}>Conflicts</h3>
          <ul style={{ margin: 0 }}>
            {detail.conflicts.map((conflict) => (
              <li key={conflict.fieldKey}>{conflict.message}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {hasMissingFields ? (
        <div>
          <h3 style={{ fontSize: "1rem", margin: "0 0 8px" }}>Missing fields</h3>
          <ul style={{ margin: 0 }}>
            {detail.missingFields.map((field) => (
              <li key={field}>{field}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

export function SourceDocumentDetailPageView({
  apiBaseUrl,
  result,
  reviewCorrectionElement,
  reviewConfirmationElement,
  reviewRejectionElement,
  softDeleteElement,
}: SourceDocumentDetailPageViewProps) {
  return (
    <div style={{ display: "grid", gap: "24px" }}>
      <div>
        <nav aria-label="Review detail navigation" style={{ display: "flex", gap: "12px" }}>
          <Link href="/workspace/review">Back to review queue</Link>
          <Link href="/workspace/upload">Back to manual upload</Link>
        </nav>
        <p style={{ color: "#475569", margin: "16px 0 0" }}>Human review workflow</p>
        <h1 style={{ fontSize: "2rem", margin: "8px 0 0" }}>Review detail</h1>
        <p style={{ color: "#64748b", margin: "8px 0 0", maxWidth: "920px" }}>
          Review context for the selected source document. Correction and confirmation actions stay
          explicit and do not create financial movements.
        </p>
      </div>

      {result.status === "loaded" ? (
        <>
          <DocumentSummarySection detail={result.detail} />
          <ProcessingStatusSection detail={result.detail} />
          <ReviewRejectionSection detail={result.detail} />
          <EvidenceMetadataSection apiBaseUrl={apiBaseUrl} detail={result.detail} />
          <ExtractionSummarySection detail={result.detail} />
          <ReviewEvaluationSection detail={result.detail} />
          {reviewCorrectionElement}
          {reviewConfirmationElement}
          {reviewRejectionElement}
          <ReviewSignalsSection detail={result.detail} />
          {softDeleteElement}
        </>
      ) : (
        <p
          style={{
            background: "#fffbeb",
            border: "1px solid #fde68a",
            borderRadius: "12px",
            color: "#92400e",
            margin: 0,
            maxWidth: "920px",
            padding: "16px",
          }}
        >
          {detailStatusMessage(result.status)}
        </p>
      )}
    </div>
  );
}
