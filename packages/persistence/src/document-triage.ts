/**
 * Reads and direction changes for a receipt that arrived by a messaging channel
 * and waits for a human decision (Bloque 2A, Flujo 2).
 *
 * A direction change only touches the latest extraction proposal, and only while
 * the receipt is still unlinked. Once linked (in the web or by a match), it never
 * changes here. Nothing in this module creates a financial movement.
 */
import type pg from "pg";
import { executeCommand, type CommandSuccess } from "./command-runtime.js";
import { requireFields, DocumentIntakeError } from "./document-intake.js";
import type { ExtractedDocumentFields } from "./document-extraction.js";
import { withTenantDbContext } from "./tenant-db-context.js";

export type TriageDirection = "issued" | "received";

export type DocumentTriage = {
  readonly documentId: string;
  readonly channel: "web" | "telegram";
  /** What the chat user wrote with the file, or null. */
  readonly channelCaption: string | null;
  readonly actorUserId: string | null;
  readonly processingStatus: string;
  readonly linkStatus: "unlinked" | "linked";
  readonly reviewItemId: string | null;
  readonly reviewStatus: "pending" | "linked" | "discarded" | null;
  readonly linkedSaleId: string | null;
  readonly extractionStatus: "succeeded" | "skipped" | "failed" | null;
  readonly fields: ExtractedDocumentFields | null;
};

export type DocumentDirectionChange = {
  readonly documentId: string;
  readonly direction: TriageDirection;
  readonly financialMovementCreated: false;
};

type CommandIdentity = {
  readonly workspaceId: string;
  readonly actorId?: string;
  readonly idempotencyKey: string;
  readonly commandId: string;
  readonly correlationId: string;
  readonly causationId?: string;
};

const TRIAGE_ROLES = ["ADMIN", "OPERATOR"] as const;

export async function readDocumentTriage(
  pool: pg.Pool,
  workspaceId: string,
  documentId: string,
): Promise<DocumentTriage | null> {
  return withTenantDbContext(
    pool,
    { tenantContext: { workspaceId }, readOnly: true },
    async (client) => {
      const result = await client.query<{
        document_id: string;
        channel: string;
        channel_caption: string | null;
        actor_user_id: string | null;
        processing_status: string;
        link_status: string;
        review_item_id: string | null;
        review_status: string | null;
        linked_sale_id: string | null;
        extraction_status: string | null;
        extracted_json: unknown;
      }>(
        `SELECT document.id::text AS document_id,
                document.channel,
                document.channel_caption,
                document.actor_user_id::text AS actor_user_id,
                document.processing_status,
                document.link_status,
                review.id::text AS review_item_id,
                review.status AS review_status,
                link.subject_id::text AS linked_sale_id,
                extraction.status AS extraction_status,
                extraction.extracted_json
         FROM documents.document AS document
         LEFT JOIN documents.review_item AS review
           ON review.workspace_id = document.workspace_id AND review.document_id = document.id
         LEFT JOIN documents.document_sale_link AS link
           ON link.workspace_id = document.workspace_id AND link.document_id = document.id
         LEFT JOIN LATERAL (
           SELECT latest.status, latest.extracted_json
           FROM documents.document_extraction AS latest
           WHERE latest.workspace_id = document.workspace_id AND latest.document_id = document.id
           ORDER BY latest.created_at DESC, latest.id DESC
           LIMIT 1
         ) AS extraction ON true
         WHERE document.workspace_id = $1 AND document.id = $2`,
        [workspaceId, documentId],
      );
      const row = result.rows[0];
      if (row === undefined) {
        return null;
      }
      const extractionStatus = row.extraction_status as DocumentTriage["extractionStatus"];
      return {
        documentId: row.document_id,
        channel: row.channel === "telegram" ? "telegram" : "web",
        channelCaption: row.channel_caption ?? null,
        actorUserId: row.actor_user_id,
        processingStatus: row.processing_status,
        linkStatus: row.link_status === "linked" ? "linked" : "unlinked",
        reviewItemId: row.review_item_id,
        reviewStatus: (row.review_status as DocumentTriage["reviewStatus"]) ?? null,
        linkedSaleId: row.linked_sale_id,
        extractionStatus,
        fields: row.extraction_status === null ? null : requireFields(row.extracted_json),
      };
    },
  );
}

/** Sets the direction on the latest proposal. Only an unlinked receipt can change. */
export async function setDocumentDirection(
  pool: pg.Pool,
  input: CommandIdentity & {
    readonly documentId: string;
    readonly direction: TriageDirection;
    readonly allowedRoles?: readonly string[];
  },
): Promise<CommandSuccess<DocumentDirectionChange>> {
  if (input.actorId === undefined) {
    throw new DocumentIntakeError("actorId is required to classify a receipt");
  }
  const actorId = input.actorId;
  const documentId = input.documentId;
  const direction = input.direction;
  if (direction !== "issued" && direction !== "received") {
    throw new DocumentIntakeError("direction must be issued or received");
  }
  return executeCommand(
    pool,
    {
      workspaceId: input.workspaceId,
      actorId,
      idempotencyKey: input.idempotencyKey,
      commandId: input.commandId,
      correlationId: input.correlationId,
      ...(input.causationId === undefined ? {} : { causationId: input.causationId }),
      scope: "documents.review",
      action: "documents.review.direction",
      subjectType: "document",
      subjectId: documentId,
      outboxType: "documents.review.direction_set",
      payload: { documentId, direction },
    },
    async (client) => {
      const roles = input.allowedRoles ?? TRIAGE_ROLES;
      const membership = await client.query(
        `SELECT 1 FROM access.membership
         WHERE workspace_id = $1 AND user_id = $2 AND status = 'ACTIVE' AND role::text = ANY($3::text[])`,
        [input.workspaceId, actorId, roles],
      );
      if ((membership.rowCount ?? 0) !== 1) {
        throw new DocumentIntakeError("actor is not allowed to classify a receipt");
      }
      const document = await client.query<{ link_status: string }>(
        `SELECT link_status FROM documents.document WHERE workspace_id = $1 AND id = $2 FOR UPDATE`,
        [input.workspaceId, documentId],
      );
      if (document.rows[0]?.link_status !== "unlinked") {
        throw new DocumentIntakeError("the receipt is already linked and cannot change direction");
      }
      const latest = await client.query<{ id: string }>(
        `SELECT id::text AS id FROM documents.document_extraction
         WHERE workspace_id = $1 AND document_id = $2
         ORDER BY created_at DESC, id DESC
         LIMIT 1`,
        [input.workspaceId, documentId],
      );
      const extractionId = latest.rows[0]?.id;
      if (extractionId === undefined) {
        throw new DocumentIntakeError("the receipt has no extraction to classify");
      }
      await client.query(
        `UPDATE documents.document_extraction
         SET extracted_json = jsonb_set(extracted_json, '{direction}', to_jsonb($3::text))
         WHERE workspace_id = $1 AND id = $2`,
        [input.workspaceId, extractionId, direction],
      );
      return { documentId, direction, financialMovementCreated: false };
    },
  );
}
