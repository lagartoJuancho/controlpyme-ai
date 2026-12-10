CREATE OR REPLACE FUNCTION access.lookup_workspace_by_id(p_workspace_id uuid)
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
  WHERE id = p_workspace_id
  LIMIT 1;
$$;--> statement-breakpoint
ALTER FUNCTION access.lookup_workspace_by_id(uuid) OWNER TO controlpyme_auth_definer;--> statement-breakpoint
REVOKE ALL ON FUNCTION access.lookup_workspace_by_id(uuid) FROM PUBLIC;
