import { readFileSync } from "node:fs";
import type pg from "pg";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CommandInputError } from "./command-runtime.js";
import {
  confirmSale,
  invoiceConfirmedSale,
  SaleError,
  SaleTransitionError,
  type SaleConfirmation,
  type SaleInvoicing,
} from "./confirmed-sale.js";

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
const saleId = "00000000-0000-4000-8000-000000000030";
const customerPartyId = "00000000-0000-4000-8000-000000000031";
const sellerPartyId = "00000000-0000-4000-8000-000000000032";
const receivableId = "00000000-0000-4000-8000-000000000040";

type Script = { match: string; rowCount?: number | null; rows?: unknown[] };

/** Scripted client that also records every statement and its parameters. */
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
const admin = { match: "access.membership", rows: [{ role: "ADMIN" }] };
const company = { match: "organization.company", rows: [{ sales_vat_rate: "0.21" }] };
const customer = { match: "parties.customer" };
const seller = { match: "parties.seller", rows: [{ commission_rate: "0" }] };
const insertSale = { match: "INSERT INTO sales.sale" };
const insertReceivable = { match: "INSERT INTO sales.receivable" };
const audit = { match: "audit.command_audit_event" };
const outbox = { match: "system.outbox_message" };
const complete = { match: "UPDATE system.idempotency_record" };

function confirmation(overrides: Partial<SaleConfirmation> = {}): SaleConfirmation {
  return {
    workspaceId,
    actorId,
    idempotencyKey: "sale-billing-1",
    commandId: "00000000-0000-4000-8000-000000000010",
    correlationId: "00000000-0000-4000-8000-000000000011",
    saleId,
    customerPartyId,
    sellerPartyId,
    description: "Servicio mensual",
    saleDate: "2026-12-01",
    dueDate: "2026-12-31",
    expectedCashDate: "2026-12-20",
    currency: "ARS",
    netAmountMinor: "100000",
    ...overrides,
  };
}

function saleRow(overrides: Record<string, unknown> = {}) {
  return {
    sale_id: saleId,
    customer_party_id: customerPartyId,
    seller_party_id: sellerPartyId,
    description: "Servicio mensual",
    sale_date: "2026-12-01",
    due_date: "2026-12-31",
    expected_cash_date: "2026-12-20",
    currency: "ARS",
    net_amount_minor: "100000",
    vat_amount_minor: "21000",
    total_amount_minor: "121000",
    sales_vat_rate: "0.21",
    commission_rate_snapshot: null,
    commission_generated: false,
    commission_amount_minor: "0",
    billing_status: "pending_invoice",
    invoice_type: null,
    invoice_point_of_sale: null,
    invoice_number: null,
    invoice_cae: null,
    collection_state: "pending",
    status: "confirmed",
    receivable_id: receivableId,
    open_amount_minor: "121000",
    allocated_amount_minor: "0",
    ...overrides,
  };
}

function invoicing(overrides: Partial<SaleInvoicing> = {}): SaleInvoicing {
  return {
    workspaceId,
    actorId,
    idempotencyKey: "invoice-1",
    commandId: "00000000-0000-4000-8000-000000000012",
    correlationId: "00000000-0000-4000-8000-000000000013",
    saleId,
    invoice: { invoiceType: "A", pointOfSale: 3, invoiceNumber: 1234, cae: "12345678901234" },
    ...overrides,
  };
}

describe("billing axis migration", () => {
  it("adds billing_status with the historical default and drops the old axis", () => {
    expect(migration).toContain(`ADD COLUMN "billing_status" text DEFAULT 'invoiced' NOT NULL`);
    expect(migration).toContain(`SET DEFAULT 'pending_invoice'`);
    expect(migration).toContain(`DROP COLUMN "invoicing_state"`);
    expect(migration).toContain(
      `"billing_status" IN ('pending_invoice', 'invoiced', 'no_invoice')`,
    );
    expect(migration).toContain(
      `"billing_status" <> 'no_invoice' OR "sales"."sale"."vat_amount_minor" = 0`,
    );
    expect(migration).toContain(`"invoice_cae" ~ '^[0-9]{14}$'`);
    expect(migration).not.toMatch(/^UPDATE /m);
  });

  it("forces RLS on the recurring template and keeps the link tenant-safe", () => {
    expect(migration).toContain(
      `ALTER TABLE "expenses"."recurring_expense_template" FORCE ROW LEVEL SECURITY;`,
    );
    expect(migration).toContain(
      `FOREIGN KEY ("workspace_id","recurring_template_id") REFERENCES "expenses"."recurring_expense_template"("workspace_id","id")`,
    );
    expect(migration).not.toContain("USING (true)");
  });
});

describe("sale billing status on confirm", () => {
  beforeEach(() => {
    harness.client = null;
  });

  it("stores a no_invoice sale with VAT zero, so the total is the net", async () => {
    scripted([
      claimed,
      admin,
      company,
      customer,
      seller,
      insertSale,
      insertReceivable,
      audit,
      outbox,
      complete,
    ]);
    const created = await confirmSale(pool, confirmation({ billingStatus: "no_invoice" }));
    expect(created.result).toMatchObject({
      billingStatus: "no_invoice",
      netAmountMinor: "100000",
      vatAmountMinor: "0",
      totalAmountMinor: "100000",
      receivableOpenAmountMinor: "100000",
      invoiceType: null,
      cashMoved: false,
    });
    const insert = harness.calls.find((call) => call.text.includes("INSERT INTO sales.sale"));
    expect(insert?.values).toContain("no_invoice");
  });

  it("lets a seller create a sale only for their own seller party", async () => {
    scripted([
      claimed,
      { match: "access.membership", rows: [{ role: "SELLER" }] },
      { match: "parties.seller", rowCount: 0 },
    ]);
    await expect(
      confirmSale(pool, { ...confirmation(), actorRoles: ["ADMIN", "OPERATOR", "SELLER"] }),
    ).rejects.toThrow("a seller can only change that seller's own sale");
  });

  it("refuses a role the caller did not list for the sale", async () => {
    scripted([claimed, { match: "access.membership", rowCount: 0 }]);
    await expect(
      confirmSale(pool, { ...confirmation(), actorRoles: ["ADMIN"] }),
    ).rejects.toBeInstanceOf(SaleError);
  });

  it("defaults a sale without billing status to pending_invoice and keeps 21 % VAT", async () => {
    scripted([
      claimed,
      admin,
      company,
      customer,
      seller,
      insertSale,
      insertReceivable,
      audit,
      outbox,
      complete,
    ]);
    const created = await confirmSale(pool, confirmation());
    expect(created.result).toMatchObject({
      billingStatus: "pending_invoice",
      vatAmountMinor: "21000",
      totalAmountMinor: "121000",
    });
  });

  it("stores the invoice reference when the sale is created already invoiced", async () => {
    scripted([
      claimed,
      admin,
      company,
      customer,
      seller,
      insertSale,
      insertReceivable,
      audit,
      outbox,
      complete,
    ]);
    const created = await confirmSale(
      pool,
      confirmation({
        billingStatus: "invoiced",
        invoice: { invoiceType: "B", pointOfSale: 2, invoiceNumber: 77 },
      }),
    );
    expect(created.result).toMatchObject({
      billingStatus: "invoiced",
      invoiceType: "B",
      invoicePointOfSale: 2,
      invoiceNumber: 77,
      invoiceCae: null,
    });
  });

  it("rejects invoice data on a sale that is not invoiced, before opening a transaction", async () => {
    await expect(
      confirmSale(
        pool,
        confirmation({
          billingStatus: "pending_invoice",
          invoice: { invoiceType: "A", pointOfSale: 1, invoiceNumber: 1 },
        }),
      ),
    ).rejects.toBeInstanceOf(CommandInputError);
    expect(harness.client).toBeNull();
  });

  it("requires invoice data for an invoiced sale", async () => {
    await expect(
      confirmSale(pool, confirmation({ billingStatus: "invoiced" })),
    ).rejects.toBeInstanceOf(CommandInputError);
    expect(harness.client).toBeNull();
  });

  it("rejects an unknown billing status", async () => {
    await expect(
      confirmSale(pool, confirmation({ billingStatus: "paid" as "invoiced" })),
    ).rejects.toBeInstanceOf(CommandInputError);
  });
});

describe("invoicing a pending sale", () => {
  beforeEach(() => {
    harness.client = null;
  });

  it("attaches the invoice and keeps the receivable untouched", async () => {
    scripted([
      claimed,
      admin,
      {
        match: "SELECT billing_status, status FROM sales.sale",
        rows: [{ billing_status: "pending_invoice", status: "confirmed" }],
      },
      { match: "UPDATE sales.sale" },
      {
        match: "FROM sales.sale AS sale",
        rows: [
          saleRow({
            billing_status: "invoiced",
            invoice_type: "A",
            invoice_point_of_sale: 3,
            invoice_number: 1234,
            invoice_cae: "12345678901234",
          }),
        ],
      },
      audit,
      outbox,
      complete,
    ]);
    const saved = await invoiceConfirmedSale(pool, invoicing());
    expect(saved.result).toMatchObject({
      billingStatus: "invoiced",
      invoiceType: "A",
      invoicePointOfSale: 3,
      invoiceNumber: 1234,
      invoiceCae: "12345678901234",
      collectionState: "pending",
      receivableOpenAmountMinor: "121000",
      cashMoved: false,
    });
    const update = harness.calls.find((call) => call.text.startsWith("UPDATE sales.sale"));
    expect(update?.text).not.toContain("receivable");
    expect(update?.values).toEqual([workspaceId, saleId, "A", 3, 1234, "12345678901234"]);
  });

  it("accepts an invoice without CAE and stores it as null", async () => {
    scripted([
      claimed,
      admin,
      {
        match: "SELECT billing_status, status FROM sales.sale",
        rows: [{ billing_status: "pending_invoice", status: "confirmed" }],
      },
      { match: "UPDATE sales.sale" },
      {
        match: "FROM sales.sale AS sale",
        rows: [
          saleRow({
            billing_status: "invoiced",
            invoice_type: "C",
            invoice_point_of_sale: 1,
            invoice_number: 5,
          }),
        ],
      },
      audit,
      outbox,
      complete,
    ]);
    const saved = await invoiceConfirmedSale(
      pool,
      invoicing({ invoice: { invoiceType: "C", pointOfSale: 1, invoiceNumber: 5 } }),
    );
    expect(saved.result.invoiceCae).toBeNull();
    const update = harness.calls.find((call) => call.text.startsWith("UPDATE sales.sale"));
    expect(update?.values).toEqual([workspaceId, saleId, "C", 1, 5, null]);
  });

  it("refuses a sale that is already invoiced", async () => {
    scripted([
      claimed,
      admin,
      {
        match: "SELECT billing_status, status FROM sales.sale",
        rows: [{ billing_status: "invoiced", status: "confirmed" }],
      },
    ]);
    await expect(
      invoiceConfirmedSale(pool, invoicing({ idempotencyKey: "invoice-2" })),
    ).rejects.toThrow(new SaleTransitionError("La venta ya está facturada.").message);
  });

  it("refuses a no_invoice sale with a clear domain message", async () => {
    scripted([
      claimed,
      admin,
      {
        match: "SELECT billing_status, status FROM sales.sale",
        rows: [{ billing_status: "no_invoice", status: "confirmed" }],
      },
    ]);
    const attempt = invoiceConfirmedSale(pool, invoicing({ idempotencyKey: "invoice-3" }));
    await expect(attempt).rejects.toBeInstanceOf(SaleTransitionError);
    await expect(attempt).rejects.toBeInstanceOf(SaleError);
  });

  it("refuses a voided sale", async () => {
    scripted([
      claimed,
      admin,
      {
        match: "SELECT billing_status, status FROM sales.sale",
        rows: [{ billing_status: "pending_invoice", status: "voided" }],
      },
    ]);
    await expect(
      invoiceConfirmedSale(pool, invoicing({ idempotencyKey: "invoice-4" })),
    ).rejects.toBeInstanceOf(SaleTransitionError);
  });

  it("refuses a caller that is not an active admin or operator", async () => {
    scripted([claimed, { match: "access.membership", rowCount: 0 }]);
    await expect(
      invoiceConfirmedSale(pool, invoicing({ idempotencyKey: "invoice-5" })),
    ).rejects.toBeInstanceOf(SaleError);
  });

  it("validates the fiscal reference before opening a transaction", async () => {
    const bad: SaleInvoicing["invoice"][] = [
      { invoiceType: "D" as "A", pointOfSale: 1, invoiceNumber: 1 },
      { invoiceType: "A", pointOfSale: 0, invoiceNumber: 1 },
      { invoiceType: "A", pointOfSale: 100000, invoiceNumber: 1 },
      { invoiceType: "A", pointOfSale: 1, invoiceNumber: 0 },
      { invoiceType: "A", pointOfSale: 1, invoiceNumber: 1.5 },
      { invoiceType: "A", pointOfSale: 1, invoiceNumber: 1, cae: "123" },
    ];
    for (const invoice of bad) {
      await expect(invoiceConfirmedSale(pool, invoicing({ invoice }))).rejects.toBeInstanceOf(
        CommandInputError,
      );
    }
    expect(harness.client).toBeNull();
  });
});
