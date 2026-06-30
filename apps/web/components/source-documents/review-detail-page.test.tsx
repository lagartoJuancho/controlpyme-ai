import assert from "node:assert/strict";
import test from "node:test";

import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { canCorrectReview } from "../../lib/source-documents/review-corrections";
import { canConfirmReview } from "../../lib/source-documents/review-confirmation";
import type { SourceDocumentDetail } from "../../lib/source-documents/detail";
import { SourceDocumentDetailPageView, detailStatusMessage } from "./review-detail-page";

function buildDetail(overrides: Partial<SourceDocumentDetail> = {}): SourceDocumentDetail {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    sourceChannel: "manual_upload",
    originalFilename: "factura-a.pdf",
    contentType: "application/pdf",
    fileSizeBytes: 123456,
    evidenceTypeHint: "invoice",
    processingStatus: "review_required",
    storageStatus: "stored",
    receivedAt: "2026-06-23T06:10:00Z",
    uploadedByUserId: "22222222-2222-4222-8222-222222222222",
    evidence: {
      status: "stored",
      access: {
        available: false,
        reason: "secure_access_not_implemented",
      },
      objects: [
        {
          id: "33333333-3333-4333-8333-333333333333",
          objectRole: "original",
          contentType: "application/pdf",
          contentLengthBytes: 123456,
          checksum: "sha256:example",
          storedAt: "2026-06-23T06:10:01Z",
        },
      ],
    },
    extraction: {
      status: "not_available",
      result: null,
      summary: {
        documentType: null,
        invoiceFiscalType: null,
        overallConfidence: null,
        fieldCount: 0,
      },
    },
    reviewCorrection: null,
    reviewRejection: null,
    review: {
      status: "not_evaluated",
      recommendationLevel: null,
      reasons: [],
      blockingReasons: [],
    },
    warnings: [],
    conflicts: [],
    missingFields: [],
    ...overrides,
  };
}

function renderLoadedDetail(detail = buildDetail()): string {
  return renderToStaticMarkup(
    <SourceDocumentDetailPageView
      apiBaseUrl="https://api.example.test"
      result={{ detail, status: "loaded" }}
    />,
  );
}

function renderLoadedDetailWithConfirmation(detail = buildDetail()): string {
  return renderToStaticMarkup(
    <SourceDocumentDetailPageView
      apiBaseUrl="https://api.example.test"
      result={{ detail, status: "loaded" }}
      reviewConfirmationElement={
        canConfirmReview(detail.processingStatus) ? <div>Confirm review</div> : null
      }
    />,
  );
}

function renderLoadedDetailWithCorrectionAndConfirmation(detail = buildDetail()): string {
  return renderToStaticMarkup(
    <SourceDocumentDetailPageView
      apiBaseUrl="https://api.example.test"
      result={{ detail, status: "loaded" }}
      reviewCorrectionElement={
        canCorrectReview(detail.processingStatus) ? <div>Correct extraction fields</div> : null
      }
      reviewConfirmationElement={
        canConfirmReview(detail.processingStatus) ? <div>Confirm review</div> : null
      }
    />,
  );
}

test("renders Review Detail with real document metadata", () => {
  const html = renderLoadedDetail();

  assert.match(html, /Review detail/);
  assert.match(html, /Back to review queue/);
  assert.match(html, /\/workspace\/review/);
  assert.match(html, /Document summary/);
  assert.match(html, /11111111-1111-4111-8111-111111111111/);
  assert.match(html, /factura-a\.pdf/);
  assert.match(html, /Manual upload/);
  assert.match(html, /application\/pdf/);
  assert.match(html, /120\.6 KB/);
  assert.match(html, /Invoice/);
  assert.match(html, /22222222-2222-4222-8222-222222222222/);
});

test("renders evidence metadata and keeps secure access explicit", () => {
  const html = renderLoadedDetail();

  assert.match(html, /Safe evidence metadata/);
  assert.match(html, /Original evidence/);
  assert.match(html, /sha256:example/);
  assert.match(html, /Abrir evidencia/);
  assert.doesNotMatch(html, /source-documents\/.*\/access/i);
  assert.doesNotMatch(html, /signedUrl|previewUrl|publicUrl/i);
});

test("renders extraction not available placeholder without fake values", () => {
  const html = renderLoadedDetail();

  assert.match(html, /Extraction summary/);
  assert.match(
    html,
    /Extraction has not run for this document yet\. Extracted fields and confidence will appear after the extraction runtime is available\./,
  );
  assert.match(html, /Not available yet/);
});

test("renders review not evaluated placeholder without inferred recommendation", () => {
  const html = renderLoadedDetail();

  assert.match(html, /Review evaluation/);
  assert.match(
    html,
    /Review policy has not evaluated this document yet\. Review reasons and blocking conditions will appear after extraction and review evaluation are available\./,
  );
  assert.match(html, /not_evaluated/);
  assert.match(html, /Recommendation/);
  assert.doesNotMatch(html, /Auto-process candidate|Review recommended/);
});

test("does not claim no warnings conflicts or missing fields before runtime evaluation", () => {
  const html = renderLoadedDetail();

  assert.doesNotMatch(html, /No warnings/i);
  assert.doesNotMatch(html, /No conflicts/i);
  assert.doesNotMatch(html, /No missing fields/i);
  assert.doesNotMatch(html, /Review signals/);
});

test("renders confirm review action only for review statuses", () => {
  assert.match(renderLoadedDetailWithConfirmation(), /Confirm review/);
  assert.match(
    renderLoadedDetailWithConfirmation(
      buildDetail({
        processingStatus: "review_recommended",
      }),
    ),
    /Confirm review/,
  );
  for (const processingStatus of ["processed", "stored", "failed", "rejected"] as const) {
    assert.doesNotMatch(
      renderLoadedDetailWithConfirmation(buildDetail({ processingStatus })),
      /Confirm review/,
    );
  }
});

test("renders correction action separately from confirm review for review statuses", () => {
  const html = renderLoadedDetailWithCorrectionAndConfirmation();

  assert.match(html, /Correct extraction fields/);
  assert.match(html, /Confirm review/);
  assert.match(
    renderLoadedDetailWithCorrectionAndConfirmation(
      buildDetail({
        processingStatus: "review_recommended",
      }),
    ),
    /Correct extraction fields/,
  );
  for (const processingStatus of ["processed", "stored", "failed", "rejected"] as const) {
    const statusHtml = renderLoadedDetailWithCorrectionAndConfirmation(
      buildDetail({ processingStatus }),
    );
    assert.doesNotMatch(statusHtml, /Correct extraction fields/);
    assert.doesNotMatch(statusHtml, /Confirm review/);
  }
});

test("does not render premature correction rejection or approval action buttons", () => {
  const html = renderLoadedDetail();

  assert.doesNotMatch(html, />Reject</i);
  assert.doesNotMatch(html, />Correct</i);
  assert.doesNotMatch(html, />Approve</i);
  assert.doesNotMatch(html, /Reject document|Correct fields|Approve document/i);
});

test("renders review rejection details when document is rejected", () => {
  const html = renderLoadedDetail(
    buildDetail({
      processingStatus: "rejected",
      reviewRejection: {
        rejectionId: "44444444-4444-4444-8444-444444444444",
        sourceDocumentId: "11111111-1111-4111-8111-111111111111",
        previousProcessingStatus: "review_required",
        newProcessingStatus: "rejected",
        rejectedByUserId: "55555555-5555-4555-8555-555555555555",
        rejectedAt: "2026-06-23T06:25:00Z",
        rejectionReason: "unsupported_document",
        rejectionNote: "Not supported for processing.",
        auditEventName: "review_decision_rejected",
      },
    }),
  );

  assert.match(html, /Document rejected/);
  assert.match(html, /Unsupported document/);
  assert.match(html, /Not supported for processing\./);
  assert.match(html, /review_decision_rejected/);
  assert.doesNotMatch(html, /financial movement UI/i);
});

test("preserves existing detail status messages", () => {
  assert.equal(
    detailStatusMessage("not_configured"),
    "Document detail API is not configured yet. Set NEXT_PUBLIC_API_BASE_URL to load review detail.",
  );
  assert.equal(detailStatusMessage("not_found"), "Document detail was not found for the active company.");
  assert.equal(detailStatusMessage("unavailable"), "Document detail is temporarily unavailable.");
});

test("renders not configured not found and unavailable states", () => {
  for (const status of ["not_configured", "not_found", "unavailable"] as const) {
    const html = renderToStaticMarkup(
      <SourceDocumentDetailPageView apiBaseUrl={null} result={{ detail: null, status }} />,
    );

    assert.match(html, new RegExp(detailStatusMessage(status)));
    assert.doesNotMatch(html, /Document summary/);
    assert.doesNotMatch(html, /Abrir evidencia/);
  }
});
