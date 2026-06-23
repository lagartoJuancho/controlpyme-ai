import type { ExtractionResult } from "./extraction-results.ts";

const sourceDocumentId = "8e77d0d5-8121-4d2b-9f40-4a5bbf1c3d9a";
const sourceObjectId = "20d2dfe1-154f-4f32-9fc4-a85f93da82df";

export const receivedInvoiceExtractionExample = {
  schemaVersion: "extraction_result.v1",
  sourceDocumentId,
  sourceEvidence: {
    sourceDocumentId,
    objectId: sourceObjectId,
    objectRole: "original",
    pageNumber: 1,
  },
  documentType: "received_invoice",
  invoiceFiscalType: "factura_a",
  overallConfidence: 0.96,
  fields: [
    {
      key: "invoice_number",
      value: "0003-00001234",
      normalizedValue: "0003-00001234",
      confidence: 0.98,
      status: "extracted",
      sourceEvidenceRefs: [
        {
          sourceDocumentId,
          objectId: sourceObjectId,
          objectRole: "original",
          pageNumber: 1,
          boundingBox: {
            x: 0.62,
            y: 0.12,
            width: 0.18,
            height: 0.04,
          },
        },
      ],
    },
    {
      key: "total_amount",
      value: 121000,
      normalizedValue: 121000,
      confidence: 0.97,
      status: "extracted",
    },
  ],
  warnings: [],
  conflicts: [],
  missingFields: [],
  provider: {
    providerName: "example_provider",
    modelName: "example-model",
    promptVersion: "manual-upload-extraction-v1",
    adapterVersion: "contract-example",
    startedAt: "2026-06-23T08:00:00.000Z",
    completedAt: "2026-06-23T08:00:05.000Z",
  },
  rawOutputReference: {
    objectId: "bdc21989-1d7e-4a8e-8354-cd6b0ec840bb",
    storageProvider: "memory",
    contentType: "application/json",
    checksum: "sha256:example",
    capturedAt: "2026-06-23T08:00:05.000Z",
  },
  extractedAt: "2026-06-23T08:00:05.000Z",
} satisfies ExtractionResult;

export const conflictingExtractionExample = {
  schemaVersion: "extraction_result.v1",
  sourceDocumentId,
  sourceEvidence: {
    sourceDocumentId,
    objectId: sourceObjectId,
    objectRole: "original",
  },
  documentType: "unknown",
  invoiceFiscalType: null,
  overallConfidence: 0.72,
  fields: [
    {
      key: "counterparty_name",
      value: null,
      confidence: null,
      status: "conflicting",
      candidates: [
        {
          value: "Proveedor Uno SA",
          confidence: 0.72,
          reason: "Visible header text.",
        },
        {
          value: "Proveedor Uno SRL",
          confidence: 0.69,
          reason: "Footer tax identity text.",
        },
      ],
    },
    {
      key: "invoice_number",
      value: null,
      confidence: null,
      status: "missing",
    },
  ],
  warnings: [
    {
      code: "low_overall_confidence",
      message: "Overall confidence is below the review-required threshold.",
      severity: "blocking",
    },
  ],
  conflicts: [
    {
      fieldKey: "counterparty_name",
      message: "Multiple counterparty names were detected with similar confidence.",
      candidates: [
        {
          value: "Proveedor Uno SA",
          confidence: 0.72,
        },
        {
          value: "Proveedor Uno SRL",
          confidence: 0.69,
        },
      ],
    },
  ],
  missingFields: ["invoice_number"],
  provider: {
    providerName: "example_provider",
    modelName: "example-model",
    promptVersion: "manual-upload-extraction-v1",
  },
  rawOutputReference: null,
  extractedAt: "2026-06-23T08:01:00.000Z",
} satisfies ExtractionResult;

export const extractionResultExamples = [
  receivedInvoiceExtractionExample,
  conflictingExtractionExample,
] satisfies ExtractionResult[];

