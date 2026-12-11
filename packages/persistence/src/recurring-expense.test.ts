import { readFileSync } from "node:fs";
import type pg from "pg";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CommandInputError } from "./command-runtime.js";
import { confirmExpense, ExpenseRuleError, type ExpenseConfirmation } from "./expense.js";
import {
  createRecurringExpenseTemplate,
  readMonthlyRecurringExpenses,
  updateRecurringExpenseTemplate,
} from "./recurring-expense.js";

const harness = vi.hoisted(() => ({
  client: null as {
    query: (
      text: string,
      values?: readonly unknown[],
    ) => Promise<{ rowCount: number | null; rows: unknown[] }>;
  } | null,
  calls: [] as { text: string; values: readonly unknown[] | undefined }[],
}));

vi.mock("./tenant-db-context.js", () => ({
  withTenantDbContext: async (
    _pool: unknown,
    _options: unknown,
    fn: (client: NonNullable<(typeof harness)["client"]>) => Promise<unknown>,
  ) => {
    if (harness.client === null) {
      throw new Error("missing scripted client");
    }
    return fn(harness.client);
  },
}));

const migration = readFileSync(
  new URL("../migrations/0026_billing_axis_fixed_expenses.sql", import.meta.url),
  "utf8",
);

const pool = {} as pg.Pool;
const workspaceId = "00000000-0000-4000-8000-000000000001";
const actorId = "00000000-0000-4000-8000-000000000002";
const templateId = "00000000-0000-4000-8000-000000000050";
const supplierPartyId = "00000000-0000-4000-8000-000000000051";
const expenseId = "00000000-0000-4000-8000-000000000052";

type Script = { match: string; rowCount?: number | null; rows?: unknown[] };

function scripted(steps: Script[]) {
  let index = 0;
  harness.calls = [];
  harness.client = {
    query: async (text: string, values?: readonly unknown[]) => {
      harness.calls.push({ text, values });
      const step = steps[index];
      index += 1;
      if (step === undefined || !text.includes(step.match)) {
        throw new Error(`unexpected SQL: ${text}`);
      }
      return { rowCount: step.rowCount === undefined ? 1 : step.rowCount, rows: step.rows ?? [] };
    },
  };
}

const claimed = { match: "INSERT INTO system.idempotency_record" };
const writer = { match: "access.membership" };
const supplier = { match: "parties.supplier" };
const audit = { match: "audit.command_audit_event" };
const outbox = { match: "system.outbox_message" };
const complete = { match: "UPDATE system.idempotency_record" };

function templateRow(overrides: Record<string, unknown> = {}) {
  return {
    template_id: templateId,
    name: "Alquiler oficina",
    category: "Alquiler",
    default_supplier_party_id: supplierPartyId,
    default_supplier_name: "Inmobiliaria Sur",
    expected_amount_minor: "150000",
    active: true,
    ...overrides,
  };
}

function expenseConfirmation(overrides: Partial<ExpenseConfirmation> = {}): ExpenseConfirmation {
  return {
    workspaceId,
    actorId,
    idempotencyKey: "expense-fixed-1",
    commandId: "00000000-0000-4000-8000-000000000010",
    correlationId: "00000000-0000-4000-8000-000000000011",
    expenseId,
    supplierPartyId,
    description: "Alquiler diciembre",
    expenseDate: "2026-12-03",
    dueDate: "2026-12-10",
    expectedPaymentDate: "2026-12-10",
    currency: "ARS",
    invoiceKind: "C",
    totalAmountMinor: "150000",
    ...overrides,
  };
}

describe("recurring expense migration", () => {
  it("creates the template table with RLS forced and a tenant-safe supplier link", () => {
    expect(migration).toContain(`CREATE TABLE "expenses"."recurring_expense_template"`);
    expect(migration).toContain(
      `ALTER TABLE "expenses"."recurring_expense_template" ENABLE ROW LEVEL SECURITY;`,
    );
    expect(migration).toContain(
      `FOREIGN KEY ("workspace_id","default_supplier_id") REFERENCES "parties"."supplier"("workspace_id","party_id")`,
    );
    expect(migration).toContain(`CREATE POLICY "recurring_expense_template_workspace"`);
    expect(migration).toContain(`ADD COLUMN "cost_type" text DEFAULT 'variable' NOT NULL`);
    expect(migration).toContain(`"cost_type" = 'fixed')`);
  });
});

describe("expense cost type and template link", () => {
  beforeEach(() => {
    harness.client = null;
  });

  it("defaults the cost to variable and keeps the template null", async () => {
    scripted([
      claimed,
      writer,
      supplier,
      { match: "INSERT INTO expenses.expense" },
      { match: "INSERT INTO expenses.payable" },
      audit,
      outbox,
      complete,
    ]);
    const created = await confirmExpense(
      pool,
      expenseConfirmation({
        invoiceKind: "A",
        netAmountMinor: "100",
        vatAmountMinor: "21",
        totalAmountMinor: undefined,
      }),
    );
    expect(created.result).toMatchObject({ costType: "variable", recurringTemplateId: null });
  });

  it("stores a fixed expense tied to an active template", async () => {
    scripted([
      claimed,
      writer,
      supplier,
      { match: "FROM expenses.recurring_expense_template" },
      { match: "INSERT INTO expenses.expense" },
      { match: "INSERT INTO expenses.payable" },
      audit,
      outbox,
      complete,
    ]);
    const created = await confirmExpense(
      pool,
      expenseConfirmation({ costType: "fixed", recurringTemplateId: templateId }),
    );
    expect(created.result).toMatchObject({
      costType: "fixed",
      recurringTemplateId: templateId,
      totalAmountMinor: "150000",
    });
  });

  it("refuses a template link on a variable expense before opening a transaction", async () => {
    await expect(
      confirmExpense(
        pool,
        expenseConfirmation({ costType: "variable", recurringTemplateId: templateId }),
      ),
    ).rejects.toBeInstanceOf(CommandInputError);
    expect(harness.client).toBeNull();
  });

  it("refuses a template that does not exist or is inactive", async () => {
    scripted([
      claimed,
      writer,
      supplier,
      { match: "FROM expenses.recurring_expense_template", rowCount: 0 },
    ]);
    await expect(
      confirmExpense(
        pool,
        expenseConfirmation({
          idempotencyKey: "expense-fixed-2",
          costType: "fixed",
          recurringTemplateId: templateId,
        }),
      ),
    ).rejects.toBeInstanceOf(ExpenseRuleError);
  });

  it("rejects an unknown cost type", async () => {
    await expect(
      confirmExpense(pool, expenseConfirmation({ costType: "monthly" as "fixed" })),
    ).rejects.toBeInstanceOf(CommandInputError);
  });
});

describe("recurring expense templates", () => {
  beforeEach(() => {
    harness.client = null;
  });

  it("creates an active template with a supplier and a non-negative amount", async () => {
    scripted([
      claimed,
      writer,
      supplier,
      { match: "INSERT INTO expenses.recurring_expense_template" },
      { match: "FROM expenses.recurring_expense_template AS template", rows: [templateRow()] },
      audit,
      outbox,
      complete,
    ]);
    const created = await createRecurringExpenseTemplate(pool, {
      workspaceId,
      actorId,
      idempotencyKey: "template-1",
      commandId: "00000000-0000-4000-8000-000000000010",
      correlationId: "00000000-0000-4000-8000-000000000011",
      templateId,
      name: "  Alquiler oficina ",
      category: "Alquiler",
      defaultSupplierPartyId: supplierPartyId,
      expectedAmountMinor: "150000",
    });
    expect(created.result).toMatchObject({
      templateId,
      name: "Alquiler oficina",
      active: true,
      expectedAmountMinor: "150000",
      defaultSupplierName: "Inmobiliaria Sur",
    });
    const insert = harness.calls.find((call) =>
      call.text.includes("INSERT INTO expenses.recurring_expense_template"),
    );
    expect(insert?.values).toEqual([
      workspaceId,
      templateId,
      "Alquiler oficina",
      "Alquiler",
      supplierPartyId,
      "150000",
      true,
    ]);
  });

  it("creates a template without a supplier or an amount", async () => {
    scripted([
      claimed,
      writer,
      { match: "INSERT INTO expenses.recurring_expense_template" },
      {
        match: "FROM expenses.recurring_expense_template AS template",
        rows: [
          templateRow({
            default_supplier_party_id: null,
            default_supplier_name: null,
            expected_amount_minor: null,
            category: null,
          }),
        ],
      },
      audit,
      outbox,
      complete,
    ]);
    const created = await createRecurringExpenseTemplate(pool, {
      workspaceId,
      actorId,
      idempotencyKey: "template-2",
      commandId: "00000000-0000-4000-8000-000000000010",
      correlationId: "00000000-0000-4000-8000-000000000011",
      templateId,
      name: "Luz",
    });
    expect(created.result).toMatchObject({
      expectedAmountMinor: null,
      defaultSupplierPartyId: null,
    });
  });

  it("refuses a non-writer role", async () => {
    scripted([claimed, { match: "access.membership", rowCount: 0 }]);
    await expect(
      createRecurringExpenseTemplate(pool, {
        workspaceId,
        actorId,
        idempotencyKey: "template-3",
        commandId: "00000000-0000-4000-8000-000000000010",
        correlationId: "00000000-0000-4000-8000-000000000011",
        templateId,
        name: "Luz",
      }),
    ).rejects.toBeInstanceOf(ExpenseRuleError);
  });

  it("validates the input before opening a transaction", async () => {
    const base = {
      workspaceId,
      actorId,
      idempotencyKey: "template-4",
      commandId: "00000000-0000-4000-8000-000000000010",
      correlationId: "00000000-0000-4000-8000-000000000011",
      templateId,
    };
    await expect(
      createRecurringExpenseTemplate(pool, { ...base, name: "   " }),
    ).rejects.toBeInstanceOf(CommandInputError);
    await expect(
      createRecurringExpenseTemplate(pool, { ...base, name: "Luz", expectedAmountMinor: "-5" }),
    ).rejects.toBeInstanceOf(CommandInputError);
    await expect(
      createRecurringExpenseTemplate(pool, { ...base, name: "Luz", expectedAmountMinor: "01" }),
    ).rejects.toBeInstanceOf(CommandInputError);
    expect(harness.client).toBeNull();
  });

  it("deactivates a template with an update and reports a missing one", async () => {
    scripted([
      claimed,
      writer,
      { match: "UPDATE expenses.recurring_expense_template", rowCount: 1 },
      {
        match: "FROM expenses.recurring_expense_template AS template",
        rows: [templateRow({ active: false })],
      },
      audit,
      outbox,
      complete,
    ]);
    const updated = await updateRecurringExpenseTemplate(pool, {
      workspaceId,
      actorId,
      idempotencyKey: "template-5",
      commandId: "00000000-0000-4000-8000-000000000010",
      correlationId: "00000000-0000-4000-8000-000000000011",
      templateId,
      name: "Alquiler oficina",
      active: false,
    });
    expect(updated.result.active).toBe(false);

    scripted([
      claimed,
      writer,
      { match: "UPDATE expenses.recurring_expense_template", rowCount: 0 },
    ]);
    await expect(
      updateRecurringExpenseTemplate(pool, {
        workspaceId,
        actorId,
        idempotencyKey: "template-6",
        commandId: "00000000-0000-4000-8000-000000000010",
        correlationId: "00000000-0000-4000-8000-000000000011",
        templateId,
        name: "Alquiler oficina",
      }),
    ).rejects.toBeInstanceOf(ExpenseRuleError);
  });
});

describe("monthly recurring expenses", () => {
  beforeEach(() => {
    harness.client = null;
  });

  it("shows loaded templates with their amount and the missing ones", async () => {
    const otherTemplate = "00000000-0000-4000-8000-000000000060";
    scripted([
      {
        match: "WHERE template.workspace_id = $1 AND template.active",
        rows: [
          templateRow(),
          templateRow({
            template_id: otherTemplate,
            name: "Internet",
            default_supplier_party_id: null,
            default_supplier_name: null,
            expected_amount_minor: null,
            category: null,
          }),
        ],
      },
      {
        match: "FROM expenses.expense AS expense",
        rows: [
          {
            expense_id: expenseId,
            template_id: templateId,
            expense_date: "2026-12-03",
            description: "Alquiler diciembre",
            total_amount_minor: "150000",
          },
          {
            expense_id: "00000000-0000-4000-8000-000000000071",
            template_id: templateId,
            expense_date: "2026-12-20",
            description: "Ajuste",
            total_amount_minor: "5000",
          },
        ],
      },
    ]);
    const month = await readMonthlyRecurringExpenses(
      pool,
      workspaceId,
      { year: 2026, month: 12 },
      actorId,
    );
    expect(month).toMatchObject({ year: 2026, month: 12 });
    expect(month.rows).toHaveLength(2);
    expect(month.rows[0]).toMatchObject({
      templateId,
      status: "loaded",
      loadedAmountMinor: "155000",
      expectedAmountMinor: "150000",
    });
    expect(month.rows[0]?.expenses).toHaveLength(2);
    expect(month.rows[1]).toMatchObject({
      templateId: otherTemplate,
      status: "missing",
      loadedAmountMinor: "0",
      expenses: [],
    });
  });

  it("rejects a month outside the calendar before reading", async () => {
    await expect(
      readMonthlyRecurringExpenses(pool, workspaceId, { year: 2026, month: 13 }),
    ).rejects.toBeInstanceOf(CommandInputError);
    expect(harness.client).toBeNull();
  });
});
