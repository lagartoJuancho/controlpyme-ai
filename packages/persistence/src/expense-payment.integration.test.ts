/**
 * EP-14-012 expenses and EP-14-013 payments against PostgreSQL 18.
 * Commands run as controlpyme_runtime inside TenantDbContext.
 */
import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { IdempotencyConflictError } from "./command-runtime.js";
import { resolveHarnessConnectionString } from "./connection.js";
import {
  confirmExpense,
  ExpenseError,
  listConfirmedExpenses,
  readConfirmedExpense,
  type ExpenseConfirmation,
} from "./expense.js";
import { openFinancialAccount, registerCompany, registerParty } from "./master-data.js";
import { PaymentError, recordPayment, type PaymentRecording } from "./payment.js";
import { readAccountBalance, readConsolidatedCash } from "./collection.js";

const runIntegration = process.env.PERSISTENCE_INTEGRATION === "1";

describe.runIf(runIntegration)("expense, payable and payment (PostgreSQL 18)", () => {
  let pool: pg.Pool;
  let runtime: pg.Pool;
  const workspaceA = randomUUID();
  const workspaceB = randomUUID();
  const adminUser = randomUUID();
  const operatorUser = randomUUID();
  const sellerUser = randomUUID();
  const supplierPartyId = randomUUID();
  const customerOnlyPartyId = randomUUID();
  const cashAccountId = randomUUID();
  const canjeAccountId = randomUUID();
  const excludedBankId = randomUUID();
  let invoiceA = "";
  let invoiceC = "";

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
        adminUser,
        `wos-${adminUser}`,
        `${adminUser}@example.com`,
        operatorUser,
        `wos-${operatorUser}`,
        `${operatorUser}@example.com`,
        sellerUser,
        `wos-${sellerUser}`,
        `${sellerUser}@example.com`,
      ],
    );
    await pool.query(
      `INSERT INTO access.membership (workspace_id, user_id, role, status)
       VALUES ($1, $2, 'ADMIN', 'ACTIVE'), ($1, $3, 'OPERATOR', 'ACTIVE'),
              ($1, $4, 'SELLER', 'ACTIVE'), ($5, $2, 'ADMIN', 'ACTIVE')`,
      [workspaceA, adminUser, operatorUser, sellerUser, workspaceB],
    );
    await registerCompany(
      runtime,
      identity(workspaceA, adminUser, "company", { legalName: "Taller Norte SRL" }),
    );
    await registerParty(
      runtime,
      identity(workspaceA, adminUser, "supplier", {
        partyId: supplierPartyId,
        displayName: "Proveedor Norte",
        customer: true,
        seller: false,
        supplier: true,
      }),
    );
    await registerParty(
      runtime,
      identity(workspaceA, adminUser, "customer-only", {
        partyId: customerOnlyPartyId,
        displayName: "Solo cliente",
        customer: true,
        seller: false,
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
  });

  afterAll(async () => {
    const ids = [workspaceA, workspaceB];
    await pool.query(
      `DELETE FROM reconciliation.payment_expense_allocation WHERE workspace_id = ANY($1::uuid[])`,
      [ids],
    );
    await pool.query(`DELETE FROM treasury.cash_movement WHERE workspace_id = ANY($1::uuid[])`, [
      ids,
    ]);
    await pool.query(`DELETE FROM treasury.payment WHERE workspace_id = ANY($1::uuid[])`, [ids]);
    await pool.query(`DELETE FROM expenses.payable WHERE workspace_id = ANY($1::uuid[])`, [ids]);
    await pool.query(`DELETE FROM expenses.expense WHERE workspace_id = ANY($1::uuid[])`, [ids]);
    await pool.query(`DELETE FROM parties.supplier WHERE workspace_id = ANY($1::uuid[])`, [ids]);
    await pool.query(`DELETE FROM parties.customer WHERE workspace_id = ANY($1::uuid[])`, [ids]);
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
      [adminUser, operatorUser, sellerUser],
    ]);
    await pool.query(`DELETE FROM access.workspace WHERE id = ANY($1::uuid[])`, [ids]);
    await pool.end();
  });

  it("confirms invoice A and C, then pays from cash and an excluded bank", async () => {
    await expect(
      confirmExpense(
        runtime,
        expense(workspaceA, sellerUser, supplierPartyId, "seller", {
          invoiceKind: "C",
          totalAmountMinor: "50000",
        }),
      ),
    ).rejects.toBeInstanceOf(ExpenseError);
    await expect(
      confirmExpense(
        runtime,
        expense(workspaceA, operatorUser, customerOnlyPartyId, "not-supplier", {
          invoiceKind: "C",
          totalAmountMinor: "50000",
        }),
      ),
    ).rejects.toBeInstanceOf(ExpenseError);

    const confirmedA = await confirmExpense(
      runtime,
      expense(workspaceA, operatorUser, supplierPartyId, "invoice-a", {
        invoiceKind: "A",
        netAmountMinor: "100000",
        vatAmountMinor: "21000",
        category: "Alquiler",
      }),
    );
    invoiceA = confirmedA.result.expenseId;
    expect(confirmedA.result).toMatchObject({
      invoiceKind: "A",
      vatComputable: true,
      netAmountMinor: "100000",
      vatAmountMinor: "21000",
      totalAmountMinor: "121000",
      economicAmountMinor: "100000",
      payableOpenAmountMinor: "121000",
      paymentState: "pending",
      cashMoved: false,
      category: "Alquiler",
    });
    const confirmedC = await confirmExpense(
      runtime,
      expense(workspaceA, operatorUser, supplierPartyId, "invoice-c", {
        invoiceKind: "C",
        totalAmountMinor: "50000",
      }),
    );
    invoiceC = confirmedC.result.expenseId;
    expect(confirmedC.result).toMatchObject({
      invoiceKind: "C",
      vatComputable: false,
      netAmountMinor: "50000",
      vatAmountMinor: "0",
      totalAmountMinor: "50000",
      economicAmountMinor: "50000",
      paymentState: "pending",
      cashMoved: false,
    });
    expect(await count(pool, "treasury.cash_movement", workspaceA)).toBe(0);

    await expect(
      recordPayment(
        runtime,
        payment(workspaceA, sellerUser, supplierPartyId, "seller-pay", cashAccountId, "1000", [
          { expenseId: invoiceA, amountMinor: "1000" },
        ]),
      ),
    ).rejects.toBeInstanceOf(PaymentError);
    await expect(
      recordPayment(
        runtime,
        payment(workspaceA, adminUser, supplierPartyId, "canje", canjeAccountId, "1000", [
          { expenseId: invoiceA, amountMinor: "1000" },
        ]),
      ),
    ).rejects.toBeInstanceOf(PaymentError);

    const partialInput = payment(
      workspaceA,
      adminUser,
      supplierPartyId,
      "partial",
      cashAccountId,
      "40000",
      [{ expenseId: invoiceA, amountMinor: "40000" }],
    );
    const partial = await recordPayment(runtime, partialInput);
    const replayed = await recordPayment(runtime, partialInput);
    expect(replayed).toEqual({ ...partial, replayed: true });
    expect(partial.result).toMatchObject({
      cashMoved: true,
      accountKind: "cash",
      allocatedAmountMinor: "40000",
      unallocatedAmountMinor: "0",
    });
    await expect(
      recordPayment(runtime, {
        ...partialInput,
        commandId: randomUUID(),
        amountMinor: "1000",
        allocations: [{ expenseId: invoiceA, amountMinor: "1000" }],
      }),
    ).rejects.toBeInstanceOf(IdempotencyConflictError);

    const credit = await recordPayment(
      runtime,
      payment(workspaceA, adminUser, supplierPartyId, "credit", cashAccountId, "10000", []),
    );
    expect(credit.result.unallocatedAmountMinor).toBe("10000");
    expect(credit.result.cashMoved).toBe(true);
    const openA = await readConfirmedExpense(runtime, workspaceA, invoiceA, adminUser);
    expect(openA.payableOpenAmountMinor).toBe("81000");
    expect(openA.paymentState).toBe("partial");
    expect(openA.economicAmountMinor).toBe("100000");
    expect(await readAccountBalance(runtime, workspaceA, cashAccountId)).toBe("-50000");
    expect(await readConsolidatedCash(runtime, workspaceA)).toBe("-50000");

    const bank = await recordPayment(
      runtime,
      payment(workspaceA, operatorUser, supplierPartyId, "bank", excludedBankId, "81000", [
        { expenseId: invoiceA, amountMinor: "81000" },
      ]),
    );
    expect(bank.result.accountKind).toBe("bank");
    const paidA = await readConfirmedExpense(runtime, workspaceA, invoiceA, adminUser);
    expect(paidA.payableOpenAmountMinor).toBe("0");
    expect(paidA.paymentState).toBe("paid");
    expect(await readAccountBalance(runtime, workspaceA, excludedBankId)).toBe("-81000");
    expect(await readConsolidatedCash(runtime, workspaceA)).toBe("-50000");

    await recordPayment(
      runtime,
      payment(workspaceA, adminUser, supplierPartyId, "invoice-c-paid", cashAccountId, "50000", [
        { expenseId: invoiceC, amountMinor: "50000" },
      ]),
    );
    const paidC = await readConfirmedExpense(runtime, workspaceA, invoiceC, adminUser);
    expect(paidC.paymentState).toBe("paid");
    expect(paidC.payableOpenAmountMinor).toBe("0");
    expect(await readAccountBalance(runtime, workspaceA, cashAccountId)).toBe("-100000");
    expect(await readConsolidatedCash(runtime, workspaceA)).toBe("-100000");
    expect(await readAccountBalance(runtime, workspaceA, canjeAccountId)).toBe("0");

    const snapshot = await pool.query<{
      paid_amount_minor: string;
      open_amount_minor: string;
    }>(
      `SELECT paid_amount_minor::text, open_amount_minor::text
       FROM expenses.payable WHERE workspace_id = $1 AND expense_id = $2`,
      [workspaceA, invoiceA],
    );
    expect(snapshot.rows[0]).toEqual({ paid_amount_minor: "0", open_amount_minor: "121000" });

    await expect(
      recordPayment(
        runtime,
        payment(workspaceA, adminUser, supplierPartyId, "over", cashAccountId, "1", [
          { expenseId: invoiceA, amountMinor: "1" },
        ]),
      ),
    ).rejects.toBeInstanceOf(PaymentError);

    const listed = await listConfirmedExpenses(runtime, workspaceA, adminUser);
    expect(listed.map((row) => row.expenseId).sort()).toEqual([invoiceA, invoiceC].sort());
    expect(await count(pool, "treasury.cash_movement", workspaceA)).toBe(4);
    expect(await count(pool, "treasury.payment", workspaceA)).toBe(4);
  });

  it("hides another workspace from the runtime role", async () => {
    const client = await pool.connect();
    try {
      const visible = await asRuntime(client, workspaceA, async (query) => {
        const expenses = await query.query(`SELECT 1 FROM expenses.expense`);
        const payments = await query.query(`SELECT 1 FROM treasury.payment`);
        return (expenses.rowCount ?? 0) + (payments.rowCount ?? 0);
      });
      expect(visible).toBe(6);
      const hidden = await asRuntime(client, null, async (query) => {
        const expenses = await query.query(`SELECT 1 FROM expenses.expense`);
        const payments = await query.query(`SELECT 1 FROM treasury.payment`);
        return (expenses.rowCount ?? 0) + (payments.rowCount ?? 0);
      });
      expect(hidden).toBe(0);

      const supplierB = randomUUID();
      const accountB = randomUUID();
      await pool.query(
        `INSERT INTO parties.party (workspace_id, id, display_name) VALUES ($1, $2, 'Proveedor B')`,
        [workspaceB, supplierB],
      );
      await pool.query(`INSERT INTO parties.supplier (workspace_id, party_id) VALUES ($1, $2)`, [
        workspaceB,
        supplierB,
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
            `INSERT INTO treasury.payment (
               workspace_id, id, supplier_party_id, financial_account_id, currency,
               amount_minor, payment_date
             ) VALUES ($1, $2, $3, $4, 'ARS', 100, '2026-12-09')`,
            [workspaceB, randomUUID(), supplierB, accountB],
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

function expense(
  workspaceId: string,
  actorId: string,
  supplierPartyId: string,
  idempotencyKey: string,
  amounts: Pick<ExpenseConfirmation, "invoiceKind"> &
    Partial<
      Pick<
        ExpenseConfirmation,
        "netAmountMinor" | "vatAmountMinor" | "totalAmountMinor" | "category"
      >
    >,
): ExpenseConfirmation {
  return {
    workspaceId,
    actorId,
    idempotencyKey,
    commandId: randomUUID(),
    correlationId: randomUUID(),
    expenseId: randomUUID(),
    supplierPartyId,
    description: "Servicio",
    expenseDate: "2026-12-01",
    dueDate: "2026-12-31",
    expectedPaymentDate: "2026-12-20",
    currency: "ARS",
    ...amounts,
  };
}

function payment(
  workspaceId: string,
  actorId: string,
  supplierPartyId: string,
  idempotencyKey: string,
  financialAccountId: string,
  amountMinor: string,
  allocations: PaymentRecording["allocations"],
): PaymentRecording {
  return {
    workspaceId,
    actorId,
    idempotencyKey,
    commandId: randomUUID(),
    correlationId: randomUUID(),
    paymentId: randomUUID(),
    supplierPartyId,
    financialAccountId,
    amountMinor,
    paymentDate: "2026-12-09",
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
