/**
 * Seller commission on a confirmed sale net, against PostgreSQL 18.
 * Accrual is at confirmation. A payment leaves cash and is not an expense.
 */
import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  CommissionError,
  listSaleCommissions,
  listSellerCommissionRates,
  recordCommissionPayment,
  setSellerCommissionRate,
} from "./commission.js";
import { IdempotencyConflictError } from "./command-runtime.js";
import { confirmSale, type SaleConfirmation } from "./confirmed-sale.js";
import { resolveHarnessConnectionString } from "./connection.js";
import { readConsolidatedCash } from "./collection.js";
import { openFinancialAccount, registerCompany, registerParty } from "./master-data.js";

const runIntegration = process.env.PERSISTENCE_INTEGRATION === "1";

describe.runIf(runIntegration)("seller commission (PostgreSQL 18)", () => {
  let pool: pg.Pool;
  let runtime: pg.Pool;
  const workspaceA = randomUUID();
  const workspaceB = randomUUID();
  const adminUser = randomUUID();
  const ownerUser = randomUUID();
  const sellerUser = randomUUID();
  const otherSellerUser = randomUUID();
  const customerPartyId = randomUUID();
  const sellerPartyId = randomUUID();
  const otherSellerPartyId = randomUUID();
  const cashAccountId = randomUUID();

  beforeAll(async () => {
    pool = new pg.Pool({ connectionString: resolveHarnessConnectionString(process.env) });
    runtime = runtimePool(pool);
    await pool.query(
      `INSERT INTO access.workspace (id, name, workos_organization_id) VALUES ($1, 'Taller A', $2), ($3, 'Taller B', $4)`,
      [workspaceA, `org-${workspaceA}`, workspaceB, `org-${workspaceB}`],
    );
    await pool.query(
      `INSERT INTO access."user" (id, workos_user_id, email)
       VALUES ($1, $2, $3), ($4, $5, $6), ($7, $8, $9), ($10, $11, $12)`,
      [
        adminUser,
        `wos-${adminUser}`,
        `${adminUser}@example.com`,
        ownerUser,
        `wos-${ownerUser}`,
        `${ownerUser}@example.com`,
        sellerUser,
        `wos-${sellerUser}`,
        `${sellerUser}@example.com`,
        otherSellerUser,
        `wos-${otherSellerUser}`,
        `${otherSellerUser}@example.com`,
      ],
    );
    await pool.query(
      `INSERT INTO access.membership (workspace_id, user_id, role, status)
       VALUES ($1, $2, 'ADMIN', 'ACTIVE'), ($1, $3, 'OWNER', 'ACTIVE'),
              ($1, $4, 'SELLER', 'ACTIVE'), ($1, $5, 'SELLER', 'ACTIVE')`,
      [workspaceA, adminUser, ownerUser, sellerUser, otherSellerUser],
    );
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
      displayName: "Ada",
      customer: false,
      seller: true,
      sellerUserId: sellerUser,
    });
    await registerParty(runtime, {
      workspaceId: workspaceA,
      actorId: adminUser,
      idempotencyKey: "other-seller",
      commandId: randomUUID(),
      correlationId: randomUUID(),
      partyId: otherSellerPartyId,
      displayName: "Nora",
      customer: false,
      seller: true,
      sellerUserId: otherSellerUser,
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
      [adminUser, ownerUser, sellerUser, otherSellerUser],
    ]);
    await pool.query(`DELETE FROM access.workspace WHERE id = ANY($1::uuid[])`, [ids]);
    await pool.end();
  });

  it("accrues on the net, pays from cash without VAT, and hides other sellers", async () => {
    const untouched = await confirmSale(
      runtime,
      sale(workspaceA, adminUser, "sale-zero", customerPartyId, sellerPartyId, "100000"),
    );
    expect(untouched.result).toMatchObject({
      commissionRateSnapshot: "0",
      commissionGenerated: false,
      commissionAmountMinor: "0",
      cashMoved: false,
    });

    const rated = await setSellerCommissionRate(runtime, {
      workspaceId: workspaceA,
      actorId: adminUser,
      idempotencyKey: "rate-50",
      commandId: randomUUID(),
      correlationId: randomUUID(),
      sellerPartyId,
      commissionPercent: "50",
    });
    expect(rated.result.commissionPercent).toBe("50");
    expect(untouched.result.commissionRateSnapshot).toBe("0");

    const half = await confirmSale(
      runtime,
      sale(workspaceA, adminUser, "sale-half", customerPartyId, sellerPartyId, "1"),
    );
    expect(half.result).toMatchObject({
      commissionRateSnapshot: "50",
      commissionGenerated: true,
      commissionAmountMinor: "1",
    });

    await setSellerCommissionRate(runtime, {
      workspaceId: workspaceA,
      actorId: adminUser,
      idempotencyKey: "rate-10",
      commandId: randomUUID(),
      correlationId: randomUUID(),
      sellerPartyId,
      commissionPercent: "10",
    });
    const earned = await confirmSale(
      runtime,
      sale(workspaceA, adminUser, "sale-ten", customerPartyId, sellerPartyId, "100000"),
    );
    expect(earned.result).toMatchObject({
      netAmountMinor: "100000",
      commissionRateSnapshot: "10",
      commissionGenerated: true,
      commissionAmountMinor: "10000",
    });

    await setSellerCommissionRate(runtime, {
      workspaceId: workspaceA,
      actorId: adminUser,
      idempotencyKey: "rate-other",
      commandId: randomUUID(),
      correlationId: randomUUID(),
      sellerPartyId: otherSellerPartyId,
      commissionPercent: "10",
    });
    const other = await confirmSale(
      runtime,
      sale(workspaceA, adminUser, "sale-other", customerPartyId, otherSellerPartyId, "20000"),
    );
    expect(other.result.commissionAmountMinor).toBe("2000");

    await expect(
      setSellerCommissionRate(runtime, {
        workspaceId: workspaceA,
        actorId: ownerUser,
        idempotencyKey: "owner-rate",
        commandId: randomUUID(),
        correlationId: randomUUID(),
        sellerPartyId,
        commissionPercent: "20",
      }),
    ).rejects.toBeInstanceOf(CommissionError);

    const rates = await listSellerCommissionRates(runtime, workspaceA, null);
    expect(rates.find((rate) => rate.sellerPartyId === sellerPartyId)?.commissionPercent).toBe(
      "10",
    );
    const ownRates = await listSellerCommissionRates(runtime, workspaceA, sellerPartyId);
    expect(ownRates.map((rate) => rate.sellerPartyId)).toEqual([sellerPartyId]);

    const listed = await listSaleCommissions(runtime, workspaceA, null);
    const ada = listed.filter((row) => row.sellerPartyId === sellerPartyId);
    expect(ada).toHaveLength(2);
    expect(ada.find((row) => row.netAmountMinor === "100000")).toMatchObject({
      commissionPercent: "10",
      accruedAmountMinor: "10000",
      paidAmountMinor: "0",
      pendingAmountMinor: "10000",
    });
    const onlyAda = await listSaleCommissions(runtime, workspaceA, sellerPartyId);
    expect(onlyAda.every((row) => row.sellerPartyId === sellerPartyId)).toBe(true);
    expect(onlyAda.some((row) => row.sellerPartyId === otherSellerPartyId)).toBe(false);
    expect(await listSaleCommissions(runtime, workspaceB, null)).toEqual([]);

    const commission = ada.find((row) => row.accruedAmountMinor === "10000");
    if (commission === undefined) {
      throw new Error("missing accrued commission");
    }
    const payment = {
      workspaceId: workspaceA,
      actorId: adminUser,
      idempotencyKey: "pay-40",
      commandId: randomUUID(),
      correlationId: randomUUID(),
      paymentId: randomUUID(),
      saleCommissionId: commission.saleCommissionId,
      financialAccountId: cashAccountId,
      amountMinor: "4000",
      paymentDate: "2026-12-09",
      currency: "ARS",
    };
    const paid = await recordCommissionPayment(runtime, payment);
    const replayed = await recordCommissionPayment(runtime, payment);
    expect(replayed).toEqual({ ...paid, replayed: true });
    expect(paid.result).toMatchObject({
      amountMinor: "4000",
      paidAmountMinor: "4000",
      pendingAmountMinor: "6000",
      cashMoved: true,
      expenseGenerated: false,
      vatCreditGenerated: false,
      accountKind: "cash",
    });
    await expect(
      recordCommissionPayment(runtime, {
        ...payment,
        commandId: randomUUID(),
        amountMinor: "1",
      }),
    ).rejects.toBeInstanceOf(IdempotencyConflictError);
    await expect(
      recordCommissionPayment(runtime, {
        ...payment,
        idempotencyKey: "pay-too-much",
        commandId: randomUUID(),
        paymentId: randomUUID(),
        amountMinor: "6001",
      }),
    ).rejects.toBeInstanceOf(CommissionError);
    await expect(
      recordCommissionPayment(runtime, {
        ...payment,
        actorId: sellerUser,
        idempotencyKey: "seller-pay",
        commandId: randomUUID(),
        paymentId: randomUUID(),
        amountMinor: "1",
      }),
    ).rejects.toBeInstanceOf(CommissionError);

    expect(await readConsolidatedCash(runtime, workspaceA)).toBe("-4000");
    const movement = await pool.query<{ direction: string; amount_minor: string }>(
      `SELECT direction, amount_minor::text AS amount_minor
       FROM treasury.commission_cash_movement
       WHERE workspace_id = $1`,
      [workspaceA],
    );
    expect(movement.rows).toEqual([{ direction: "out", amount_minor: "4000" }]);
    const expenses = await pool.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM expenses.expense WHERE workspace_id = $1`,
      [workspaceA],
    );
    const supplierPayments = await pool.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM treasury.payment WHERE workspace_id = $1`,
      [workspaceA],
    );
    expect(expenses.rows[0]?.count).toBe("0");
    expect(supplierPayments.rows[0]?.count).toBe("0");

    const client = await pool.connect();
    try {
      const hidden = await asRuntime(client, workspaceB, async (query) => {
        const rows = await query.query(`SELECT 1 FROM commissions.sale_commission`);
        return rows.rowCount ?? 0;
      });
      expect(hidden).toBe(0);
      const missing = await asRuntime(client, null, async (query) => {
        const rows = await query.query(`SELECT 1 FROM commissions.sale_commission`);
        return rows.rowCount ?? 0;
      });
      expect(missing).toBe(0);
      const visible = await asRuntime(client, workspaceA, async (query) => {
        const rows = await query.query(`SELECT 1 FROM commissions.sale_commission`);
        return rows.rowCount ?? 0;
      });
      expect(visible).toBe(3);
    } finally {
      client.release();
    }
  });
});

function sale(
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
