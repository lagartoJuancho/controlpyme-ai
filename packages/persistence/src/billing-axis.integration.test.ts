/**
 * Billing axis and recurring expense templates against PostgreSQL.
 * Commands run as controlpyme_runtime inside TenantDbContext, so the RLS policies
 * and the tenant-safe keys are the ones the application uses.
 */
import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { CommandInputError } from "./command-runtime.js";
import { resolveHarnessConnectionString } from "./connection.js";
import {
  changeSaleBillingStatus,
  confirmSale,
  invoiceConfirmedSale,
  listPendingInvoiceSales,
  readConfirmedSale,
  revertSaleInvoice,
  SaleTransitionError,
  type SaleConfirmation,
} from "./confirmed-sale.js";
import { confirmExpense, ExpenseRuleError, type ExpenseConfirmation } from "./expense.js";
import { registerCompany, registerParty } from "./master-data.js";
import {
  createRecurringExpenseTemplate,
  listRecurringExpenseTemplates,
  readMonthlyRecurringExpenses,
  updateRecurringExpenseTemplate,
} from "./recurring-expense.js";

const runIntegration = process.env.PERSISTENCE_INTEGRATION === "1";

const adminUser = randomUUID();
const customerPartyId = randomUUID();
const sellerPartyId = randomUUID();
const supplierPartyId = randomUUID();
const supplierPartyB = randomUUID();

describe.runIf(runIntegration)("billing axis and fixed expenses (PostgreSQL)", () => {
  let pool: pg.Pool;
  let runtime: pg.Pool;
  const workspaceA = randomUUID();
  const workspaceB = randomUUID();
  const expenseTemplateId = randomUUID();

  beforeAll(async () => {
    pool = new pg.Pool({ connectionString: resolveHarnessConnectionString(process.env) });
    runtime = runtimePool(pool);
    await pool.query(
      `INSERT INTO access.workspace (id, name, workos_organization_id) VALUES ($1, 'Taller Facturas', $2), ($3, 'Taller Ajeno', $4)`,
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
    await registerCompany(runtime, {
      workspaceId: workspaceA,
      actorId: adminUser,
      idempotencyKey: "company-a",
      commandId: randomUUID(),
      correlationId: randomUUID(),
      legalName: "Taller Facturas SRL",
    });
    await registerParty(runtime, {
      workspaceId: workspaceA,
      actorId: adminUser,
      idempotencyKey: "customer-a",
      commandId: randomUUID(),
      correlationId: randomUUID(),
      partyId: customerPartyId,
      displayName: "Cliente Facturas",
      customer: true,
      seller: false,
    });
    await registerParty(runtime, {
      workspaceId: workspaceA,
      actorId: adminUser,
      idempotencyKey: "seller-a",
      commandId: randomUUID(),
      correlationId: randomUUID(),
      partyId: sellerPartyId,
      displayName: "Vendedor Facturas",
      customer: false,
      seller: true,
    });
    await registerParty(runtime, {
      workspaceId: workspaceA,
      actorId: adminUser,
      idempotencyKey: "supplier-a",
      commandId: randomUUID(),
      correlationId: randomUUID(),
      partyId: supplierPartyId,
      displayName: "Inmobiliaria Sur",
      customer: false,
      seller: false,
      supplier: true,
    });
    await registerCompany(runtime, {
      workspaceId: workspaceB,
      actorId: adminUser,
      idempotencyKey: "company-b",
      commandId: randomUUID(),
      correlationId: randomUUID(),
      legalName: "Taller Ajeno SRL",
    });
    await registerParty(runtime, {
      workspaceId: workspaceB,
      actorId: adminUser,
      idempotencyKey: "supplier-b",
      commandId: randomUUID(),
      correlationId: randomUUID(),
      partyId: supplierPartyB,
      displayName: "Proveedor Ajeno",
      customer: false,
      seller: false,
      supplier: true,
    });
  });

  afterAll(async () => {
    const ids = [workspaceA, workspaceB];
    for (const table of [
      "commissions.commission_payment",
      "commissions.sale_commission",
      "sales.receivable",
      "sales.sale",
      "expenses.payable",
      "expenses.expense",
      "expenses.recurring_expense_template",
      "parties.customer",
      "parties.seller",
      "parties.supplier",
      "parties.party",
      "organization.company",
      "system.outbox_message",
      "system.idempotency_record",
      "audit.command_audit_event",
    ]) {
      await pool.query(`DELETE FROM ${table} WHERE workspace_id = ANY($1::uuid[])`, [ids]);
    }
    await pool.query(`DELETE FROM access.membership WHERE workspace_id = ANY($1::uuid[])`, [ids]);
    await pool.query(`DELETE FROM access."user" WHERE id = $1`, [adminUser]);
    await pool.query(`DELETE FROM access.workspace WHERE id = ANY($1::uuid[])`, [ids]);
    await pool.end();
  });

  it("invoices a pending sale without changing its collection, and refuses a second invoice", async () => {
    const pendingId = randomUUID();
    const pending = await confirmSale(runtime, saleInput(workspaceA, pendingId, "100000"));
    expect(pending.result).toMatchObject({
      billingStatus: "pending_invoice",
      vatAmountMinor: "21000",
      totalAmountMinor: "121000",
      collectionState: "pending",
    });

    const invoiced = await invoiceConfirmedSale(runtime, {
      workspaceId: workspaceA,
      actorId: adminUser,
      idempotencyKey: "invoice-pending",
      commandId: randomUUID(),
      correlationId: randomUUID(),
      saleId: pendingId,
      invoice: { invoiceType: "A", pointOfSale: 3, invoiceNumber: 1234, cae: "12345678901234" },
    });
    expect(invoiced.result).toMatchObject({
      billingStatus: "invoiced",
      invoiceType: "A",
      invoicePointOfSale: 3,
      invoiceNumber: 1234,
      invoiceCae: "12345678901234",
      collectionState: "pending",
      receivableOpenAmountMinor: "121000",
      totalAmountMinor: "121000",
      cashMoved: false,
    });

    const stored = await readConfirmedSale(runtime, workspaceA, pendingId, adminUser);
    expect(stored).toMatchObject({ billingStatus: "invoiced", invoiceNumber: 1234 });

    await expect(
      invoiceConfirmedSale(runtime, {
        workspaceId: workspaceA,
        actorId: adminUser,
        idempotencyKey: "invoice-again",
        commandId: randomUUID(),
        correlationId: randomUUID(),
        saleId: pendingId,
        invoice: { invoiceType: "A", pointOfSale: 3, invoiceNumber: 1235 },
      }),
    ).rejects.toBeInstanceOf(SaleTransitionError);
  });

  it("stores an informal sale with no VAT, and never invoices it afterwards", async () => {
    const informalId = randomUUID();
    const informal = await confirmSale(
      runtime,
      saleInput(workspaceA, informalId, "50000", "no_invoice"),
    );
    expect(informal.result).toMatchObject({
      billingStatus: "no_invoice",
      vatAmountMinor: "0",
      totalAmountMinor: "50000",
      receivableOpenAmountMinor: "50000",
      cashMoved: false,
    });
    const stored = await readConfirmedSale(runtime, workspaceA, informalId, adminUser);
    expect(stored.vatAmountMinor).toBe("0");

    await expect(
      invoiceConfirmedSale(runtime, {
        workspaceId: workspaceA,
        actorId: adminUser,
        idempotencyKey: "invoice-informal",
        commandId: randomUUID(),
        correlationId: randomUUID(),
        saleId: informalId,
        invoice: { invoiceType: "B", pointOfSale: 1, invoiceNumber: 9 },
      }),
    ).rejects.toThrow("La venta quedó sin factura y no se puede facturar después.");
  });

  it("switches billing, reverts an invoice and lists the sales waiting for their invoice", async () => {
    const saleId = randomUUID();
    await confirmSale(runtime, saleInput(workspaceA, saleId, "200000"));
    const waiting = await listPendingInvoiceSales(runtime, workspaceA, adminUser);
    expect(waiting.map((item) => item.saleId)).toContain(saleId);
    expect(await listPendingInvoiceSales(runtime, workspaceB, adminUser)).toEqual([]);

    const informal = await changeSaleBillingStatus(runtime, {
      workspaceId: workspaceA,
      actorId: adminUser,
      idempotencyKey: `billing-${saleId}-1`,
      commandId: randomUUID(),
      correlationId: randomUUID(),
      saleId,
      billingStatus: "no_invoice",
    });
    expect(informal.result).toMatchObject({
      billingStatus: "no_invoice",
      vatAmountMinor: "0",
      totalAmountMinor: "200000",
      receivableOpenAmountMinor: "200000",
    });
    const formal = await changeSaleBillingStatus(runtime, {
      workspaceId: workspaceA,
      actorId: adminUser,
      idempotencyKey: `billing-${saleId}-2`,
      commandId: randomUUID(),
      correlationId: randomUUID(),
      saleId,
      billingStatus: "pending_invoice",
    });
    expect(formal.result).toMatchObject({
      billingStatus: "pending_invoice",
      vatAmountMinor: "42000",
      totalAmountMinor: "242000",
      receivableOpenAmountMinor: "242000",
    });

    await invoiceConfirmedSale(runtime, {
      workspaceId: workspaceA,
      actorId: adminUser,
      idempotencyKey: `invoice-${saleId}`,
      commandId: randomUUID(),
      correlationId: randomUUID(),
      saleId,
      invoice: { invoiceType: "A", pointOfSale: 4, invoiceNumber: 77 },
    });
    await expect(
      changeSaleBillingStatus(runtime, {
        workspaceId: workspaceA,
        actorId: adminUser,
        idempotencyKey: `billing-${saleId}-3`,
        commandId: randomUUID(),
        correlationId: randomUUID(),
        saleId,
        billingStatus: "no_invoice",
      }),
    ).rejects.toBeInstanceOf(SaleTransitionError);
    const reverted = await revertSaleInvoice(runtime, {
      workspaceId: workspaceA,
      actorId: adminUser,
      idempotencyKey: `revert-${saleId}`,
      commandId: randomUUID(),
      correlationId: randomUUID(),
      saleId,
    });
    expect(reverted.result).toMatchObject({
      billingStatus: "pending_invoice",
      invoiceType: null,
      invoiceNumber: null,
    });
  });

  it("creates a template, loads a fixed expense against it and shows the month", async () => {
    const created = await createRecurringExpenseTemplate(runtime, {
      workspaceId: workspaceA,
      actorId: adminUser,
      idempotencyKey: "template-rent",
      commandId: randomUUID(),
      correlationId: randomUUID(),
      templateId: expenseTemplateId,
      name: "Alquiler oficina",
      category: "Alquiler",
      defaultSupplierPartyId: supplierPartyId,
      expectedAmountMinor: "150000",
    });
    expect(created.result).toMatchObject({
      templateId: expenseTemplateId,
      active: true,
      defaultSupplierName: "Inmobiliaria Sur",
      expectedAmountMinor: "150000",
    });

    const before = await readMonthlyRecurringExpenses(
      runtime,
      workspaceA,
      { year: 2026, month: 12 },
      adminUser,
    );
    expect(before.rows.find((row) => row.templateId === expenseTemplateId)).toMatchObject({
      status: "missing",
      loadedAmountMinor: "0",
    });

    const expense = await confirmExpense(
      runtime,
      fixedExpenseInput({
        workspaceId: workspaceA,
        supplierPartyId,
        recurringTemplateId: expenseTemplateId,
        totalAmountMinor: "150000",
      }),
    );
    expect(expense.result).toMatchObject({
      costType: "fixed",
      recurringTemplateId: expenseTemplateId,
      totalAmountMinor: "150000",
    });

    const after = await readMonthlyRecurringExpenses(
      runtime,
      workspaceA,
      { year: 2026, month: 12 },
      adminUser,
    );
    expect(after.rows.find((row) => row.templateId === expenseTemplateId)).toMatchObject({
      status: "loaded",
      loadedAmountMinor: "150000",
      expenses: [{ expenseId: expense.result.expenseId, totalAmountMinor: "150000" }],
    });

    const otherMonth = await readMonthlyRecurringExpenses(
      runtime,
      workspaceA,
      { year: 2027, month: 1 },
      adminUser,
    );
    expect(otherMonth.rows.find((row) => row.templateId === expenseTemplateId)).toMatchObject({
      status: "missing",
    });
  });

  it("refuses a template link on a variable expense and a template from another workspace", async () => {
    await expect(
      confirmExpense(runtime, {
        ...fixedExpenseInput({
          workspaceId: workspaceA,
          supplierPartyId,
          recurringTemplateId: expenseTemplateId,
          totalAmountMinor: "1000",
        }),
        idempotencyKey: "variable-with-template",
        costType: "variable",
      }),
    ).rejects.toBeInstanceOf(CommandInputError);

    // The template belongs to workspace A. Workspace B cannot see it, so the link fails.
    await expect(
      confirmExpense(
        runtime,
        fixedExpenseInput({
          workspaceId: workspaceB,
          supplierPartyId: supplierPartyB,
          recurringTemplateId: expenseTemplateId,
          totalAmountMinor: "1000",
        }),
      ),
    ).rejects.toBeInstanceOf(ExpenseRuleError);
    expect(await listRecurringExpenseTemplates(runtime, workspaceB, adminUser)).toEqual([]);
  });

  it("deactivates a template, which leaves the monthly checklist but keeps its history", async () => {
    const updated = await updateRecurringExpenseTemplate(runtime, {
      workspaceId: workspaceA,
      actorId: adminUser,
      idempotencyKey: "template-rent-off",
      commandId: randomUUID(),
      correlationId: randomUUID(),
      templateId: expenseTemplateId,
      name: "Alquiler oficina",
      category: "Alquiler",
      defaultSupplierPartyId: supplierPartyId,
      expectedAmountMinor: "150000",
      active: false,
    });
    expect(updated.result.active).toBe(false);
    const month = await readMonthlyRecurringExpenses(
      runtime,
      workspaceA,
      { year: 2026, month: 12 },
      adminUser,
    );
    expect(month.rows.find((row) => row.templateId === expenseTemplateId)).toBeUndefined();
    const listed = await listRecurringExpenseTemplates(runtime, workspaceA, adminUser);
    expect(listed.find((item) => item.templateId === expenseTemplateId)?.active).toBe(false);
  });
});

function saleInput(
  workspaceId: string,
  saleId: string,
  netAmountMinor: string,
  billingStatus?: SaleConfirmation["billingStatus"],
): SaleConfirmation {
  return {
    workspaceId,
    actorId: adminUser,
    idempotencyKey: `sale-${saleId}`,
    commandId: randomUUID(),
    correlationId: randomUUID(),
    saleId,
    customerPartyId: customerPartyId,
    sellerPartyId: sellerPartyId,
    description: "Servicio",
    saleDate: "2026-12-01",
    dueDate: "2026-12-31",
    expectedCashDate: "2026-12-20",
    currency: "ARS",
    netAmountMinor,
    ...(billingStatus === undefined ? {} : { billingStatus }),
  };
}

function fixedExpenseInput(input: {
  workspaceId: string;
  supplierPartyId: string;
  recurringTemplateId: string;
  totalAmountMinor: string;
}): ExpenseConfirmation {
  return {
    workspaceId: input.workspaceId,
    actorId: adminUser,
    idempotencyKey: `fixed-${input.recurringTemplateId}-${input.totalAmountMinor}-${input.workspaceId}`,
    commandId: randomUUID(),
    correlationId: randomUUID(),
    expenseId: randomUUID(),
    supplierPartyId: input.supplierPartyId,
    description: "Alquiler diciembre",
    expenseDate: "2026-12-03",
    dueDate: "2026-12-10",
    expectedPaymentDate: "2026-12-10",
    currency: "ARS",
    invoiceKind: "C",
    totalAmountMinor: input.totalAmountMinor,
    costType: "fixed",
    recurringTemplateId: input.recurringTemplateId,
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
