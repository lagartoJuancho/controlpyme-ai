import { sql, type SQL } from "drizzle-orm";
import { pgPolicy, type PgPolicy } from "drizzle-orm/pg-core";

/**
 * Workspace predicate for foundation RLS (D-ARCH-248, EP-14-004 / #68).
 *
 * `current_setting(..., true)` is NULL when the pooled session has no tenant.
 * NULLIF turns an empty string into NULL so the comparison is unknown: the row
 * is hidden and WITH CHECK rejects the write. A missing setting is not "see all".
 * The column name is a schema constant, never caller input.
 */
function workspaceSettingEquals(columnSql: string): SQL {
  return sql.raw(`${columnSql} = NULLIF(current_setting('app.workspace_id', true), '')::uuid`);
}

export function tenantWorkspacePolicy(name: string, columnSql = "workspace_id"): PgPolicy {
  return pgPolicy(name, {
    as: "permissive",
    for: "all",
    to: "public",
    using: workspaceSettingEquals(columnSql),
    withCheck: workspaceSettingEquals(columnSql),
  });
}

/**
 * A user row is visible only through a membership of the current workspace.
 * The membership policy does not read `access.user`, so the EXISTS check does
 * not recurse. Without `app.workspace_id` the membership policy hides every
 * row and this policy hides every user.
 */
export function userVisibleInCurrentWorkspacePolicy(): PgPolicy {
  const visible = sql`EXISTS (
    SELECT 1 FROM access.membership AS membership_rls
    WHERE membership_rls.user_id = id
      AND membership_rls.workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid
  )`;
  return pgPolicy("user_visible_in_current_workspace", {
    as: "permissive",
    for: "all",
    to: "public",
    using: visible,
    withCheck: sql`EXISTS (
      SELECT 1 FROM access.membership AS membership_rls
      WHERE membership_rls.user_id = id
        AND membership_rls.workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid
    )`,
  });
}
