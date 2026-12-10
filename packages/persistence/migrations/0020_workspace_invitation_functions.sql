CREATE OR REPLACE FUNCTION access.list_workspace_members(p_workspace_id uuid)
RETURNS TABLE (
  user_id uuid,
  email text,
  name text,
  role access.membership_role,
  status access.membership_status,
  authorization_version integer
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = access, pg_temp
AS $$
  SELECT membership.user_id, "user".email, "user".name, membership.role, membership.status,
         membership.authorization_version
  FROM access.membership AS membership
  JOIN access."user" AS "user" ON "user".id = membership.user_id
  WHERE membership.workspace_id = p_workspace_id
  ORDER BY "user".email;
$$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION access.list_workspace_invitations(p_workspace_id uuid)
RETURNS TABLE (
  id uuid,
  email text,
  display_name text,
  role access.membership_role,
  workos_invitation_id text,
  status text,
  invited_by_user_id uuid,
  created_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = access, pg_temp
AS $$
  SELECT id, email, display_name, role, workos_invitation_id, status, invited_by_user_id, created_at
  FROM access.workspace_invitation
  WHERE workspace_id = p_workspace_id
  ORDER BY created_at DESC;
$$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION access.create_workspace_invitation(
  p_id uuid,
  p_workspace_id uuid,
  p_email text,
  p_display_name text,
  p_role text,
  p_workos_invitation_id text,
  p_invited_by uuid
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = access, pg_temp
AS $$
DECLARE
  normalized text;
BEGIN
  normalized := lower(btrim(COALESCE(p_email, '')));
  IF normalized = '' OR position('@' IN normalized) = 0 OR position(' ' IN normalized) > 0 THEN
    RAISE EXCEPTION 'invitation_invalid';
  END IF;
  IF p_role NOT IN ('ADMIN', 'ACCOUNTANT', 'SELLER') THEN
    RAISE EXCEPTION 'invitation_invalid';
  END IF;
  IF p_workos_invitation_id IS NULL OR btrim(p_workos_invitation_id) = '' THEN
    RAISE EXCEPTION 'invitation_invalid';
  END IF;
  IF EXISTS (
    SELECT 1 FROM access.workspace_invitation
    WHERE workspace_id = p_workspace_id AND email = normalized AND status = 'pending'
  ) THEN
    RAISE EXCEPTION 'invitation_exists';
  END IF;
  INSERT INTO access.workspace_invitation (
    id, workspace_id, email, display_name, role, workos_invitation_id, status, invited_by_user_id
  ) VALUES (
    p_id,
    p_workspace_id,
    normalized,
    NULLIF(btrim(COALESCE(p_display_name, '')), ''),
    p_role::access.membership_role,
    p_workos_invitation_id,
    'pending',
    p_invited_by
  );
  RETURN p_id;
END;
$$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION access.revoke_workspace_invitation(
  p_workspace_id uuid,
  p_invitation_id uuid
) RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = access, pg_temp
AS $$
DECLARE
  external_id text;
BEGIN
  UPDATE access.workspace_invitation
  SET status = 'revoked', updated_at = now()
  WHERE id = p_invitation_id AND workspace_id = p_workspace_id AND status = 'pending'
  RETURNING workos_invitation_id INTO external_id;
  IF external_id IS NULL THEN
    RAISE EXCEPTION 'invitation_missing';
  END IF;
  RETURN external_id;
END;
$$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION access.set_workspace_member_role(
  p_workspace_id uuid,
  p_user_id uuid,
  p_role text
) RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = access, pg_temp
AS $$
DECLARE
  current_role access.membership_role;
  current_status access.membership_status;
  current_version integer;
  seller_count integer;
  other_admins integer;
BEGIN
  IF p_role NOT IN ('ADMIN', 'OPERATOR', 'SELLER', 'OWNER', 'ACCOUNTANT') THEN
    RAISE EXCEPTION 'membership_invalid';
  END IF;
  SELECT role, status, authorization_version
  INTO current_role, current_status, current_version
  FROM access.membership
  WHERE workspace_id = p_workspace_id AND user_id = p_user_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'membership_missing';
  END IF;
  IF current_role::text = p_role THEN
    RETURN current_version;
  END IF;
  IF current_role = 'ADMIN' AND current_status = 'ACTIVE' AND p_role <> 'ADMIN' THEN
    SELECT count(*) INTO other_admins
    FROM access.membership
    WHERE workspace_id = p_workspace_id AND role = 'ADMIN' AND status = 'ACTIVE' AND user_id <> p_user_id;
    IF other_admins = 0 THEN
      RAISE EXCEPTION 'last_active_admin';
    END IF;
  END IF;
  IF p_role = 'SELLER' AND current_status = 'ACTIVE' THEN
    SELECT count(*) INTO seller_count
    FROM parties.seller
    WHERE workspace_id = p_workspace_id AND user_id = p_user_id;
    IF seller_count <> 1 THEN
      RAISE EXCEPTION 'active_seller_without_association';
    END IF;
  END IF;
  UPDATE access.membership
  SET role = p_role::access.membership_role,
      authorization_version = authorization_version + 1,
      updated_at = now()
  WHERE workspace_id = p_workspace_id AND user_id = p_user_id
  RETURNING authorization_version INTO current_version;
  RETURN current_version;
END;
$$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION access.set_workspace_member_status(
  p_workspace_id uuid,
  p_user_id uuid,
  p_status text
) RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = access, pg_temp
AS $$
DECLARE
  current_role access.membership_role;
  current_status access.membership_status;
  current_version integer;
  other_admins integer;
BEGIN
  IF p_status NOT IN ('ACTIVE', 'SUSPENDED') THEN
    RAISE EXCEPTION 'membership_invalid';
  END IF;
  SELECT role, status, authorization_version
  INTO current_role, current_status, current_version
  FROM access.membership
  WHERE workspace_id = p_workspace_id AND user_id = p_user_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'membership_missing';
  END IF;
  IF current_status::text = p_status THEN
    RETURN current_version;
  END IF;
  IF NOT (
    (current_status = 'ACTIVE' AND p_status = 'SUSPENDED')
    OR (current_status = 'SUSPENDED' AND p_status = 'ACTIVE')
  ) THEN
    RAISE EXCEPTION 'invalid_transition';
  END IF;
  IF current_role = 'ADMIN' AND current_status = 'ACTIVE' AND p_status = 'SUSPENDED' THEN
    SELECT count(*) INTO other_admins
    FROM access.membership
    WHERE workspace_id = p_workspace_id AND role = 'ADMIN' AND status = 'ACTIVE' AND user_id <> p_user_id;
    IF other_admins = 0 THEN
      RAISE EXCEPTION 'last_active_admin';
    END IF;
  END IF;
  UPDATE access.membership
  SET status = p_status::access.membership_status,
      authorization_version = authorization_version + 1,
      updated_at = now()
  WHERE workspace_id = p_workspace_id AND user_id = p_user_id
  RETURNING authorization_version INTO current_version;
  RETURN current_version;
END;
$$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION access.accept_workspace_invitation(
  p_user_id uuid,
  p_workos_user_id text,
  p_email text,
  p_name text,
  p_workos_organization_id text
) RETURNS TABLE (
  user_id uuid,
  workspace_id uuid,
  role access.membership_role,
  status access.membership_status,
  authorization_version integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = access, pg_temp
AS $$
DECLARE
  normalized text;
  target_workspace uuid;
  invitation_role access.membership_role;
  invitation_id uuid;
  existing_user uuid;
  member_role access.membership_role;
  member_status access.membership_status;
  member_version integer;
BEGIN
  normalized := lower(btrim(COALESCE(p_email, '')));
  SELECT id INTO target_workspace
  FROM access.workspace
  WHERE workos_organization_id = p_workos_organization_id
  LIMIT 1;
  IF target_workspace IS NULL OR normalized = '' THEN
    RETURN;
  END IF;
  SELECT workspace_invitation.id, workspace_invitation.role
  INTO invitation_id, invitation_role
  FROM access.workspace_invitation
  WHERE workspace_invitation.workspace_id = target_workspace
    AND workspace_invitation.email = normalized
    AND workspace_invitation.status = 'pending'
  LIMIT 1;
  IF invitation_id IS NULL THEN
    RETURN;
  END IF;
  SELECT id INTO existing_user
  FROM access."user"
  WHERE workos_user_id = p_workos_user_id;
  IF existing_user IS NULL THEN
    INSERT INTO access."user" (id, workos_user_id, email, name)
    VALUES (p_user_id, p_workos_user_id, normalized, NULLIF(btrim(COALESCE(p_name, '')), ''));
    existing_user := p_user_id;
  END IF;
  SELECT membership.role, membership.status, membership.authorization_version
  INTO member_role, member_status, member_version
  FROM access.membership
  WHERE membership.workspace_id = target_workspace AND membership.user_id = existing_user;
  IF NOT FOUND THEN
    INSERT INTO access.membership (workspace_id, user_id, role, status, authorization_version)
    VALUES (target_workspace, existing_user, invitation_role, 'ACTIVE', 1);
    member_role := invitation_role;
    member_status := 'ACTIVE';
    member_version := 1;
  END IF;
  UPDATE access.workspace_invitation
  SET status = 'accepted', updated_at = now()
  WHERE id = invitation_id;
  RETURN QUERY
  SELECT existing_user, target_workspace, member_role, member_status, member_version;
END;
$$;--> statement-breakpoint
ALTER FUNCTION access.list_workspace_members(uuid) OWNER TO controlpyme_auth_definer;--> statement-breakpoint
ALTER FUNCTION access.list_workspace_invitations(uuid) OWNER TO controlpyme_auth_definer;--> statement-breakpoint
ALTER FUNCTION access.create_workspace_invitation(uuid, uuid, text, text, text, text, uuid) OWNER TO controlpyme_auth_definer;--> statement-breakpoint
ALTER FUNCTION access.revoke_workspace_invitation(uuid, uuid) OWNER TO controlpyme_auth_definer;--> statement-breakpoint
ALTER FUNCTION access.set_workspace_member_role(uuid, uuid, text) OWNER TO controlpyme_auth_definer;--> statement-breakpoint
ALTER FUNCTION access.set_workspace_member_status(uuid, uuid, text) OWNER TO controlpyme_auth_definer;--> statement-breakpoint
ALTER FUNCTION access.accept_workspace_invitation(uuid, text, text, text, text) OWNER TO controlpyme_auth_definer;--> statement-breakpoint
REVOKE ALL ON FUNCTION access.list_workspace_members(uuid) FROM PUBLIC;--> statement-breakpoint
REVOKE ALL ON FUNCTION access.list_workspace_invitations(uuid) FROM PUBLIC;--> statement-breakpoint
REVOKE ALL ON FUNCTION access.create_workspace_invitation(uuid, uuid, text, text, text, text, uuid) FROM PUBLIC;--> statement-breakpoint
REVOKE ALL ON FUNCTION access.revoke_workspace_invitation(uuid, uuid) FROM PUBLIC;--> statement-breakpoint
REVOKE ALL ON FUNCTION access.set_workspace_member_role(uuid, uuid, text) FROM PUBLIC;--> statement-breakpoint
REVOKE ALL ON FUNCTION access.set_workspace_member_status(uuid, uuid, text) FROM PUBLIC;--> statement-breakpoint
REVOKE ALL ON FUNCTION access.accept_workspace_invitation(uuid, text, text, text, text) FROM PUBLIC;
