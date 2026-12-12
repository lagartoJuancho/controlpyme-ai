/**
 * Month-end dashboard (Bloque 3) against PostgreSQL 18. Commands and the read run
 * as controlpyme_runtime inside TenantDbContext, so RLS keeps each workspace apart.
 */
import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setSellerCommissionRate } from "./commission.js";
import { confirmSale, invoiceConfirmedSale, type SaleConfirmation } from "./confirmed-sale.js";
import { resolveHarnessConnectionString } from "./connection.js";
import { confirmExpense, type ExpenseConfirmation } from "./expense.js";
import { openFinancialAccount, registerCompany, registerParty } from "./master-data.js";
import { readMonthEndDashboard } from "./month-end-dashboard.js";
import { createRecurringExpenseTemplate } from "./recurring-expense.js";
import { recordOpeningBalance, recordPartnerReimbursement } from "./treasury-position.js";

const runIntegration = process.env.PERSISTENCE_INTEGRATION === "1";

describe.runIf(runIntegration)("month-end dashboard (PostgreSQL 18)", () => {
  let pool: pg.Pool;
  let runtime: pg.Pool;
  const workspaceA = randomUUID();
  const workspaceB = randomUUID();
  const adminUser = randomUUID();
  const customerPartyId = randomUUID();
  const sellerPartyId = randomUUID();
  const supplierPartyId = randomUUID();
  const partnerPartyId = randomUUID();
  const cashAccountId = randomUUID();
  const reserveAccountId = randomUUID();
  const rentTemplateId = randomUUID();
  const powerTemplateId = randomUUID();
  const internetTemplateId = randomUUID();
  let step = 0;

  function identity<T extends Record<string, unknown>>(workspaceId: string, payload: T) {
    step += 1;
    return {
      workspaceId,
      actorId: adminUser,
      idempotencyKey: "month-end-" + step,
      commandId: randomUUID(),
      correlationId: randomUUID(),
      ...payload,
    };
  }

  function sale(
    netAmountMinor: string,
    billingStatus: SaleConfirmation["billingStatus"],
    saleId = randomUUID(),
  ) {
    return confirmSale(
      runtime,
      identity(workspaceA, {
        saleId,
        customerPartyId,
        sellerPartyId,
        description: "Servicio",
        saleDate: "2026-11-10",
        dueDate: "2026-11-30",
        expectedCashDate: "2026-11-20",
        currency: "ARS",
        netAmountMinor,
        ...(billingStatus === undefined ? {} : { billingStatus }),
      }) as SaleConfirmation,
    );
  }

  function expense(overrides: Partial<ExpenseConfirmation>) {
    return confirmExpense(
      runtime,
      identity(workspaceA, {
        expenseId: randomUUID(),
        supplierPartyId,
        description: "Gasto del mes",
        expenseDate: "2026-11-05",
        dueDate: "2026-11-20",
        expectedPaymentDate: "2026-11-20",
        currency: "ARS",
        invoiceKind: "A",
        netAmountMinor: "10000",
        vatAmountMinor: "2100",
        ...overrides,
      }) as ExpenseConfirmation,
    );
  }

  beforeAll(async () => {
    pool = new pg.Pool({ connectionString: resolveHarnessConnectionString(process.env) });
    runtime = runtimePool(pool);
    await pool.query(
      "INSERT INTO access.workspace (id, name, workos_organization_id) VALUES ($1, 'Cierre A', $2), ($3, 'Cierre B', $4)",
      [workspaceA, "org-" + workspaceA, workspaceB, "org-" + workspaceB],
    );
    await pool.query('INSERT INTO access."user" (id, workos_user_id, email) VALUES ($1, $2, $3)', [
      adminUser,
      "wos-" + adminUser,
      adminUser + "@example.com",
    ]);
    await pool.query(
      "INSERT INTO access.membership (workspace_id, user_id, role, status) VALUES ($1, $2, 'ADMIN', 'ACTIVE'), ($3, $2, 'ADMIN', 'ACTIVE')",
      [workspaceA, adminUser, workspaceB],
    );
    await registerCompany(runtime, identity(workspaceA, { legalName: "Cierre Norte SRL" }));
    for (const [partyId, displayName, flags] of [
      [customerPartyId, "Clínica Modelo", { customer: true, seller: false }],
      [sellerPartyId, "Vendedora", { customer: false, seller: true }],
      [supplierPartyId, "Proveedor", { customer: false, seller: false, supplier: true }],
      [partnerPartyId, "Socia", { customer: false, seller: false, partner: true }],
    ] as const) {
      await registerParty(runtime, identity(workspaceA, { partyId, displayName, ...flags }));
    }
    await openFinancialAccount(
      runtime,
      identity(workspaceA, {
        accountId: cashAccountId,
        name: "Banco",
        kind: "bank",
        currency: "ARS",
        includedInCash: true,
        movesCash: true,
      }),
    );
    await openFinancialAccount(
      runtime,
      identity(workspaceA, {
        accountId: reserveAccountId,
        name: "Reserva fuera de caja",
        kind: "bank",
        currency: "ARS",
        includedInCash: false,
        movesCash: true,
      }),
    );
    for (const accountId of [cashAccountId, reserveAccountId]) {
      await recordOpeningBalance(
        runtime,
        identity(workspaceA, {
          openingBalanceId: randomUUID(),
          financialAccountId: accountId,
          amountMinor: "1000000",
          balanceDate: "2026-11-01",
          currency: "ARS",
          provenance: "saldo inicial",
        }),
      );
    }
    await setSellerCommissionRate(
      runtime,
      identity(workspaceA, { sellerPartyId, commissionPercent: "10" }),
    );
  });

  afterAll(async () => {
    const ids = [workspaceA, workspaceB];
    for (const table of [
      "treasury.cash_position_movement",
      "treasury.cash_movement",
      "treasury.opening_balance",
      "treasury.partner_reimbursement",
      "commissions.commission_payment",
      "commissions.sale_commission",
      "commissions.seller_commission_rate",
      "sales.receivable",
      "sales.sale",
      "expenses.payable",
      "expenses.expense",
      "expenses.recurring_expense_template",
      "parties.partner",
      "parties.customer",
      "parties.seller",
      "parties.supplier",
      "parties.party",
      "treasury.financial_account",
      "organization.company",
      "system.outbox_message",
      "system.idempotency_record",
      "audit.command_audit_event",
    ]) {
      await pool
        .query("DELETE FROM " + table + " WHERE workspace_id = ANY($1::uuid[])", [ids])
        .catch(() => undefined);
    }
    await pool.query("DELETE FROM access.membership WHERE workspace_id = ANY($1::uuid[])", [ids]);
    await pool.query('DELETE FROM access."user" WHERE id = $1', [adminUser]);
    await pool.query("DELETE FROM access.workspace WHERE id = ANY($1::uuid[])", [ids]);
    await pool.end();
  });

  it("closes the month with real profit and the cash partners can withdraw", async () => {
    const invoicedId = randomUUID();
    await sale("100000", undefined, invoicedId);
    await invoiceConfirmedSale(
      runtime,
      identity(workspaceA, {
        saleId: invoicedId,
        invoice: { invoiceType: "A", pointOfSale: 3, invoiceNumber: 1 },
      }) as Parameters<typeof invoiceConfirmedSale>[1],
    );
    await sale("50000", "pending_invoice");
    await sale("20000", "no_invoice");

    await createRecurringExpenseTemplate(
      runtime,
      identity(workspaceA, {
        templateId: rentTemplateId,
        name: "Alquiler",
        expectedAmountMinor: "30000",
      }),
    );
    await createRecurringExpenseTemplate(
      runtime,
      identity(workspaceA, {
        templateId: powerTemplateId,
        name: "Luz",
        expectedAmountMinor: "15000",
      }),
    );
    await createRecurringExpenseTemplate(
      runtime,
      identity(workspaceA, { templateId: internetTemplateId, name: "Internet" }),
    );
    await expense({
      invoiceKind: "C",
      netAmountMinor: undefined,
      vatAmountMinor: undefined,
      totalAmountMinor: "30000",
      costType: "fixed",
      recurringTemplateId: rentTemplateId,
    } as Partial<ExpenseConfirmation>);
    await expense({ netAmountMinor: "10000", vatAmountMinor: "2100" });
    await expense({
      netAmountMinor: "4000",
      vatAmountMinor: "840",
      paidByPartnerPartyId: partnerPartyId,
    });
    await recordPartnerReimbursement(
      runtime,
      identity(workspaceA, {
        reimbursementId: randomUUID(),
        partnerPartyId,
        financialAccountId: cashAccountId,
        amountMinor: "1000",
        reimbursedOn: "2026-11-15",
        currency: "ARS",
      }) as Parameters<typeof recordPartnerReimbursement>[1],
    );

    const close = await readMonthEndDashboard(runtime, {
      workspaceId: workspaceA,
      year: 2026,
      month: 11,
      asOf: "2026-12-12",
    });
    expect(close.cutoff).toBe("2026-11-30");
    expect(close.profitability.sales).toEqual({
      invoicedAmountMinor: "100000",
      pendingInvoiceAmountMinor: "50000",
      noInvoiceAmountMinor: "20000",
      totalAmountMinor: "170000",
    });
    expect(close.profitability.fixedExpensesAmountMinor).toBe("30000");
    expect(close.profitability.variableExpensesAmountMinor).toBe("14000");
    expect(close.profitability.partnerPaidExpensesAmountMinor).toBe("4000");
    // 10% of every sale, no_invoice included.
    expect(close.profitability.commissionsAmountMinor).toBe("17000");
    expect(close.profitability.netProfitAmountMinor).toBe("109000");
    expect(close.missingFixedExpenses).toMatchObject({
      count: 2,
      expectedAmountMinor: "15000",
      withoutAmountCount: 1,
    });
    expect(close.missingFixedExpenses.items.map((item) => item.name)).toEqual(["Internet", "Luz"]);

    const available = close.availableForWithdrawals;
    // The reserve account stays out of liquid cash; the reimbursement left the bank.
    expect(available.liquidCashAmountMinor).toBe("999000");
    // 4840 advanced - 1000 reimbursed.
    expect(available.partnerDebtAmountMinor).toBe("3840");
    expect(available.pendingFixedExpensesAmountMinor).toBe("15000");
    // Debit only from the invoiced sale (21% of 100000); credit from the two A invoices.
    expect(available.estimatedVat).toEqual({
      basis: "invoiced_sales",
      debitAmountMinor: "21000",
      creditAmountMinor: "2940",
      netAmountMinor: "18060",
      payableAmountMinor: "18060",
    });
    expect(available.pendingCommissionsAmountMinor).toBe("17000");
    expect(available.availableAmountMinor).toBe(
      (999000n - 3840n - 15000n - 18060n - 17000n).toString(),
    );
    expect(close.checksReceivable).toEqual({ amountMinor: "0", count: 0 });
  });

  it("keeps workspace B apart and refuses a month that has not started", async () => {
    const other = await readMonthEndDashboard(runtime, {
      workspaceId: workspaceB,
      year: 2026,
      month: 11,
      asOf: "2026-12-12",
    });
    expect(other.profitability.netProfitAmountMinor).toBe("0");
    expect(other.availableForWithdrawals.liquidCashAmountMinor).toBe("0");
    expect(other.availableForWithdrawals.partnerDebtAmountMinor).toBe("0");
    expect(other.missingFixedExpenses.count).toBe(0);
    await expect(
      readMonthEndDashboard(runtime, {
        workspaceId: workspaceA,
        year: 2027,
        month: 1,
        asOf: "2026-12-12",
      }),
    ).rejects.toThrow("month has not started yet");
  });
});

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
