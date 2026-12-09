CREATE SCHEMA "audit";
--> statement-breakpoint
CREATE SCHEMA "system";
--> statement-breakpoint
CREATE TABLE "audit"."command_audit_event" (
	"workspace_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"command_id" uuid NOT NULL,
	"correlation_id" uuid NOT NULL,
	"causation_id" uuid,
	"actor_id" text,
	"action" text NOT NULL,
	"subject_type" text NOT NULL,
	"subject_id" uuid NOT NULL,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "command_audit_event_workspace_id_id_pk" PRIMARY KEY("workspace_id","id")
);
--> statement-breakpoint
ALTER TABLE "audit"."command_audit_event" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "system"."command_probe" (
	"workspace_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"label" text NOT NULL,
	CONSTRAINT "command_probe_workspace_id_id_pk" PRIMARY KEY("workspace_id","id")
);
--> statement-breakpoint
ALTER TABLE "system"."command_probe" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "system"."idempotency_record" (
	"workspace_id" uuid NOT NULL,
	"scope" text NOT NULL,
	"idempotency_key" text NOT NULL,
	"fingerprint" text NOT NULL,
	"command_id" uuid NOT NULL,
	"correlation_id" uuid NOT NULL,
	"causation_id" uuid,
	"status" text NOT NULL,
	"result" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "idempotency_record_workspace_id_scope_idempotency_key_pk" PRIMARY KEY("workspace_id","scope","idempotency_key"),
	CONSTRAINT "idempotency_record_status_check" CHECK ("system"."idempotency_record"."status" IN ('started', 'completed'))
);
--> statement-breakpoint
ALTER TABLE "system"."idempotency_record" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "system"."outbox_message" (
	"workspace_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"command_id" uuid NOT NULL,
	"message_type" text NOT NULL,
	"payload" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "outbox_message_workspace_id_id_pk" PRIMARY KEY("workspace_id","id")
);
--> statement-breakpoint
ALTER TABLE "system"."outbox_message" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "command_audit_event_workspace" ON "audit"."command_audit_event" AS PERMISSIVE FOR ALL TO public USING (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "command_probe_workspace" ON "system"."command_probe" AS PERMISSIVE FOR ALL TO public USING (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "idempotency_record_workspace" ON "system"."idempotency_record" AS PERMISSIVE FOR ALL TO public USING (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "outbox_message_workspace" ON "system"."outbox_message" AS PERMISSIVE FOR ALL TO public USING (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid);--> statement-breakpoint
ALTER TABLE "audit"."command_audit_event" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "system"."command_probe" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "system"."idempotency_record" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "system"."outbox_message" FORCE ROW LEVEL SECURITY;