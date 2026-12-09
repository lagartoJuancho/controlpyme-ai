import { readFileSync } from "node:fs";
import type pg from "pg";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  CollectionError,
  readAccountBalance,
  readConsolidatedCash,
  recordCollection,
  type CollectionRecording,
} from "./collection.js";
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
  new URL("../migrations/0010_collection_cash.sql", import.meta.url),
  "utf8",
);
const pool = {} as pg.Pool;
const workspaceId = "00000000-0000-4000-8000-000000000001";
const actorId = "00000000-0000-4000-8000-000000000002";
const collectionId = "00000000-0000-4000-8000-000000000050";
const customerPartyId = "00000000-0000-4000-8000-000000000031";
const accountId = "00000000-0000-4000-8000-000000000060";
const saleId = "00000000-0000-4000-8000-000000000030";
const sellerPartyId = "00000000-0000-4000-8000-000000000032";

function recording(overrides: Partial<CollectionRecording> = {}): CollectionRecording {
  return {
    workspaceId,
    actorId,
    idempotencyKey: "collection-1",
    commandId: "00000000-0000-4000-8000-000000000010",
    correlationId: "00000000-0000-4000-8000-000000000011",
    collectionId,
    customerPartyId,
    financialAccountId: accountId,
    amountMinor: "100000",
    collectionDate: "2026-12-09",
    currency: "ARS",
    allocations: [{ saleId, amountMinor: "40000" }],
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
const membership = { match: "access.membership", rows: [{ role: "ADMIN" }] };
const customer = { match: "parties.customer" };
const account = {
  match: "treasury.financial_account",
  rows: [{ kind: "cash", currency: "ARS", moves_cash: true, status: "active" }],
};
const sale = {
  match: "sales.receivable",
  rows: [
    {
      customer_party_id: customerPartyId,
      seller_party_id: sellerPartyId,
      currency: "ARS",
      original_amount_minor: "399300",
      collected_amount_minor: "0",
    },
  ],
};
const insertCollection = { match: "INSERT INTO treasury.collection" };
const insertMovement = { match: "INSERT INTO treasury.cash_movement" };
const insertAllocation = { match: "INSERT INTO reconciliation.collection_sale_allocation" };
const audit = { match: "audit.command_audit_event" };
const outbox = { match: "system.outbox_message" };
const complete = { match: "UPDATE system.idempotency_record" };

describe("collection migration", () => {
  it("forces workspace RLS and separates cash from canje", () => {
    for (const table of [
      '"treasury"."collection"',
      '"treasury"."cash_movement"',
      '"reconciliation"."collection_sale_allocation"',
    ]) {
      expect(migration).toContain(`ALTER TABLE ${table} FORCE ROW LEVEL SECURITY;`);
    }
    expect(migration).toContain(`IN ('in', 'out')`);
    expect(migration).not.toContain("USING (true)");
    expect(migration).not.toContain("commission");
    expect(migration).not.toContain("DROP TABLE");
  });
});

describe("collection input", () => {
  beforeEach(() => {
    harness.client = null;
  });

  it("rejects a collection that is not explicit before opening a transaction", async () => {
    const { actorId: _actor, ...withoutActor } = recording();
    await expect(recordCollection(pool, withoutActor)).rejects.toBeInstanceOf(CommandInputError);
    await expect(recordCollection(pool, recording({ amountMinor: "0" }))).rejects.toBeInstanceOf(
      CommandInputError,
    );
    await expect(recordCollection(pool, recording({ currency: "ars" }))).rejects.toBeInstanceOf(
      CommandInputError,
    );
    await expect(
      recordCollection(pool, recording({ collectionDate: "2026-02-31" })),
    ).rejects.toBeInstanceOf(CommandInputError);
    await expect(
      recordCollection(pool, recording({ note: "a".repeat(201) })),
    ).rejects.toBeInstanceOf(CommandInputError);
    await expect(
      recordCollection(pool, recording({ allocations: [{ saleId, amountMinor: "100001" }] })),
    ).rejects.toBeInstanceOf(CommandInputError);
    await expect(
      recordCollection(
        pool,
        recording({
          allocations: [
            { saleId, amountMinor: "1" },
            { saleId, amountMinor: "1" },
          ],
        }),
      ),
    ).rejects.toBeInstanceOf(CommandInputError);
    await expect(readConsolidatedCash(pool, " ")).rejects.toBeInstanceOf(CommandInputError);
    expect(harness.client).toBeNull();
  });
});

describe("collection command", () => {
  beforeEach(() => {
    harness.client = null;
  });

  it("moves the full cash amount and reduces only the allocation", async () => {
    scripted([
      claimed,
      membership,
      customer,
      account,
      sale,
      insertCollection,
      insertMovement,
      insertAllocation,
      audit,
      outbox,
      complete,
    ]);
    const created = await recordCollection(pool, recording());
    expect(created.result).toMatchObject({
      amountMinor: "100000",
      allocatedAmountMinor: "40000",
      unallocatedAmountMinor: "60000",
      cashMoved: true,
      commissionGenerated: false,
      accountKind: "cash",
      allocations: [
        {
          saleId,
          amountMinor: "40000",
          receivableOpenAmountMinor: "359300",
          collectionState: "partial",
        },
      ],
    });
    expect(created.result.cashMovementId).toEqual(expect.any(String));
  });

  it("lets canje cancel the receivable without a cash movement", async () => {
    scripted([
      claimed,
      membership,
      customer,
      {
        ...account,
        rows: [{ kind: "canje", currency: "ARS ", moves_cash: false, status: "active" }],
      },
      {
        ...sale,
        rows: [
          {
            customer_party_id: customerPartyId,
            seller_party_id: sellerPartyId,
            currency: "ARS",
            original_amount_minor: "100000",
            collected_amount_minor: "0",
          },
        ],
      },
      insertCollection,
      insertAllocation,
      audit,
      outbox,
      complete,
    ]);
    const created = await recordCollection(
      pool,
      recording({
        amountMinor: "100000",
        allocations: [{ saleId, amountMinor: "100000" }],
      }),
    );
    expect(created.result.cashMoved).toBe(false);
    expect(created.result.cashMovementId).toBeNull();
    expect(created.result.allocations[0]?.collectionState).toBe("collected");
    expect(created.result.unallocatedAmountMinor).toBe("0");
  });

  it("keeps a withholding out of cash and applies it to the receivable", async () => {
    scripted([
      claimed,
      membership,
      customer,
      account,
      {
        ...sale,
        rows: [
          {
            customer_party_id: customerPartyId,
            seller_party_id: sellerPartyId,
            currency: "ARS",
            original_amount_minor: "121000",
            collected_amount_minor: "0",
          },
        ],
      },
      insertCollection,
      insertMovement,
      insertAllocation,
      audit,
      outbox,
      complete,
    ]);
    const created = await recordCollection(
      pool,
      recording({
        amountMinor: "100000",
        withholdingAmountMinor: "21000",
        withholdingKind: "iibb",
        allocations: [{ saleId, amountMinor: "121000" }],
      }),
    );
    expect(created.result).toMatchObject({
      amountMinor: "100000",
      withholdingAmountMinor: "21000",
      withholdingKind: "iibb",
      allocatedAmountMinor: "121000",
      unallocatedAmountMinor: "0",
      cashMoved: true,
      instrument: "account",
      checkId: null,
      allocations: [{ receivableOpenAmountMinor: "0", collectionState: "collected" }],
    });
  });

  it("puts a check in portfolio without a cash movement", async () => {
    scripted([
      claimed,
      membership,
      customer,
      {
        ...sale,
        rows: [
          {
            customer_party_id: customerPartyId,
            seller_party_id: sellerPartyId,
            currency: "ARS",
            original_amount_minor: "121000",
            collected_amount_minor: "0",
          },
        ],
      },
      insertCollection,
      insertAllocation,
      { match: "INSERT INTO treasury.received_check" },
      audit,
      outbox,
      complete,
    ]);
    const created = await recordCollection(
      pool,
      recording({
        financialAccountId: undefined,
        amountMinor: "100000",
        withholdingAmountMinor: "21000",
        withholdingKind: "iva",
        check: { checkNumber: "5544", issuerBank: "Nación", dueDate: "2026-12-20" },
        allocations: [{ saleId, amountMinor: "121000" }],
      }),
    );
    expect(created.result.cashMoved).toBe(false);
    expect(created.result.accountKind).toBe("check");
    expect(created.result.financialAccountId).toBeNull();
    expect(created.result.checkId).toEqual(expect.any(String));
  });

  it("rejects a check that is not fully applied before opening a transaction", async () => {
    await expect(
      recordCollection(
        pool,
        recording({
          financialAccountId: undefined,
          check: { checkNumber: "1", issuerBank: "Banco", dueDate: "2026-12-20" },
          allocations: [{ saleId, amountMinor: "40000" }],
        }),
      ),
    ).rejects.toBeInstanceOf(CommandInputError);
    await expect(
      recordCollection(
        pool,
        recording({
          withholdingAmountMinor: "1",
          allocations: [{ saleId, amountMinor: "100000" }],
        }),
      ),
    ).rejects.toBeInstanceOf(CommandInputError);
    expect(harness.client).toBeNull();
  });

  it("fails closed when the actor, account, or allocation cannot collect", async () => {
    scripted([claimed, { ...membership, rowCount: 0, rows: [] }]);
    await expect(recordCollection(pool, recording())).rejects.toBeInstanceOf(CollectionError);

    scripted([
      claimed,
      { ...membership, rows: [{ role: "SELLER" }] },
      { match: "parties.seller", rows: [{ party_id: sellerPartyId }] },
    ]);
    await expect(recordCollection(pool, recording())).rejects.toBeInstanceOf(CollectionError);

    scripted([
      claimed,
      membership,
      customer,
      {
        ...account,
        rows: [{ kind: "canje", currency: "ARS", moves_cash: false, status: "active" }],
      },
    ]);
    await expect(recordCollection(pool, recording())).rejects.toBeInstanceOf(CollectionError);

    scripted([
      claimed,
      { ...membership, rows: [{ role: "SELLER" }] },
      { match: "parties.seller", rows: [{ party_id: sellerPartyId }] },
      customer,
      account,
      {
        ...sale,
        rows: [
          {
            customer_party_id: customerPartyId,
            seller_party_id: "00000000-0000-4000-8000-000000000099",
            currency: "ARS",
            original_amount_minor: "399300",
            collected_amount_minor: "0",
          },
        ],
      },
    ]);
    await expect(
      recordCollection(pool, recording({ allocations: [{ saleId, amountMinor: "100000" }] })),
    ).rejects.toBeInstanceOf(CollectionError);

    scripted([
      claimed,
      membership,
      customer,
      account,
      {
        ...sale,
        rows: [
          {
            customer_party_id: customerPartyId,
            seller_party_id: sellerPartyId,
            currency: "ARS",
            original_amount_minor: "399300",
            collected_amount_minor: "350000",
          },
        ],
      },
    ]);
    await expect(
      recordCollection(
        pool,
        recording({ amountMinor: "100000", allocations: [{ saleId, amountMinor: "100000" }] }),
      ),
    ).rejects.toBeInstanceOf(CollectionError);
  });
});

describe("cash balances", () => {
  beforeEach(() => {
    harness.client = null;
  });

  it("reads the movement sum and the included-account total", async () => {
    scripted([{ match: "treasury.cash_movement", rows: [{ balance_minor: "105000" }] }]);
    await expect(readAccountBalance(pool, workspaceId, accountId)).resolves.toBe("105000");
    scripted([{ match: "included_in_cash", rows: [{ balance_minor: "5000" }] }]);
    await expect(readConsolidatedCash(pool, workspaceId)).resolves.toBe("5000");
  });
});
