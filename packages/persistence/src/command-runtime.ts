/**
 * Minimal command runtime (EP-14-005).
 *
 * One command is one TenantDbContext transaction: claim idempotency, run the
 * handler, append an audit row, append an outbox row, store the result.
 * Rollback drops all of them. The same key and payload replays the stored
 * result and does not run the handler again. The same key and a different
 * payload fails without writing.
 *
 * The caller supplies workspaceId from an already authorized context
 * (INV-SEC-033). This module does not read HTTP. RLS still applies when the
 * session user is controlpyme_runtime.
 */
import { createHash, randomUUID } from "node:crypto";
import type pg from "pg";
import { withTenantDbContext } from "./tenant-db-context.js";

const MAX_TOKEN = 256;

export class CommandInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CommandInputError";
  }
}

export class IdempotencyConflictError extends Error {
  constructor() {
    super("idempotency key was already used with a different payload");
    this.name = "IdempotencyConflictError";
  }
}

export type CommandSpec = {
  readonly workspaceId: string;
  readonly actorId?: string;
  readonly scope: string;
  readonly idempotencyKey: string;
  readonly commandId: string;
  readonly correlationId: string;
  readonly causationId?: string;
  readonly action: string;
  readonly subjectType: string;
  readonly subjectId: string;
  readonly outboxType: string;
  readonly payload: unknown;
};

export type CommandSuccess<T> = {
  readonly replayed: boolean;
  readonly commandId: string;
  readonly result: T;
};

type Claimed = { readonly kind: "claimed" };
type Replay = { readonly kind: "replay"; readonly commandId: string; readonly result: unknown };

export function commandFingerprint(payload: unknown): string {
  return createHash("sha256").update(stableJson(payload)).digest("hex");
}

export async function executeCommand<T extends Record<string, unknown>>(
  pool: pg.Pool,
  spec: CommandSpec,
  handler: (client: pg.PoolClient, payload: unknown) => Promise<T>,
): Promise<CommandSuccess<T>> {
  assertSpec(spec);
  const fingerprint = commandFingerprint(spec.payload);

  return withTenantDbContext(
    pool,
    {
      tenantContext: {
        workspaceId: spec.workspaceId,
        ...(spec.actorId === undefined ? {} : { actorId: spec.actorId }),
      },
    },
    async (client) => {
      const claim = await claimIdempotency(client, spec, fingerprint);
      if (claim.kind === "replay") {
        return {
          replayed: true,
          commandId: claim.commandId,
          result: asResult<T>(claim.result),
        };
      }

      const result = asResult<T>(await handler(client, spec.payload));
      const auditId = randomUUID();
      const outboxId = randomUUID();

      await client.query(
        `INSERT INTO audit.command_audit_event (
           workspace_id, id, command_id, correlation_id, causation_id, actor_id,
           action, subject_type, subject_id
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          spec.workspaceId,
          auditId,
          spec.commandId,
          spec.correlationId,
          spec.causationId ?? null,
          spec.actorId ?? null,
          spec.action,
          spec.subjectType,
          spec.subjectId,
        ],
      );

      await client.query(
        `INSERT INTO system.outbox_message (
           workspace_id, id, command_id, message_type, payload
         ) VALUES ($1, $2, $3, $4, $5::jsonb)`,
        [
          spec.workspaceId,
          outboxId,
          spec.commandId,
          spec.outboxType,
          JSON.stringify({ commandId: spec.commandId, result }),
        ],
      );

      const completed = await client.query(
        `UPDATE system.idempotency_record
         SET status = 'completed', result = $4::jsonb
         WHERE workspace_id = $1 AND scope = $2 AND idempotency_key = $3 AND status = 'started'`,
        [spec.workspaceId, spec.scope, spec.idempotencyKey, JSON.stringify(result)],
      );
      if (completed.rowCount !== 1) {
        throw new Error("idempotency claim could not be completed");
      }

      return { replayed: false, commandId: spec.commandId, result };
    },
  );
}

function assertSpec(spec: CommandSpec): void {
  requireToken(spec.scope, "scope");
  requireToken(spec.idempotencyKey, "idempotencyKey");
  requireToken(spec.commandId, "commandId");
  requireToken(spec.correlationId, "correlationId");
  requireToken(spec.action, "action");
  requireToken(spec.subjectType, "subjectType");
  requireToken(spec.subjectId, "subjectId");
  requireToken(spec.outboxType, "outboxType");
  if (spec.causationId !== undefined) {
    requireToken(spec.causationId, "causationId");
  }
  if (spec.actorId !== undefined) {
    requireToken(spec.actorId, "actorId");
  }
}

function requireToken(value: string, field: string): void {
  if (value.trim() === "" || value.length > MAX_TOKEN) {
    throw new CommandInputError(`${field} is required and must be at most ${MAX_TOKEN} characters`);
  }
}

async function claimIdempotency(
  client: pg.PoolClient,
  spec: CommandSpec,
  fingerprint: string,
): Promise<Claimed | Replay> {
  const inserted = await client.query(
    `INSERT INTO system.idempotency_record (
       workspace_id, scope, idempotency_key, fingerprint, command_id,
       correlation_id, causation_id, status
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'started')
     ON CONFLICT (workspace_id, scope, idempotency_key) DO NOTHING
     RETURNING command_id`,
    [
      spec.workspaceId,
      spec.scope,
      spec.idempotencyKey,
      fingerprint,
      spec.commandId,
      spec.correlationId,
      spec.causationId ?? null,
    ],
  );
  if ((inserted.rowCount ?? 0) === 1) {
    return { kind: "claimed" };
  }

  const existing = await client.query<{
    fingerprint: string;
    status: string;
    result: unknown;
    command_id: string;
  }>(
    `SELECT fingerprint, status, result, command_id::text AS command_id
     FROM system.idempotency_record
     WHERE workspace_id = $1 AND scope = $2 AND idempotency_key = $3
     FOR UPDATE`,
    [spec.workspaceId, spec.scope, spec.idempotencyKey],
  );
  const row = existing.rows[0];
  if (row === undefined) {
    throw new Error("idempotency claim lost the row");
  }
  if (row.fingerprint !== fingerprint) {
    throw new IdempotencyConflictError();
  }
  if (row.status !== "completed") {
    throw new Error("idempotency record is not replayable");
  }
  return { kind: "replay", commandId: row.command_id, result: row.result };
}

function asResult<T extends Record<string, unknown>>(value: unknown): T {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new CommandInputError("command result must be a JSON object");
  }
  return value as T;
}

function stableJson(value: unknown): string {
  if (value === undefined) {
    throw new CommandInputError("command payload must be JSON");
  }
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value) ?? "null";
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableJson(item)).join(",")}]`;
  }
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${stableJson(record[key])}`).join(",")}}`;
}
