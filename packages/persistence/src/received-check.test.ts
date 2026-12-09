import { readFileSync } from "node:fs";
import type pg from "pg";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CommandInputError } from "./command-runtime.js";
import {
  CheckError,
  bounceReceivedCheck,
  clearReceivedCheck,
  depositReceivedCheck,
  listReceivedChecks,
} from "./received-check.js";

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
  new URL("../migrations/0017_received_check.sql", import.meta.url),
  "utf8",
);
const pool = {} as pg.Pool;
const workspaceId = "00000000-0000-4000-8000-000000000001";
const actorId = "00000000-0000-4000-8000-000000000002";
const checkId = "00000000-0000-4000-8000-000000000070";
const collectionId = "00000000-0000-4000-8000-000000000050";
const accountId = "00000000-0000-4000-8000-000000000060";
const saleId = "00000000-0000-4000-8000-000000000030";
const allocationId = "00000000-0000-4000-8000-000000000080";

const base = {
  workspaceId,
  actorId,
  idempotencyKey: "check-1",
  commandId: "00000000-0000-4000-8000-000000000010",
  correlationId: "00000000-0000-4000-8000-000000000011",
  checkId,
};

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
const writer = { match: "access.membership" };
const locked = {
  match: "FROM treasury.received_check",
  rows: [
    {
      collection_id: collectionId,
      status: "in_portfolio",
      currency: "ARS",
      amount_minor: "100000",
    },
  ],
};
const audit = { match: "audit.command_audit_event" };
const outbox = { match: "system.outbox_message" };
const complete = { match: "UPDATE system.idempotency_record" };

describe("received check migration", () => {
  it("adds the portfolio and the reversal without dropping cash rules", () => {
    expect(migration).toContain('ADD COLUMN "withholding_amount_minor"');
    expect(migration).toContain('CREATE TABLE "treasury"."received_check"');
    expect(migration).toContain('CREATE TABLE "reconciliation"."collection_allocation_reversal"');
    expect(migration).toContain(
      'ALTER TABLE "treasury"."received_check" FORCE ROW LEVEL SECURITY;',
    );
    expect(migration).not.toContain("DROP TABLE");
    expect(migration).not.toContain("DROP CONSTRAINT");
  });
});

describe("received check commands", () => {
  beforeEach(() => {
    harness.client = null;
  });

  it("rejects an incomplete command before opening a transaction", async () => {
    const { actorId: _actor, ...withoutActor } = base;
    await expect(
      depositReceivedCheck(pool, { ...withoutActor, depositDate: "2026-12-10" }),
    ).rejects.toBeInstanceOf(CommandInputError);
    await expect(
      depositReceivedCheck(pool, { ...base, depositDate: "2026-02-31" }),
    ).rejects.toBeInstanceOf(CommandInputError);
    await expect(
      depositReceivedCheck(pool, { ...base, depositDate: "10-12-2026" }),
    ).rejects.toBeInstanceOf(CommandInputError);
    await expect(listReceivedChecks(pool, " ", null, null)).rejects.toBeInstanceOf(
      CommandInputError,
    );
    expect(harness.client).toBeNull();
  });

  it("deposits a check that is still in portfolio", async () => {
    scripted([
      claimed,
      writer,
      locked,
      { match: "UPDATE treasury.received_check" },
      audit,
      outbox,
      complete,
    ]);
    const deposited = await depositReceivedCheck(pool, { ...base, depositDate: "2026-12-10" });
    expect(deposited.result).toEqual({
      checkId,
      status: "deposited",
      depositDate: "2026-12-10",
      cashMoved: false,
    });
  });

  it("refuses a writer who is not an admin or operator, and a missing check", async () => {
    scripted([claimed, { match: "access.membership", rowCount: null }]);
    await expect(
      depositReceivedCheck(pool, { ...base, depositDate: "2026-12-10" }),
    ).rejects.toBeInstanceOf(CheckError);
    scripted([claimed, writer, { match: "FROM treasury.received_check", rowCount: 0, rows: [] }]);
    await expect(
      depositReceivedCheck(pool, { ...base, depositDate: "2026-12-10" }),
    ).rejects.toBeInstanceOf(CheckError);
  });

  it("clears only a deposited check into a bank account", async () => {
    scripted([
      claimed,
      writer,
      {
        ...locked,
        rows: [
          {
            collection_id: collectionId,
            status: "deposited",
            currency: "ARS",
            amount_minor: "100000",
          },
        ],
      },
      {
        match: "treasury.financial_account",
        rows: [{ kind: "bank", currency: "ARS", moves_cash: true, status: "active" }],
      },
      { match: "INSERT INTO treasury.cash_movement" },
      { match: "UPDATE treasury.received_check" },
      audit,
      outbox,
      complete,
    ]);
    const cleared = await clearReceivedCheck(pool, {
      ...base,
      financialAccountId: accountId,
      clearDate: "2026-12-12",
    });
    expect(cleared.result).toMatchObject({
      status: "cleared",
      amountMinor: "100000",
      cashMoved: true,
      financialAccountId: accountId,
    });

    scripted([
      claimed,
      writer,
      locked,
      {
        match: "treasury.financial_account",
        rows: [{ kind: "cash", currency: "ARS", moves_cash: true, status: "active" }],
      },
    ]);
    await expect(
      clearReceivedCheck(pool, {
        ...base,
        idempotencyKey: "check-2",
        financialAccountId: accountId,
        clearDate: "2026-12-12",
      }),
    ).rejects.toBeInstanceOf(CheckError);
  });

  it("bounces before clear and restores the allocation", async () => {
    scripted([
      claimed,
      writer,
      locked,
      {
        match: "collection_sale_allocation",
        rows: [{ allocation_id: allocationId, sale_id: saleId, amount_minor: "121000" }],
      },
      { match: "sales.receivable" },
      { match: "INSERT INTO reconciliation.collection_allocation_reversal" },
      { match: "UPDATE treasury.received_check" },
      audit,
      outbox,
      complete,
    ]);
    const bounced = await bounceReceivedCheck(pool, { ...base, bounceDate: "2026-12-15" });
    expect(bounced.result).toEqual({
      checkId,
      status: "bounced",
      bounceDate: "2026-12-15",
      reversedAmountMinor: "121000",
      cashMoved: false,
    });
  });

  it("refuses to bounce a cleared check", async () => {
    scripted([
      claimed,
      writer,
      {
        ...locked,
        rows: [
          {
            collection_id: collectionId,
            status: "cleared",
            currency: "ARS",
            amount_minor: "100000",
          },
        ],
      },
    ]);
    await expect(
      bounceReceivedCheck(pool, { ...base, bounceDate: "2026-12-15" }),
    ).rejects.toBeInstanceOf(CheckError);
  });

  it("lists a readable check and hides a stored status it does not know", async () => {
    scripted([
      {
        match: "treasury.received_check",
        rows: [
          {
            check_id: checkId,
            collection_id: collectionId,
            customer_party_id: "00000000-0000-4000-8000-000000000031",
            customer_name: "Cliente",
            seller_name: "Ada",
            sale_label: "Mesada",
            check_number: "5544",
            issuer_bank: "Nación",
            issue_date: null,
            due_date: "2026-12-20",
            currency: "ARS",
            amount_minor: "100000",
            withholding_amount_minor: "21000",
            withholding_kind: "iibb",
            receivable_applied_amount_minor: "121000",
            status: "in_portfolio",
            collection_date: "2026-12-09",
            deposit_date: null,
            clear_date: null,
            bounce_date: null,
            cleared_financial_account_id: null,
          },
        ],
      },
    ]);
    const rows = await listReceivedChecks(pool, workspaceId, null, "in_portfolio");
    expect(rows[0]).toMatchObject({
      checkNumber: "5544",
      withholdingKind: "iibb",
      status: "in_portfolio",
      receivableAppliedAmountMinor: "121000",
    });

    scripted([
      {
        match: "treasury.received_check",
        rows: [
          {
            check_id: checkId,
            collection_id: collectionId,
            customer_party_id: "00000000-0000-4000-8000-000000000031",
            customer_name: "Cliente",
            seller_name: "Ada",
            sale_label: "Mesada",
            check_number: "5544",
            issuer_bank: "Nación",
            issue_date: null,
            due_date: "2026-12-20",
            currency: "ARS",
            amount_minor: "100000",
            withholding_amount_minor: "0",
            withholding_kind: null,
            receivable_applied_amount_minor: "100000",
            status: "void",
            collection_date: "2026-12-09",
            deposit_date: null,
            clear_date: null,
            bounce_date: null,
            cleared_financial_account_id: null,
          },
        ],
      },
    ]);
    await expect(listReceivedChecks(pool, workspaceId, null, null)).rejects.toBeInstanceOf(
      CheckError,
    );
  });
});
