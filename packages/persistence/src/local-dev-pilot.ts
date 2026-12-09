import { applyMigrations, type PersistenceClient } from "./client.js";

/**
 * Idempotent local pilot for APP_ENV=local.
 * Fixed ids let the local login resolve the same users the seed inserts.
 * No password is embedded here. The caller binds the runtime role password separately.
 */

export const localDevPilot = {
  workspaceId: "10000000-0000-4000-8000-000000000001",
  workspaceName: "Trazzo",
  workosOrganizationId: "local-dev-trazzo",
  adminUserId: "10000000-0000-4000-8000-000000000002",
  adminWorkosUserId: "local-dev-admin",
  adminEmail: "admin@trazzo.local",
  adminName: "Admin Trazzo",
  sellerUserId: "10000000-0000-4000-8000-000000000003",
  sellerWorkosUserId: "local-dev-seller",
  sellerEmail: "seller@trazzo.local",
  sellerName: "Vendedor Trazzo",
  sellerPartyId: "10000000-0000-4000-8000-000000000020",
  customerPartyId: "10000000-0000-4000-8000-000000000021",
  supplierPartyId: "10000000-0000-4000-8000-000000000022",
  partnerPartyId: "10000000-0000-4000-8000-000000000023",
  bankAccountId: "10000000-0000-4000-8000-000000000010",
  cashAccountId: "10000000-0000-4000-8000-000000000011",
} as const;

/**
 * PostgreSQL rejects bind parameters in ALTER ROLE. The password is passed to
 * set_config, and the role change uses format(%L) so the value is quoted inside
 * the server. The statement text never contains the password.
 */
export const LOCAL_DEV_RUNTIME_PASSWORD_SQL =
  "SELECT set_config('cpy.local_runtime_password', $1, false)";

export const LOCAL_DEV_RUNTIME_PASSWORD_APPLY_SQL = `DO $body$
BEGIN
  EXECUTE format(
    'ALTER ROLE controlpyme_runtime WITH LOGIN PASSWORD %L',
    current_setting('cpy.local_runtime_password')
  );
END
$body$`;

export const LOCAL_DEV_RUNTIME_PASSWORD_CLEAR_SQL =
  "SELECT set_config('cpy.local_runtime_password', '', false)";

type SqlStep = { readonly text: string; readonly values: readonly unknown[] };

export function assertLocalSeedEnvironment(
  env: Readonly<Record<string, string | undefined>>,
): void {
  if (env.APP_ENV !== "local") {
    throw new Error("pnpm persistence:seed:local is refused outside APP_ENV=local");
  }
}

export function localDevPilotSteps(): readonly SqlStep[] {
  const pilot = localDevPilot;
  return [
    {
      text: `INSERT INTO access.workspace (id, name, workos_organization_id)
             VALUES ($1, $2, $3)
             ON CONFLICT (id) DO UPDATE
             SET name = EXCLUDED.name,
                 workos_organization_id = EXCLUDED.workos_organization_id,
                 updated_at = now()`,
      values: [pilot.workspaceId, pilot.workspaceName, pilot.workosOrganizationId],
    },
    {
      text: `INSERT INTO access."user" (id, workos_user_id, email, name)
             VALUES ($1, $2, $3, $4)
             ON CONFLICT (id) DO UPDATE
             SET workos_user_id = EXCLUDED.workos_user_id,
                 email = EXCLUDED.email,
                 name = EXCLUDED.name,
                 updated_at = now()`,
      values: [pilot.adminUserId, pilot.adminWorkosUserId, pilot.adminEmail, pilot.adminName],
    },
    {
      text: `INSERT INTO access."user" (id, workos_user_id, email, name)
             VALUES ($1, $2, $3, $4)
             ON CONFLICT (id) DO UPDATE
             SET workos_user_id = EXCLUDED.workos_user_id,
                 email = EXCLUDED.email,
                 name = EXCLUDED.name,
                 updated_at = now()`,
      values: [pilot.sellerUserId, pilot.sellerWorkosUserId, pilot.sellerEmail, pilot.sellerName],
    },
    {
      text: `INSERT INTO access.membership (workspace_id, user_id, role, status, authorization_version)
             VALUES ($1, $2, 'ADMIN', 'ACTIVE', 1)
             ON CONFLICT (workspace_id, user_id) DO UPDATE
             SET role = EXCLUDED.role, status = EXCLUDED.status, updated_at = now()`,
      values: [pilot.workspaceId, pilot.adminUserId],
    },
    {
      text: `INSERT INTO access.membership (workspace_id, user_id, role, status, authorization_version)
             VALUES ($1, $2, 'SELLER', 'ACTIVE', 1)
             ON CONFLICT (workspace_id, user_id) DO UPDATE
             SET role = EXCLUDED.role, status = EXCLUDED.status, updated_at = now()`,
      values: [pilot.workspaceId, pilot.sellerUserId],
    },
    {
      text: `INSERT INTO organization.company (
               workspace_id, legal_name, legal_form, tax_condition, sales_vat_rate,
               issues_invoice_a, issues_invoice_b, receives_invoice_type, supplier_vat_computable
             ) VALUES ($1, 'Trazzo', 'srl', 'responsable_inscripto', 0.21, true, true, 'C', false)
             ON CONFLICT (workspace_id) DO NOTHING`,
      values: [pilot.workspaceId],
    },
    partyStep(pilot.sellerPartyId, "Vendedor piloto"),
    partyStep(pilot.customerPartyId, "Cliente piloto"),
    partyStep(pilot.supplierPartyId, "Proveedor piloto"),
    partyStep(pilot.partnerPartyId, "Socio piloto"),
    {
      text: `INSERT INTO parties.seller (workspace_id, party_id, user_id)
             VALUES ($1, $2, $3)
             ON CONFLICT (workspace_id, party_id) DO UPDATE
             SET user_id = EXCLUDED.user_id`,
      values: [pilot.workspaceId, pilot.sellerPartyId, pilot.sellerUserId],
    },
    {
      text: `INSERT INTO parties.customer (workspace_id, party_id)
             VALUES ($1, $2)
             ON CONFLICT (workspace_id, party_id) DO NOTHING`,
      values: [pilot.workspaceId, pilot.customerPartyId],
    },
    {
      text: `INSERT INTO parties.supplier (workspace_id, party_id)
             VALUES ($1, $2)
             ON CONFLICT (workspace_id, party_id) DO NOTHING`,
      values: [pilot.workspaceId, pilot.supplierPartyId],
    },
    {
      text: `INSERT INTO parties.partner (workspace_id, party_id)
             VALUES ($1, $2)
             ON CONFLICT (workspace_id, party_id) DO NOTHING`,
      values: [pilot.workspaceId, pilot.partnerPartyId],
    },
    accountStep(pilot.bankAccountId, "Banco Nación", "bank"),
    accountStep(pilot.cashAccountId, "Caja efectivo", "cash"),
  ];
}

function partyStep(partyId: string, displayName: string): SqlStep {
  return {
    text: `INSERT INTO parties.party (workspace_id, id, display_name, status)
           VALUES ($1, $2, $3, 'active')
           ON CONFLICT (workspace_id, id) DO UPDATE
           SET display_name = EXCLUDED.display_name, status = EXCLUDED.status`,
    values: [localDevPilot.workspaceId, partyId, displayName],
  };
}

function accountStep(accountId: string, name: string, kind: "bank" | "cash"): SqlStep {
  return {
    text: `INSERT INTO treasury.financial_account (
             workspace_id, id, name, kind, currency, included_in_cash, moves_cash, status
           ) VALUES ($1, $2, $3, $4, 'ARS', true, true, 'active')
           ON CONFLICT (workspace_id, id) DO UPDATE
           SET name = EXCLUDED.name,
               kind = EXCLUDED.kind,
               currency = EXCLUDED.currency,
               included_in_cash = EXCLUDED.included_in_cash,
               moves_cash = EXCLUDED.moves_cash,
               status = EXCLUDED.status`,
    values: [localDevPilot.workspaceId, accountId, name, kind],
  };
}

export function prepareRuntimeRoleSql(sql: string, databaseName: string): string {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(databaseName)) {
    throw new Error("refusing to prepare the runtime role script for this database name");
  }
  return sql.replaceAll("DATABASE controlpyme", `DATABASE ${databaseName}`);
}

type Queryable = {
  query(text: string, values?: readonly unknown[]): Promise<unknown>;
};

export async function applyLocalDevPilot(
  client: Queryable,
  runtimePassword: string,
): Promise<void> {
  if (runtimePassword.trim() === "") {
    throw new Error("the local runtime password is required");
  }
  for (const step of localDevPilotSteps()) {
    await client.query(step.text, step.values);
  }
  await client.query(LOCAL_DEV_RUNTIME_PASSWORD_SQL, [runtimePassword]);
  try {
    await client.query(LOCAL_DEV_RUNTIME_PASSWORD_APPLY_SQL);
  } finally {
    await client.query(LOCAL_DEV_RUNTIME_PASSWORD_CLEAR_SQL);
  }
}

export async function seedLocalDatabase(
  client: PersistenceClient,
  runtimePassword: string,
  roleSql: string,
): Promise<void> {
  await applyMigrations(client);
  const database = await client.pool.query<{ name: string }>("SELECT current_database() AS name");
  const name = database.rows[0]?.name;
  if (!name) {
    throw new Error("could not read the current database name");
  }
  await client.pool.query(prepareRuntimeRoleSql(roleSql, name));
  const connection = await client.pool.connect();
  try {
    await connection.query("BEGIN");
    await applyLocalDevPilot(connection, runtimePassword);
    await connection.query("COMMIT");
  } catch (error) {
    await connection.query("ROLLBACK");
    throw error;
  } finally {
    connection.release();
  }
}

export async function clearLocalRuntimePassword(client: PersistenceClient): Promise<void> {
  await client.pool.query("ALTER ROLE controlpyme_runtime WITH PASSWORD NULL");
}

export async function deleteLocalDevPilot(client: PersistenceClient): Promise<void> {
  const workspaceId = localDevPilot.workspaceId;
  await client.pool.query("DELETE FROM access.session WHERE workspace_id = $1", [workspaceId]);
  await client.pool.query("DELETE FROM treasury.financial_account WHERE workspace_id = $1", [
    workspaceId,
  ]);
  await client.pool.query("DELETE FROM parties.seller WHERE workspace_id = $1", [workspaceId]);
  await client.pool.query("DELETE FROM parties.customer WHERE workspace_id = $1", [workspaceId]);
  await client.pool.query("DELETE FROM parties.supplier WHERE workspace_id = $1", [workspaceId]);
  await client.pool.query("DELETE FROM parties.partner WHERE workspace_id = $1", [workspaceId]);
  await client.pool.query("DELETE FROM parties.party WHERE workspace_id = $1", [workspaceId]);
  await client.pool.query("DELETE FROM organization.company WHERE workspace_id = $1", [
    workspaceId,
  ]);
  await client.pool.query("DELETE FROM access.membership WHERE workspace_id = $1", [workspaceId]);
  await client.pool.query('DELETE FROM access."user" WHERE id IN ($1, $2)', [
    localDevPilot.adminUserId,
    localDevPilot.sellerUserId,
  ]);
  await client.pool.query("DELETE FROM access.workspace WHERE id = $1", [workspaceId]);
}
