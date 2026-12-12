import { readFileSync } from "node:fs";
import type pg from "pg";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  confirmSale,
  correctConfirmedSale,
  listConfirmedSales,
  readConfirmedSale,
  SaleError,
  SaleLockedError,
  voidConfirmedSale,
  type SaleConfirmation,
} from "./confirmed-sale.js";
import { CommandInputError } from "./command-runtime.js";

const harness = vi.hoisted(() => ({
  client: null as {
    query: (
      text: string,
      values?: readonly unknown[],
    ) => Promise<{ rowCount: number | null; rows: unknown[] }>;
  } | null,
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
  new URL("../migrations/0009_confirmed_sale.sql", import.meta.url),
  "utf8",
);

const pool = {} as pg.Pool;

const saleId = "00000000-0000-4000-8000-000000000030";
const customerPartyId = "00000000-0000-4000-8000-000000000031";
const sellerPartyId = "00000000-0000-4000-8000-000000000032";

function confirmation(overrides: Partial<SaleConfirmation> = {}): SaleConfirmation {
  return {
    workspaceId: "00000000-0000-4000-8000-000000000001",
    actorId: "00000000-0000-4000-8000-000000000002",
    idempotencyKey: "sale-1",
    commandId: "00000000-0000-4000-8000-000000000010",
    correlationId: "00000000-0000-4000-8000-000000000011",
    saleId,
    customerPartyId,
    sellerPartyId,
    description: "Repuesto",
    saleDate: "2026-12-01",
    dueDate: "2026-12-31",
    expectedCashDate: "2026-12-20",
    currency: "ARS",
    netAmountMinor: "330000",
    ...overrides,
  };
}

type Script = { match: string; rowCount?: number | null; rows?: unknown[] };

function scripted(steps: Script[]) {
  let index = 0;
  harness.client = {
    query: async (text: string) => {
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

function ready(rate = "0.21", commissionPercent = "0"): Script[] {
  return [
    claimed,
    admin,
    { ...company, rows: [{ sales_vat_rate: rate }] },
    customer,
    { ...seller, rows: [{ commission_rate: commissionPercent }] },
  ];
}

describe("confirmed sale migration", () => {
  it("forces workspace RLS and keeps the sale out of cash", () => {
    for (const table of ['"sales"."sale"', '"sales"."receivable"']) {
      expect(migration).toContain(`ALTER TABLE ${table} FORCE ROW LEVEL SECURITY;`);
      expect(migration).toContain(`ENABLE ROW LEVEL SECURITY`);
    }
    expect(migration).toContain("= 0.21");
    expect(migration).toContain("'not_invoiced'");
    expect(migration).toContain("'pending'");
    expect(migration).toContain('"collected_amount_minor" = 0');
    expect(migration).toContain('"commission_rate_snapshot" numeric,');
    expect(migration).not.toContain("USING (true)");
    expect(migration).not.toContain("cash_movement");
    expect(migration).not.toContain("DROP TABLE");
  });
});

describe("confirmed sale input", () => {
  beforeEach(() => {
    harness.client = null;
  });

  it("rejects a sale that is not an explicit admin confirmation before opening a transaction", async () => {
    const { actorId: _actor, ...withoutActor } = confirmation();
    await expect(confirmSale(pool, withoutActor)).rejects.toBeInstanceOf(CommandInputError);
    await expect(confirmSale(pool, confirmation({ description: "  " }))).rejects.toBeInstanceOf(
      CommandInputError,
    );
    await expect(
      confirmSale(pool, confirmation({ description: "a".repeat(501) })),
    ).rejects.toBeInstanceOf(CommandInputError);
    await expect(
      confirmSale(pool, confirmation({ saleDate: "2026-02-31" })),
    ).rejects.toBeInstanceOf(CommandInputError);
    await expect(confirmSale(pool, confirmation({ dueDate: "31-12-2026" }))).rejects.toBeInstanceOf(
      CommandInputError,
    );
    await expect(confirmSale(pool, confirmation({ currency: "ars" }))).rejects.toBeInstanceOf(
      CommandInputError,
    );
    await expect(confirmSale(pool, confirmation({ netAmountMinor: "0" }))).rejects.toBeInstanceOf(
      CommandInputError,
    );
    await expect(
      confirmSale(pool, confirmation({ netAmountMinor: "9223372036854775808" })),
    ).rejects.toBeInstanceOf(CommandInputError);
    await expect(listConfirmedSales(pool, "  ")).rejects.toBeInstanceOf(CommandInputError);
    expect(harness.client).toBeNull();
  });
});

describe("confirmed sale command", () => {
  beforeEach(() => {
    harness.client = null;
  });

  it("stores net, half-up VAT and a receivable, and accrues commission only above zero", async () => {
    scripted([...ready(), insertSale, insertReceivable, audit, outbox, complete]);
    const created = await confirmSale(pool, confirmation());
    expect(created.replayed).toBe(false);
    expect(created.result).toMatchObject({
      saleId,
      netAmountMinor: "330000",
      vatAmountMinor: "69300",
      totalAmountMinor: "399300",
      salesVatRate: "0.21",
      commissionRateSnapshot: "0",
      billingStatus: "pending_invoice",
      invoiceType: null,
      invoicePointOfSale: null,
      invoiceNumber: null,
      invoiceCae: null,
      collectionState: "pending",
      receivableOpenAmountMinor: "399300",
      cashMoved: false,
      commissionGenerated: false,
      commissionAmountMinor: "0",
    });

    scripted([
      ...ready("0.21", "10"),
      insertSale,
      insertReceivable,
      { match: "INSERT INTO commissions.sale_commission" },
      audit,
      outbox,
      complete,
    ]);
    const accrued = await confirmSale(pool, confirmation({ netAmountMinor: "100000" }));
    expect(accrued.result).toMatchObject({
      netAmountMinor: "100000",
      commissionRateSnapshot: "10",
      commissionGenerated: true,
      commissionAmountMinor: "10000",
      cashMoved: false,
    });

    scripted([...ready("0.2100"), insertSale, insertReceivable, audit, outbox, complete]);
    const rounded = await confirmSale(pool, confirmation({ netAmountMinor: "5" }));
    expect(rounded.result.vatAmountMinor).toBe("1");
    expect(rounded.result.totalAmountMinor).toBe("6");

    scripted([...ready(), insertSale, insertReceivable, audit, outbox, complete]);
    const tiny = await confirmSale(pool, confirmation({ netAmountMinor: "1" }));
    expect(tiny.result.vatAmountMinor).toBe("0");
    expect(tiny.result.totalAmountMinor).toBe("1");
  });

  it("fails closed when the actor, company, customer or seller cannot confirm", async () => {
    scripted([claimed, { ...admin, rowCount: 0 }]);
    await expect(confirmSale(pool, confirmation())).rejects.toBeInstanceOf(SaleError);

    scripted([claimed, admin, { ...company, rowCount: 0, rows: [] }]);
    await expect(confirmSale(pool, confirmation())).rejects.toBeInstanceOf(SaleError);

    scripted([claimed, admin, { ...company, rows: [{ sales_vat_rate: "0.10" }] }]);
    await expect(confirmSale(pool, confirmation())).rejects.toBeInstanceOf(SaleError);

    scripted([claimed, admin, company, { ...customer, rowCount: null }]);
    await expect(confirmSale(pool, confirmation())).rejects.toBeInstanceOf(SaleError);

    scripted([claimed, admin, company, customer, { ...seller, rowCount: 0 }]);
    await expect(confirmSale(pool, confirmation())).rejects.toBeInstanceOf(SaleError);

    scripted([...ready(), insertSale, insertReceivable, audit, outbox, complete]);
    await expect(
      confirmSale(pool, confirmation({ netAmountMinor: "8000000000000000000" })),
    ).rejects.toBeInstanceOf(SaleError);
  });
});

describe("confirmed sale reads", () => {
  const row = {
    sale_id: saleId,
    customer_party_id: customerPartyId,
    seller_party_id: sellerPartyId,
    description: "Repuesto",
    sale_date: "2026-12-01",
    due_date: "2026-12-31",
    expected_cash_date: "2026-12-20",
    currency: "ARS ",
    net_amount_minor: "330000",
    vat_amount_minor: "69300",
    total_amount_minor: "399300",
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
    receivable_id: "00000000-0000-4000-8000-000000000040",
    open_amount_minor: "399300",
    allocated_amount_minor: "0",
  };

  beforeEach(() => {
    harness.client = null;
  });

  it("lists and reads the stored sale", async () => {
    scripted([{ match: "FROM sales.sale", rows: [row] }]);
    const listed = await listConfirmedSales(
      pool,
      confirmation().workspaceId,
      confirmation().actorId,
    );
    expect(listed).toEqual([
      expect.objectContaining({
        currency: "ARS",
        cashMoved: false,
        commissionGenerated: false,
        commissionAmountMinor: "0",
        commissionRateSnapshot: null,
        receivableOpenAmountMinor: "399300",
      }),
    ]);

    scripted([{ match: "sale.id = $2", rows: [row] }]);
    const read = await readConfirmedSale(pool, confirmation().workspaceId, saleId);
    expect(read.saleId).toBe(saleId);
    expect(read.collectionState).toBe("pending");

    scripted([{ match: "sale.id = $2", rows: [{ ...row, allocated_amount_minor: "100000" }] }]);
    const partial = await readConfirmedSale(pool, confirmation().workspaceId, saleId);
    expect(partial.receivableOpenAmountMinor).toBe("299300");
    expect(partial.collectionState).toBe("partial");

    scripted([{ match: "sale.id = $2", rows: [] }]);
    await expect(
      readConfirmedSale(pool, confirmation().workspaceId, saleId),
    ).rejects.toBeInstanceOf(SaleError);

    scripted([
      {
        match: "FROM sales.sale",
        rows: [{ ...row, commission_rate_snapshot: "100.01" }],
      },
    ]);
    await expect(listConfirmedSales(pool, confirmation().workspaceId)).rejects.toBeInstanceOf(
      SaleError,
    );

    scripted([
      { match: "FROM sales.sale", rows: [{ ...row, status: "voided", open_amount_minor: "0" }] },
    ]);
    const voided = await listConfirmedSales(pool, confirmation().workspaceId);
    expect(voided[0]?.collectionState).toBe("voided");
    expect(voided[0]?.receivableOpenAmountMinor).toBe("0");
  });
});

describe("confirmed sale correction and void", () => {
  const locked = {
    customer_party_id: customerPartyId,
    seller_party_id: sellerPartyId,
    description: "Repuesto",
    sale_date: "2026-12-01",
    due_date: "2026-12-31",
    expected_cash_date: "2026-12-20",
    currency: "ARS",
    net_amount_minor: "330000",
    vat_amount_minor: "69300",
    total_amount_minor: "399300",
    open_amount_minor: "399300",
    commission_rate_snapshot: "10",
    commission_amount_minor: "33000",
    commission_id: "00000000-0000-4000-8000-000000000041",
    status: "confirmed" as const,
  };
  const stored = {
    sale_id: saleId,
    customer_party_id: customerPartyId,
    seller_party_id: sellerPartyId,
    description: "Repuesto",
    sale_date: "2026-12-01",
    due_date: "2026-12-31",
    expected_cash_date: "2026-12-20",
    currency: "ARS",
    net_amount_minor: "100000",
    vat_amount_minor: "21000",
    total_amount_minor: "121000",
    sales_vat_rate: "0.21",
    commission_rate_snapshot: "10",
    commission_generated: true,
    commission_amount_minor: "10000",
    billing_status: "pending_invoice",
    invoice_type: null,
    invoice_point_of_sale: null,
    invoice_number: null,
    invoice_cae: null,
    collection_state: "pending",
    status: "confirmed",
    receivable_id: "00000000-0000-4000-8000-000000000040",
    open_amount_minor: "121000",
    allocated_amount_minor: "0",
  };

  beforeEach(() => {
    harness.client = null;
  });

  it("recalculates VAT, the receivable and the commission, and keeps before and after", async () => {
    const sql: string[] = [];
    const values: unknown[] = [];
    harness.client = {
      query: async (text: string, params?: readonly unknown[]) => {
        sql.push(text);
        values.push(...(params ?? []));
        if (text.includes("idempotency_record") && text.includes("INSERT")) {
          return { rowCount: 1, rows: [] };
        }
        if (text.includes("access.membership")) return { rowCount: 1, rows: [{ role: "ADMIN" }] };
        if (text.includes("FOR UPDATE")) return { rowCount: 1, rows: [locked] };
        if (text.includes("allocated_amount_minor")) return { rowCount: 1, rows: [stored] };
        if (text.includes("collection_sale_allocation")) return { rowCount: 0, rows: [] };
        if (text.includes("organization.company")) {
          return { rowCount: 1, rows: [{ sales_vat_rate: "0.21" }] };
        }
        if (text.includes("parties.customer")) return { rowCount: 1, rows: [{}] };
        if (text.includes("parties.seller"))
          return { rowCount: 1, rows: [{ commission_rate: "10" }] };
        if (text.includes("UPDATE sales.sale")) return { rowCount: 1, rows: [] };
        if (text.includes("UPDATE sales.receivable")) return { rowCount: 1, rows: [] };
        if (text.includes("UPDATE commissions.sale_commission")) return { rowCount: 1, rows: [] };
        if (text.includes("audit.command_audit_event")) return { rowCount: 1, rows: [] };
        if (text.includes("outbox_message")) return { rowCount: 1, rows: [] };
        if (text.includes("UPDATE system.idempotency_record")) return { rowCount: 1, rows: [] };
        throw new Error(text);
      },
    };
    const saved = await correctConfirmedSale(pool, confirmation({ netAmountMinor: "100000" }));
    expect(saved.result.before).toMatchObject({
      netAmountMinor: "330000",
      vatAmountMinor: "69300",
      receivableOpenAmountMinor: "399300",
      commissionAmountMinor: "33000",
      status: "confirmed",
    });
    expect(saved.result.after).toMatchObject({
      netAmountMinor: "100000",
      vatAmountMinor: "21000",
      totalAmountMinor: "121000",
      receivableOpenAmountMinor: "121000",
      commissionAmountMinor: "10000",
    });
    expect(saved.result.sale.collectionState).toBe("pending");
    expect(sql.some((text) => text.includes("UPDATE sales.receivable"))).toBe(true);
    expect(sql.some((text) => text.includes("audit.command_audit_event"))).toBe(true);
    expect(values).toContain("sales.sale.correct");
  });

  it("rejects a correction when the sale already has a collection or a check", async () => {
    harness.client = {
      query: async (text: string) => {
        if (text.includes("INSERT INTO system.idempotency_record"))
          return { rowCount: 1, rows: [] };
        if (text.includes("access.membership")) return { rowCount: 1, rows: [{ role: "ADMIN" }] };
        if (text.includes("FOR UPDATE")) return { rowCount: 1, rows: [locked] };
        if (text.includes("collection_sale_allocation")) return { rowCount: 1, rows: [{}] };
        throw new Error(text);
      },
    };
    await expect(correctConfirmedSale(pool, confirmation())).rejects.toBeInstanceOf(
      SaleLockedError,
    );
    await expect(voidConfirmedSale(pool, confirmation())).rejects.toBeInstanceOf(SaleLockedError);
  });

  it("voids a clean sale, closes the receivable and drops the pending commission", async () => {
    const sql: string[] = [];
    const values: unknown[] = [];
    harness.client = {
      query: async (text: string, params?: readonly unknown[]) => {
        sql.push(text);
        values.push(...(params ?? []));
        if (text.includes("INSERT INTO system.idempotency_record"))
          return { rowCount: 1, rows: [] };
        if (text.includes("access.membership")) return { rowCount: 1, rows: [{ role: "ADMIN" }] };
        if (text.includes("FOR UPDATE")) return { rowCount: 1, rows: [locked] };
        if (
          text.includes("collection_sale_allocation") &&
          !text.includes("allocated_amount_minor")
        ) {
          return { rowCount: 0, rows: [] };
        }
        if (text.includes("UPDATE sales.sale")) return { rowCount: 1, rows: [] };
        if (text.includes("UPDATE sales.receivable")) return { rowCount: 1, rows: [] };
        if (text.includes("DELETE FROM commissions.sale_commission"))
          return { rowCount: 1, rows: [] };
        if (text.includes("allocated_amount_minor")) {
          return {
            rowCount: 1,
            rows: [
              {
                ...stored,
                net_amount_minor: "330000",
                vat_amount_minor: "69300",
                total_amount_minor: "399300",
                status: "voided",
                open_amount_minor: "0",
                commission_generated: false,
                commission_amount_minor: "0",
                commission_rate_snapshot: "10",
              },
            ],
          };
        }
        if (text.includes("audit.command_audit_event")) return { rowCount: 1, rows: [] };
        if (text.includes("outbox_message")) return { rowCount: 1, rows: [] };
        if (text.includes("UPDATE system.idempotency_record")) return { rowCount: 1, rows: [] };
        throw new Error(text);
      },
    };
    const saved = await voidConfirmedSale(pool, {
      ...confirmation(),
      reason: "Cargada dos veces",
    });
    expect(saved.result.sale.collectionState).toBe("voided");
    expect(saved.result.sale.receivableOpenAmountMinor).toBe("0");
    expect(saved.result.after).toMatchObject({
      status: "voided",
      receivableOpenAmountMinor: "0",
      commissionAmountMinor: "0",
    });
    expect(sql.some((text) => text.includes("open_amount_minor = 0"))).toBe(true);
    expect(sql.some((text) => text.includes("DELETE FROM commissions.sale_commission"))).toBe(true);
    expect(values).toContain("sales.sale.void");
  });
});

describe("voided sales stay out of the operating totals", () => {
  it("filters dashboard and commission lists to confirmed sales", () => {
    const dashboard = readFileSync(new URL("./dashboard.ts", import.meta.url), "utf8");
    const commissions = readFileSync(new URL("./commission.ts", import.meta.url), "utf8");
    expect(dashboard).toContain("AND status = 'confirmed'");
    expect(dashboard).toContain("AND sale.status = 'confirmed'");
    expect(commissions).toContain("AND sale.status = 'confirmed'");
  });
});
