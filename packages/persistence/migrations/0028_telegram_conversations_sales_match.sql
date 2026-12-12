CREATE TABLE "documents"."messaging_conversation" (
	"workspace_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"channel" text DEFAULT 'telegram' NOT NULL,
	"external_chat_id" text NOT NULL,
	"messaging_identity_id" uuid NOT NULL,
	"flow_type" text NOT NULL,
	"step" text NOT NULL,
	"draft_payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"document_id" uuid,
	"created_entity_type" text,
	"created_entity_id" uuid,
	"telegram_message_id" bigint,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "messaging_conversation_workspace_id_id_pk" PRIMARY KEY("workspace_id","id"),
	CONSTRAINT "messaging_conversation_channel" CHECK ("documents"."messaging_conversation"."channel" = 'telegram'),
	CONSTRAINT "messaging_conversation_flow_type" CHECK ("documents"."messaging_conversation"."flow_type" IN ('sale_text', 'document_triage')),
	CONSTRAINT "messaging_conversation_step" CHECK ("documents"."messaging_conversation"."step" IN (
          'awaiting_amount', 'awaiting_customer', 'awaiting_billing_status', 'awaiting_seller',
          'awaiting_sale_match', 'awaiting_direction', 'completed', 'cancelled'
        )),
	CONSTRAINT "messaging_conversation_draft_object" CHECK (jsonb_typeof("documents"."messaging_conversation"."draft_payload") = 'object'),
	CONSTRAINT "messaging_conversation_created_entity" CHECK (("documents"."messaging_conversation"."created_entity_type" IS NULL AND "documents"."messaging_conversation"."created_entity_id" IS NULL)
          OR ("documents"."messaging_conversation"."created_entity_type" = 'sale' AND "documents"."messaging_conversation"."created_entity_id" IS NOT NULL)),
	CONSTRAINT "messaging_conversation_document_flow" CHECK ("documents"."messaging_conversation"."flow_type" = 'sale_text' OR "documents"."messaging_conversation"."document_id" IS NOT NULL)
);
--> statement-breakpoint
ALTER TABLE "documents"."messaging_conversation" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "documents"."messaging_conversation" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "documents"."messaging_inbox" DROP CONSTRAINT "messaging_inbox_outcome";--> statement-breakpoint
ALTER TABLE "documents"."messaging_conversation" ADD CONSTRAINT "messaging_conversation_workspace_fk" FOREIGN KEY ("workspace_id") REFERENCES "access"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents"."messaging_conversation" ADD CONSTRAINT "messaging_conversation_identity_fk" FOREIGN KEY ("workspace_id","messaging_identity_id") REFERENCES "documents"."messaging_identity"("workspace_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents"."messaging_conversation" ADD CONSTRAINT "messaging_conversation_document_fk" FOREIGN KEY ("workspace_id","document_id") REFERENCES "documents"."document"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "messaging_conversation_active_chat_uq" ON "documents"."messaging_conversation" USING btree ("workspace_id","channel","external_chat_id") WHERE "documents"."messaging_conversation"."step" NOT IN ('completed', 'cancelled');--> statement-breakpoint
ALTER TABLE "documents"."messaging_inbox" ADD CONSTRAINT "messaging_inbox_outcome" CHECK ("documents"."messaging_inbox"."outcome" IN (
          'ignored_group', 'linked', 'link_rejected', 'unlinked', 'instruction',
          'ingested', 'duplicate_file', 'rejected_file', 'conversation', 'callback', 'forbidden'
        ));--> statement-breakpoint
CREATE POLICY "messaging_conversation_workspace" ON "documents"."messaging_conversation" AS PERMISSIVE FOR ALL TO public USING (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid);--> statement-breakpoint
CREATE OR REPLACE FUNCTION documents.consume_telegram_link_code(
  p_code_hash text,
  p_external_user_id text,
  p_external_username text,
  p_update_id text
) RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = documents, access, pg_temp
AS $$
DECLARE
  v_workspace uuid;
  v_user uuid;
  stored text;
BEGIN
  SELECT inbox.outcome INTO stored
  FROM documents.messaging_inbox AS inbox
  WHERE inbox.channel = 'telegram' AND inbox.external_update_id = p_update_id;
  IF stored IS NOT NULL THEN
    RETURN stored;
  END IF;

  SELECT code.workspace_id, code.user_id
    INTO v_workspace, v_user
  FROM documents.messaging_link_code AS code
  WHERE code.code_hash = p_code_hash
    AND code.consumed_at IS NULL
    AND code.expires_at > now()
  FOR UPDATE;

  IF v_user IS NULL THEN
    RETURN documents.remember_messaging_update('telegram', p_update_id, NULL, 'link_rejected');
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM access.membership AS membership
    WHERE membership.workspace_id = v_workspace
      AND membership.user_id = v_user
      AND membership.status::text = 'ACTIVE'
      AND membership.role::text IN ('ADMIN', 'OPERATOR', 'OWNER', 'SELLER', 'ACCOUNTANT')
  ) THEN
    UPDATE documents.messaging_link_code AS code
    SET consumed_at = now()
    WHERE code.workspace_id = v_workspace
      AND code.user_id = v_user
      AND code.code_hash = p_code_hash
      AND code.consumed_at IS NULL;
    RETURN documents.remember_messaging_update('telegram', p_update_id, v_workspace, 'link_rejected');
  END IF;

  UPDATE documents.messaging_link_code AS code
  SET consumed_at = now()
  WHERE code.workspace_id = v_workspace
    AND code.user_id = v_user
    AND code.code_hash = p_code_hash
    AND code.consumed_at IS NULL;

  UPDATE documents.messaging_identity AS identity
  SET revoked_at = now()
  WHERE identity.revoked_at IS NULL
    AND identity.channel = 'telegram'
    AND (
      (identity.workspace_id = v_workspace AND identity.user_id = v_user)
      OR identity.external_user_id = p_external_user_id
    );

  INSERT INTO documents.messaging_identity (
    workspace_id, id, user_id, channel, external_user_id, external_username
  ) VALUES (
    v_workspace,
    gen_random_uuid(),
    v_user,
    'telegram',
    p_external_user_id,
    NULLIF(btrim(p_external_username), '')
  );

  RETURN documents.remember_messaging_update('telegram', p_update_id, v_workspace, 'linked');
END;
$$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION documents.resolve_telegram_sender(p_external_user_id text)
RETURNS TABLE (workspace_id uuid, user_id uuid)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = documents, access, pg_temp
AS $$
  SELECT identity.workspace_id, identity.user_id
  FROM documents.messaging_identity AS identity
  JOIN access.membership AS membership
    ON membership.workspace_id = identity.workspace_id
   AND membership.user_id = identity.user_id
  WHERE identity.channel = 'telegram'
    AND identity.external_user_id = p_external_user_id
    AND identity.revoked_at IS NULL
    AND membership.status::text = 'ACTIVE'
    AND membership.role::text IN ('ADMIN', 'OPERATOR', 'OWNER', 'SELLER', 'ACCOUNTANT');
$$;--> statement-breakpoint
CREATE FUNCTION documents.resolve_telegram_chat_context(p_external_user_id text)
RETURNS TABLE (workspace_id uuid, user_id uuid, identity_id uuid, role text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = documents, access, pg_temp
AS $$
  SELECT identity.workspace_id, identity.user_id, identity.id, membership.role::text
  FROM documents.messaging_identity AS identity
  JOIN access.membership AS membership
    ON membership.workspace_id = identity.workspace_id
   AND membership.user_id = identity.user_id
  WHERE identity.channel = 'telegram'
    AND identity.external_user_id = p_external_user_id
    AND identity.revoked_at IS NULL
    AND membership.status::text = 'ACTIVE'
    AND membership.role::text IN ('ADMIN', 'OPERATOR', 'OWNER', 'SELLER', 'ACCOUNTANT');
$$;--> statement-breakpoint
ALTER FUNCTION documents.resolve_telegram_chat_context(text) OWNER TO controlpyme_auth_definer;--> statement-breakpoint
REVOKE ALL ON FUNCTION documents.resolve_telegram_chat_context(text) FROM PUBLIC;--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'controlpyme_runtime') THEN
    GRANT SELECT, INSERT, UPDATE ON TABLE documents.messaging_conversation TO controlpyme_runtime;
    GRANT EXECUTE ON FUNCTION documents.resolve_telegram_chat_context(text) TO controlpyme_runtime;
  END IF;
END $$;
