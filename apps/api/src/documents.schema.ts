import { z } from "zod";
import { confirmExpenseBodySchema, recordPaymentBodySchema } from "./expenses.schema.js";
import {
  confirmSaleBodySchema,
  recordCollectionBodySchema,
  submitSaleProposalBodySchema,
} from "./sales.schema.js";

const mediaType = z.enum(["application/pdf", "image/jpeg", "image/png", "image/webp"]);
const classification = z.enum(["invoice", "transfer_receipt", "ticket"]);
const subjectType = z.enum(["sale", "expense", "collection", "payment", "commission_payment"]);

export const uploadFieldsSchema = z
  .object({
    documentId: z.uuid(),
    blobId: z.uuid(),
    classification,
    subjectType: subjectType.optional(),
    subjectId: z.uuid().optional(),
  })
  .strict()
  .refine((value) => (value.subjectType === undefined) === (value.subjectId === undefined));

const subjectSchema = z.object({
  type: subjectType,
  id: z.uuid(),
});

const receivedDocumentSchema = z.object({
  documentId: z.uuid(),
  storedBlobId: z.uuid(),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  byteSize: z.number().int().positive(),
  detectedMediaType: mediaType,
  classification,
  linkStatus: z.enum(["unlinked", "linked"]),
  duplicateOfDocumentId: z.uuid().nullable(),
  reviewItemId: z.uuid().nullable(),
  subject: subjectSchema.nullable(),
  financialMovementCreated: z.literal(false),
});

export const receiveDocumentResponseSchema = z.object({
  replayed: z.boolean(),
  commandId: z.uuid(),
  document: receivedDocumentSchema,
});

export const listedDocumentSchema = z.object({
  documentId: z.uuid(),
  originalFilename: z.string(),
  classification,
  detectedMediaType: mediaType,
  byteSize: z.string().regex(/^[1-9]\d*$/),
  linkStatus: z.enum(["unlinked", "linked"]),
  actorUserId: z.uuid(),
  receivedAt: z.string().min(1),
  duplicateOfDocumentId: z.uuid().nullable(),
  reviewItemId: z.uuid().nullable(),
  reviewStatus: z.enum(["pending", "linked", "discarded"]).nullable(),
});

export const listedDocumentsSchema = z.array(listedDocumentSchema);

const nullableText = z.string().max(200).nullable();
const nullableMinor = z.string().regex(/^\d+$/).nullable();

const extractedFieldsSchema = z
  .object({
    voucherType: nullableText,
    pointOfSale: nullableText,
    voucherNumber: nullableText,
    issueDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .nullable(),
    issuerName: nullableText,
    issuerCuit: nullableText,
    recipientName: nullableText,
    recipientCuit: nullableText,
    currency: z.literal("ARS").nullable(),
    netAmountMinor: nullableMinor,
    vatAmountMinor: nullableMinor,
    totalAmountMinor: nullableMinor,
    cae: nullableText,
    caeDueDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .nullable(),
    concept: nullableText,
    direction: z.enum(["issued", "received"]).nullable(),
  })
  .strict();

const extractionConflictSchema = z.union([
  z.object({ code: z.literal("ambiguous_party") }).strict(),
  z
    .object({
      code: z.literal("net_vat_total_mismatch"),
      netAmountMinor: z.string().regex(/^\d+$/),
      vatAmountMinor: z.string().regex(/^\d+$/),
      totalAmountMinor: z.string().regex(/^\d+$/),
    })
    .strict(),
]);

const extractionSchema = z
  .object({
    extractorKind: z.enum(["afip_pdf_local", "openai_compatible"]),
    modelName: z.string().nullable(),
    documentKind: z.enum(["invoice", "transfer", "receipt", "unknown"]),
    status: z.enum(["succeeded", "skipped", "failed"]),
    errorCode: z.string().nullable(),
    suggestedPartyId: z.uuid().nullable(),
    fields: extractedFieldsSchema,
    conflicts: z.array(extractionConflictSchema),
  })
  .strict();

export const pendingReviewSchema = z.object({
  reviewItemId: z.uuid(),
  documentId: z.uuid(),
  source: z.enum(["human_upload", "ai_proposal"]),
  classification,
  originalFilename: z.string(),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  byteSize: z.string().regex(/^[1-9]\d*$/),
  duplicateOfDocumentId: z.uuid().nullable(),
  processingStatus: z.enum(["received", "processing", "processed", "failed"]),
  extraction: extractionSchema.nullable(),
});

export const pendingReviewsSchema = z.array(pendingReviewSchema);

export const reprocessResponseSchema = z.object({
  replayed: z.boolean(),
  commandId: z.uuid(),
  document: z.object({
    documentId: z.uuid(),
    processingStatus: z.literal("received"),
    financialMovementCreated: z.literal(false),
  }),
});

export const linkReviewBodySchema = z
  .object({
    linkId: z.uuid(),
    subjectType,
    subjectId: z.uuid(),
  })
  .strict();

export const linkReviewResponseSchema = z.object({
  replayed: z.boolean(),
  commandId: z.uuid(),
  review: z.object({
    reviewItemId: z.uuid(),
    documentId: z.uuid(),
    status: z.literal("linked"),
    subject: subjectSchema,
    financialMovementCreated: z.literal(false),
  }),
});

export const discardReviewResponseSchema = z.object({
  replayed: z.boolean(),
  commandId: z.uuid(),
  review: z.object({
    reviewItemId: z.uuid(),
    documentId: z.uuid(),
    status: z.literal("discarded"),
    bytesRetained: z.literal(true),
  }),
});

export const createMovementBodySchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("sale_proposal"), proposal: submitSaleProposalBodySchema }).strict(),
  z.object({ kind: z.literal("sale"), linkId: z.uuid(), sale: confirmSaleBodySchema }).strict(),
  z
    .object({ kind: z.literal("expense"), linkId: z.uuid(), expense: confirmExpenseBodySchema })
    .strict(),
  z
    .object({
      kind: z.literal("collection"),
      linkId: z.uuid(),
      collection: recordCollectionBodySchema,
    })
    .strict(),
  z
    .object({ kind: z.literal("payment"), linkId: z.uuid(), payment: recordPaymentBodySchema })
    .strict(),
]);

export const movementResponseSchema = z.object({
  replayed: z.boolean(),
  linked: z.boolean(),
  kind: z.enum(["sale_proposal", "sale", "expense", "collection", "payment"]),
  subjectId: z.uuid(),
  reviewItemId: z.uuid(),
});
