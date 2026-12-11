ALTER TABLE "sales"."receivable" DROP CONSTRAINT "receivable_uncollected";--> statement-breakpoint
ALTER TABLE "sales"."sale" ADD COLUMN "status" text DEFAULT 'confirmed' NOT NULL;--> statement-breakpoint
ALTER TABLE "sales"."receivable" ADD CONSTRAINT "receivable_uncollected" CHECK ("sales"."receivable"."collected_amount_minor" = 0 AND (
          "sales"."receivable"."open_amount_minor" = "sales"."receivable"."original_amount_minor"
          OR "sales"."receivable"."open_amount_minor" = 0
        ));--> statement-breakpoint
ALTER TABLE "sales"."sale" ADD CONSTRAINT "sale_status" CHECK ("sales"."sale"."status" IN ('confirmed', 'voided'));--> statement-breakpoint
GRANT USAGE ON SCHEMA parties TO controlpyme_auth_definer;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON TABLE access.workspace_invitation TO controlpyme_auth_definer;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON TABLE access.membership TO controlpyme_auth_definer;--> statement-breakpoint
GRANT SELECT, INSERT ON TABLE access."user" TO controlpyme_auth_definer;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON TABLE parties.seller TO controlpyme_auth_definer;--> statement-breakpoint
GRANT SELECT, INSERT ON TABLE parties.party TO controlpyme_auth_definer;--> statement-breakpoint
DROP FUNCTION access.list_workspace_invitations(uuid);--> statement-breakpoint
CREATE FUNCTION access.list_workspace_invitations(p_workspace_id uuid)
RETURNS TABLE (
  id uuid,
  email text,
  display_name text,
  role access.membership_role,
  workos_invitation_id text,
  status text,
  invited_by_user_id uuid,
  linked_seller_party_id uuid,
  created_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = access, pg_temp
AS $$
  SELECT invitation.id, invitation.email, invitation.display_name, invitation.role,
         invitation.workos_invitation_id, invitation.status, invitation.invited_by_user_id,
         invitation.linked_seller_party_id, invitation.created_at
  FROM access.workspace_invitation AS invitation
  WHERE invitation.workspace_id = p_workspace_id
  ORDER BY invitation.created_at DESC;
$$;--> statement-breakpoint
ALTER FUNCTION access.list_workspace_invitations(uuid) OWNER TO controlpyme_auth_definer;--> statement-breakpoint
REVOKE ALL ON FUNCTION access.list_workspace_invitations(uuid) FROM PUBLIC;--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'controlpyme_runtime') THEN
    GRANT EXECUTE ON FUNCTION access.list_workspace_invitations(uuid) TO controlpyme_runtime;
  END IF;
END $$;--> statement-breakpoint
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
#variable_conflict use_column
DECLARE
  normalized text;
  target_workspace uuid;
  invitation_role access.membership_role;
  invitation_id uuid;
  invitation_name text;
  linked_seller uuid;
  existing_user uuid;
  member_role access.membership_role;
  member_status access.membership_status;
  member_version integer;
  seller_party uuid;
  seller_name text;
BEGIN
  normalized := lower(btrim(COALESCE(p_email, '')));
  SELECT workspace.id INTO target_workspace
  FROM access.workspace AS workspace
  WHERE workspace.workos_organization_id = p_workos_organization_id
  LIMIT 1;
  IF target_workspace IS NULL OR normalized = '' THEN
    RETURN;
  END IF;
  SELECT invitation.id, invitation.role, invitation.display_name, invitation.linked_seller_party_id
  INTO invitation_id, invitation_role, invitation_name, linked_seller
  FROM access.workspace_invitation AS invitation
  WHERE invitation.workspace_id = target_workspace
    AND invitation.email = normalized
    AND invitation.status = 'pending'
  LIMIT 1;
  IF invitation_id IS NULL THEN
    RETURN;
  END IF;
  SELECT account.id INTO existing_user
  FROM access."user" AS account
  WHERE account.workos_user_id = p_workos_user_id;
  IF existing_user IS NULL THEN
    INSERT INTO access."user" AS account (id, workos_user_id, email, name)
    VALUES (p_user_id, p_workos_user_id, normalized, NULLIF(btrim(COALESCE(p_name, '')), ''));
    existing_user := p_user_id;
  END IF;
  SELECT membership.role, membership.status, membership.authorization_version
  INTO member_role, member_status, member_version
  FROM access.membership AS membership
  WHERE membership.workspace_id = target_workspace AND membership.user_id = existing_user;
  IF NOT FOUND THEN
    INSERT INTO access.membership AS membership (
      workspace_id, user_id, role, status, authorization_version
    ) VALUES (target_workspace, existing_user, invitation_role, 'ACTIVE', 1);
    member_role := invitation_role;
    member_status := 'ACTIVE';
    member_version := 1;
  END IF;
  IF member_role = 'SELLER' AND member_status = 'ACTIVE' AND NOT EXISTS (
    SELECT 1 FROM parties.seller AS seller
    WHERE seller.workspace_id = target_workspace AND seller.user_id = existing_user
  ) THEN
    IF linked_seller IS NOT NULL THEN
      UPDATE parties.seller AS seller
      SET user_id = existing_user
      WHERE seller.workspace_id = target_workspace
        AND seller.party_id = linked_seller
        AND seller.user_id IS NULL;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'seller_link_missing';
      END IF;
    ELSE
      seller_party := gen_random_uuid();
      seller_name := COALESCE(
        NULLIF(btrim(COALESCE(invitation_name, '')), ''),
        NULLIF(btrim(COALESCE(p_name, '')), ''),
        normalized
      );
      INSERT INTO parties.party AS party (workspace_id, id, display_name)
      VALUES (target_workspace, seller_party, seller_name);
      INSERT INTO parties.seller AS seller (workspace_id, party_id, user_id)
      VALUES (target_workspace, seller_party, existing_user);
    END IF;
  END IF;
  UPDATE access.workspace_invitation AS invitation
  SET status = 'accepted', updated_at = now()
  WHERE invitation.id = invitation_id;
  RETURN QUERY
  SELECT existing_user, target_workspace, member_role, member_status, member_version;
END;
$$;