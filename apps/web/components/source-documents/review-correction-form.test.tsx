import assert from "node:assert/strict";
import test from "node:test";

import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import {
  ReviewCorrectionFormView,
  correctionFieldsFromDetail,
  runReviewCorrectionAction,
} from "./review-correction-form";
import type { SourceDocumentDetail } from "../../lib/source-documents/detail";
import type { SaveReviewCorrectionResult } from "../../lib/source-documents/review-corrections";

const SOURCE_DOCUMENT_ID = "11111111-1111-4111-8111-111111111111";

function emptyFields() {
  return {
    documentType: null,
    invoiceFiscalType: null,
    invoiceNumber: null,
    documentDate: null,
    counterpartyName: null,
    counterpartyTaxId: null,
    totalAmount: null,
    currency: null,
  };
}

function buildDetail(overrides: Partial<SourceDocumentDetail> = {}): SourceDocumentDetail {
  return {
    id: SOURCE_DOCUMENT_ID,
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
      objects: [],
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

function buildActionRecorder(status: SaveReviewCorrectionResult["status"]) {
  const loadingStates: boolean[] = [];
  const messages: Array<string | null> = [];
  let refreshCount = 0;

  async function saveCorrection(): Promise<SaveReviewCorrectionResult> {
    return {
      correction: status === "saved" ? {
        id: "22222222-2222-4222-8222-222222222222",
        sourceDocumentId: SOURCE_DOCUMENT_ID,
        correctionVersion: 1,
        correctedByUserId: "33333333-3333-4333-8333-333333333333",
        correctedAt: "2026-06-23T06:20:00Z",
        correctionReason: "verified",
        schemaVersion: "source_document_review_correction.v1",
        correctedResult: { fields: { invoiceNumber: "0003-00001234" } },
        fieldChanges: {},
        baseExtractionReference: null,
        auditEventName: "review_correction_applied" as const,
      } : null,
      status,
    } as SaveReviewCorrectionResult;
  }

  return {
    loadingStates,
    messages,
    refreshCount: () => refreshCount,
    options: {
      apiBaseUrl: "https://api.example.test",
      correctionReason: "verified",
      fields: {
        ...emptyFields(),
        invoiceNumber: "0003-00001234",
      },
      refreshDocumentView: () => {
        refreshCount += 1;
      },
      saveCorrection,
      setIsSaving: (isSaving: boolean) => {
        loadingStates.push(isSaving);
      },
      setMessage: (message: string | null) => {
        messages.push(message);
      },
      sourceDocumentId: SOURCE_DOCUMENT_ID,
    },
  };
}

test("renders fixed review correction form and manual extraction warning", () => {
  const html = renderToStaticMarkup(
    <ReviewCorrectionFormView
      defaultFields={{
        ...emptyFields(),
        invoiceNumber: "0003-00001234",
        currency: "ARS",
      }}
      extractionStatus="not_available"
      isSaving={false}
      message={null}
      onSubmitCorrection={() => {}}
    />,
  );

  assert.match(html, /Correct extraction fields/);
  assert.match(html, /These are manual human corrections\. Automatic extraction has not run yet\./);
  assert.match(html, /name="invoiceNumber"/);
  assert.match(html, /name="totalAmount"/);
  assert.match(html, /Save correction/);
  assert.match(html, /0003-00001234/);
  assert.doesNotMatch(html, /Reject|Approve|financial movement UI/i);
});

test("renders disabled saving state", () => {
  const html = renderToStaticMarkup(
    <ReviewCorrectionFormView
      defaultFields={emptyFields()}
      extractionStatus="not_available"
      isSaving={true}
      message={null}
      onSubmitCorrection={() => {}}
    />,
  );

  assert.match(html, /disabled/);
  assert.match(html, /Saving correction/);
});

test("saved review correction action refreshes detail and shows success message", async () => {
  const recorder = buildActionRecorder("saved");

  await runReviewCorrectionAction(recorder.options);

  assert.deepEqual(recorder.loadingStates, [true, false]);
  assert.equal(recorder.refreshCount(), 1);
  assert.deepEqual(recorder.messages, [
    null,
    "Correction saved. Confirm review when ready.",
  ]);
});

test("failed review correction action shows error and does not refresh detail", async () => {
  const recorder = buildActionRecorder("request_failed");

  await runReviewCorrectionAction(recorder.options);

  assert.deepEqual(recorder.loadingStates, [true, false]);
  assert.equal(recorder.refreshCount(), 0);
  assert.deepEqual(recorder.messages, [null, "Review correction is temporarily unavailable."]);
});

test("uses latest correction fields as form defaults", () => {
  const detail = buildDetail({
    reviewCorrection: {
      id: "22222222-2222-4222-8222-222222222222",
      sourceDocumentId: SOURCE_DOCUMENT_ID,
      correctionVersion: 2,
      correctedByUserId: "33333333-3333-4333-8333-333333333333",
      correctedAt: "2026-06-23T06:20:00Z",
      correctionReason: "verified",
      schemaVersion: "source_document_review_correction.v1",
      correctedResult: {
        fields: {
          invoiceNumber: "0003-00009999",
          totalAmount: 121000,
          currency: "ARS",
        },
      },
      fieldChanges: {},
      baseExtractionReference: null,
      auditEventName: "review_correction_applied",
    },
  });

  assert.deepEqual(correctionFieldsFromDetail(detail), {
    ...emptyFields(),
    invoiceNumber: "0003-00009999",
    totalAmount: 121000,
    currency: "ARS",
  });
});
