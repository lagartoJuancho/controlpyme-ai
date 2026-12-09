import { sql } from "drizzle-orm";
import { check, jsonb, pgSchema, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { tenantWorkspacePolicy } from "./rls.js";

/**
 * Minimal command runtime tables (EP-14-005).
 * Not product entities. Idempotency, audit and outbox share the command transaction.
 * `system.command_probe` is the non-financial fixture the tests mutate.
 */

export const systemSchema = pgSchema("system");
export const auditSchema = pgSchema("audit");

export const idempotencyRecord = systemSchema
  .table(
    "idempotency_record",
    {
      workspaceId: uuid("workspace_id").notNull(),
      scope: text("scope").notNull(),
      idempotencyKey: text("idempotency_key").notNull(),
      fingerprint: text("fingerprint").notNull(),
      commandId: uuid("command_id").notNull(),
      correlationId: uuid("correlation_id").notNull(),
      causationId: uuid("causation_id"),
      status: text("status").notNull(),
      result: jsonb("result"),
      createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
        .notNull()
        .defaultNow(),
    },
    (table) => [
      primaryKey({ columns: [table.workspaceId, table.scope, table.idempotencyKey] }),
      check("idempotency_record_status_check", sql`${table.status} IN ('started', 'completed')`),
      tenantWorkspacePolicy("idempotency_record_workspace"),
    ],
  )
  .enableRLS();

export const outboxMessage = systemSchema
  .table(
    "outbox_message",
    {
      workspaceId: uuid("workspace_id").notNull(),
      id: uuid("id").notNull(),
      commandId: uuid("command_id").notNull(),
      messageType: text("message_type").notNull(),
      payload: jsonb("payload").notNull(),
      createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
        .notNull()
        .defaultNow(),
    },
    (table) => [
      primaryKey({ columns: [table.workspaceId, table.id] }),
      tenantWorkspacePolicy("outbox_message_workspace"),
    ],
  )
  .enableRLS();

export const commandProbe = systemSchema
  .table(
    "command_probe",
    {
      workspaceId: uuid("workspace_id").notNull(),
      id: uuid("id").notNull(),
      label: text("label").notNull(),
    },
    (table) => [
      primaryKey({ columns: [table.workspaceId, table.id] }),
      tenantWorkspacePolicy("command_probe_workspace"),
    ],
  )
  .enableRLS();

export const commandAuditEvent = auditSchema
  .table(
    "command_audit_event",
    {
      workspaceId: uuid("workspace_id").notNull(),
      id: uuid("id").notNull(),
      commandId: uuid("command_id").notNull(),
      correlationId: uuid("correlation_id").notNull(),
      causationId: uuid("causation_id"),
      actorId: text("actor_id"),
      action: text("action").notNull(),
      subjectType: text("subject_type").notNull(),
      subjectId: uuid("subject_id").notNull(),
      recordedAt: timestamp("recorded_at", { withTimezone: true, mode: "date" })
        .notNull()
        .defaultNow(),
    },
    (table) => [
      primaryKey({ columns: [table.workspaceId, table.id] }),
      tenantWorkspacePolicy("command_audit_event_workspace"),
    ],
  )
  .enableRLS();
