import assert from "node:assert/strict";
import test from "node:test";

import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { EvidenceMetadataSection } from "./evidence-metadata-section";
import type { SourceDocumentDetail } from "../../lib/source-documents/detail";

function buildDetail(overrides: Partial<SourceDocumentDetail> = {}): SourceDocumentDetail {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    sourceChannel: "manual_upload",
    originalFilename: "factura-a.pdf",
    contentType: "application/pdf",
    fileSizeBytes: 123456,
    evidenceTypeHint: "invoice",
    processingStatus: "stored",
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

test("renders safe evidence metadata for stored evidence", () => {
  const html = renderToStaticMarkup(
    <EvidenceMetadataSection apiBaseUrl="https://api.example.test" detail={buildDetail()} />,
  );

  assert.match(html, /Evidence \/ Evidencia/);
  assert.match(html, /factura-a\.pdf/);
  assert.match(html, /Manual upload/);
  assert.match(html, /application\/pdf/);
  assert.match(html, /120\.6 KB/);
  assert.match(html, /Invoice/);
  assert.match(html, /Stored/);
  assert.match(html, /Original evidence/);
  assert.match(html, /sha256:example/);
  assert.match(html, /Abrir evidencia/);
});

test("does not render storage internals or automatic access references", () => {
  const html = renderToStaticMarkup(
    <EvidenceMetadataSection apiBaseUrl="https://api.example.test" detail={buildDetail()} />,
  );

  assert.doesNotMatch(html, /storageKey|storage_key/i);
  assert.doesNotMatch(html, /storageBucket|storage_bucket/i);
  assert.doesNotMatch(html, /storageProvider|storage_provider/i);
  assert.doesNotMatch(html, /etag/i);
  assert.doesNotMatch(html, /rawBytes|fileBytes|bytes/i);
  assert.doesNotMatch(html, /signedUrl|previewUrl|publicUrl/i);
  assert.doesNotMatch(html, /source-documents\/.*\/access/i);
});

test("renders a safe fallback when no evidence object exists", () => {
  const html = renderToStaticMarkup(
    <EvidenceMetadataSection
      apiBaseUrl="https://api.example.test"
      detail={buildDetail({
        storageStatus: "not_stored",
        evidence: {
          status: "not_stored",
          access: {
            available: false,
            reason: "secure_access_not_implemented",
          },
          objects: [],
        },
      })}
    />,
  );

  assert.match(html, /No stored evidence object is associated with this document yet/);
  assert.doesNotMatch(html, /Abrir evidencia/);
});

test("disables evidence access when storage is not stored", () => {
  const html = renderToStaticMarkup(
    <EvidenceMetadataSection
      apiBaseUrl="https://api.example.test"
      detail={buildDetail({
        processingStatus: "failed",
        storageStatus: "failed",
        evidence: {
          ...buildDetail().evidence,
          status: "failed",
        },
      })}
    />,
  );

  assert.match(html, /Storage status/);
  assert.match(html, /Failed/);
  assert.match(html, /disabled=""/);
  assert.match(html, /Evidence can be opened only after storage status is Stored/);
});
