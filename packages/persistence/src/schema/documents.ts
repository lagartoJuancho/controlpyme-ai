import { sql } from "drizzle-orm";
import {
  bigint,
  check,
  foreignKey,
  integer,
  jsonb,
  pgSchema,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { membership, workspace } from "./access-identity.js";
import { collection } from "./collection.js";
import { commissionPayment } from "./commission.js";
import { sale } from "./confirmed-sale.js";
import { expense } from "./expense.js";
import { payment } from "./payment.js";
import { party } from "./master-data.js";
import { tenantWorkspacePolicy } from "./rls.js";
import {
  tenantLeadingIndex,
  tenantOwnedForeignKey,
  tenantOwnedPrimaryKey,
} from "./tenant-owned.js";

/**
 * Document intake (EP-14-014 slice, D-DOC-001…019, D-ARCH-092…099).
 *
 * StoredBlob is the bytes. Document is the functional receipt. A typed link
 * attaches a receipt to one existing sale, expense, collection or payment.
 * An unlinked receipt opens one review item. The original bytes are not
 * overwritten and are not stored in PostgreSQL.
 */

export const documentsSchema = pgSchema("documents");

export const storedBlob = documentsSchema
  .table(
    "stored_blob",
    {
      workspaceId: uuid("workspace_id").notNull(),
      id: uuid("id").notNull(),
      sha256: text("sha256").notNull(),
      byteSize: bigint("byte_size", { mode: "bigint" }).notNull(),
      detectedMediaType: text("detected_media_type").notNull(),
      storageKey: text("storage_key").notNull(),
      createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
        .notNull()
        .defaultNow(),
    },
    (table) => [
      tenantOwnedPrimaryKey(table.workspaceId, table.id),
      uniqueIndex("stored_blob_sha256_uq").on(table.workspaceId, table.sha256),
      uniqueIndex("stored_blob_key_uq").on(table.workspaceId, table.storageKey),
      check("stored_blob_sha256_hex", sql`${table.sha256} ~ '^[a-f0-9]{64}$'`),
      check("stored_blob_size_positive", sql`${table.byteSize} > 0`),
      check(
        "stored_blob_media_type",
        sql`${table.detectedMediaType} IN ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')`,
      ),
      tenantWorkspacePolicy("stored_blob_workspace"),
    ],
  )
  .enableRLS();

export const document = documentsSchema
  .table(
    "document",
    {
      workspaceId: uuid("workspace_id").notNull(),
      id: uuid("id").notNull(),
      storedBlobId: uuid("stored_blob_id").notNull(),
      originalFilename: text("original_filename").notNull(),
      declaredMediaType: text("declared_media_type").notNull(),
      classification: text("classification").notNull(),
      processingStatus: text("processing_status").notNull(),
      processingAttempts: integer("processing_attempts").notNull().default(0),
      nextRetryAt: timestamp("next_retry_at", { withTimezone: true, mode: "date" }),
      linkStatus: text("link_status").notNull(),
      channel: text("channel").notNull(),
      channelCaption: text("channel_caption"),
      actorUserId: uuid("actor_user_id").notNull(),
      duplicateOfDocumentId: uuid("duplicate_of_document_id"),
      receivedAt: timestamp("received_at", { withTimezone: true, mode: "date" })
        .notNull()
        .defaultNow(),
    },
    (table) => [
      tenantOwnedPrimaryKey(table.workspaceId, table.id),
      tenantOwnedForeignKey({
        name: "document_blob_fk",
        workspaceId: table.workspaceId,
        parentId: table.storedBlobId,
        foreignWorkspaceId: storedBlob.workspaceId,
        foreignId: storedBlob.id,
      }),
      tenantOwnedForeignKey({
        name: "document_duplicate_fk",
        workspaceId: table.workspaceId,
        parentId: table.duplicateOfDocumentId,
        foreignWorkspaceId: table.workspaceId,
        foreignId: table.id,
      }),
      check(
        "document_media_type",
        sql`${table.declaredMediaType} IN ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')`,
      ),
      check(
        "document_classification",
        sql`${table.classification} IN ('invoice', 'transfer_receipt', 'ticket')`,
      ),
      check(
        "document_processing_status",
        sql`${table.processingStatus} IN ('received', 'processing', 'processed', 'failed')`,
      ),
      check("document_processing_attempts", sql`${table.processingAttempts} >= 0`),
      check("document_link_status", sql`${table.linkStatus} IN ('unlinked', 'linked')`),
      check("document_channel", sql`${table.channel} IN ('web', 'telegram')`),
      check(
        "document_channel_caption_length",
        sql`${table.channelCaption} IS NULL OR char_length(${table.channelCaption}) <= 1024`,
      ),
      tenantWorkspacePolicy("document_workspace"),
    ],
  )
  .enableRLS();

function documentLinkTable(
  name:
    | "document_sale_link"
    | "document_expense_link"
    | "document_collection_link"
    | "document_payment_link"
    | "document_commission_payment_link",
  subject: "sale" | "expense" | "collection" | "payment" | "commission",
  foreignWorkspaceId: AnyPgColumn,
  foreignId: AnyPgColumn,
) {
  return documentsSchema
    .table(
      name,
      {
        workspaceId: uuid("workspace_id").notNull(),
        id: uuid("id").notNull(),
        documentId: uuid("document_id").notNull(),
        subjectId: uuid("subject_id").notNull(),
        linkedByUserId: uuid("linked_by_user_id").notNull(),
        linkedAt: timestamp("linked_at", { withTimezone: true, mode: "date" })
          .notNull()
          .defaultNow(),
      },
      (table) => [
        tenantOwnedPrimaryKey(table.workspaceId, table.id),
        uniqueIndex(`${name}_document_uq`).on(table.workspaceId, table.documentId),
        tenantOwnedForeignKey({
          name: `${name}_document_fk`,
          workspaceId: table.workspaceId,
          parentId: table.documentId,
          foreignWorkspaceId: document.workspaceId,
          foreignId: document.id,
        }),
        tenantOwnedForeignKey({
          name: `${name}_${subject}_fk`,
          workspaceId: table.workspaceId,
          parentId: table.subjectId,
          foreignWorkspaceId,
          foreignId,
        }),
        tenantWorkspacePolicy(`${name}_workspace`),
      ],
    )
    .enableRLS();
}

export const documentSaleLink = documentLinkTable(
  "document_sale_link",
  "sale",
  sale.workspaceId,
  sale.id,
);
export const documentExpenseLink = documentLinkTable(
  "document_expense_link",
  "expense",
  expense.workspaceId,
  expense.id,
);
export const documentCollectionLink = documentLinkTable(
  "document_collection_link",
  "collection",
  collection.workspaceId,
  collection.id,
);
export const documentPaymentLink = documentLinkTable(
  "document_payment_link",
  "payment",
  payment.workspaceId,
  payment.id,
);
export const documentCommissionPaymentLink = documentLinkTable(
  "document_commission_payment_link",
  "commission",
  commissionPayment.workspaceId,
  commissionPayment.id,
);

export const documentReviewItem = documentsSchema
  .table(
    "review_item",
    {
      workspaceId: uuid("workspace_id").notNull(),
      id: uuid("id").notNull(),
      documentId: uuid("document_id").notNull(),
      status: text("status").notNull(),
      source: text("source").notNull(),
      subjectType: text("subject_type"),
      subjectId: uuid("subject_id"),
      resolvedByUserId: uuid("resolved_by_user_id"),
      openedAt: timestamp("opened_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
      resolvedAt: timestamp("resolved_at", { withTimezone: true, mode: "date" }),
    },
    (table) => [
      tenantOwnedPrimaryKey(table.workspaceId, table.id),
      uniqueIndex("review_item_document_uq").on(table.workspaceId, table.documentId),
      tenantOwnedForeignKey({
        name: "review_item_document_fk",
        workspaceId: table.workspaceId,
        parentId: table.documentId,
        foreignWorkspaceId: document.workspaceId,
        foreignId: document.id,
      }),
      check("review_item_status", sql`${table.status} IN ('pending', 'linked', 'discarded')`),
      check("review_item_source", sql`${table.source} IN ('human_upload', 'ai_proposal')`),
      check(
        "review_item_subject_type",
        sql`${table.subjectType} IS NULL OR ${table.subjectType} IN ('sale', 'expense', 'collection', 'payment', 'commission_payment')`,
      ),
      check(
        "review_item_resolution",
        sql`(
          (${table.status} = 'pending' AND ${table.subjectType} IS NULL AND ${table.subjectId} IS NULL AND ${table.resolvedByUserId} IS NULL AND ${table.resolvedAt} IS NULL)
          OR
          (${table.status} = 'linked' AND ${table.subjectType} IS NOT NULL AND ${table.subjectId} IS NOT NULL AND ${table.resolvedByUserId} IS NOT NULL AND ${table.resolvedAt} IS NOT NULL)
          OR
          (${table.status} = 'discarded' AND ${table.subjectType} IS NULL AND ${table.subjectId} IS NULL AND ${table.resolvedByUserId} IS NOT NULL AND ${table.resolvedAt} IS NOT NULL)
        )`,
      ),
      tenantWorkspacePolicy("review_item_workspace"),
    ],
  )
  .enableRLS();

/**
 * One technical extraction of a stored document. It is a proposal, not a
 * financial fact: linking or confirming a movement stays a human command.
 */
export const documentExtraction = documentsSchema
  .table(
    "document_extraction",
    {
      workspaceId: uuid("workspace_id").notNull(),
      id: uuid("id").notNull(),
      documentId: uuid("document_id").notNull(),
      extractorKind: text("extractor_kind").notNull(),
      modelName: text("model_name"),
      pipelineVersion: text("pipeline_version").notNull(),
      schemaVersion: text("schema_version").notNull(),
      documentKind: text("document_kind").notNull(),
      extractedJson: jsonb("extracted_json").notNull(),
      conflictsJson: jsonb("conflicts_json").notNull(),
      suggestedPartyId: uuid("suggested_party_id"),
      inputTokens: integer("input_tokens"),
      outputTokens: integer("output_tokens"),
      status: text("status").notNull(),
      errorCode: text("error_code"),
      createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
        .notNull()
        .defaultNow(),
      updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
        .notNull()
        .defaultNow(),
    },
    (table) => [
      tenantOwnedPrimaryKey(table.workspaceId, table.id),
      tenantLeadingIndex(
        "document_extraction_document_idx",
        table.workspaceId,
        table.documentId,
        table.createdAt,
      ),
      tenantOwnedForeignKey({
        name: "document_extraction_document_fk",
        workspaceId: table.workspaceId,
        parentId: table.documentId,
        foreignWorkspaceId: document.workspaceId,
        foreignId: document.id,
      }),
      tenantOwnedForeignKey({
        name: "document_extraction_party_fk",
        workspaceId: table.workspaceId,
        parentId: table.suggestedPartyId,
        foreignWorkspaceId: party.workspaceId,
        foreignId: party.id,
      }),
      check(
        "document_extraction_kind",
        sql`${table.extractorKind} IN ('afip_pdf_local', 'openai_compatible')`,
      ),
      check(
        "document_extraction_document_kind",
        sql`${table.documentKind} IN ('invoice', 'transfer', 'receipt', 'unknown')`,
      ),
      check(
        "document_extraction_status",
        sql`${table.status} IN ('succeeded', 'skipped', 'failed')`,
      ),
      check(
        "document_extraction_tokens",
        sql`(
          (${table.inputTokens} IS NULL OR ${table.inputTokens} >= 0)
          AND (${table.outputTokens} IS NULL OR ${table.outputTokens} >= 0)
        )`,
      ),
      tenantWorkspacePolicy("document_extraction_workspace"),
    ],
  )
  .enableRLS();

/**
 * A Telegram user linked to one workspace member. An active external id is
 * unique across tenants so a chat cannot authorize two companies. Revoked
 * rows stay for history. Membership removal cascades the link.
 */
export const messagingIdentity = documentsSchema
  .table(
    "messaging_identity",
    {
      workspaceId: uuid("workspace_id").notNull(),
      id: uuid("id").notNull(),
      userId: uuid("user_id").notNull(),
      channel: text("channel").notNull(),
      externalUserId: text("external_user_id").notNull(),
      externalUsername: text("external_username"),
      linkedAt: timestamp("linked_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
      revokedAt: timestamp("revoked_at", { withTimezone: true, mode: "date" }),
    },
    (table) => [
      tenantOwnedPrimaryKey(table.workspaceId, table.id),
      foreignKey({
        name: "messaging_identity_membership_fk",
        columns: [table.workspaceId, table.userId],
        foreignColumns: [membership.workspaceId, membership.userId],
      }).onDelete("cascade"),
      uniqueIndex("messaging_identity_external_active_uq")
        .on(table.channel, table.externalUserId)
        .where(sql`${table.revokedAt} IS NULL`),
      uniqueIndex("messaging_identity_user_active_uq")
        .on(table.workspaceId, table.userId, table.channel)
        .where(sql`${table.revokedAt} IS NULL`),
      check("messaging_identity_channel", sql`${table.channel} = 'telegram'`),
      tenantWorkspacePolicy("messaging_identity_workspace"),
    ],
  )
  .enableRLS();

/** One-time link code. Only the SHA-256 hash is stored. */
export const messagingLinkCode = documentsSchema
  .table(
    "messaging_link_code",
    {
      workspaceId: uuid("workspace_id").notNull(),
      id: uuid("id").notNull(),
      userId: uuid("user_id").notNull(),
      codeHash: text("code_hash").notNull(),
      expiresAt: timestamp("expires_at", { withTimezone: true, mode: "date" }).notNull(),
      consumedAt: timestamp("consumed_at", { withTimezone: true, mode: "date" }),
      createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
        .notNull()
        .defaultNow(),
    },
    (table) => [
      tenantOwnedPrimaryKey(table.workspaceId, table.id),
      foreignKey({
        name: "messaging_link_code_membership_fk",
        columns: [table.workspaceId, table.userId],
        foreignColumns: [membership.workspaceId, membership.userId],
      }).onDelete("cascade"),
      uniqueIndex("messaging_link_code_hash_uq").on(table.codeHash),
      check("messaging_link_code_hash_hex", sql`${table.codeHash} ~ '^[a-f0-9]{64}$'`),
      tenantWorkspacePolicy("messaging_link_code_workspace"),
    ],
  )
  .enableRLS();

/**
 * Persistent dedup of a messaging update. workspace_id is null when the
 * sender was not linked. Tenants cannot see those rows.
 */
export const messagingInbox = documentsSchema
  .table(
    "messaging_inbox",
    {
      channel: text("channel").notNull(),
      externalUpdateId: text("external_update_id").notNull(),
      workspaceId: uuid("workspace_id"),
      outcome: text("outcome").notNull(),
      receivedAt: timestamp("received_at", { withTimezone: true, mode: "date" })
        .notNull()
        .defaultNow(),
    },
    (table) => [
      primaryKey({ columns: [table.channel, table.externalUpdateId] }),
      foreignKey({
        name: "messaging_inbox_workspace_fk",
        columns: [table.workspaceId],
        foreignColumns: [workspace.id],
      }).onDelete("cascade"),
      check("messaging_inbox_channel", sql`${table.channel} = 'telegram'`),
      check(
        "messaging_inbox_outcome",
        sql`${table.outcome} IN (
          'ignored_group', 'linked', 'link_rejected', 'unlinked', 'instruction',
          'ingested', 'duplicate_file', 'rejected_file', 'conversation', 'callback', 'forbidden'
        )`,
      ),
      tenantWorkspacePolicy("messaging_inbox_workspace"),
    ],
  )
  .enableRLS();

/**
 * Conversational state of one Telegram private chat (Bloque 2A). A chat has at
 * most one active conversation (completed and cancelled rows are history). A
 * completed row keeps the entity it created so its inline buttons can still
 * undo or correct it. Every row belongs to the workspace and to the linked
 * identity that opened it.
 */
export const messagingConversation = documentsSchema
  .table(
    "messaging_conversation",
    {
      workspaceId: uuid("workspace_id").notNull(),
      id: uuid("id").notNull(),
      channel: text("channel").notNull().default("telegram"),
      externalChatId: text("external_chat_id").notNull(),
      messagingIdentityId: uuid("messaging_identity_id").notNull(),
      flowType: text("flow_type").notNull(),
      step: text("step").notNull(),
      draftPayload: jsonb("draft_payload")
        .notNull()
        .default(sql`'{}'::jsonb`),
      documentId: uuid("document_id"),
      createdEntityType: text("created_entity_type"),
      createdEntityId: uuid("created_entity_id"),
      telegramMessageId: bigint("telegram_message_id", { mode: "number" }),
      expiresAt: timestamp("expires_at", { withTimezone: true, mode: "date" }).notNull(),
      createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
        .notNull()
        .defaultNow(),
      updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
        .notNull()
        .defaultNow(),
    },
    (table) => [
      tenantOwnedPrimaryKey(table.workspaceId, table.id),
      foreignKey({
        name: "messaging_conversation_workspace_fk",
        columns: [table.workspaceId],
        foreignColumns: [workspace.id],
      }).onDelete("cascade"),
      foreignKey({
        name: "messaging_conversation_identity_fk",
        columns: [table.workspaceId, table.messagingIdentityId],
        foreignColumns: [messagingIdentity.workspaceId, messagingIdentity.id],
      }).onDelete("cascade"),
      foreignKey({
        name: "messaging_conversation_document_fk",
        columns: [table.workspaceId, table.documentId],
        foreignColumns: [document.workspaceId, document.id],
      }),
      uniqueIndex("messaging_conversation_active_chat_uq")
        .on(table.workspaceId, table.channel, table.externalChatId)
        .where(sql`${table.step} NOT IN ('completed', 'cancelled')`),
      check("messaging_conversation_channel", sql`${table.channel} = 'telegram'`),
      check(
        "messaging_conversation_flow_type",
        sql`${table.flowType} IN ('sale_text', 'document_triage', 'expense_entry', 'collection_entry')`,
      ),
      check(
        "messaging_conversation_step",
        sql`${table.step} IN (
          'awaiting_amount', 'awaiting_customer', 'awaiting_billing_status', 'awaiting_seller',
          'awaiting_sale_match', 'awaiting_direction', 'awaiting_description',
          'awaiting_payment_source', 'completed', 'cancelled'
        )`,
      ),
      check(
        "messaging_conversation_draft_object",
        sql`jsonb_typeof(${table.draftPayload}) = 'object'`,
      ),
      check(
        "messaging_conversation_created_entity",
        sql`(${table.createdEntityType} IS NULL AND ${table.createdEntityId} IS NULL)
          OR (${table.createdEntityType} IN ('sale', 'expense', 'collection') AND ${table.createdEntityId} IS NOT NULL)`,
      ),
      check(
        "messaging_conversation_document_flow",
        sql`${table.flowType} IN ('sale_text', 'expense_entry', 'collection_entry') OR ${table.documentId} IS NOT NULL`,
      ),
      tenantWorkspacePolicy("messaging_conversation_workspace"),
    ],
  )
  .enableRLS();
