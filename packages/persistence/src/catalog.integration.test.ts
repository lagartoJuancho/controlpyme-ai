/**
 * Catalog reads against PostgreSQL 18.
 * Reads run as controlpyme_runtime inside TenantDbContext.
 */
import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  listBalances,
  listCustomers,
  listSellers,
  listSuppliers,
  resolveSeller,
} from "./catalog.js";
import { readConsolidatedCash } from "./collection.js";
import { resolveHarnessConnectionString } from "./connection.js";
import { openFinancialAccount, registerParty } from "./master-data.js";
import { recordOpeningBalance } from "./treasury-position.js";

const runIntegration = process.env.PERSISTENCE_INTEGRATION === "1";

describe.runIf(runIntegration)("catalog reads (PostgreSQL 18)", () => {
  let pool: pg.Pool;
  let runtime: pg.Pool;
  const workspaceA = randomUUID();
  const workspaceB = randomUUID();
  const sellerUser = randomUUID();
  const adminUser = randomUUID();
  const customerA = randomUUID();
  const customerB = randomUUID();
  const sellerParty = randomUUID();
  const supplierParty = randomUUID();
  const cashAccount = randomUUID();
  const excludedAccount = randomUUID();

  beforeAll(async () => {
    pool = new pg.Pool({ connectionString: resolveHarnessConnectionString(process.env) });
    runtime = runtimePool(pool);
    await pool.query(
      `INSERT INTO access.workspace (id, name, workos_organization_id) VALUES ($1, 'Taller A', $2), ($3, 'Taller B', $4)`,
      [workspaceA, `org-${workspaceA}`, workspaceB, `org-${workspaceB}`],
    );
    await pool.query(
      `INSERT INTO access."user" (id, workos_user_id, email) VALUES ($1, $2, $3), ($4, $5, $6)`,
      [
        sellerUser,
        `wos-${sellerUser}`,
        `${sellerUser}@example.com`,
        adminUser,
        `wos-${adminUser}`,
        `${adminUser}@example.com`,
      ],
    );
    await pool.query(
      `INSERT INTO access.membership (workspace_id, user_id, role, status)
       VALUES ($1, $2, 'SELLER', 'ACTIVE'), ($1, $3, 'ADMIN', 'ACTIVE'), ($4, $3, 'ADMIN', 'ACTIVE')`,
      [workspaceA, sellerUser, adminUser, workspaceB],
    );
    await registerParty(
      runtime,
      party(workspaceA, "customer-a", customerA, "Ana", { customer: true }),
    );
    await registerParty(
      runtime,
      party(workspaceB, "customer-b", customerB, "Beta", { customer: true }),
    );
    await registerParty(
      runtime,
      party(workspaceA, "seller-a", sellerParty, "Luis", {
        seller: true,
        sellerUserId: sellerUser,
      }),
    );
    await registerParty(
      runtime,
      party(workspaceA, "supplier-a", supplierParty, "Fierro", { supplier: true }),
    );
    await openFinancialAccount(
      runtime,
      account(workspaceA, "cash-a", cashAccount, "Caja", "cash", true),
    );
    await openFinancialAccount(
      runtime,
      account(workspaceA, "bank-a", excludedAccount, "Banco afuera", "bank", false),
    );
    await recordOpeningBalance(runtime, {
      workspaceId: workspaceA,
      actorId: adminUser,
      idempotencyKey: "open-cash",
      commandId: randomUUID(),
      correlationId: randomUUID(),
      openingBalanceId: randomUUID(),
      financialAccountId: cashAccount,
      amountMinor: "100000",
      balanceDate: "2026-12-01",
      currency: "ARS",
      provenance: "arqueo",
    });
    await recordOpeningBalance(runtime, {
      workspaceId: workspaceA,
      actorId: adminUser,
      idempotencyKey: "open-bank",
      commandId: randomUUID(),
      correlationId: randomUUID(),
      openingBalanceId: randomUUID(),
      financialAccountId: excludedAccount,
      amountMinor: "50000",
      balanceDate: "2026-12-01",
      currency: "ARS",
      provenance: "extracto",
    });
  });

  afterAll(async () => {
    const ids = [workspaceA, workspaceB];
    await pool.query(
      `DELETE FROM treasury.cash_position_movement WHERE workspace_id = ANY($1::uuid[])`,
      [ids],
    );
    await pool.query(`DELETE FROM treasury.opening_balance WHERE workspace_id = ANY($1::uuid[])`, [
      ids,
    ]);
    await pool.query(`DELETE FROM parties.customer WHERE workspace_id = ANY($1::uuid[])`, [ids]);
    await pool.query(`DELETE FROM parties.seller WHERE workspace_id = ANY($1::uuid[])`, [ids]);
    await pool.query(`DELETE FROM parties.supplier WHERE workspace_id = ANY($1::uuid[])`, [ids]);
    await pool.query(`DELETE FROM parties.party WHERE workspace_id = ANY($1::uuid[])`, [ids]);
    await pool.query(
      `DELETE FROM treasury.financial_account WHERE workspace_id = ANY($1::uuid[])`,
      [ids],
    );
    await pool.query(`DELETE FROM system.outbox_message WHERE workspace_id = ANY($1::uuid[])`, [
      ids,
    ]);
    await pool.query(`DELETE FROM system.idempotency_record WHERE workspace_id = ANY($1::uuid[])`, [
      ids,
    ]);
    await pool.query(`DELETE FROM audit.command_audit_event WHERE workspace_id = ANY($1::uuid[])`, [
      ids,
    ]);
    await pool.query(`DELETE FROM access.membership WHERE workspace_id = ANY($1::uuid[])`, [ids]);
    await pool.query(`DELETE FROM access."user" WHERE id = ANY($1::uuid[])`, [
      [sellerUser, adminUser],
    ]);
    await pool.query(`DELETE FROM access.workspace WHERE id = ANY($1::uuid[])`, [ids]);
    await pool.end();
  });

  it("returns this workspace's catalogs and keeps excluded cash out of the total", async () => {
    const customers = await listCustomers(runtime, workspaceA);
    expect(customers.map((party) => party.displayName)).toEqual(["Ana"]);
    expect(await listCustomers(runtime, workspaceB)).toEqual([
      expect.objectContaining({ displayName: "Beta" }),
    ]);
    expect(await listSellers(runtime, workspaceA)).toEqual([
      expect.objectContaining({ displayName: "Luis", userId: sellerUser, status: "active" }),
    ]);
    expect(await listSuppliers(runtime, workspaceA)).toEqual([
      expect.objectContaining({ displayName: "Fierro" }),
    ]);
    await expect(resolveSeller(runtime, workspaceA, sellerUser)).resolves.toEqual({
      outcome: "resolved",
      sellerId: sellerParty,
    });
    await expect(resolveSeller(runtime, workspaceA, adminUser)).resolves.toEqual({
      outcome: "absent",
    });

    const balances = await listBalances(runtime, workspaceA);
    expect(balances).toEqual(
      expect.arrayContaining([
        { accountId: cashAccount, balanceMinor: "100000" },
        { accountId: excludedAccount, balanceMinor: "50000" },
      ]),
    );
    await expect(readConsolidatedCash(runtime, workspaceA)).resolves.toBe("100000");
  });

  it("hides catalog rows when the runtime role has no workspace setting", async () => {
    const client = await pool.connect();
    try {
      const visible = await asRuntime(client, null, async (tx) => {
        const result = await tx.query<{ count: string }>(
          `SELECT COUNT(*)::text AS count FROM parties.customer`,
        );
        return result.rows[0]?.count;
      });
      expect(visible).toBe("0");
    } finally {
      client.release();
    }
  });
});

function party(
  workspaceId: string,
  idempotencyKey: string,
  partyId: string,
  displayName: string,
  roles: { customer?: boolean; seller?: boolean; supplier?: boolean; sellerUserId?: string },
) {
  return {
    workspaceId,
    actorId: adminUserId(workspaceId),
    idempotencyKey,
    commandId: randomUUID(),
    correlationId: randomUUID(),
    partyId,
    displayName,
    customer: roles.customer === true,
    seller: roles.seller === true,
    supplier: roles.supplier === true,
    ...(roles.sellerUserId === undefined ? {} : { sellerUserId: roles.sellerUserId }),
  };
}

function adminUserId(workspaceId: string): string {
  return workspaceId;
}

function account(
  workspaceId: string,
  idempotencyKey: string,
  accountId: string,
  name: string,
  kind: "cash" | "bank",
  includedInCash: boolean,
) {
  return {
    workspaceId,
    actorId: workspaceId,
    idempotencyKey,
    commandId: randomUUID(),
    correlationId: randomUUID(),
    accountId,
    name,
    kind,
    currency: "ARS",
    includedInCash,
    movesCash: true,
  };
}

function runtimePool(pool: pg.Pool): pg.Pool {
  return {
    connect: async () => {
      const client = await pool.connect();
      const query = client.query.bind(client) as (...params: unknown[]) => Promise<pg.QueryResult>;
      const release = client.release.bind(client);
      client.query = ((...params: unknown[]) => {
        const first = params[0];
        const text =
          typeof first === "string"
            ? first
            : first !== null && typeof first === "object" && "text" in first
              ? String(first.text)
              : "";
        const callback = typeof params[params.length - 1] === "function";
        if (callback || !text.startsWith("BEGIN ISOLATION LEVEL")) {
          return query(...params);
        }
        return Promise.resolve(query(...params)).then(async (result) => {
          await query("SET LOCAL SESSION AUTHORIZATION controlpyme_runtime");
          return result;
        });
      }) as pg.PoolClient["query"];
      client.release = ((err?: Error | boolean) => {
        client.query = query as pg.PoolClient["query"];
        release(err);
      }) as pg.PoolClient["release"];
      return client;
    },
  } as unknown as pg.Pool;
}

async function asRuntime<T>(
  client: pg.PoolClient,
  workspaceId: string | null,
  fn: (client: pg.PoolClient) => Promise<T>,
): Promise<T> {
  await client.query("BEGIN");
  try {
    await client.query("SET LOCAL SESSION AUTHORIZATION controlpyme_runtime");
    if (workspaceId !== null) {
      await client.query(`SELECT set_config('app.workspace_id', $1, true)`, [workspaceId]);
    }
    const value = await fn(client);
    await client.query("COMMIT");
    return value;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // The transaction is already aborted.
    }
    throw error;
  }
}
