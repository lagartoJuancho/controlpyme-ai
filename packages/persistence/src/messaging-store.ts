/**
 * Telegram identity, one-time link codes and update dedup.
 *
 * Looking up an external user happens before the workspace is known, so those
 * reads go through fixed SECURITY DEFINER functions. A linked chat never
 * confirms a financial movement (D-WA-005). An unknown sender gets no
 * workspace data (D-WA-007).
 */
import { createHash, randomBytes, randomUUID } from "node:crypto";
import type pg from "pg";
import { DocumentIntakeError } from "./document-intake.js";
import { withTenantDbContext } from "./tenant-db-context.js";

/**
 * Roles that may link Telegram and send receipts. ACCOUNTANT is included so the
 * accountant can send the invoices the company issued (Bloque 2A). The web
 * documents module keeps its own list.
 */
const UPLOAD_ROLES = ["ADMIN", "OPERATOR", "OWNER", "SELLER", "ACCOUNTANT"] as const;
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const LINK_CODE_TTL_MS = 10 * 60 * 1000;

export type MessagingOutcome =
  | "ignored_group"
  | "linked"
  | "link_rejected"
  | "unlinked"
  | "instruction"
  | "ingested"
  | "duplicate_file"
  | "rejected_file"
  | "conversation"
  | "callback"
  | "forbidden";

export type TelegramLinkStatus = {
  readonly linked: boolean;
  readonly externalUsername: string | null;
  readonly linkedAt: string | null;
};

export type IssuedTelegramLinkCode = {
  readonly code: string;
  readonly expiresAt: string;
};

export type ResolvedTelegramSender = {
  readonly workspaceId: string;
  readonly userId: string;
};

export function hashLinkCode(code: string): string {
  return createHash("sha256").update(code.trim().toUpperCase()).digest("hex");
}

export async function readTelegramLinkStatus(
  pool: pg.Pool,
  workspaceId: string,
  userId: string,
): Promise<TelegramLinkStatus> {
  return withTenantDbContext(
    pool,
    { tenantContext: { workspaceId }, readOnly: true },
    async (client) => {
      await requireUploadMembership(client, workspaceId, userId);
      const result = await client.query<{
        external_username: string | null;
        linked_at: Date;
      }>(
        `SELECT identity.external_username, identity.linked_at
         FROM documents.messaging_identity AS identity
         WHERE identity.workspace_id = $1
           AND identity.user_id = $2
           AND identity.channel = 'telegram'
           AND identity.revoked_at IS NULL`,
        [workspaceId, userId],
      );
      const row = result.rows[0];
      if (row === undefined) {
        return { linked: false, externalUsername: null, linkedAt: null };
      }
      return {
        linked: true,
        externalUsername: row.external_username,
        linkedAt: row.linked_at.toISOString(),
      };
    },
  );
}

export async function issueTelegramLinkCode(
  pool: pg.Pool,
  workspaceId: string,
  userId: string,
  now = new Date(),
): Promise<IssuedTelegramLinkCode> {
  const code = randomLinkCode();
  const expiresAt = new Date(now.getTime() + LINK_CODE_TTL_MS);
  await withTenantDbContext(pool, { tenantContext: { workspaceId } }, async (client) => {
    await requireUploadMembership(client, workspaceId, userId);
    await client.query(
      `INSERT INTO documents.messaging_link_code (
         workspace_id, id, user_id, code_hash, expires_at
       ) VALUES ($1, $2, $3, $4, $5)`,
      [workspaceId, randomUUID(), userId, hashLinkCode(code), expiresAt],
    );
  });
  return { code, expiresAt: expiresAt.toISOString() };
}

export async function revokeTelegramLink(
  pool: pg.Pool,
  workspaceId: string,
  userId: string,
): Promise<void> {
  await withTenantDbContext(pool, { tenantContext: { workspaceId } }, async (client) => {
    await requireUploadMembership(client, workspaceId, userId);
    await client.query(
      `UPDATE documents.messaging_identity AS identity
       SET revoked_at = now()
       WHERE identity.workspace_id = $1
         AND identity.user_id = $2
         AND identity.channel = 'telegram'
         AND identity.revoked_at IS NULL`,
      [workspaceId, userId],
    );
  });
}

export async function messagingUpdateOutcome(
  pool: pg.Pool,
  channel: string,
  externalUpdateId: string,
): Promise<MessagingOutcome | null> {
  const result = await pool.query<{ messaging_update_outcome: string | null }>(
    `SELECT documents.messaging_update_outcome($1::text, $2::text) AS messaging_update_outcome`,
    [channel, externalUpdateId],
  );
  return outcomeOrNull(result.rows[0]?.messaging_update_outcome ?? null);
}

export async function rememberMessagingUpdate(
  pool: pg.Pool,
  input: {
    channel: string;
    externalUpdateId: string;
    workspaceId: string | null;
    outcome: MessagingOutcome;
  },
): Promise<MessagingOutcome> {
  const result = await pool.query<{ remember_messaging_update: string }>(
    `SELECT documents.remember_messaging_update($1::text, $2::text, $3::uuid, $4::text) AS remember_messaging_update`,
    [input.channel, input.externalUpdateId, input.workspaceId, input.outcome],
  );
  const stored = outcomeOrNull(result.rows[0]?.remember_messaging_update ?? null);
  if (stored === null) {
    throw new DocumentIntakeError("messaging update outcome is not readable");
  }
  return stored;
}

export async function consumeTelegramLinkCode(
  pool: pg.Pool,
  input: {
    code: string;
    externalUserId: string;
    externalUsername: string | null;
    externalUpdateId: string;
  },
): Promise<MessagingOutcome> {
  const result = await pool.query<{ consume_telegram_link_code: string }>(
    `SELECT documents.consume_telegram_link_code($1::text, $2::text, $3::text, $4::text) AS consume_telegram_link_code`,
    [
      hashLinkCode(input.code),
      input.externalUserId,
      input.externalUsername ?? "",
      input.externalUpdateId,
    ],
  );
  const stored = outcomeOrNull(result.rows[0]?.consume_telegram_link_code ?? null);
  if (stored !== "linked" && stored !== "link_rejected") {
    throw new DocumentIntakeError("messaging link outcome is not readable");
  }
  return stored;
}

export async function resolveTelegramSender(
  pool: pg.Pool,
  externalUserId: string,
): Promise<ResolvedTelegramSender | null> {
  const result = await pool.query<{ workspace_id: string; user_id: string }>(
    `SELECT workspace_id::text AS workspace_id, user_id::text AS user_id
     FROM documents.resolve_telegram_sender($1::text)`,
    [externalUserId],
  );
  const row = result.rows[0];
  if (row === undefined) {
    return null;
  }
  return { workspaceId: row.workspace_id, userId: row.user_id };
}

function outcomeOrNull(value: string | null): MessagingOutcome | null {
  if (
    value === "ignored_group" ||
    value === "linked" ||
    value === "link_rejected" ||
    value === "unlinked" ||
    value === "instruction" ||
    value === "ingested" ||
    value === "duplicate_file" ||
    value === "rejected_file" ||
    value === "conversation" ||
    value === "callback" ||
    value === "forbidden"
  ) {
    return value;
  }
  return null;
}

function randomLinkCode(): string {
  const bytes = randomBytes(8);
  return [...bytes].map((byte) => CODE_ALPHABET[byte % CODE_ALPHABET.length] ?? "A").join("");
}

async function requireUploadMembership(
  client: pg.PoolClient,
  workspaceId: string,
  userId: string,
): Promise<void> {
  const actor = await client.query(
    `SELECT 1 FROM access.membership
     WHERE workspace_id = $1 AND user_id = $2 AND status = 'ACTIVE' AND role::text = ANY($3::text[])`,
    [workspaceId, userId, UPLOAD_ROLES],
  );
  if ((actor.rowCount ?? 0) !== 1) {
    throw new DocumentIntakeError("document actor is not allowed to upload");
  }
}
