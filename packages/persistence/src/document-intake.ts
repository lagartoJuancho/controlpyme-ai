/**
 * Manual document intake and the review queue (EP-14-014 slice).
 *
 * A receipt stores immutable bytes outside PostgreSQL and records a Document.
 * Attaching it to an existing sale, expense, collection or payment links it.
 * An unlinked receipt stays pending for an admin or operator to link or discard.
 * The same bytes can be received again: the blob is reused and the new receipt
 * points at the first one. An AI proposal can use the same review row later;
 * this command only opens human uploads. It does not create a financial movement.
 */
import { createHash, randomUUID } from "node:crypto";
import type pg from "pg";
import { CommandInputError, executeCommand, type CommandSuccess } from "./command-runtime.js";
import type {
  ExtractedDocumentFields,
  ExtractionConflict,
  ExtractionDocumentKind,
  ExtractorKind,
} from "./document-extraction.js";
import { storageKey, type BlobStore } from "./storage.js";
import { withTenantDbContext } from "./tenant-db-context.js";

export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;

const MEDIA_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"] as const;
const CLASSIFICATIONS = ["invoice", "transfer_receipt", "ticket"] as const;
const SUBJECT_TYPES = ["sale", "expense", "collection", "payment", "commission_payment"] as const;
const UPLOAD_ROLES = ["ADMIN", "OPERATOR", "OWNER", "SELLER"] as const;
const REVIEW_ROLES = ["ADMIN", "OPERATOR"] as const;

export type DocumentMediaType = (typeof MEDIA_TYPES)[number];
export type DocumentClassification = (typeof CLASSIFICATIONS)[number];
export type DocumentSubjectType = (typeof SUBJECT_TYPES)[number];

export class DocumentIntakeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DocumentIntakeError";
  }
}

export class DocumentNotFoundError extends DocumentIntakeError {
  constructor() {
    super("document is not visible");
    this.name = "DocumentNotFoundError";
  }
}

type CommandIdentity = {
  readonly workspaceId: string;
  readonly actorId?: string;
  readonly idempotencyKey: string;
  readonly commandId: string;
  readonly correlationId: string;
  readonly causationId?: string;
};

export type DocumentSubject = {
  readonly type: DocumentSubjectType;
  readonly id: string;
};

export type DocumentChannel = "web" | "telegram";

export type DocumentReception = CommandIdentity & {
  readonly documentId: string;
  readonly blobId: string;
  readonly originalFilename: string;
  readonly declaredMediaType: string;
  readonly classification: string;
  readonly bytes: Uint8Array;
  readonly storage: BlobStore;
  readonly channel?: DocumentChannel;
  /** Text a chat user sent with the file (Telegram caption). Kept for the chat flows. */
  readonly channelCaption?: string | null;
  readonly subject?: DocumentSubject;
  /** Telegram passes its own list (it includes ACCOUNTANT). Web keeps UPLOAD_ROLES. */
  readonly allowedRoles?: readonly string[];
};

export type ReceivedDocument = {
  readonly documentId: string;
  readonly storedBlobId: string;
  readonly sha256: string;
  readonly byteSize: number;
  readonly detectedMediaType: DocumentMediaType;
  readonly classification: DocumentClassification;
  readonly linkStatus: "unlinked" | "linked";
  readonly duplicateOfDocumentId: string | null;
  readonly reviewItemId: string | null;
  readonly subject: DocumentSubject | null;
  readonly financialMovementCreated: false;
};

export type DocumentLinking = CommandIdentity & {
  readonly reviewItemId: string;
  readonly linkId: string;
  readonly subject: DocumentSubject;
  readonly allowedRoles?: readonly string[];
};

export type DocumentUnlinking = CommandIdentity & {
  readonly documentId: string;
  readonly saleId: string;
  readonly allowedRoles?: readonly string[];
};

export type UnlinkedDocument = {
  readonly documentId: string;
  readonly reviewItemId: string;
  readonly status: "pending";
  readonly financialMovementCreated: false;
};

export type LinkedDocumentReview = {
  readonly reviewItemId: string;
  readonly documentId: string;
  readonly status: "linked";
  readonly subject: DocumentSubject;
  readonly financialMovementCreated: false;
};

export type DocumentDiscard = CommandIdentity & {
  readonly reviewItemId: string;
};

export type DiscardedDocumentReview = {
  readonly reviewItemId: string;
  readonly documentId: string;
  readonly status: "discarded";
  readonly bytesRetained: true;
};

export type DocumentProcessingStatus = "received" | "processing" | "processed" | "failed";

export type DocumentExtractionView = {
  readonly extractorKind: ExtractorKind;
  readonly modelName: string | null;
  readonly documentKind: ExtractionDocumentKind;
  readonly status: "succeeded" | "skipped" | "failed";
  readonly errorCode: string | null;
  readonly suggestedPartyId: string | null;
  readonly fields: ExtractedDocumentFields;
  readonly conflicts: readonly ExtractionConflict[];
};

export type PendingDocumentReview = {
  readonly reviewItemId: string;
  readonly documentId: string;
  readonly source: "human_upload" | "ai_proposal";
  readonly classification: DocumentClassification;
  readonly originalFilename: string;
  readonly sha256: string;
  readonly byteSize: string;
  readonly duplicateOfDocumentId: string | null;
  readonly processingStatus: DocumentProcessingStatus;
  readonly extraction: DocumentExtractionView | null;
};

export type ListedDocument = {
  readonly documentId: string;
  readonly originalFilename: string;
  readonly classification: DocumentClassification;
  readonly detectedMediaType: DocumentMediaType;
  readonly byteSize: string;
  readonly linkStatus: "unlinked" | "linked";
  readonly actorUserId: string;
  readonly receivedAt: string;
  readonly duplicateOfDocumentId: string | null;
  readonly reviewItemId: string | null;
  readonly reviewStatus: "pending" | "linked" | "discarded" | null;
};

export type StoredDocumentFile = {
  readonly documentId: string;
  readonly originalFilename: string;
  readonly mediaType: DocumentMediaType;
  readonly bytes: Uint8Array;
};

export async function receiveDocument(
  pool: pg.Pool,
  input: DocumentReception,
): Promise<CommandSuccess<ReceivedDocument>> {
  const actorId = requireActor(input.actorId);
  const documentId = requireToken(input.documentId, "documentId");
  const blobId = requireToken(input.blobId, "blobId");
  const filename = requireFilename(input.originalFilename);
  const classification = requireClassification(input.classification);
  const declared = requireMediaType(input.declaredMediaType, "declaredMediaType");
  const detected = inspectBytes(input.bytes, declared);
  const sha256 = createHash("sha256").update(input.bytes).digest("hex");
  const subject = input.subject === undefined ? null : requireSubject(input.subject);
  const channel = input.channel ?? "web";
  const caption = normalizeCaption(input.channelCaption);
  await input.storage.putImmutable(storageKey(input.workspaceId, sha256), input.bytes);
  const payload = {
    documentId,
    sha256,
    byteSize: input.bytes.byteLength,
    declaredMediaType: declared,
    detectedMediaType: detected,
    classification,
    originalFilename: filename,
    subject,
  };
  return executeCommand(
    pool,
    command(input, actorId, {
      scope: "documents.receive",
      action: "documents.document.receive",
      subjectType: "document",
      subjectId: documentId,
      outboxType: "documents.document.received",
      payload,
    }),
    async (client) => {
      const role = await requireMembership(
        client,
        input.workspaceId,
        actorId,
        input.allowedRoles ?? UPLOAD_ROLES,
      );
      if (subject !== null) {
        await assertSubject(client, input.workspaceId, actorId, role, subject);
      }
      const storedBlobId = await upsertBlob(client, {
        workspaceId: input.workspaceId,
        blobId,
        sha256,
        byteSize: input.bytes.byteLength,
        detected,
      });
      await client.query(
        `INSERT INTO documents.document (
           workspace_id, id, stored_blob_id, original_filename, declared_media_type,
           classification, processing_status, link_status, channel, actor_user_id,
           channel_caption
         ) VALUES ($1, $2, $3, $4, $5, $6, 'received', $7, $8, $9, $10)`,
        [
          input.workspaceId,
          documentId,
          storedBlobId,
          filename,
          declared,
          classification,
          subject === null ? "unlinked" : "linked",
          channel,
          actorId,
          caption,
        ],
      );
      const duplicateOfDocumentId = await markDuplicate(
        client,
        input.workspaceId,
        documentId,
        storedBlobId,
      );
      let reviewItemId: string | null = null;
      if (subject === null) {
        reviewItemId = randomUUID();
        await client.query(
          `INSERT INTO documents.review_item (workspace_id, id, document_id, status, source)
           VALUES ($1, $2, $3, 'pending', 'human_upload')`,
          [input.workspaceId, reviewItemId, documentId],
        );
      } else {
        await insertLink(client, {
          workspaceId: input.workspaceId,
          linkId: randomUUID(),
          documentId,
          subject,
          actorId,
        });
      }
      return {
        documentId,
        storedBlobId,
        sha256,
        byteSize: input.bytes.byteLength,
        detectedMediaType: detected,
        classification,
        linkStatus: subject === null ? "unlinked" : "linked",
        duplicateOfDocumentId,
        reviewItemId,
        subject,
        financialMovementCreated: false,
      };
    },
  );
}

export async function linkDocumentReview(
  pool: pg.Pool,
  input: DocumentLinking,
): Promise<CommandSuccess<LinkedDocumentReview>> {
  const actorId = requireActor(input.actorId);
  const reviewItemId = requireToken(input.reviewItemId, "reviewItemId");
  const linkId = requireToken(input.linkId, "linkId");
  const subject = requireSubject(input.subject);
  const payload = { reviewItemId, linkId, subject };
  return executeCommand(
    pool,
    command(input, actorId, {
      scope: "documents.review",
      action: "documents.review.link",
      subjectType: "document_review",
      subjectId: reviewItemId,
      outboxType: "documents.review.linked",
      payload,
    }),
    async (client) => {
      await requireMembership(
        client,
        input.workspaceId,
        actorId,
        input.allowedRoles ?? REVIEW_ROLES,
      );
      const documentId = await lockPendingReview(client, input.workspaceId, reviewItemId);
      await assertSubject(client, input.workspaceId, actorId, "ADMIN", subject);
      await insertLink(client, {
        workspaceId: input.workspaceId,
        linkId,
        documentId,
        subject,
        actorId,
      });
      await client.query(
        `UPDATE documents.document SET link_status = 'linked'
         WHERE workspace_id = $1 AND id = $2`,
        [input.workspaceId, documentId],
      );
      const resolved = await client.query(
        `UPDATE documents.review_item
         SET status = 'linked', subject_type = $3, subject_id = $4,
             resolved_by_user_id = $5, resolved_at = now()
         WHERE workspace_id = $1 AND id = $2 AND status = 'pending'`,
        [input.workspaceId, reviewItemId, subject.type, subject.id, actorId],
      );
      if ((resolved.rowCount ?? 0) !== 1) {
        throw new DocumentIntakeError("review item is no longer pending");
      }
      return {
        reviewItemId,
        documentId,
        status: "linked",
        subject,
        financialMovementCreated: false,
      };
    },
  );
}

/**
 * Undoes a receipt linked to a sale by a match. The link row goes, the receipt
 * becomes unlinked again and its review item returns to pending. The bytes stay.
 */
export async function unlinkDocumentFromSale(
  pool: pg.Pool,
  input: DocumentUnlinking,
): Promise<CommandSuccess<UnlinkedDocument>> {
  const actorId = requireActor(input.actorId);
  const documentId = requireToken(input.documentId, "documentId");
  const saleId = requireToken(input.saleId, "saleId");
  return executeCommand(
    pool,
    command(input, actorId, {
      scope: "documents.review",
      action: "documents.review.unlink",
      subjectType: "document",
      subjectId: documentId,
      outboxType: "documents.review.unlinked",
      payload: { documentId, saleId },
    }),
    async (client) => {
      await requireMembership(
        client,
        input.workspaceId,
        actorId,
        input.allowedRoles ?? REVIEW_ROLES,
      );
      const link = await client.query(
        `DELETE FROM documents.document_sale_link
         WHERE workspace_id = $1 AND document_id = $2 AND subject_id = $3
         RETURNING id`,
        [input.workspaceId, documentId, saleId],
      );
      if ((link.rowCount ?? 0) !== 1) {
        throw new DocumentIntakeError("el comprobante no está vinculado a esa venta");
      }
      await client.query(
        `UPDATE documents.document SET link_status = 'unlinked'
         WHERE workspace_id = $1 AND id = $2`,
        [input.workspaceId, documentId],
      );
      const reopened = await client.query<{ id: string }>(
        `UPDATE documents.review_item
         SET status = 'pending', subject_type = NULL, subject_id = NULL,
             resolved_by_user_id = NULL, resolved_at = NULL
         WHERE workspace_id = $1 AND document_id = $2 AND status = 'linked'
         RETURNING id::text AS id`,
        [input.workspaceId, documentId],
      );
      const reviewItemId = reopened.rows[0]?.id;
      if ((reopened.rowCount ?? 0) !== 1 || reviewItemId === undefined) {
        throw new DocumentIntakeError("the linked review item is not readable");
      }
      return {
        documentId,
        reviewItemId,
        status: "pending",
        financialMovementCreated: false,
      };
    },
  );
}

export async function discardDocumentReview(
  pool: pg.Pool,
  input: DocumentDiscard,
): Promise<CommandSuccess<DiscardedDocumentReview>> {
  const actorId = requireActor(input.actorId);
  const reviewItemId = requireToken(input.reviewItemId, "reviewItemId");
  return executeCommand(
    pool,
    command(input, actorId, {
      scope: "documents.review",
      action: "documents.review.discard",
      subjectType: "document_review",
      subjectId: reviewItemId,
      outboxType: "documents.review.discarded",
      payload: { reviewItemId },
    }),
    async (client) => {
      await requireMembership(client, input.workspaceId, actorId, REVIEW_ROLES);
      const documentId = await lockPendingReview(client, input.workspaceId, reviewItemId);
      const resolved = await client.query(
        `UPDATE documents.review_item
         SET status = 'discarded', resolved_by_user_id = $3, resolved_at = now()
         WHERE workspace_id = $1 AND id = $2 AND status = 'pending'`,
        [input.workspaceId, reviewItemId, actorId],
      );
      if ((resolved.rowCount ?? 0) !== 1) {
        throw new DocumentIntakeError("review item is no longer pending");
      }
      return { reviewItemId, documentId, status: "discarded", bytesRetained: true };
    },
  );
}

export async function listPendingDocumentReviews(
  pool: pg.Pool,
  workspaceId: string,
): Promise<PendingDocumentReview[]> {
  return withTenantDbContext(
    pool,
    { tenantContext: { workspaceId }, readOnly: true },
    async (client) => {
      const result = await client.query<{
        review_item_id: string;
        document_id: string;
        source: "human_upload" | "ai_proposal";
        classification: DocumentClassification;
        original_filename: string;
        sha256: string;
        byte_size: string;
        duplicate_of_document_id: string | null;
        processing_status: string;
        extractor_kind: string | null;
        model_name: string | null;
        document_kind: string | null;
        extraction_status: string | null;
        error_code: string | null;
        extracted_json: unknown;
        conflicts_json: unknown;
        suggested_party_id: string | null;
      }>(
        `SELECT review.id::text AS review_item_id,
                document.id::text AS document_id,
                review.source,
                document.classification,
                document.original_filename,
                blob.sha256,
                blob.byte_size::text AS byte_size,
                document.duplicate_of_document_id::text AS duplicate_of_document_id,
                document.processing_status,
                extraction.extractor_kind,
                extraction.model_name,
                extraction.document_kind,
                extraction.status AS extraction_status,
                extraction.error_code,
                extraction.extracted_json,
                extraction.conflicts_json,
                extraction.suggested_party_id::text AS suggested_party_id
         FROM documents.review_item AS review
         JOIN documents.document AS document
           ON document.workspace_id = review.workspace_id AND document.id = review.document_id
         JOIN documents.stored_blob AS blob
           ON blob.workspace_id = document.workspace_id AND blob.id = document.stored_blob_id
         LEFT JOIN LATERAL (
           SELECT extractor_kind, model_name, document_kind, status, error_code,
                  extracted_json, conflicts_json, suggested_party_id
           FROM documents.document_extraction AS extraction
           WHERE extraction.workspace_id = document.workspace_id
             AND extraction.document_id = document.id
           ORDER BY extraction.created_at DESC, extraction.id DESC
           LIMIT 1
         ) AS extraction ON true
         WHERE review.workspace_id = $1 AND review.status = 'pending'
         ORDER BY document.received_at, review.id`,
        [workspaceId],
      );
      return result.rows.map((row) => ({
        reviewItemId: row.review_item_id,
        documentId: row.document_id,
        source: row.source,
        classification: row.classification,
        originalFilename: row.original_filename,
        sha256: row.sha256,
        byteSize: row.byte_size,
        duplicateOfDocumentId: row.duplicate_of_document_id,
        processingStatus: requireProcessingStatus(row.processing_status),
        extraction: extractionView(row),
      }));
    },
  );
}

export async function listDocuments(
  pool: pg.Pool,
  workspaceId: string,
  actorUserId: string | null,
): Promise<ListedDocument[]> {
  return withTenantDbContext(
    pool,
    { tenantContext: { workspaceId }, readOnly: true },
    async (client) => {
      const result = await client.query<{
        document_id: string;
        original_filename: string;
        classification: string;
        detected_media_type: string;
        byte_size: string;
        link_status: string;
        actor_user_id: string;
        received_at: string;
        duplicate_of_document_id: string | null;
        review_item_id: string | null;
        review_status: string | null;
      }>(
        `SELECT document.id::text AS document_id,
                document.original_filename,
                document.classification,
                blob.detected_media_type,
                blob.byte_size::text AS byte_size,
                document.link_status,
                document.actor_user_id::text AS actor_user_id,
                document.received_at::text AS received_at,
                document.duplicate_of_document_id::text AS duplicate_of_document_id,
                review.id::text AS review_item_id,
                review.status AS review_status
         FROM documents.document AS document
         JOIN documents.stored_blob AS blob
           ON blob.workspace_id = document.workspace_id AND blob.id = document.stored_blob_id
         LEFT JOIN documents.review_item AS review
           ON review.workspace_id = document.workspace_id AND review.document_id = document.id
         WHERE document.workspace_id = $1
           AND ($2::uuid IS NULL OR document.actor_user_id = $2::uuid)
         ORDER BY document.received_at, document.id`,
        [workspaceId, actorUserId],
      );
      return result.rows.map((row) => ({
        documentId: row.document_id,
        originalFilename: row.original_filename,
        classification: requireClassification(row.classification),
        detectedMediaType: requireMediaType(row.detected_media_type, "detectedMediaType"),
        byteSize: row.byte_size,
        linkStatus: requireLinkStatus(row.link_status),
        actorUserId: row.actor_user_id,
        receivedAt: row.received_at,
        duplicateOfDocumentId: row.duplicate_of_document_id,
        reviewItemId: row.review_item_id,
        reviewStatus: row.review_status === null ? null : requireReviewStatus(row.review_status),
      }));
    },
  );
}

export async function readDocumentFile(
  pool: pg.Pool,
  storage: BlobStore,
  workspaceId: string,
  documentId: string,
  actorUserId: string | null,
): Promise<StoredDocumentFile> {
  const id = requireToken(documentId, "documentId");
  const located = await withTenantDbContext(
    pool,
    { tenantContext: { workspaceId }, readOnly: true },
    async (client) => {
      const result = await client.query<{
        storage_key: string;
        detected_media_type: string;
        original_filename: string;
      }>(
        `SELECT blob.storage_key, blob.detected_media_type, document.original_filename
         FROM documents.document AS document
         JOIN documents.stored_blob AS blob
           ON blob.workspace_id = document.workspace_id AND blob.id = document.stored_blob_id
         WHERE document.workspace_id = $1 AND document.id = $2
           AND ($3::uuid IS NULL OR document.actor_user_id = $3::uuid)`,
        [workspaceId, id, actorUserId],
      );
      return result.rows[0];
    },
  );
  if (located === undefined) {
    throw new DocumentNotFoundError();
  }
  return {
    documentId: id,
    originalFilename: located.original_filename,
    mediaType: requireMediaType(located.detected_media_type, "detectedMediaType"),
    bytes: await storage.read(located.storage_key),
  };
}

function requireLinkStatus(value: string): "unlinked" | "linked" {
  if (value === "unlinked" || value === "linked") {
    return value;
  }
  throw new DocumentIntakeError("document link status is not readable");
}

function requireProcessingStatus(value: string): DocumentProcessingStatus {
  if (
    value === "received" ||
    value === "processing" ||
    value === "processed" ||
    value === "failed"
  ) {
    return value;
  }
  throw new DocumentIntakeError("document processing status is not readable");
}

function extractionView(row: {
  extractor_kind: string | null;
  model_name: string | null;
  document_kind: string | null;
  extraction_status: string | null;
  error_code: string | null;
  extracted_json: unknown;
  conflicts_json: unknown;
  suggested_party_id: string | null;
}): DocumentExtractionView | null {
  if (row.extraction_status === null || row.extractor_kind === null || row.document_kind === null) {
    return null;
  }
  if (row.extractor_kind !== "afip_pdf_local" && row.extractor_kind !== "openai_compatible") {
    throw new DocumentIntakeError("extraction kind is not readable");
  }
  if (
    row.document_kind !== "invoice" &&
    row.document_kind !== "transfer" &&
    row.document_kind !== "receipt" &&
    row.document_kind !== "unknown"
  ) {
    throw new DocumentIntakeError("extraction document kind is not readable");
  }
  if (
    row.extraction_status !== "succeeded" &&
    row.extraction_status !== "skipped" &&
    row.extraction_status !== "failed"
  ) {
    throw new DocumentIntakeError("extraction status is not readable");
  }
  return {
    extractorKind: row.extractor_kind,
    modelName: row.model_name,
    documentKind: row.document_kind,
    status: row.extraction_status,
    errorCode: row.error_code,
    suggestedPartyId: row.suggested_party_id,
    fields: requireFields(row.extracted_json),
    conflicts: requireConflicts(row.conflicts_json),
  };
}

export function requireFields(value: unknown): ExtractedDocumentFields {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new DocumentIntakeError("extraction fields are not readable");
  }
  const record = value as Record<string, unknown>;
  return {
    voucherType: nullableText(record.voucherType),
    pointOfSale: nullableText(record.pointOfSale),
    voucherNumber: nullableText(record.voucherNumber),
    issueDate: nullableText(record.issueDate),
    issuerName: nullableText(record.issuerName),
    issuerCuit: nullableText(record.issuerCuit),
    recipientName: nullableText(record.recipientName),
    recipientCuit: nullableText(record.recipientCuit),
    currency: record.currency === null || record.currency === "ARS" ? record.currency : null,
    netAmountMinor: nullableMinor(record.netAmountMinor),
    vatAmountMinor: nullableMinor(record.vatAmountMinor),
    totalAmountMinor: nullableMinor(record.totalAmountMinor),
    cae: nullableText(record.cae),
    caeDueDate: nullableText(record.caeDueDate),
    concept: nullableText(record.concept),
    direction:
      record.direction === null || record.direction === "issued" || record.direction === "received"
        ? record.direction
        : null,
    ...visionFields(record),
  };
}

/** Optional vision keys. Older rows have none of them and read back unchanged. */
function visionFields(record: Record<string, unknown>): Partial<ExtractedDocumentFields> {
  const out: Record<string, string | null> = {};
  if (record.paymentKind === "bank_transfer" || record.paymentKind === "check") {
    out.paymentKind = record.paymentKind;
  }
  if (record.transferDirection === "incoming" || record.transferDirection === "outgoing") {
    out.transferDirection = record.transferDirection;
  }
  for (const key of [
    "senderName",
    "cbuOrAlias",
    "operationNumber",
    "bankName",
    "checkNumber",
    "checkDueDate",
  ] as const) {
    const value = nullableText(record[key]);
    if (value !== null) {
      out[key] = value;
    }
  }
  return out as Partial<ExtractedDocumentFields>;
}

function requireConflicts(value: unknown): ExtractionConflict[] {
  if (!Array.isArray(value)) {
    throw new DocumentIntakeError("extraction conflicts are not readable");
  }
  return value.map((item) => {
    if (item === null || typeof item !== "object" || Array.isArray(item)) {
      throw new DocumentIntakeError("extraction conflicts are not readable");
    }
    const record = item as Record<string, unknown>;
    if (record.code === "ambiguous_party") {
      return { code: "ambiguous_party" };
    }
    if (record.code !== "net_vat_total_mismatch") {
      throw new DocumentIntakeError("extraction conflicts are not readable");
    }
    const net = nullableMinor(record.netAmountMinor);
    const vat = nullableMinor(record.vatAmountMinor);
    const total = nullableMinor(record.totalAmountMinor);
    if (net === null || vat === null || total === null) {
      throw new DocumentIntakeError("extraction conflicts are not readable");
    }
    return {
      code: "net_vat_total_mismatch",
      netAmountMinor: net,
      vatAmountMinor: vat,
      totalAmountMinor: total,
    };
  });
}

function nullableText(value: unknown): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value !== "string" || value.length > 200) {
    throw new DocumentIntakeError("extraction fields are not readable");
  }
  return value;
}

function nullableMinor(value: unknown): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value !== "string" || !/^\d+$/.test(value)) {
    throw new DocumentIntakeError("extraction fields are not readable");
  }
  return value;
}

function requireReviewStatus(value: string): "pending" | "linked" | "discarded" {
  if (value === "pending" || value === "linked" || value === "discarded") {
    return value;
  }
  throw new DocumentIntakeError("review status is not readable");
}

function command(
  input: CommandIdentity,
  actorId: string,
  fields: {
    scope: string;
    action: string;
    subjectType: string;
    subjectId: string;
    outboxType: string;
    payload: unknown;
  },
) {
  return {
    workspaceId: input.workspaceId,
    actorId,
    idempotencyKey: input.idempotencyKey,
    commandId: input.commandId,
    correlationId: input.correlationId,
    ...(input.causationId === undefined ? {} : { causationId: input.causationId }),
    ...fields,
  };
}

async function requireMembership(
  client: pg.PoolClient,
  workspaceId: string,
  actorId: string,
  roles: readonly string[],
): Promise<string> {
  const actor = await client.query<{ role: string }>(
    `SELECT role::text AS role FROM access.membership
     WHERE workspace_id = $1 AND user_id = $2 AND status = 'ACTIVE' AND role::text = ANY($3::text[])`,
    [workspaceId, actorId, roles],
  );
  const role = actor.rows[0]?.role;
  if ((actor.rowCount ?? 0) !== 1 || role === undefined) {
    throw new DocumentIntakeError(`only an active ${roles.join(" or ").toLowerCase()} can do this`);
  }
  return role;
}

async function assertSubject(
  client: pg.PoolClient,
  workspaceId: string,
  actorId: string,
  role: string,
  subject: DocumentSubject,
): Promise<void> {
  if (role === "SELLER" && subject.type !== "sale") {
    throw new DocumentIntakeError("a seller can attach a receipt only to their own sale");
  }
  const found = await client.query<{ seller_party_id: string | null }>(
    subjectLookup(subject.type),
    [workspaceId, subject.id],
  );
  if ((found.rowCount ?? 0) !== 1) {
    throw new DocumentIntakeError("the operation is not in this workspace");
  }
  if (role !== "SELLER") {
    return;
  }
  const sellerPartyId = found.rows[0]?.seller_party_id;
  const seller = await client.query(
    `SELECT 1 FROM parties.seller
     WHERE workspace_id = $1 AND party_id = $2 AND user_id = $3`,
    [workspaceId, sellerPartyId, actorId],
  );
  if ((seller.rowCount ?? 0) !== 1) {
    throw new DocumentIntakeError("a seller can attach a receipt only to their own sale");
  }
}

function subjectLookup(type: DocumentSubjectType): string {
  if (type === "sale") {
    return `SELECT seller_party_id::text AS seller_party_id FROM sales.sale WHERE workspace_id = $1 AND id = $2`;
  }
  if (type === "expense") {
    return `SELECT NULL::text AS seller_party_id FROM expenses.expense WHERE workspace_id = $1 AND id = $2`;
  }
  if (type === "collection") {
    return `SELECT NULL::text AS seller_party_id FROM treasury.collection WHERE workspace_id = $1 AND id = $2`;
  }
  if (type === "commission_payment") {
    return `SELECT NULL::text AS seller_party_id FROM commissions.commission_payment WHERE workspace_id = $1 AND id = $2`;
  }
  return `SELECT NULL::text AS seller_party_id FROM treasury.payment WHERE workspace_id = $1 AND id = $2`;
}

async function upsertBlob(
  client: pg.PoolClient,
  input: {
    workspaceId: string;
    blobId: string;
    sha256: string;
    byteSize: number;
    detected: DocumentMediaType;
  },
): Promise<string> {
  await client.query(
    `INSERT INTO documents.stored_blob (
       workspace_id, id, sha256, byte_size, detected_media_type, storage_key
     ) VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (workspace_id, sha256) DO NOTHING`,
    [
      input.workspaceId,
      input.blobId,
      input.sha256,
      input.byteSize,
      input.detected,
      storageKey(input.workspaceId, input.sha256),
    ],
  );
  const stored = await client.query<{ id: string }>(
    `SELECT id::text AS id FROM documents.stored_blob
     WHERE workspace_id = $1 AND sha256 = $2`,
    [input.workspaceId, input.sha256],
  );
  const id = stored.rows[0]?.id;
  if (id === undefined) {
    throw new DocumentIntakeError("the stored blob is missing");
  }
  return id;
}

async function markDuplicate(
  client: pg.PoolClient,
  workspaceId: string,
  documentId: string,
  storedBlobId: string,
): Promise<string | null> {
  const prior = await client.query<{ id: string }>(
    `SELECT id::text AS id FROM documents.document
     WHERE workspace_id = $1 AND stored_blob_id = $2 AND id <> $3
     ORDER BY received_at, id
     LIMIT 1`,
    [workspaceId, storedBlobId, documentId],
  );
  const priorId = prior.rows[0]?.id;
  if (priorId === undefined) {
    return null;
  }
  await client.query(
    `UPDATE documents.document SET duplicate_of_document_id = $3
     WHERE workspace_id = $1 AND id = $2`,
    [workspaceId, documentId, priorId],
  );
  return priorId;
}

async function insertLink(
  client: pg.PoolClient,
  input: {
    workspaceId: string;
    linkId: string;
    documentId: string;
    subject: DocumentSubject;
    actorId: string;
  },
): Promise<void> {
  await client.query(
    `INSERT INTO ${linkTable(input.subject.type)} (
       workspace_id, id, document_id, subject_id, linked_by_user_id
     ) VALUES ($1, $2, $3, $4, $5)`,
    [input.workspaceId, input.linkId, input.documentId, input.subject.id, input.actorId],
  );
}

function linkTable(type: DocumentSubjectType): string {
  if (type === "sale") {
    return "documents.document_sale_link";
  }
  if (type === "expense") {
    return "documents.document_expense_link";
  }
  if (type === "collection") {
    return "documents.document_collection_link";
  }
  if (type === "commission_payment") {
    return "documents.document_commission_payment_link";
  }
  return "documents.document_payment_link";
}

async function lockPendingReview(
  client: pg.PoolClient,
  workspaceId: string,
  reviewItemId: string,
): Promise<string> {
  const review = await client.query<{ document_id: string; link_status: string }>(
    `SELECT review.document_id::text AS document_id, document.link_status
     FROM documents.review_item AS review
     JOIN documents.document AS document
       ON document.workspace_id = review.workspace_id AND document.id = review.document_id
     WHERE review.workspace_id = $1 AND review.id = $2 AND review.status = 'pending'
     FOR UPDATE OF review, document`,
    [workspaceId, reviewItemId],
  );
  const row = review.rows[0];
  if ((review.rowCount ?? 0) !== 1 || row === undefined || row.link_status !== "unlinked") {
    throw new DocumentIntakeError("review item is no longer pending");
  }
  return row.document_id;
}

function inspectBytes(bytes: Uint8Array, declared: DocumentMediaType): DocumentMediaType {
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_DOCUMENT_BYTES) {
    throw new CommandInputError("document bytes must be within the size limit");
  }
  const detected = detectMediaType(bytes);
  if (detected === undefined || detected !== declared) {
    throw new CommandInputError("document type does not match its bytes");
  }
  return detected;
}

function detectMediaType(bytes: Uint8Array): DocumentMediaType | undefined {
  if (startsWith(bytes, [0x25, 0x50, 0x44, 0x46])) {
    return "application/pdf";
  }
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) {
    return "image/jpeg";
  }
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47])) {
    return "image/png";
  }
  if (
    startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) &&
    bytes.length >= 12 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  return undefined;
}

function startsWith(bytes: Uint8Array, prefix: readonly number[]): boolean {
  if (bytes.length < prefix.length) {
    return false;
  }
  return prefix.every((value, index) => bytes[index] === value);
}

function requireMediaType(value: string, field: string): DocumentMediaType {
  const normalized = value.trim().toLowerCase();
  if (!MEDIA_TYPES.includes(normalized as DocumentMediaType)) {
    throw new CommandInputError(`${field} must be a pdf or an image`);
  }
  return normalized as DocumentMediaType;
}

function requireClassification(value: string): DocumentClassification {
  if (!CLASSIFICATIONS.includes(value as DocumentClassification)) {
    throw new CommandInputError("classification must be invoice, transfer_receipt or ticket");
  }
  return value as DocumentClassification;
}

function requireSubject(subject: DocumentSubject): DocumentSubject {
  if (!SUBJECT_TYPES.includes(subject.type)) {
    throw new CommandInputError(
      "subject type is not a sale, expense, collection, payment or commission payment",
    );
  }
  return { type: subject.type, id: requireToken(subject.id, "subjectId") };
}

/** Trimmed caption, at most 1024 characters. Empty means none. */
export function normalizeCaption(value: string | null | undefined): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  const clean = value.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ").trim();
  return clean === "" ? null : clean.slice(0, 1024);
}

function requireFilename(value: string): string {
  const trimmed = value.trim();
  if (trimmed === "" || trimmed.length > 200 || trimmed.includes("/") || trimmed.includes("\\")) {
    throw new CommandInputError("originalFilename is required and must be a file name");
  }
  return trimmed;
}

function requireActor(actorId: string | undefined): string {
  if (actorId === undefined) {
    throw new CommandInputError("actorId is required");
  }
  return requireToken(actorId, "actorId");
}

function requireToken(value: string, field: string): string {
  const trimmed = value.trim();
  if (trimmed === "" || trimmed.length > 256) {
    throw new CommandInputError(`${field} is required and must be at most 256 characters`);
  }
  return trimmed;
}
