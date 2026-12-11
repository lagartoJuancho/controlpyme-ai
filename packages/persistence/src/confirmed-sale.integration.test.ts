/**
 * EP-14-009 confirmed sale against PostgreSQL 18.
 * The command runs as controlpyme_runtime inside TenantDbContext.
 */
import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { IdempotencyConflictError } from "./command-runtime.js";
import {
  confirmSale,
  listConfirmedSales,
  readConfirmedSale,
  SaleError,
  type SaleConfirmation,
} from "./confirmed-sale.js";
import { resolveHarnessConnectionString } from "./connection.js";
import { openFinancialAccount, registerCompany, registerParty } from "./master-data.js";

const runIntegration = process.env.PERSISTENCE_INTEGRATION === "1";

describe.runIf(runIntegration)("confirmed sale (PostgreSQL 18)", () => {
  let pool: pg.Pool;
  let runtime: pg.Pool;
  const workspaceA = randomUUID();
  const workspaceB = randomUUID();
  const sellerUser = randomUUID();
  const adminUser = randomUUID();
  const customerPartyId = randomUUID();
  const sellerPartyId = randomUUID();
  const cashAccountId = randomUUID();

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
  });

  afterAll(async () => {
    const ids = [workspaceA, workspaceB];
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
      [sellerUser, adminUser],
    ]);
    await pool.query(`DELETE FROM access.workspace WHERE id = ANY($1::uuid[])`, [ids]);
    await pool.end();
  });

  it("lets an admin confirm a net sale into a receivable and leaves cash untouched", async () => {
    await expect(
      confirmSale(
        runtime,
        saleInput(workspaceA, sellerUser, "seller-sale", customerPartyId, sellerPartyId, "1000"),
      ),
    ).rejects.toBeInstanceOf(SaleError);
    await expect(
      confirmSale(
        runtime,
        saleInput(workspaceB, adminUser, "missing-company", customerPartyId, sellerPartyId, "1000"),
      ),
    ).rejects.toBeInstanceOf(SaleError);
    expect(await count(pool, "sale", [workspaceA, workspaceB])).toBe(0);

    await registerCompany(runtime, {
      workspaceId: workspaceA,
      actorId: adminUser,
      idempotencyKey: "company",
      commandId: randomUUID(),
      correlationId: randomUUID(),
      legalName: "Taller Norte SRL",
    });
    await registerParty(runtime, {
      workspaceId: workspaceA,
      actorId: adminUser,
      idempotencyKey: "customer",
      commandId: randomUUID(),
      correlationId: randomUUID(),
      partyId: customerPartyId,
      displayName: "Cliente Norte",
      customer: true,
      seller: false,
    });
    await registerParty(runtime, {
      workspaceId: workspaceA,
      actorId: adminUser,
      idempotencyKey: "seller",
      commandId: randomUUID(),
      correlationId: randomUUID(),
      partyId: sellerPartyId,
      displayName: "Vendedora Norte",
      customer: false,
      seller: true,
      sellerUserId: sellerUser,
    });
    await openFinancialAccount(runtime, {
      workspaceId: workspaceA,
      actorId: adminUser,
      idempotencyKey: "cash",
      commandId: randomUUID(),
      correlationId: randomUUID(),
      accountId: cashAccountId,
      name: "Efectivo local",
      kind: "cash",
      currency: "ARS",
      includedInCash: true,
      movesCash: true,
    });

    const input = saleInput(
      workspaceA,
      adminUser,
      "sale-330",
      customerPartyId,
      sellerPartyId,
      "330000",
    );
    const created = await confirmSale(runtime, input);
    const replayed = await confirmSale(runtime, input);
    expect(replayed).toEqual({ ...created, replayed: true });
    expect(created.result).toMatchObject({
      netAmountMinor: "330000",
      vatAmountMinor: "69300",
      totalAmountMinor: "399300",
      salesVatRate: "0.21",
      commissionRateSnapshot: "0",
      commissionGenerated: false,
      commissionAmountMinor: "0",
      billingStatus: "pending_invoice",
      collectionState: "pending",
      receivableOpenAmountMinor: "399300",
      cashMoved: false,
    });

    await expect(
      confirmSale(runtime, { ...input, commandId: randomUUID(), netAmountMinor: "1" }),
    ).rejects.toBeInstanceOf(IdempotencyConflictError);

    const odd = await confirmSale(
      runtime,
      saleInput(workspaceA, adminUser, "sale-10", customerPartyId, sellerPartyId, "10"),
    );
    expect(odd.result.vatAmountMinor).toBe("2");
    expect(odd.result.totalAmountMinor).toBe("12");

    await expect(
      confirmSale(
        runtime,
        saleInput(workspaceA, sellerUser, "seller-again", customerPartyId, sellerPartyId, "1000"),
      ),
    ).rejects.toBeInstanceOf(SaleError);

    const listed = await listConfirmedSales(runtime, workspaceA, adminUser);
    expect(listed.map((sale) => sale.netAmountMinor).sort()).toEqual(["10", "330000"]);
    const detail = await readConfirmedSale(runtime, workspaceA, created.result.saleId, adminUser);
    expect(detail.receivableId).toBe(created.result.receivableId);

    const stored = await pool.query<{
      net_amount_minor: string;
      vat_amount_minor: string;
      total_amount_minor: string;
      commission_rate_snapshot: string | null;
      open_amount_minor: string;
      collected_amount_minor: string;
    }>(
      `SELECT sale.net_amount_minor::text, sale.vat_amount_minor::text, sale.total_amount_minor::text,
              sale.commission_rate_snapshot::text, receivable.open_amount_minor::text,
              receivable.collected_amount_minor::text
       FROM sales.sale AS sale
       JOIN sales.receivable AS receivable
         ON receivable.workspace_id = sale.workspace_id AND receivable.sale_id = sale.id
       WHERE sale.workspace_id = $1 AND sale.id = $2`,
      [workspaceA, created.result.saleId],
    );
    expect(stored.rows[0]).toEqual({
      net_amount_minor: "330000",
      vat_amount_minor: "69300",
      total_amount_minor: "399300",
      commission_rate_snapshot: "0",
      open_amount_minor: "399300",
      collected_amount_minor: "0",
    });

    expect(await countFinancial(pool, workspaceA)).toBe(1);
    expect(await count(pool, "sale", [workspaceA])).toBe(2);
    expect(await count(pool, "receivable", [workspaceA])).toBe(2);
    const cashMovement = await pool.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM treasury.cash_movement WHERE workspace_id = ANY($1::uuid[])`,
      [[workspaceA, workspaceB]],
    );
    const commission = await pool.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM commissions.sale_commission WHERE workspace_id = $1`,
      [workspaceA],
    );
    expect(cashMovement.rows[0]?.count).toBe("0");
    expect(commission.rows[0]?.count).toBe("0");

    const audit = await pool.query(
      `SELECT count(*)::text AS count FROM audit.command_audit_event
       WHERE workspace_id = $1 AND action = 'sales.sale.confirm'`,
      [workspaceA],
    );
    const messages = await pool.query(
      `SELECT count(*)::text AS count FROM system.outbox_message
       WHERE workspace_id = $1 AND message_type = 'sales.sale.confirmed'`,
      [workspaceA],
    );
    expect(audit.rows[0]?.count).toBe("2");
    expect(messages.rows[0]?.count).toBe("2");
  });

  it("hides another workspace from the runtime role", async () => {
    const client = await pool.connect();
    try {
      const visible = await asRuntime(client, workspaceA, async (query) => {
        const sales = await query.query(`SELECT 1 FROM sales.sale`);
        const receivables = await query.query(`SELECT 1 FROM sales.receivable`);
        return (sales.rowCount ?? 0) + (receivables.rowCount ?? 0);
      });
      expect(visible).toBe(4);

      const other = await asRuntime(client, workspaceB, async (query) => {
        const sales = await query.query(`SELECT 1 FROM sales.sale`);
        return sales.rowCount ?? 0;
      });
      expect(other).toBe(0);

      const hidden = await asRuntime(client, null, async (query) => {
        const sales = await query.query(`SELECT 1 FROM sales.sale`);
        const receivables = await query.query(`SELECT 1 FROM sales.receivable`);
        return (sales.rowCount ?? 0) + (receivables.rowCount ?? 0);
      });
      expect(hidden).toBe(0);

      const customerB = randomUUID();
      const sellerB = randomUUID();
      await pool.query(
        `INSERT INTO parties.party (workspace_id, id, display_name) VALUES ($1, $2, 'Cliente B'), ($1, $3, 'Vendedor B')`,
        [workspaceB, customerB, sellerB],
      );
      await pool.query(`INSERT INTO parties.customer (workspace_id, party_id) VALUES ($1, $2)`, [
        workspaceB,
        customerB,
      ]);
      await pool.query(`INSERT INTO parties.seller (workspace_id, party_id) VALUES ($1, $2)`, [
        workspaceB,
        sellerB,
      ]);
      await expect(
        asRuntime(client, workspaceA, (query) =>
          query.query(
            `INSERT INTO sales.sale (
               workspace_id, id, customer_party_id, seller_party_id, description,
               sale_date, due_date, expected_cash_date, currency,
               net_amount_minor, vat_amount_minor, total_amount_minor, sales_vat_rate,
               billing_status, collection_state
             ) VALUES (
               $1, $2, $3, $4, 'ajena',
               '2026-12-01', '2026-12-31', '2026-12-20', 'ARS',
               100, 21, 121, 0.21,
               'pending_invoice', 'pending'
             )`,
            [workspaceB, randomUUID(), customerB, sellerB],
          ),
        ),
      ).rejects.toThrow(/row-level security/i);
    } finally {
      client.release();
    }
  });
});

function saleInput(
  workspaceId: string,
  actorId: string,
  idempotencyKey: string,
  customerPartyId: string,
  sellerPartyId: string,
  netAmountMinor: string,
): SaleConfirmation {
  return {
    workspaceId,
    actorId,
    idempotencyKey,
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

async function count(pool: pg.Pool, table: string, workspaceIds: string[]): Promise<number> {
  const result = await pool.query<{ count: string }>(
    `SELECT count(*)::text AS count FROM sales.${table} WHERE workspace_id = ANY($1::uuid[])`,
    [workspaceIds],
  );
  return Number(result.rows[0]?.count ?? 0);
}

async function countFinancial(pool: pg.Pool, workspaceId: string): Promise<number> {
  const result = await pool.query<{ count: string }>(
    `SELECT count(*)::text AS count FROM treasury.financial_account WHERE workspace_id = $1`,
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
