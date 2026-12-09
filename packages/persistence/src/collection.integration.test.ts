/**
 * EP-14-010 collections against PostgreSQL 18.
 * Commands run as controlpyme_runtime inside TenantDbContext.
 */
import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  CollectionError,
  readAccountBalance,
  readConsolidatedCash,
  recordCollection,
  type CollectionRecording,
} from "./collection.js";
import { IdempotencyConflictError } from "./command-runtime.js";
import { confirmSale, readConfirmedSale } from "./confirmed-sale.js";
import { resolveHarnessConnectionString } from "./connection.js";
import { openFinancialAccount, registerCompany, registerParty } from "./master-data.js";

const runIntegration = process.env.PERSISTENCE_INTEGRATION === "1";

describe.runIf(runIntegration)("collection and cash (PostgreSQL 18)", () => {
  let pool: pg.Pool;
  let runtime: pg.Pool;
  const workspaceA = randomUUID();
  const workspaceB = randomUUID();
  const sellerUser = randomUUID();
  const otherSellerUser = randomUUID();
  const adminUser = randomUUID();
  const customerPartyId = randomUUID();
  const sellerPartyId = randomUUID();
  const otherSellerPartyId = randomUUID();
  const cashAccountId = randomUUID();
  const canjeAccountId = randomUUID();
  const excludedBankId = randomUUID();
  let ownSaleId = "";
  let otherSaleId = "";

  beforeAll(async () => {
    pool = new pg.Pool({ connectionString: resolveHarnessConnectionString(process.env) });
    runtime = runtimePool(pool);
    await pool.query(
      `INSERT INTO access.workspace (id, name, workos_organization_id) VALUES ($1, 'Taller A', $2), ($3, 'Taller B', $4)`,
      [workspaceA, `org-${workspaceA}`, workspaceB, `org-${workspaceB}`],
    );
    await pool.query(
      `INSERT INTO access."user" (id, workos_user_id, email)
       VALUES ($1, $2, $3), ($4, $5, $6), ($7, $8, $9)`,
      [
        sellerUser,
        `wos-${sellerUser}`,
        `${sellerUser}@example.com`,
        otherSellerUser,
        `wos-${otherSellerUser}`,
        `${otherSellerUser}@example.com`,
        adminUser,
        `wos-${adminUser}`,
        `${adminUser}@example.com`,
      ],
    );
    await pool.query(
      `INSERT INTO access.membership (workspace_id, user_id, role, status)
       VALUES ($1, $2, 'SELLER', 'ACTIVE'), ($1, $3, 'SELLER', 'ACTIVE'),
              ($1, $4, 'ADMIN', 'ACTIVE'), ($5, $4, 'ADMIN', 'ACTIVE')`,
      [workspaceA, sellerUser, otherSellerUser, adminUser, workspaceB],
    );
    await registerCompany(
      runtime,
      identity(workspaceA, adminUser, "company", { legalName: "Taller Norte SRL" }),
    );
    await registerParty(
      runtime,
      identity(workspaceA, adminUser, "customer", {
        partyId: customerPartyId,
        displayName: "Cliente Norte",
        customer: true,
        seller: false,
      }),
    );
    await registerParty(
      runtime,
      identity(workspaceA, adminUser, "seller", {
        partyId: sellerPartyId,
        displayName: "Vendedora Norte",
        customer: false,
        seller: true,
        sellerUserId: sellerUser,
      }),
    );
    await registerParty(
      runtime,
      identity(workspaceA, adminUser, "other-seller", {
        partyId: otherSellerPartyId,
        displayName: "Otro vendedor",
        customer: false,
        seller: true,
        sellerUserId: otherSellerUser,
      }),
    );
    await openFinancialAccount(
      runtime,
      identity(workspaceA, adminUser, "cash", {
        accountId: cashAccountId,
        name: "Efectivo local",
        kind: "cash",
        currency: "ARS",
        includedInCash: true,
        movesCash: true,
      }),
    );
    await openFinancialAccount(
      runtime,
      identity(workspaceA, adminUser, "canje", {
        accountId: canjeAccountId,
        name: "Canje",
        kind: "canje",
        currency: "ARS",
        includedInCash: false,
        movesCash: false,
      }),
    );
    await openFinancialAccount(
      runtime,
      identity(workspaceA, adminUser, "bank", {
        accountId: excludedBankId,
        name: "Banco excluido",
        kind: "bank",
        currency: "ARS",
        includedInCash: false,
        movesCash: true,
      }),
    );
    const own = await confirmSale(
      runtime,
      sale(workspaceA, adminUser, customerPartyId, sellerPartyId, "330000"),
    );
    const other = await confirmSale(
      runtime,
      sale(workspaceA, adminUser, customerPartyId, otherSellerPartyId, "1000"),
    );
    ownSaleId = own.result.saleId;
    otherSaleId = other.result.saleId;
  });

  afterAll(async () => {
    const ids = [workspaceA, workspaceB];
    await pool.query(
      `DELETE FROM reconciliation.collection_sale_allocation WHERE workspace_id = ANY($1::uuid[])`,
      [ids],
    );
    await pool.query(`DELETE FROM treasury.cash_movement WHERE workspace_id = ANY($1::uuid[])`, [
      ids,
    ]);
    await pool.query(`DELETE FROM treasury.collection WHERE workspace_id = ANY($1::uuid[])`, [ids]);
    await pool.query(
      `DELETE FROM treasury.commission_cash_movement WHERE workspace_id = ANY($1::uuid[])`,
      [ids],
    );
    await pool.query(
      `DELETE FROM commissions.commission_payment WHERE workspace_id = ANY($1::uuid[])`,
      [ids],
    );
    await pool.query(
      `DELETE FROM commissions.sale_commission WHERE workspace_id = ANY($1::uuid[])`,
      [ids],
    );
    await pool.query(`DELETE FROM sales.receivable WHERE workspace_id = ANY($1::uuid[])`, [ids]);
    await pool.query(`DELETE FROM sales.sale WHERE workspace_id = ANY($1::uuid[])`, [ids]);
    await pool.query(`DELETE FROM parties.customer WHERE workspace_id = ANY($1::uuid[])`, [ids]);
    await pool.query(`DELETE FROM parties.seller WHERE workspace_id = ANY($1::uuid[])`, [ids]);
    await pool.query(`DELETE FROM parties.party WHERE workspace_id = ANY($1::uuid[])`, [ids]);
    await pool.query(
      `DELETE FROM treasury.financial_account WHERE workspace_id = ANY($1::uuid[])`,
      [ids],
    );
    await pool.query(`DELETE FROM organization.company WHERE workspace_id = ANY($1::uuid[])`, [
      ids,
    ]);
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
      [sellerUser, otherSellerUser, adminUser],
    ]);
    await pool.query(`DELETE FROM access.workspace WHERE id = ANY($1::uuid[])`, [ids]);
    await pool.end();
  });

  it("allocates cash, leaves unallocated credit, and lets canje cancel the receivable", async () => {
    await expect(
      recordCollection(
        runtime,
        collection(workspaceA, sellerUser, customerPartyId, "other-sale", cashAccountId, "1210", [
          { saleId: otherSaleId, amountMinor: "1210" },
        ]),
      ),
    ).rejects.toBeInstanceOf(CollectionError);
    await expect(
      recordCollection(
        runtime,
        collection(
          workspaceA,
          sellerUser,
          customerPartyId,
          "seller-remainder",
          cashAccountId,
          "10000",
          [{ saleId: ownSaleId, amountMinor: "4000" }],
        ),
      ),
    ).rejects.toBeInstanceOf(CollectionError);
    expect(await count(pool, "treasury.collection", workspaceA)).toBe(0);

    const partial = collection(
      workspaceA,
      sellerUser,
      customerPartyId,
      "seller-partial",
      cashAccountId,
      "100000",
      [{ saleId: ownSaleId, amountMinor: "100000" }],
    );
    const created = await recordCollection(runtime, partial);
    const replayed = await recordCollection(runtime, partial);
    expect(replayed).toEqual({ ...created, replayed: true });
    expect(created.result).toMatchObject({
      cashMoved: true,
      commissionGenerated: false,
      allocatedAmountMinor: "100000",
      unallocatedAmountMinor: "0",
    });
    await expect(
      recordCollection(runtime, {
        ...partial,
        commandId: randomUUID(),
        amountMinor: "1000",
        allocations: [{ saleId: ownSaleId, amountMinor: "1000" }],
      }),
    ).rejects.toBeInstanceOf(IdempotencyConflictError);

    const credit = await recordCollection(
      runtime,
      collection(workspaceA, adminUser, customerPartyId, "admin-credit", cashAccountId, "5000", []),
    );
    expect(credit.result.cashMoved).toBe(true);
    expect(credit.result.unallocatedAmountMinor).toBe("5000");
    expect(credit.result.allocations).toEqual([]);

    const openAfterCash = await readConfirmedSale(runtime, workspaceA, ownSaleId, adminUser);
    expect(openAfterCash.receivableOpenAmountMinor).toBe("299300");
    expect(openAfterCash.collectionState).toBe("partial");
    expect(await readAccountBalance(runtime, workspaceA, cashAccountId)).toBe("105000");
    expect(await readConsolidatedCash(runtime, workspaceA)).toBe("105000");

    const canje = await recordCollection(
      runtime,
      collection(workspaceA, adminUser, customerPartyId, "admin-canje", canjeAccountId, "299300", [
        { saleId: ownSaleId, amountMinor: "299300" },
      ]),
    );
    expect(canje.result.cashMoved).toBe(false);
    expect(canje.result.cashMovementId).toBeNull();
    const closed = await readConfirmedSale(runtime, workspaceA, ownSaleId, adminUser);
    expect(closed.receivableOpenAmountMinor).toBe("0");
    expect(closed.collectionState).toBe("collected");
    expect(await readAccountBalance(runtime, workspaceA, canjeAccountId)).toBe("0");
    expect(await readConsolidatedCash(runtime, workspaceA)).toBe("105000");

    const snapshot = await pool.query<{
      collected_amount_minor: string;
      open_amount_minor: string;
    }>(
      `SELECT collected_amount_minor::text, open_amount_minor::text
       FROM sales.receivable WHERE workspace_id = $1 AND sale_id = $2`,
      [workspaceA, ownSaleId],
    );
    expect(snapshot.rows[0]).toEqual({ collected_amount_minor: "0", open_amount_minor: "399300" });

    await recordCollection(
      runtime,
      collection(workspaceA, adminUser, customerPartyId, "excluded-bank", excludedBankId, "1210", [
        { saleId: otherSaleId, amountMinor: "1210" },
      ]),
    );
    expect(await readAccountBalance(runtime, workspaceA, excludedBankId)).toBe("1210");
    expect(await readConsolidatedCash(runtime, workspaceA)).toBe("105000");
    const other = await readConfirmedSale(runtime, workspaceA, otherSaleId, adminUser);
    expect(other.collectionState).toBe("collected");

    await expect(
      recordCollection(
        runtime,
        collection(workspaceA, adminUser, customerPartyId, "over", cashAccountId, "1", [
          { saleId: ownSaleId, amountMinor: "1" },
        ]),
      ),
    ).rejects.toBeInstanceOf(CollectionError);

    expect(await count(pool, "treasury.cash_movement", workspaceA)).toBe(3);
    expect(await count(pool, "treasury.collection", workspaceA)).toBe(4);
    const commission = await pool.query<{ count: string }>(
      `SELECT count(*)::text AS count
       FROM commissions.sale_commission
       WHERE workspace_id = $1`,
      [workspaceA],
    );
    expect(commission.rows[0]?.count).toBe("0");
  });

  it("hides another workspace from the runtime role", async () => {
    const client = await pool.connect();
    try {
      const visible = await asRuntime(client, workspaceA, async (query) => {
        const collections = await query.query(`SELECT 1 FROM treasury.collection`);
        const movements = await query.query(`SELECT 1 FROM treasury.cash_movement`);
        return (collections.rowCount ?? 0) + (movements.rowCount ?? 0);
      });
      expect(visible).toBe(7);

      const hidden = await asRuntime(client, null, async (query) => {
        const collections = await query.query(`SELECT 1 FROM treasury.collection`);
        const movements = await query.query(`SELECT 1 FROM treasury.cash_movement`);
        return (collections.rowCount ?? 0) + (movements.rowCount ?? 0);
      });
      expect(hidden).toBe(0);

      const customerB = randomUUID();
      const accountB = randomUUID();
      await pool.query(
        `INSERT INTO parties.party (workspace_id, id, display_name) VALUES ($1, $2, 'Cliente B')`,
        [workspaceB, customerB],
      );
      await pool.query(`INSERT INTO parties.customer (workspace_id, party_id) VALUES ($1, $2)`, [
        workspaceB,
        customerB,
      ]);
      await pool.query(
        `INSERT INTO treasury.financial_account (
           workspace_id, id, name, kind, currency, included_in_cash, moves_cash
         ) VALUES ($1, $2, 'Caja B', 'cash', 'ARS', true, true)`,
        [workspaceB, accountB],
      );
      await expect(
        asRuntime(client, workspaceA, (query) =>
          query.query(
            `INSERT INTO treasury.collection (
               workspace_id, id, customer_party_id, financial_account_id, currency,
               amount_minor, collection_date
             ) VALUES ($1, $2, $3, $4, 'ARS', 100, '2026-12-09')`,
            [workspaceB, randomUUID(), customerB, accountB],
          ),
        ),
      ).rejects.toThrow(/row-level security/i);
    } finally {
      client.release();
    }
  });
});

function identity<T extends Record<string, unknown>>(
  workspaceId: string,
  actorId: string,
  idempotencyKey: string,
  fields: T,
) {
  return {
    workspaceId,
    actorId,
    idempotencyKey,
    commandId: randomUUID(),
    correlationId: randomUUID(),
    ...fields,
  };
}

function sale(
  workspaceId: string,
  actorId: string,
  customerPartyId: string,
  sellerPartyId: string,
  netAmountMinor: string,
) {
  return {
    workspaceId,
    actorId,
    idempotencyKey: randomUUID(),
    commandId: randomUUID(),
    correlationId: randomUUID(),
    saleId: randomUUID(),
    customerPartyId,
    sellerPartyId,
    description: "Repuesto",
    saleDate: "2026-12-01",
    dueDate: "2026-12-31",
    expectedCashDate: "2026-12-20",
    currency: "ARS",
    netAmountMinor,
  };
}

function collection(
  workspaceId: string,
  actorId: string,
  customerPartyId: string,
  idempotencyKey: string,
  financialAccountId: string,
  amountMinor: string,
  allocations: CollectionRecording["allocations"],
): CollectionRecording {
  return {
    workspaceId,
    actorId,
    idempotencyKey,
    commandId: randomUUID(),
    correlationId: randomUUID(),
    collectionId: randomUUID(),
    customerPartyId,
    financialAccountId,
    amountMinor,
    collectionDate: "2026-12-09",
    currency: "ARS",
    allocations,
  };
}

async function count(pool: pg.Pool, table: string, workspaceId: string): Promise<number> {
  const result = await pool.query<{ count: string }>(
    `SELECT count(*)::text AS count FROM ${table} WHERE workspace_id = $1`,
    [workspaceId],
  );
  return Number(result.rows[0]?.count ?? 0);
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
