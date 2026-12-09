import { readFileSync } from "node:fs";
import type pg from "pg";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  confirmSale,
  listConfirmedSales,
  readConfirmedSale,
  SaleError,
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
const admin = { match: "access.membership" };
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
      invoicingState: "not_invoiced",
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
    invoicing_state: "not_invoiced",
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
  });
});
