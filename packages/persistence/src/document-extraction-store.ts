/**
 * Tenant-safe persistence for a technical extraction.
 *
 * Claiming the next received document goes through a fixed SECURITY DEFINER
 * function so the worker can take one row without a workspace yet. The write
 * of the proposal runs under that workspace's RLS context. It never confirms
 * a sale, expense, collection or payment (D-WA-005).
 */
import { randomUUID } from "node:crypto";
import type pg from "pg";
import { CommandInputError, executeCommand, type CommandSuccess } from "./command-runtime.js";
import {
  arithmeticConflicts,
  inferDirectionFromCompany,
  suggestParty,
  EXTRACTION_SCHEMA_VERSION,
  type ExtractedDocumentFields,
  type ExtractionDocumentKind,
  type ExtractorKind,
} from "./document-extraction.js";
import { DocumentIntakeError, DocumentNotFoundError } from "./document-intake.js";
import { withTenantDbContext } from "./tenant-db-context.js";

const REVIEW_ROLES = ["ADMIN", "OPERATOR"] as const;

export type ClaimedDocument = {
  readonly workspaceId: string;
  readonly documentId: string;
  readonly processingAttempts: number;
};

export type ExtractionDraft = {
  readonly extractorKind: ExtractorKind;
  readonly modelName: string | null;
  readonly pipelineVersion: string;
  readonly schemaVersion: typeof EXTRACTION_SCHEMA_VERSION;
  readonly documentKind: ExtractionDocumentKind;
  readonly fields: ExtractedDocumentFields;
  readonly status: "succeeded" | "skipped" | "failed";
  readonly errorCode: string | null;
  readonly inputTokens: number | null;
  readonly outputTokens: number | null;
};

export type SavedExtraction = {
  readonly documentId: string;
  readonly extractionId: string;
  readonly processingStatus: "processed" | "failed";
  readonly financialMovementCreated: false;
};

export type RequeuedExtraction = {
  readonly documentId: string;
  readonly processingStatus: "received";
  readonly financialMovementCreated: false;
};

export type DocumentReprocess = CommandIdentity & {
  readonly documentId: string;
};

type CommandIdentity = {
  readonly workspaceId: string;
  readonly actorId?: string;
  readonly idempotencyKey: string;
  readonly commandId: string;
  readonly correlationId: string;
  readonly causationId?: string;
};

export async function claimDocumentExtraction(pool: pg.Pool): Promise<ClaimedDocument | null> {
  const result = await pool.query<{
    workspace_id: string;
    document_id: string;
    processing_attempts: number;
  }>(
    `SELECT workspace_id::text AS workspace_id,
            document_id::text AS document_id,
            processing_attempts
     FROM documents.claim_received_document()`,
  );
  const row = result.rows[0];
  if (row === undefined) {
    return null;
  }
  return {
    workspaceId: row.workspace_id,
    documentId: row.document_id,
    processingAttempts: row.processing_attempts,
  };
}

export async function saveDocumentExtraction(
  pool: pg.Pool,
  input: {
    readonly workspaceId: string;
    readonly documentId: string;
    readonly draft: ExtractionDraft;
  },
): Promise<SavedExtraction> {
  const documentId = requireUuid(input.documentId, "documentId");
  const extractionId = randomUUID();
  const draft = input.draft;
  return withTenantDbContext(
    pool,
    { tenantContext: { workspaceId: input.workspaceId } },
    async (client) => {
      const company = await client.query<{ tax_id: string | null }>(
        `SELECT tax_id
       FROM organization.company
       WHERE workspace_id = $1`,
        [input.workspaceId],
      );
      const parties = await client.query<{
        party_id: string;
        tax_id: string | null;
        customer: boolean;
        supplier: boolean;
      }>(
        `SELECT party.id::text AS party_id,
              party.tax_id,
              (customer.party_id IS NOT NULL) AS customer,
              (supplier.party_id IS NOT NULL) AS supplier
       FROM parties.party AS party
       LEFT JOIN parties.customer AS customer
         ON customer.workspace_id = party.workspace_id AND customer.party_id = party.id
       LEFT JOIN parties.supplier AS supplier
         ON supplier.workspace_id = party.workspace_id AND supplier.party_id = party.id
       WHERE party.workspace_id = $1 AND party.tax_id IS NOT NULL`,
        [input.workspaceId],
      );
      const companyTax = { taxId: company.rows[0]?.tax_id ?? null };
      const fields = {
        ...draft.fields,
        direction: inferDirectionFromCompany(draft.fields, companyTax),
      };
      const arithmetic = arithmeticConflicts(fields);
      const party = suggestParty(
        fields,
        parties.rows.map((row) => ({
          partyId: row.party_id,
          taxId: row.tax_id,
          customer: row.customer,
          supplier: row.supplier,
        })),
        companyTax,
      );
      const conflicts = [...arithmetic, ...party.conflicts];
      const processingStatus = draft.status === "failed" ? "failed" : "processed";
      const updated = await client.query(
        `UPDATE documents.document
       SET processing_status = $3, next_retry_at = NULL
       WHERE workspace_id = $1 AND id = $2 AND processing_status = 'processing'`,
        [input.workspaceId, documentId, processingStatus],
      );
      if ((updated.rowCount ?? 0) !== 1) {
        throw new DocumentNotFoundError();
      }
      await client.query(
        `INSERT INTO documents.document_extraction (
         workspace_id, id, document_id, extractor_kind, model_name, pipeline_version,
         schema_version, document_kind, extracted_json, conflicts_json, suggested_party_id,
         input_tokens, output_tokens, status, error_code
       ) VALUES (
         $1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10::jsonb, $11, $12, $13, $14, $15
       )`,
        [
          input.workspaceId,
          extractionId,
          documentId,
          draft.extractorKind,
          draft.modelName,
          draft.pipelineVersion,
          draft.schemaVersion,
          draft.documentKind,
          JSON.stringify(fields),
          JSON.stringify(conflicts),
          party.suggestedPartyId,
          draft.inputTokens,
          draft.outputTokens,
          draft.status,
          draft.errorCode,
        ],
      );
      if (draft.status === "succeeded") {
        await client.query(
          `UPDATE documents.review_item
         SET source = 'ai_proposal'
         WHERE workspace_id = $1 AND document_id = $2 AND status = 'pending'`,
          [input.workspaceId, documentId],
        );
      }
      return {
        documentId,
        extractionId,
        processingStatus,
        financialMovementCreated: false as const,
      };
    },
  );
}

export async function reprocessDocument(
  pool: pg.Pool,
  input: DocumentReprocess,
): Promise<CommandSuccess<RequeuedExtraction>> {
  const actorId = input.actorId;
  if (actorId === undefined || actorId.trim() === "") {
    throw new CommandInputError("actorId is required");
  }
  const documentId = requireUuid(input.documentId, "documentId");
  return executeCommand(
    pool,
    {
      workspaceId: input.workspaceId,
      actorId,
      idempotencyKey: input.idempotencyKey,
      commandId: input.commandId,
      correlationId: input.correlationId,
      ...(input.causationId === undefined ? {} : { causationId: input.causationId }),
      scope: "documents.extraction",
      action: "documents.document.reprocess",
      subjectType: "document",
      subjectId: documentId,
      outboxType: "documents.document.reprocess_requested",
      payload: { documentId },
    },
    async (client) => {
      await requireMembership(client, input.workspaceId, actorId, REVIEW_ROLES);
      const updated = await client.query(
        `UPDATE documents.document AS document
         SET processing_status = 'received', next_retry_at = NULL, processing_attempts = 0
         WHERE document.workspace_id = $1 AND document.id = $2
           AND (
             document.processing_status = 'failed'
             OR (
               document.processing_status = 'processed'
               AND EXISTS (
                 SELECT 1 FROM documents.document_extraction AS extraction
                 WHERE extraction.workspace_id = document.workspace_id
                   AND extraction.document_id = document.id
                   AND extraction.status IN ('skipped', 'failed')
                   AND extraction.created_at = (
                     SELECT max(latest.created_at)
                     FROM documents.document_extraction AS latest
                     WHERE latest.workspace_id = document.workspace_id
                       AND latest.document_id = document.id
                   )
               )
             )
           )`,
        [input.workspaceId, documentId],
      );
      if ((updated.rowCount ?? 0) !== 1) {
        throw new DocumentIntakeError("document cannot be reprocessed");
      }
      return {
        documentId,
        processingStatus: "received" as const,
        financialMovementCreated: false as const,
      };
    },
  );
}

async function requireMembership(
  client: pg.PoolClient,
  workspaceId: string,
  actorId: string,
  roles: readonly string[],
): Promise<void> {
  const actor = await client.query(
    `SELECT 1 FROM access.membership
     WHERE workspace_id = $1 AND user_id = $2 AND status = 'ACTIVE' AND role::text = ANY($3::text[])`,
    [workspaceId, actorId, roles],
  );
  if ((actor.rowCount ?? 0) !== 1) {
    throw new DocumentIntakeError(`only an active ${roles.join(" or ").toLowerCase()} can do this`);
  }
}

function requireUuid(value: string, label: string): string {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) {
    throw new CommandInputError(`${label} is not a uuid`);
  }
  return value;
}
