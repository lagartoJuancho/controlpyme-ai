ALTER TABLE "access"."membership" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "access"."session" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "persistence"."tenancy_child" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "persistence"."tenancy_parent" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "access"."user" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "access"."workspace" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "membership_workspace" ON "access"."membership" AS PERMISSIVE FOR ALL TO public USING (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "session_workspace" ON "access"."session" AS PERMISSIVE FOR ALL TO public USING (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenancy_child_workspace" ON "persistence"."tenancy_child" AS PERMISSIVE FOR ALL TO public USING (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenancy_parent_workspace" ON "persistence"."tenancy_parent" AS PERMISSIVE FOR ALL TO public USING (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "user_visible_in_current_workspace" ON "access"."user" AS PERMISSIVE FOR ALL TO public USING (EXISTS (
    SELECT 1 FROM access.membership AS membership_rls
    WHERE membership_rls.user_id = id
      AND membership_rls.workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid
  )) WITH CHECK (EXISTS (
      SELECT 1 FROM access.membership AS membership_rls
      WHERE membership_rls.user_id = id
        AND membership_rls.workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid
    ));--> statement-breakpoint
CREATE POLICY "workspace_current_tenant" ON "access"."workspace" AS PERMISSIVE FOR ALL TO public USING (id = NULLIF(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK (id = NULLIF(current_setting('app.workspace_id', true), '')::uuid);--> statement-breakpoint
-- FORCE keeps the table owner inside the policies. Superusers and BYPASSRLS still bypass;
-- the application pool role must be neither. Drizzle cannot emit FORCE, so it lives here.
ALTER TABLE "access"."membership" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "access"."session" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "persistence"."tenancy_child" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "persistence"."tenancy_parent" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "access"."user" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "access"."workspace" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
-- NOLOGIN definer for the fixed pre-tenant functions. It is not a connection role.
-- BYPASSRLS is required so FORCE still lets those functions see the one row they name.
-- Do not grant this role to the application pool.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'controlpyme_auth_definer') THEN
    CREATE ROLE controlpyme_auth_definer
      NOLOGIN
      NOSUPERUSER
      NOCREATEDB
      NOCREATEROLE
      NOREPLICATION
      NOINHERIT
      BYPASSRLS;
  END IF;
END
$$;--> statement-breakpoint
ALTER ROLE controlpyme_auth_definer WITH NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOINHERIT BYPASSRLS;--> statement-breakpoint
GRANT USAGE ON SCHEMA access TO controlpyme_auth_definer;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "access"."session" TO controlpyme_auth_definer;--> statement-breakpoint
GRANT SELECT ON TABLE "access"."membership", "access"."workspace", "access"."user" TO controlpyme_auth_definer;--> statement-breakpoint
CREATE OR REPLACE FUNCTION access.lookup_session_by_token_hash(p_token_hash text)
RETURNS TABLE (
  id uuid,
  token_hash text,
  user_id uuid,
  workspace_id uuid,
  external_session_id text,
  auth_time timestamptz,
  authorization_version integer,
  created_at timestamptz,
  last_activity_at timestamptz,
  expires_at timestamptz,
  revoked_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = access, pg_temp
AS $$
  SELECT
    id, token_hash, user_id, workspace_id, external_session_id,
    auth_time, authorization_version, created_at, last_activity_at, expires_at, revoked_at
  FROM access.session
  WHERE token_hash = p_token_hash
  LIMIT 1;
$$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION access.insert_session(
  p_id uuid,
  p_token_hash text,
  p_user_id uuid,
  p_workspace_id uuid,
  p_external_session_id text,
  p_auth_time timestamptz,
  p_authorization_version integer,
  p_created_at timestamptz,
  p_last_activity_at timestamptz,
  p_expires_at timestamptz,
  p_revoked_at timestamptz
) RETURNS void
LANGUAGE sql
VOLATILE
SECURITY DEFINER
SET search_path = access, pg_temp
AS $$
  INSERT INTO access.session (
    id, token_hash, user_id, workspace_id, external_session_id,
    auth_time, authorization_version, created_at, last_activity_at, expires_at, revoked_at
  ) VALUES (
    p_id, p_token_hash, p_user_id, p_workspace_id, p_external_session_id,
    p_auth_time, p_authorization_version, p_created_at, p_last_activity_at, p_expires_at, p_revoked_at
  );
$$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION access.touch_session(p_id uuid, p_last_activity_at timestamptz)
RETURNS void
LANGUAGE sql
VOLATILE
SECURITY DEFINER
SET search_path = access, pg_temp
AS $$
  UPDATE access.session SET last_activity_at = p_last_activity_at WHERE id = p_id;
$$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION access.revoke_session(p_id uuid, p_revoked_at timestamptz)
RETURNS void
LANGUAGE sql
VOLATILE
SECURITY DEFINER
SET search_path = access, pg_temp
AS $$
  UPDATE access.session
  SET revoked_at = p_revoked_at
  WHERE id = p_id AND revoked_at IS NULL;
$$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION access.revoke_sessions_for_user(p_user_id uuid, p_revoked_at timestamptz)
RETURNS void
LANGUAGE sql
VOLATILE
SECURITY DEFINER
SET search_path = access, pg_temp
AS $$
  UPDATE access.session
  SET revoked_at = p_revoked_at
  WHERE user_id = p_user_id AND revoked_at IS NULL;
$$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION access.delete_expired_sessions(p_now timestamptz)
RETURNS integer
LANGUAGE sql
VOLATILE
SECURITY DEFINER
SET search_path = access, pg_temp
AS $$
  WITH removed AS (
    DELETE FROM access.session
    WHERE expires_at <= p_now
    RETURNING 1
  )
  SELECT count(*)::integer FROM removed;
$$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION access.lookup_user_by_workos_user_id(p_workos_user_id text)
RETURNS TABLE (
  id uuid,
  workos_user_id text,
  email text,
  name text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = access, pg_temp
AS $$
  SELECT id, workos_user_id, email, name
  FROM access."user"
  WHERE workos_user_id = p_workos_user_id
  LIMIT 2;
$$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION access.lookup_workspace_by_workos_organization_id(p_workos_organization_id text)
RETURNS TABLE (
  id uuid,
  name text,
  workos_organization_id text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = access, pg_temp
AS $$
  SELECT id, name, workos_organization_id
  FROM access.workspace
  WHERE workos_organization_id = p_workos_organization_id
  LIMIT 2;
$$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION access.lookup_membership(p_user_id uuid, p_workspace_id uuid)
RETURNS TABLE (
  workspace_id uuid,
  user_id uuid,
  role text,
  status text,
  authorization_version integer
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = access, pg_temp
AS $$
  SELECT workspace_id, user_id, role::text, status::text, authorization_version
  FROM access.membership
  WHERE user_id = p_user_id AND workspace_id = p_workspace_id
  LIMIT 1;
$$;--> statement-breakpoint
ALTER FUNCTION access.lookup_session_by_token_hash(text) OWNER TO controlpyme_auth_definer;--> statement-breakpoint
ALTER FUNCTION access.insert_session(uuid, text, uuid, uuid, text, timestamptz, integer, timestamptz, timestamptz, timestamptz, timestamptz) OWNER TO controlpyme_auth_definer;--> statement-breakpoint
ALTER FUNCTION access.touch_session(uuid, timestamptz) OWNER TO controlpyme_auth_definer;--> statement-breakpoint
ALTER FUNCTION access.revoke_session(uuid, timestamptz) OWNER TO controlpyme_auth_definer;--> statement-breakpoint
ALTER FUNCTION access.revoke_sessions_for_user(uuid, timestamptz) OWNER TO controlpyme_auth_definer;--> statement-breakpoint
ALTER FUNCTION access.delete_expired_sessions(timestamptz) OWNER TO controlpyme_auth_definer;--> statement-breakpoint
ALTER FUNCTION access.lookup_user_by_workos_user_id(text) OWNER TO controlpyme_auth_definer;--> statement-breakpoint
ALTER FUNCTION access.lookup_workspace_by_workos_organization_id(text) OWNER TO controlpyme_auth_definer;--> statement-breakpoint
ALTER FUNCTION access.lookup_membership(uuid, uuid) OWNER TO controlpyme_auth_definer;--> statement-breakpoint
REVOKE ALL ON FUNCTION
  access.lookup_session_by_token_hash(text),
  access.insert_session(uuid, text, uuid, uuid, text, timestamptz, integer, timestamptz, timestamptz, timestamptz, timestamptz),
  access.touch_session(uuid, timestamptz),
  access.revoke_session(uuid, timestamptz),
  access.revoke_sessions_for_user(uuid, timestamptz),
  access.delete_expired_sessions(timestamptz),
  access.lookup_user_by_workos_user_id(text),
  access.lookup_workspace_by_workos_organization_id(text),
  access.lookup_membership(uuid, uuid)
FROM PUBLIC;