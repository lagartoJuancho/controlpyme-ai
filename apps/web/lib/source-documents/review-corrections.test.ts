import assert from "node:assert/strict";
import test from "node:test";

import {
  buildReviewCorrectionEndpoint,
  buildReviewCorrectionFieldsFromFormData,
  canCorrectReview,
  saveSourceDocumentReviewCorrection,
} from "./review-corrections";

const SOURCE_DOCUMENT_ID = "11111111-1111-4111-8111-111111111111";

test("builds the explicit review correction endpoint", () => {
  assert.equal(
    buildReviewCorrectionEndpoint("https://api.example.test/", SOURCE_DOCUMENT_ID),
    `https://api.example.test/source-documents/${SOURCE_DOCUMENT_ID}/review/corrections`,
  );
});

test("allows review correction only for review statuses", () => {
  assert.equal(canCorrectReview("review_required"), true);
  assert.equal(canCorrectReview("review_recommended"), true);
  assert.equal(canCorrectReview("processed"), false);
  assert.equal(canCorrectReview("stored"), false);
  assert.equal(canCorrectReview("failed"), false);
  assert.equal(canCorrectReview("rejected"), false);
});

test("builds correction fields from form data", () => {
  const formData = new FormData();
  formData.set("documentType", " received_invoice ");
  formData.set("invoiceFiscalType", "factura_a");
  formData.set("invoiceNumber", " 0003-00001234 ");
  formData.set("documentDate", "2026-06-20");
  formData.set("counterpartyName", " Proveedor Uno SA ");
  formData.set("counterpartyTaxId", "");
  formData.set("totalAmount", "121000.50");
  formData.set("currency", " ars ");

  assert.deepEqual(buildReviewCorrectionFieldsFromFormData(formData), {
    documentType: "received_invoice",
    invoiceFiscalType: "factura_a",
    invoiceNumber: "0003-00001234",
    documentDate: "2026-06-20",
    counterpartyName: "Proveedor Uno SA",
    counterpartyTaxId: null,
    totalAmount: 121000.5,
    currency: "ARS",
  });
});

test("posts review correction payload", async () => {
  const fetchCalls: Array<{ input: RequestInfo | URL; init?: RequestInit }> = [];
  const result = await saveSourceDocumentReviewCorrection({
    apiBaseUrl: "https://api.example.test",
    correctionReason: "verified",
    fetchDocument: async (input, init) => {
      fetchCalls.push({ input, init });
      return Response.json({
        id: "22222222-2222-4222-8222-222222222222",
        sourceDocumentId: SOURCE_DOCUMENT_ID,
        correctionVersion: 1,
        correctedByUserId: "33333333-3333-4333-8333-333333333333",
        correctedAt: "2026-06-23T06:20:00Z",
        correctionReason: "verified",
        schemaVersion: "source_document_review_correction.v1",
        correctedResult: { fields: { invoiceNumber: "0003-00001234" } },
        fieldChanges: {
          invoiceNumber: {
            previousValue: null,
            newValue: "0003-00001234",
          },
        },
        baseExtractionReference: null,
        auditEventName: "review_correction_applied",
      });
    },
    fields: {
      documentType: "received_invoice",
      invoiceFiscalType: "factura_a",
      invoiceNumber: "0003-00001234",
      documentDate: null,
      counterpartyName: null,
      counterpartyTaxId: null,
      totalAmount: 121000,
      currency: "ARS",
    },
    sourceDocumentId: SOURCE_DOCUMENT_ID,
  });

  assert.equal(result.status, "saved");
  assert.equal(result.correction?.auditEventName, "review_correction_applied");
  assert.equal(fetchCalls[0]?.input, `https://api.example.test/source-documents/${SOURCE_DOCUMENT_ID}/review/corrections`);
  assert.deepEqual(fetchCalls[0]?.init, {
    body: JSON.stringify({
      correctionReason: "verified",
      fields: {
        documentType: "received_invoice",
        invoiceFiscalType: "factura_a",
        invoiceNumber: "0003-00001234",
        documentDate: null,
        counterpartyName: null,
        counterpartyTaxId: null,
        totalAmount: 121000,
        currency: "ARS",
      },
    }),
    headers: {
      "Content-Type": "application/json",
    },
    method: "POST",
  });
});

test("maps review correction response failures", async () => {
  assert.equal(
    (
      await saveSourceDocumentReviewCorrection({
        apiBaseUrl: null,
        fields: {
          documentType: null,
          invoiceFiscalType: null,
          invoiceNumber: null,
          documentDate: null,
          counterpartyName: null,
          counterpartyTaxId: null,
          totalAmount: null,
          currency: null,
        },
        sourceDocumentId: SOURCE_DOCUMENT_ID,
      })
    ).status,
    "not_configured",
  );

  for (const [responseStatus, expectedStatus] of [
    [404, "not_found"],
    [409, "invalid_status"],
    [500, "request_failed"],
  ] as const) {
    assert.equal(
      (
        await saveSourceDocumentReviewCorrection({
          apiBaseUrl: "https://api.example.test",
          fetchDocument: async () => new Response(null, { status: responseStatus }),
          fields: {
            documentType: null,
            invoiceFiscalType: null,
            invoiceNumber: null,
            documentDate: null,
            counterpartyName: null,
            counterpartyTaxId: null,
            totalAmount: null,
            currency: null,
          },
          sourceDocumentId: SOURCE_DOCUMENT_ID,
        })
      ).status,
      expectedStatus,
    );
  }
});
