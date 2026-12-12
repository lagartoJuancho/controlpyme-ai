/**
 * Conversational state of a Telegram private chat (Bloque 2A).
 *
 * A chat has at most one active conversation. Opening a new one cancels the
 * active one (the unique partial index enforces it). An expired active
 * conversation is cancelled when it is read. A completed conversation keeps the
 * entity it created, so its inline buttons can still correct or undo it. Every
 * read and write runs under the workspace RLS context. Only the chat's linked
 * identity can act on a conversation, and that check lives in the caller.
 */
import { randomUUID } from "node:crypto";
import type pg from "pg";
import { withTenantDbContext } from "./tenant-db-context.js";

export const FLOW_TYPES = [
  "sale_text",
  "document_triage",
  "expense_entry",
  "collection_entry",
] as const;
export type ConversationFlow = (typeof FLOW_TYPES)[number];

export const CONVERSATION_STEPS = [
  "awaiting_amount",
  "awaiting_customer",
  "awaiting_billing_status",
  "awaiting_seller",
  "awaiting_sale_match",
  "awaiting_direction",
  "awaiting_description",
  "awaiting_payment_source",
  "completed",
  "cancelled",
] as const;
export type ConversationStep = (typeof CONVERSATION_STEPS)[number];

const ACTIVE_STEPS = CONVERSATION_STEPS.filter(
  (step) => step !== "completed" && step !== "cancelled",
);

export type CreatedEntityType = "sale" | "expense" | "collection";

/** Free-form, JSON-serializable draft. Each flow validates what it reads from it. */
export type ConversationDraft = Record<string, unknown>;

export type Conversation = {
  readonly id: string;
  readonly workspaceId: string;
  readonly externalChatId: string;
  readonly messagingIdentityId: string;
  readonly userId: string;
  readonly flowType: ConversationFlow;
  readonly step: ConversationStep;
  readonly draft: ConversationDraft;
  readonly documentId: string | null;
  readonly createdEntityType: CreatedEntityType | null;
  readonly createdEntityId: string | null;
  readonly telegramMessageId: number | null;
  readonly expiresAt: Date;
};

export type ChatContext = {
  readonly workspaceId: string;
  readonly userId: string;
  readonly identityId: string;
  readonly role: string;
};

export type ConversationPatch = {
  readonly step?: ConversationStep;
  readonly draft?: ConversationDraft;
  readonly expiresAt?: Date;
  readonly telegramMessageId?: number;
  readonly createdEntity?: { readonly type: CreatedEntityType; readonly id: string };
};

type ConversationRow = {
  id: string;
  workspace_id: string;
  external_chat_id: string;
  messaging_identity_id: string;
  user_id: string;
  flow_type: string;
  step: string;
  draft_payload: ConversationDraft;
  document_id: string | null;
  created_entity_type: string | null;
  created_entity_id: string | null;
  telegram_message_id: string | null;
  expires_at: Date;
};

const SELECT_CONVERSATION = `SELECT conversation.id::text AS id,
         conversation.workspace_id::text AS workspace_id,
         conversation.external_chat_id,
         conversation.messaging_identity_id::text AS messaging_identity_id,
         identity.user_id::text AS user_id,
         conversation.flow_type,
         conversation.step,
         conversation.draft_payload,
         conversation.document_id::text AS document_id,
         conversation.created_entity_type,
         conversation.created_entity_id::text AS created_entity_id,
         conversation.telegram_message_id::text AS telegram_message_id,
         conversation.expires_at
       FROM documents.messaging_conversation AS conversation
       JOIN documents.messaging_identity AS identity
         ON identity.workspace_id = conversation.workspace_id
        AND identity.id = conversation.messaging_identity_id`;

/**
 * Resolves an active, linked Telegram sender to its workspace, user, identity and
 * role in one fixed function, before the workspace is known.
 */
export async function readChatContext(
  pool: pg.Pool,
  externalUserId: string,
): Promise<ChatContext | null> {
  const result = await pool.query<{
    workspace_id: string;
    user_id: string;
    identity_id: string;
    role: string;
  }>(
    `SELECT workspace_id::text AS workspace_id, user_id::text AS user_id,
            identity_id::text AS identity_id, role
     FROM documents.resolve_telegram_chat_context($1::text)`,
    [externalUserId],
  );
  const row = result.rows[0];
  if (row === undefined) {
    return null;
  }
  return {
    workspaceId: row.workspace_id,
    userId: row.user_id,
    identityId: row.identity_id,
    role: row.role,
  };
}

export type UserChat = {
  readonly externalChatId: string;
  readonly identityId: string;
  readonly role: string;
};

/**
 * The private chat a workspace user linked, with the user's current active role.
 * Used to tell a linked user about a receipt that finished extraction in the
 * background. Null when the user has no active link or no active membership.
 */
export async function readUserChat(
  pool: pg.Pool,
  input: { workspaceId: string; userId: string },
): Promise<UserChat | null> {
  return withTenantDbContext(
    pool,
    { tenantContext: { workspaceId: input.workspaceId }, readOnly: true },
    async (client) => {
      const result = await client.query<{
        external_user_id: string;
        identity_id: string;
        role: string;
      }>(
        `SELECT identity.external_user_id, identity.id::text AS identity_id, membership.role::text AS role
         FROM documents.messaging_identity AS identity
         JOIN access.membership AS membership
           ON membership.workspace_id = identity.workspace_id
          AND membership.user_id = identity.user_id
         WHERE identity.workspace_id = $1
           AND identity.user_id = $2
           AND identity.channel = 'telegram'
           AND identity.revoked_at IS NULL
           AND membership.status = 'ACTIVE'`,
        [input.workspaceId, input.userId],
      );
      const row = result.rows[0];
      return row === undefined
        ? null
        : { externalChatId: row.external_user_id, identityId: row.identity_id, role: row.role };
    },
  );
}

/** The chat's active conversation, or null. An expired one is cancelled here. */
export async function readActiveConversation(
  pool: pg.Pool,
  input: { workspaceId: string; externalChatId: string; now?: Date },
): Promise<Conversation | null> {
  const now = input.now ?? new Date();
  return withTenantDbContext(
    pool,
    { tenantContext: { workspaceId: input.workspaceId } },
    async (client) => {
      const result = await client.query<ConversationRow>(
        `${SELECT_CONVERSATION}
         WHERE conversation.workspace_id = $1
           AND conversation.external_chat_id = $2
           AND conversation.channel = 'telegram'
           AND conversation.step <> ALL($3::text[])`,
        [input.workspaceId, input.externalChatId, ["completed", "cancelled"]],
      );
      const row = result.rows[0];
      if (row === undefined) {
        return null;
      }
      const conversation = toConversation(row);
      if (conversation.expiresAt.getTime() <= now.getTime()) {
        await client.query(
          `UPDATE documents.messaging_conversation
           SET step = 'cancelled', updated_at = now()
           WHERE workspace_id = $1 AND id = $2`,
          [input.workspaceId, conversation.id],
        );
        return null;
      }
      return conversation;
    },
  );
}

/** A conversation by id, for a callback. The caller checks chat and user. */
export async function readConversation(
  pool: pg.Pool,
  input: { workspaceId: string; id: string },
): Promise<Conversation | null> {
  return withTenantDbContext(
    pool,
    { tenantContext: { workspaceId: input.workspaceId }, readOnly: true },
    async (client) => {
      const result = await client.query<ConversationRow>(
        `${SELECT_CONVERSATION}
         WHERE conversation.workspace_id = $1 AND conversation.id = $2`,
        [input.workspaceId, input.id],
      );
      const row = result.rows[0];
      return row === undefined ? null : toConversation(row);
    },
  );
}

/**
 * Opens a conversation for a chat. Any active conversation of that chat is
 * cancelled in the same transaction (a new message wins over an unfinished one).
 */
export async function openConversation(
  pool: pg.Pool,
  input: {
    workspaceId: string;
    externalChatId: string;
    identityId: string;
    flowType: ConversationFlow;
    step: ConversationStep;
    draft: ConversationDraft;
    documentId?: string;
    expiresAt: Date;
    id?: string;
  },
): Promise<Conversation> {
  const id = input.id ?? randomUUID();
  return withTenantDbContext(
    pool,
    { tenantContext: { workspaceId: input.workspaceId } },
    async (client) => {
      await cancelActive(client, input.workspaceId, input.externalChatId);
      await client.query(
        `INSERT INTO documents.messaging_conversation (
           workspace_id, id, channel, external_chat_id, messaging_identity_id,
           flow_type, step, draft_payload, document_id, expires_at
         ) VALUES ($1, $2, 'telegram', $3, $4, $5, $6, $7::jsonb, $8, $9)`,
        [
          input.workspaceId,
          id,
          input.externalChatId,
          input.identityId,
          input.flowType,
          input.step,
          JSON.stringify(input.draft),
          input.documentId ?? null,
          input.expiresAt,
        ],
      );
      const created = await client.query<ConversationRow>(
        `${SELECT_CONVERSATION} WHERE conversation.workspace_id = $1 AND conversation.id = $2`,
        [input.workspaceId, id],
      );
      const row = created.rows[0];
      if (row === undefined) {
        throw new Error("messaging conversation was not stored");
      }
      return toConversation(row);
    },
  );
}

/** Updates the step, the draft, the expiry or the created entity of a conversation. */
export async function saveConversation(
  pool: pg.Pool,
  input: { workspaceId: string; id: string; patch: ConversationPatch },
): Promise<Conversation> {
  const { patch } = input;
  return withTenantDbContext(
    pool,
    { tenantContext: { workspaceId: input.workspaceId } },
    async (client) => {
      const updated = await client.query(
        `UPDATE documents.messaging_conversation
         SET step = COALESCE($3, step),
             draft_payload = COALESCE($4::jsonb, draft_payload),
             expires_at = COALESCE($5, expires_at),
             telegram_message_id = COALESCE($6, telegram_message_id),
             created_entity_type = COALESCE($7, created_entity_type),
             created_entity_id = COALESCE($8::uuid, created_entity_id),
             updated_at = now()
         WHERE workspace_id = $1 AND id = $2`,
        [
          input.workspaceId,
          input.id,
          patch.step ?? null,
          patch.draft === undefined ? null : JSON.stringify(patch.draft),
          patch.expiresAt ?? null,
          patch.telegramMessageId ?? null,
          patch.createdEntity?.type ?? null,
          patch.createdEntity?.id ?? null,
        ],
      );
      if ((updated.rowCount ?? 0) !== 1) {
        throw new Error("messaging conversation was not found");
      }
      const row = await client.query<ConversationRow>(
        `${SELECT_CONVERSATION} WHERE conversation.workspace_id = $1 AND conversation.id = $2`,
        [input.workspaceId, input.id],
      );
      const found = row.rows[0];
      if (found === undefined) {
        throw new Error("messaging conversation was not found");
      }
      return toConversation(found);
    },
  );
}

/** Cancels the active conversation of a chat when a user writes "cancelar". */
export async function cancelActiveConversation(
  pool: pg.Pool,
  input: { workspaceId: string; externalChatId: string },
): Promise<void> {
  await withTenantDbContext(
    pool,
    { tenantContext: { workspaceId: input.workspaceId } },
    async (client) => {
      await cancelActive(client, input.workspaceId, input.externalChatId);
    },
  );
}

export function isActiveStep(step: ConversationStep): boolean {
  return (ACTIVE_STEPS as readonly string[]).includes(step);
}

async function cancelActive(
  client: pg.PoolClient,
  workspaceId: string,
  externalChatId: string,
): Promise<void> {
  await client.query(
    `UPDATE documents.messaging_conversation
     SET step = 'cancelled', updated_at = now()
     WHERE workspace_id = $1
       AND channel = 'telegram'
       AND external_chat_id = $2
       AND step NOT IN ('completed', 'cancelled')`,
    [workspaceId, externalChatId],
  );
}

function toConversation(row: ConversationRow): Conversation {
  if (!(FLOW_TYPES as readonly string[]).includes(row.flow_type)) {
    throw new Error("stored conversation flow is not readable");
  }
  if (!(CONVERSATION_STEPS as readonly string[]).includes(row.step)) {
    throw new Error("stored conversation step is not readable");
  }
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    externalChatId: row.external_chat_id,
    messagingIdentityId: row.messaging_identity_id,
    userId: row.user_id,
    flowType: row.flow_type as ConversationFlow,
    step: row.step as ConversationStep,
    draft: row.draft_payload,
    documentId: row.document_id,
    createdEntityType:
      row.created_entity_type === "sale" ||
      row.created_entity_type === "expense" ||
      row.created_entity_type === "collection"
        ? row.created_entity_type
        : null,
    createdEntityId: row.created_entity_id,
    telegramMessageId: row.telegram_message_id === null ? null : Number(row.telegram_message_id),
    expiresAt: row.expires_at,
  };
}
