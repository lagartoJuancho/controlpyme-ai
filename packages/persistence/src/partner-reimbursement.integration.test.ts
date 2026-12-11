/**
 * Bloque 1B against PostgreSQL: an expense a partner paid out of pocket, and the
 * reimbursement that repays it. Commands run as controlpyme_runtime.
 */
import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { CommandInputError } from "./command-runtime.js";
import { resolveHarnessConnectionString } from "./connection.js";
import { confirmExpense, listConfirmedExpenses, type ExpenseConfirmation } from "./expense.js";
import { listCashbook } from "./activity-lists.js";
import { readAccountBalance, readConsolidatedCash } from "./collection.js";
import { readOperationalDashboard } from "./dashboard.js";
import { openFinancialAccount, registerCompany, registerParty } from "./master-data.js";
import { PaymentError, recordPayment } from "./payment.js";
import {
  PartnerReimbursementError,
  readPartnerDebts,
  listPartnerReimbursements,
  recordOpeningBalance,
  recordPartnerReimbursement,
  type PartnerReimbursementRecording,
} from "./treasury-position.js";

const runIntegration = process.env.PERSISTENCE_INTEGRATION === "1";

describe.runIf(runIntegration)("partner-paid expense and reimbursement (PostgreSQL)", () => {
  let pool: pg.Pool;
  let runtime: pg.Pool;
  const workspaceA = randomUUID();
  const workspaceB = randomUUID();
  const adminUser = randomUUID();
  const partnerPartyId = randomUUID();
  const supplierPartyId = randomUUID();
  const cashAccountId = randomUUID();
  const bankAccountId = randomUUID();
  const usdAccountId = randomUUID();
  const expenseId = randomUUID();
  const freeExpenseId = randomUUID();

  beforeAll(async () => {
    pool = new pg.Pool({ connectionString: resolveHarnessConnectionString(process.env) });
    runtime = runtimePool(pool);
    await pool.query(
      `INSERT INTO access.workspace (id, name, workos_organization_id) VALUES ($1, 'Taller A', $2), ($3, 'Taller B', $4)`,
      [workspaceA, `org-${workspaceA}`, workspaceB, `org-${workspaceB}`],
    );
    await pool.query(`INSERT INTO access."user" (id, workos_user_id, email) VALUES ($1, $2, $3)`, [
      adminUser,
      `wos-${adminUser}`,
      `${adminUser}@example.com`,
    ]);
    await pool.query(
      `INSERT INTO access.membership (workspace_id, user_id, role, status)
       VALUES ($1, $2, 'ADMIN', 'ACTIVE'), ($3, $2, 'ADMIN', 'ACTIVE')`,
      [workspaceA, adminUser, workspaceB],
    );
    await registerCompany(
      runtime,
      identity(workspaceA, adminUser, "company", { legalName: "Taller Norte SRL" }),
    );
    await registerParty(
      runtime,
      identity(workspaceA, adminUser, "partner", {
        partyId: partnerPartyId,
        displayName: "Socio Norte",
        customer: false,
        seller: false,
        partner: true,
      }),
    );
    await registerParty(
      runtime,
      identity(workspaceA, adminUser, "supplier", {
        partyId: supplierPartyId,
        displayName: "Proveedor Norte",
        customer: false,
        seller: false,
        supplier: true,
      }),
    );
    await openFinancialAccount(
      runtime,
      identity(workspaceA, adminUser, "cash", {
        accountId: cashAccountId,
        name: "Efectivo",
        kind: "cash",
        currency: "ARS",
        includedInCash: true,
        movesCash: true,
      }),
    );
    await openFinancialAccount(
      runtime,
      identity(workspaceA, adminUser, "bank", {
        accountId: bankAccountId,
        name: "Banco",
        kind: "bank",
        currency: "ARS",
        includedInCash: true,
        movesCash: true,
      }),
    );
    await openFinancialAccount(
      runtime,
      identity(workspaceA, adminUser, "usd", {
        accountId: usdAccountId,
        name: "Caja USD",
        kind: "cash",
        currency: "USD",
        includedInCash: false,
        movesCash: true,
      }),
    );
    await recordOpeningBalance(
      runtime,
      identity(workspaceA, adminUser, "opening-cash", {
        openingBalanceId: randomUUID(),
        financialAccountId: cashAccountId,
        amountMinor: "100000",
        balanceDate: "2026-12-01",
        currency: "ARS",
        provenance: "arqueo de caja",
      }),
    );
  });

  afterAll(async () => {
    const ids = [workspaceA, workspaceB];
    await pool.query(
      `DELETE FROM treasury.cash_position_movement WHERE workspace_id = ANY($1::uuid[])`,
      [ids],
    );
    await pool.query(
      `DELETE FROM reconciliation.payment_expense_allocation WHERE workspace_id = ANY($1::uuid[])`,
      [ids],
    );
    await pool.query(`DELETE FROM treasury.payment WHERE workspace_id = ANY($1::uuid[])`, [ids]);
    await pool.query(`DELETE FROM treasury.cash_movement WHERE workspace_id = ANY($1::uuid[])`, [
      ids,
    ]);
    await pool.query(`DELETE FROM treasury.opening_balance WHERE workspace_id = ANY($1::uuid[])`, [
      ids,
    ]);
    await pool.query(
      `DELETE FROM treasury.partner_reimbursement WHERE workspace_id = ANY($1::uuid[])`,
      [ids],
    );
    await pool.query(`DELETE FROM expenses.payable WHERE workspace_id = ANY($1::uuid[])`, [ids]);
    await pool.query(`DELETE FROM expenses.expense WHERE workspace_id = ANY($1::uuid[])`, [ids]);
    await pool.query(`DELETE FROM parties.partner WHERE workspace_id = ANY($1::uuid[])`, [ids]);
    await pool.query(`DELETE FROM parties.supplier WHERE workspace_id = ANY($1::uuid[])`, [ids]);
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
    await pool.query(`DELETE FROM access."user" WHERE id = $1`, [adminUser]);
    await pool.query(`DELETE FROM access.workspace WHERE id = ANY($1::uuid[])`, [ids]);
    await pool.end();
  });

  function expenseInput(
    workspaceId: string,
    actorId: string,
    idempotencyKey: string,
    expenseId: string,
    overrides: Partial<ExpenseConfirmation> & { currency?: string },
  ): ExpenseConfirmation {
    return {
      workspaceId,
      actorId,
      idempotencyKey,
      commandId: randomUUID(),
      correlationId: randomUUID(),
      expenseId,
      supplierPartyId,
      description: "Reparación de la prensa",
      expenseDate: "2026-12-05",
      dueDate: "2026-12-20",
      expectedPaymentDate: "2026-12-20",
      currency: "ARS",
      invoiceKind: "A",
      netAmountMinor: "1000",
      vatAmountMinor: "0",
      ...overrides,
    };
  }

  function reimbursement(
    workspaceId: string,
    actorId: string,
    idempotencyKey: string,
    financialAccountId: string,
    amountMinor: string,
  ): PartnerReimbursementRecording {
    return {
      workspaceId,
      actorId,
      idempotencyKey,
      commandId: randomUUID(),
      correlationId: randomUUID(),
      reimbursementId: randomUUID(),
      partnerPartyId,
      financialAccountId,
      amountMinor,
      reimbursedOn: "2026-12-10",
      currency: "ARS",
      note: "Reembolso de gasto",
    };
  }

  it("a partner-paid expense counts in the month, moves no cash, and owes the partner", async () => {
    const confirmed = await confirmExpense(
      runtime,
      expenseInput(workspaceA, adminUser, "paid-by-partner", expenseId, {
        paidByPartnerPartyId: partnerPartyId,
        netAmountMinor: "40000",
        vatAmountMinor: "8400",
      }),
    );
    expect(confirmed.result).toMatchObject({
      paymentState: "paid_by_partner",
      payableId: null,
      payableOpenAmountMinor: "0",
      paidByPartnerId: partnerPartyId,
      paidByPartnerName: "Socio Norte",
      cashMoved: false,
    });

    // Monthly result: the expense counts at its economic (net) amount from its date.
    const month = await readOperationalDashboard(runtime, {
      workspaceId: workspaceA,
      from: "2026-12-01",
      to: "2026-12-31",
      sellerPartyId: null,
    });
    expect(month.economicExpenseAmountMinor).toBe("40000");
    // Caja: no outgoing movement and the cash balance is unchanged.
    expect(await readAccountBalance(runtime, workspaceA, cashAccountId)).toBe("100000");
    expect(await readConsolidatedCash(runtime, workspaceA)).toBe("100000");
    // Supplier: no payable is open for the supplier.
    expect(month.payableOpenAmountMinor).toBe("0");

    const debts = await readPartnerDebts(runtime, workspaceA);
    expect(debts.totalOutstandingMinor).toBe("48400");
    expect(debts.partners).toContainEqual({
      partnerPartyId,
      partnerName: "Socio Norte",
      advancedMinor: "48400",
      reimbursedMinor: "0",
      outstandingMinor: "48400",
    });
  });

  it("refuses a company payment allocated to a partner-paid expense", async () => {
    await expect(
      recordPayment(runtime, {
        workspaceId: workspaceA,
        actorId: adminUser,
        idempotencyKey: "pay-partner-paid",
        commandId: randomUUID(),
        correlationId: randomUUID(),
        paymentId: randomUUID(),
        supplierPartyId,
        financialAccountId: cashAccountId,
        amountMinor: "10000",
        paymentDate: "2026-12-05",
        currency: "ARS",
        allocations: [{ expenseId, amountMinor: "10000" }],
      }),
    ).rejects.toBeInstanceOf(PaymentError);
  });

  it("refuses a reimbursement above the outstanding debt, and a partner-paid expense in USD", async () => {
    await expect(
      recordPartnerReimbursement(
        runtime,
        reimbursement(workspaceA, adminUser, "too-much", cashAccountId, "48401"),
      ),
    ).rejects.toBeInstanceOf(PartnerReimbursementError);
    await expect(
      confirmExpense(
        runtime,
        expenseInput(workspaceA, adminUser, "usd-partner", randomUUID(), {
          currency: "USD",
          paidByPartnerPartyId: partnerPartyId,
          netAmountMinor: "100",
          vatAmountMinor: "0",
        }),
      ),
    ).rejects.toBeInstanceOf(CommandInputError);
    expect(await readPartnerDebts(runtime, workspaceA)).toMatchObject({
      totalOutstandingMinor: "48400",
    });
  });

  it("a reimbursement moves cash out, lowers the debt, and does not duplicate the expense", async () => {
    const input = reimbursement(workspaceA, adminUser, "reimburse-part", cashAccountId, "20000");
    const recorded = await recordPartnerReimbursement(runtime, input);
    expect(recorded.result).toMatchObject({
      amountMinor: "20000",
      currency: "ARS",
      outstandingAfterMinor: "28400",
      cashMoved: true,
      expenseGenerated: false,
      payableCreated: false,
    });

    expect(await readAccountBalance(runtime, workspaceA, cashAccountId)).toBe("80000");
    expect(await readConsolidatedCash(runtime, workspaceA)).toBe("80000");
    expect(await readPartnerDebts(runtime, workspaceA)).toMatchObject({
      totalOutstandingMinor: "28400",
    });
    const expenses = await listConfirmedExpenses(runtime, workspaceA, adminUser);
    expect(expenses).toHaveLength(1);
    const month = await readOperationalDashboard(runtime, {
      workspaceId: workspaceA,
      from: "2026-12-01",
      to: "2026-12-31",
      sellerPartyId: null,
    });
    expect(month.economicExpenseAmountMinor).toBe("40000");

    const cashbook = await listCashbook(runtime, workspaceA, {
      accountId: null,
      from: null,
      to: null,
    });
    expect(cashbook).toContainEqual(
      expect.objectContaining({
        movementId: recorded.result.cashMovementId,
        kind: "partner_reimbursement",
        description: "Reembolso a socio",
        counterparty: "Socio Norte",
        direction: "out",
        amountMinor: "20000",
      }),
    );

    const replay = await recordPartnerReimbursement(runtime, input);
    expect(replay.replayed).toBe(true);
    expect(await readPartnerDebts(runtime, workspaceA)).toMatchObject({
      totalOutstandingMinor: "28400",
    });
    expect(await listPartnerReimbursements(runtime, workspaceA)).toHaveLength(1);
  });

  it("settles the rest of the debt and refuses another reimbursement once nothing is owed", async () => {
    await recordPartnerReimbursement(
      runtime,
      reimbursement(workspaceA, adminUser, "reimburse-rest", bankAccountId, "28400"),
    );
    expect(await readPartnerDebts(runtime, workspaceA)).toMatchObject({
      totalOutstandingMinor: "0",
    });
    await expect(
      recordPartnerReimbursement(
        runtime,
        reimbursement(workspaceA, adminUser, "nothing-owed", bankAccountId, "1"),
      ),
    ).rejects.toBeInstanceOf(PartnerReimbursementError);
    expect(await readAccountBalance(runtime, workspaceA, bankAccountId)).toBe("-28400");
  });

  it("a company-paid expense still takes payments from cash", async () => {
    const confirmed = await confirmExpense(
      runtime,
      expenseInput(workspaceA, adminUser, "company-paid", freeExpenseId, {
        netAmountMinor: "5000",
        vatAmountMinor: "0",
      }),
    );
    expect(confirmed.result).toMatchObject({
      paymentState: "pending",
      payableId: expect.any(String),
    });
  });

  it("keeps workspace B isolated from the partner debt", async () => {
    const other = await readPartnerDebts(runtime, workspaceB);
    expect(other.partners).toEqual([]);
    expect(other.totalOutstandingMinor).toBe("0");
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
