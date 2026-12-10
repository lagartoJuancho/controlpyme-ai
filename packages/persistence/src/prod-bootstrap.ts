import { newMaterialId } from "@controlpyme/shared-kernel";
import { prepareRuntimeRoleSql } from "./local-dev-pilot.js";

/**
 * Production/staging provisioning for a self-hosted Postgres.
 * Passwords travel as bind parameters into set_config and are quoted with
 * format(%L) inside the server. Statement text never contains the secret.
 * CPY_LOCAL_DEV_AUTH is refused here the same way the API refuses it.
 */

export const RUNTIME_ROLE_PASSWORD_SQL = "SELECT set_config('cpy.runtime_password', $1, false)";

export const RUNTIME_ROLE_PASSWORD_APPLY_SQL = `DO $body$
BEGIN
  EXECUTE format(
    'ALTER ROLE controlpyme_runtime WITH LOGIN PASSWORD %L',
    current_setting('cpy.runtime_password')
  );
END
$body$`;

export const RUNTIME_ROLE_PASSWORD_CLEAR_SQL =
  "SELECT set_config('cpy.runtime_password', '', false)";

export type ProdEnv = Readonly<Record<string, string | undefined>>;

export function assertProductionCommandEnv(env: ProdEnv): "production" | "staging" {
  if (env.CPY_LOCAL_DEV_AUTH === "true") {
    throw new Error("CPY_LOCAL_DEV_AUTH=true is refused outside APP_ENV=local");
  }
  if (env.APP_ENV !== "production" && env.APP_ENV !== "staging") {
    throw new Error(
      "production persistence commands require APP_ENV=production or APP_ENV=staging",
    );
  }
  return env.APP_ENV;
}

function required(env: ProdEnv, name: string): string {
  const value = env[name]?.trim();
  if (!value) {
    throw new Error(`${name} is required`);
  }
  return value;
}

export function productionAdminConnectionString(env: ProdEnv): string {
  const host = required(env, "POSTGRES_HOST");
  const port = env.POSTGRES_PORT?.trim() || "5432";
  const database = required(env, "POSTGRES_DB");
  const user = env.CPY_MIGRATION_USER?.trim() || "controlpyme";
  const password = env.CPY_MIGRATION_PASSWORD?.trim() || env.POSTGRES_PASSWORD?.trim();
  if (!password) {
    throw new Error("CPY_MIGRATION_PASSWORD or POSTGRES_PASSWORD is required");
  }
  if (!/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535) {
    throw new Error("POSTGRES_PORT must be an integer between 1 and 65535");
  }
  return `postgresql://${encodeURIComponent(user)}:${encodeURIComponent(password)}@${host}:${port}/${encodeURIComponent(database)}`;
}

export function runtimeRolePassword(env: ProdEnv): string {
  const password = env.CPY_RUNTIME_PASSWORD?.trim() || env.POSTGRES_PASSWORD?.trim();
  if (!password) {
    throw new Error("CPY_RUNTIME_PASSWORD or POSTGRES_PASSWORD is required");
  }
  return password;
}

type Queryable = {
  query(text: string, values?: readonly unknown[]): Promise<{ rows: unknown[] }>;
};

export async function applyRuntimeRolePassword(
  client: Queryable,
  runtimePassword: string,
): Promise<void> {
  if (runtimePassword.trim() === "") {
    throw new Error("the runtime role password is required");
  }
  await client.query(RUNTIME_ROLE_PASSWORD_SQL, [runtimePassword]);
  try {
    await client.query(RUNTIME_ROLE_PASSWORD_APPLY_SQL);
  } finally {
    await client.query(RUNTIME_ROLE_PASSWORD_CLEAR_SQL);
  }
}

export function preparedRuntimeRoleSql(roleSql: string, databaseName: string): string {
  return prepareRuntimeRoleSql(roleSql, databaseName);
}

export type BootstrapAdminInput = {
  workspaceName: string;
  workosOrganizationId: string;
  adminWorkosUserId: string;
  adminEmail: string;
  adminName: string;
};

const ID_TEXT = /^[A-Za-z0-9][A-Za-z0-9._:@-]{0,199}$/;

export function bootstrapAdminInput(env: ProdEnv): BootstrapAdminInput {
  const workspaceName = required(env, "CPY_BOOTSTRAP_WORKSPACE_NAME");
  const workosOrganizationId = required(env, "CPY_BOOTSTRAP_WORKOS_ORG_ID");
  const adminWorkosUserId = required(env, "CPY_BOOTSTRAP_ADMIN_WORKOS_USER_ID");
  const adminEmail = required(env, "CPY_BOOTSTRAP_ADMIN_EMAIL");
  const adminName = required(env, "CPY_BOOTSTRAP_ADMIN_NAME");
  if (workspaceName.length > 120 || adminName.length > 120) {
    throw new Error("bootstrap names must be at most 120 characters");
  }
  if (!ID_TEXT.test(workosOrganizationId) || !ID_TEXT.test(adminWorkosUserId)) {
    throw new Error("bootstrap WorkOS ids must be a single token");
  }
  if (!adminEmail.includes("@") || /\s/.test(adminEmail) || adminEmail.length > 200) {
    throw new Error("CPY_BOOTSTRAP_ADMIN_EMAIL must be an email address");
  }
  return { workspaceName, workosOrganizationId, adminWorkosUserId, adminEmail, adminName };
}

type Row = { id?: unknown };

export async function bootstrapProductionAdmin(
  client: Queryable,
  input: BootstrapAdminInput,
  newId: () => string = newMaterialId,
): Promise<{ workspaceId: string; userId: string }> {
  const workspace = await client.query(
    "SELECT id FROM access.workspace WHERE workos_organization_id = $1",
    [input.workosOrganizationId],
  );
  let workspaceId = idOf(workspace.rows[0]);
  if (workspaceId === undefined) {
    workspaceId = newId();
    await client.query(
      `INSERT INTO access.workspace (id, name, workos_organization_id)
       VALUES ($1, $2, $3)`,
      [workspaceId, input.workspaceName, input.workosOrganizationId],
    );
  }

  const user = await client.query(`SELECT id FROM access."user" WHERE workos_user_id = $1`, [
    input.adminWorkosUserId,
  ]);
  let userId = idOf(user.rows[0]);
  if (userId === undefined) {
    userId = newId();
    await client.query(
      `INSERT INTO access."user" (id, workos_user_id, email, name)
       VALUES ($1, $2, $3, $4)`,
      [userId, input.adminWorkosUserId, input.adminEmail, input.adminName],
    );
  }

  await client.query(
    `INSERT INTO access.membership (workspace_id, user_id, role, status, authorization_version)
     VALUES ($1, $2, 'ADMIN', 'ACTIVE', 1)
     ON CONFLICT (workspace_id, user_id) DO NOTHING`,
    [workspaceId, userId],
  );
  return { workspaceId, userId };
}

function idOf(row: unknown): string | undefined {
  if (row === undefined || row === null || typeof row !== "object") {
    return undefined;
  }
  const id = (row as Row).id;
  return typeof id === "string" && id.length > 0 ? id : undefined;
}
