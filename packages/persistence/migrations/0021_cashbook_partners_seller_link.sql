CREATE TABLE "documents"."document_commission_payment_link" (
	"workspace_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"document_id" uuid NOT NULL,
	"subject_id" uuid NOT NULL,
	"linked_by_user_id" uuid NOT NULL,
	"linked_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "document_commission_payment_link_workspace_id_id_pk" PRIMARY KEY("workspace_id","id")
);
--> statement-breakpoint
ALTER TABLE "documents"."document_commission_payment_link" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "documents"."review_item" DROP CONSTRAINT "review_item_subject_type";--> statement-breakpoint
ALTER TABLE "access"."workspace_invitation" ADD COLUMN "linked_seller_party_id" uuid;--> statement-breakpoint
ALTER TABLE "documents"."document_commission_payment_link" ADD CONSTRAINT "document_commission_payment_link_document_fk" FOREIGN KEY ("workspace_id","document_id") REFERENCES "documents"."document"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents"."document_commission_payment_link" ADD CONSTRAINT "document_commission_payment_link_commission_fk" FOREIGN KEY ("workspace_id","subject_id") REFERENCES "commissions"."commission_payment"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "document_commission_payment_link_document_uq" ON "documents"."document_commission_payment_link" USING btree ("workspace_id","document_id");--> statement-breakpoint
ALTER TABLE "documents"."review_item" ADD CONSTRAINT "review_item_subject_type" CHECK ("documents"."review_item"."subject_type" IS NULL OR "documents"."review_item"."subject_type" IN ('sale', 'expense', 'collection', 'payment', 'commission_payment'));--> statement-breakpoint
CREATE POLICY "document_commission_payment_link_workspace" ON "documents"."document_commission_payment_link" AS PERMISSIVE FOR ALL TO public USING (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid);--> statement-breakpoint
ALTER TABLE "documents"."document_commission_payment_link" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
DROP FUNCTION access.create_workspace_invitation(uuid, uuid, text, text, text, text, uuid);--> statement-breakpoint
CREATE FUNCTION access.create_workspace_invitation(
  p_id uuid,
  p_workspace_id uuid,
  p_email text,
  p_display_name text,
  p_role text,
  p_workos_invitation_id text,
  p_invited_by uuid,
  p_seller_party_id uuid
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
  IF p_seller_party_id IS NOT NULL AND p_role <> 'SELLER' THEN
    RAISE EXCEPTION 'invitation_invalid';
  END IF;
  IF p_seller_party_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM parties.seller
    WHERE workspace_id = p_workspace_id AND party_id = p_seller_party_id AND user_id IS NULL
  ) THEN
    RAISE EXCEPTION 'seller_link_missing';
  END IF;
  IF EXISTS (
    SELECT 1 FROM access.workspace_invitation
    WHERE workspace_id = p_workspace_id AND email = normalized AND status = 'pending'
  ) THEN
    RAISE EXCEPTION 'invitation_exists';
  END IF;
  INSERT INTO access.workspace_invitation (
    id, workspace_id, email, display_name, role, workos_invitation_id, status,
    invited_by_user_id, linked_seller_party_id
  ) VALUES (
    p_id, p_workspace_id, normalized,
    NULLIF(btrim(COALESCE(p_display_name, '')), ''),
    p_role::access.membership_role,
    p_workos_invitation_id, 'pending', p_invited_by, p_seller_party_id
  );
  RETURN p_id;
END;
$$;--> statement-breakpoint
ALTER FUNCTION access.create_workspace_invitation(uuid, uuid, text, text, text, text, uuid, uuid) OWNER TO controlpyme_auth_definer;--> statement-breakpoint
REVOKE ALL ON FUNCTION access.create_workspace_invitation(uuid, uuid, text, text, text, text, uuid, uuid) FROM PUBLIC;--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'controlpyme_runtime') THEN
    GRANT EXECUTE ON FUNCTION access.create_workspace_invitation(uuid, uuid, text, text, text, text, uuid, uuid) TO controlpyme_runtime;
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
  SELECT id INTO target_workspace
  FROM access.workspace
  WHERE workos_organization_id = p_workos_organization_id
  LIMIT 1;
  IF target_workspace IS NULL OR normalized = '' THEN
    RETURN;
  END IF;
  SELECT workspace_invitation.id, workspace_invitation.role,
         workspace_invitation.display_name, workspace_invitation.linked_seller_party_id
  INTO invitation_id, invitation_role, invitation_name, linked_seller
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
  IF member_role = 'SELLER' AND member_status = 'ACTIVE' AND NOT EXISTS (
    SELECT 1 FROM parties.seller
    WHERE workspace_id = target_workspace AND user_id = existing_user
  ) THEN
    IF linked_seller IS NOT NULL THEN
      UPDATE parties.seller
      SET user_id = existing_user
      WHERE workspace_id = target_workspace AND party_id = linked_seller AND user_id IS NULL;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'seller_link_missing';
      END IF;
    ELSE
      seller_party := gen_random_uuid();
      seller_name := COALESCE(NULLIF(btrim(COALESCE(invitation_name, '')), ''), NULLIF(btrim(COALESCE(p_name, '')), ''), normalized);
      INSERT INTO parties.party (workspace_id, id, display_name)
      VALUES (target_workspace, seller_party, seller_name);
      INSERT INTO parties.seller (workspace_id, party_id, user_id)
      VALUES (target_workspace, seller_party, existing_user);
    END IF;
  END IF;
  UPDATE access.workspace_invitation
  SET status = 'accepted', updated_at = now()
  WHERE id = invitation_id;
  RETURN QUERY
  SELECT existing_user, target_workspace, member_role, member_status, member_version;
END;
$$;