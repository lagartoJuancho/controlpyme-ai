CREATE TABLE "documents"."messaging_identity" (
	"workspace_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"channel" text NOT NULL,
	"external_user_id" text NOT NULL,
	"external_username" text,
	"linked_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "messaging_identity_workspace_id_id_pk" PRIMARY KEY("workspace_id","id"),
	CONSTRAINT "messaging_identity_channel" CHECK ("documents"."messaging_identity"."channel" = 'telegram')
);
--> statement-breakpoint
ALTER TABLE "documents"."messaging_identity" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "documents"."messaging_inbox" (
	"channel" text NOT NULL,
	"external_update_id" text NOT NULL,
	"workspace_id" uuid,
	"outcome" text NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "messaging_inbox_channel_external_update_id_pk" PRIMARY KEY("channel","external_update_id"),
	CONSTRAINT "messaging_inbox_channel" CHECK ("documents"."messaging_inbox"."channel" = 'telegram'),
	CONSTRAINT "messaging_inbox_outcome" CHECK ("documents"."messaging_inbox"."outcome" IN (
          'ignored_group', 'linked', 'link_rejected', 'unlinked', 'instruction',
          'ingested', 'duplicate_file', 'rejected_file'
        ))
);
--> statement-breakpoint
ALTER TABLE "documents"."messaging_inbox" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "documents"."messaging_link_code" (
	"workspace_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"code_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "messaging_link_code_workspace_id_id_pk" PRIMARY KEY("workspace_id","id"),
	CONSTRAINT "messaging_link_code_hash_hex" CHECK ("documents"."messaging_link_code"."code_hash" ~ '^[a-f0-9]{64}$')
);
--> statement-breakpoint
ALTER TABLE "documents"."messaging_link_code" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "documents"."document" DROP CONSTRAINT "document_channel_web";--> statement-breakpoint
ALTER TABLE "documents"."messaging_identity" ADD CONSTRAINT "messaging_identity_membership_fk" FOREIGN KEY ("workspace_id","user_id") REFERENCES "access"."membership"("workspace_id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents"."messaging_inbox" ADD CONSTRAINT "messaging_inbox_workspace_fk" FOREIGN KEY ("workspace_id") REFERENCES "access"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents"."messaging_link_code" ADD CONSTRAINT "messaging_link_code_membership_fk" FOREIGN KEY ("workspace_id","user_id") REFERENCES "access"."membership"("workspace_id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "messaging_identity_external_active_uq" ON "documents"."messaging_identity" USING btree ("channel","external_user_id") WHERE "documents"."messaging_identity"."revoked_at" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "messaging_identity_user_active_uq" ON "documents"."messaging_identity" USING btree ("workspace_id","user_id","channel") WHERE "documents"."messaging_identity"."revoked_at" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "messaging_link_code_hash_uq" ON "documents"."messaging_link_code" USING btree ("code_hash");--> statement-breakpoint
ALTER TABLE "documents"."document" ADD CONSTRAINT "document_channel" CHECK ("documents"."document"."channel" IN ('web', 'telegram'));--> statement-breakpoint
CREATE POLICY "messaging_identity_workspace" ON "documents"."messaging_identity" AS PERMISSIVE FOR ALL TO public USING (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "messaging_inbox_workspace" ON "documents"."messaging_inbox" AS PERMISSIVE FOR ALL TO public USING (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "messaging_link_code_workspace" ON "documents"."messaging_link_code" AS PERMISSIVE FOR ALL TO public USING (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid);--> statement-breakpoint
ALTER TABLE "documents"."messaging_identity" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "documents"."messaging_link_code" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "documents"."messaging_inbox" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
GRANT USAGE ON SCHEMA documents TO controlpyme_auth_definer;--> statement-breakpoint
GRANT USAGE ON SCHEMA access TO controlpyme_auth_definer;--> statement-breakpoint
GRANT SELECT ON TABLE access.membership TO controlpyme_auth_definer;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON TABLE documents.messaging_identity TO controlpyme_auth_definer;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON TABLE documents.messaging_link_code TO controlpyme_auth_definer;--> statement-breakpoint
GRANT SELECT, INSERT ON TABLE documents.messaging_inbox TO controlpyme_auth_definer;--> statement-breakpoint
CREATE FUNCTION documents.messaging_update_outcome(p_channel text, p_update_id text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = documents, pg_temp
AS $$
DECLARE
  stored text;
BEGIN
  SELECT inbox.outcome INTO stored
  FROM documents.messaging_inbox AS inbox
  WHERE inbox.channel = p_channel AND inbox.external_update_id = p_update_id;
  RETURN stored;
END;
$$;--> statement-breakpoint
CREATE FUNCTION documents.remember_messaging_update(
  p_channel text,
  p_update_id text,
  p_workspace_id uuid,
  p_outcome text
) RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = documents, pg_temp
AS $$
DECLARE
  stored text;
BEGIN
  INSERT INTO documents.messaging_inbox (channel, external_update_id, workspace_id, outcome)
  VALUES (p_channel, p_update_id, p_workspace_id, p_outcome)
  ON CONFLICT (channel, external_update_id) DO NOTHING;
  SELECT inbox.outcome INTO stored
  FROM documents.messaging_inbox AS inbox
  WHERE inbox.channel = p_channel AND inbox.external_update_id = p_update_id;
  RETURN stored;
END;
$$;--> statement-breakpoint
CREATE FUNCTION documents.consume_telegram_link_code(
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
      AND membership.role::text IN ('ADMIN', 'OPERATOR', 'OWNER', 'SELLER')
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
CREATE FUNCTION documents.resolve_telegram_sender(p_external_user_id text)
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
    AND membership.role::text IN ('ADMIN', 'OPERATOR', 'OWNER', 'SELLER');
$$;--> statement-breakpoint
ALTER FUNCTION documents.messaging_update_outcome(text, text) OWNER TO controlpyme_auth_definer;--> statement-breakpoint
ALTER FUNCTION documents.remember_messaging_update(text, text, uuid, text) OWNER TO controlpyme_auth_definer;--> statement-breakpoint
ALTER FUNCTION documents.consume_telegram_link_code(text, text, text, text) OWNER TO controlpyme_auth_definer;--> statement-breakpoint
ALTER FUNCTION documents.resolve_telegram_sender(text) OWNER TO controlpyme_auth_definer;--> statement-breakpoint
REVOKE ALL ON FUNCTION documents.messaging_update_outcome(text, text) FROM PUBLIC;--> statement-breakpoint
REVOKE ALL ON FUNCTION documents.remember_messaging_update(text, text, uuid, text) FROM PUBLIC;--> statement-breakpoint
REVOKE ALL ON FUNCTION documents.consume_telegram_link_code(text, text, text, text) FROM PUBLIC;--> statement-breakpoint
REVOKE ALL ON FUNCTION documents.resolve_telegram_sender(text) FROM PUBLIC;--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'controlpyme_runtime') THEN
    GRANT SELECT, INSERT, UPDATE ON TABLE documents.messaging_identity TO controlpyme_runtime;
    GRANT SELECT, INSERT, UPDATE ON TABLE documents.messaging_link_code TO controlpyme_runtime;
    GRANT EXECUTE ON FUNCTION documents.messaging_update_outcome(text, text) TO controlpyme_runtime;
    GRANT EXECUTE ON FUNCTION documents.remember_messaging_update(text, text, uuid, text) TO controlpyme_runtime;
    GRANT EXECUTE ON FUNCTION documents.consume_telegram_link_code(text, text, text, text) TO controlpyme_runtime;
    GRANT EXECUTE ON FUNCTION documents.resolve_telegram_sender(text) TO controlpyme_runtime;
  END IF;
END $$;