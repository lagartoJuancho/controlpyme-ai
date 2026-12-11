import { readFileSync } from "node:fs";
import type pg from "pg";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CommandInputError } from "./command-runtime.js";
import {
  confirmSaleProposal,
  correctSaleProposal,
  listPendingSaleProposals,
  rejectSaleProposal,
  SaleProposalError,
  submitSaleProposal,
  type SaleProposalSubmission,
} from "./sale-proposal.js";

const harness = vi.hoisted(() => ({
  client: null as {
    query: (
      text: string,
      values?: readonly unknown[],
    ) => Promise<{ rowCount: number | null; rows: unknown[] }>;
  } | null,
  queries: [] as string[],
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

vi.mock("./command-runtime.js", async () => {
  const actual =
    await vi.importActual<typeof import("./command-runtime.js")>("./command-runtime.js");
  return {
    ...actual,
    executeCommand: async (
      _pool: unknown,
      _spec: unknown,
      handler: (client: NonNullable<(typeof harness)["client"]>) => Promise<unknown>,
    ) => {
      if (harness.client === null) {
        throw new Error("missing scripted client");
      }
      return {
        replayed: false,
        commandId: "00000000-0000-4000-8000-000000000099",
        result: await handler(harness.client),
      };
    },
  };
});

const migration = readFileSync(
  new URL("../migrations/0013_sale_proposal.sql", import.meta.url),
  "utf8",
);

const pool = {} as pg.Pool;
const workspaceId = "00000000-0000-4000-8000-000000000001";
const actorId = "00000000-0000-4000-8000-000000000002";
const otherActorId = "00000000-0000-4000-8000-000000000003";
const customerPartyId = "00000000-0000-4000-8000-000000000031";
const sellerPartyId = "00000000-0000-4000-8000-000000000032";
const otherSellerPartyId = "00000000-0000-4000-8000-000000000033";
const proposalId = "00000000-0000-4000-8000-000000000040";

type Script = { match: string; rowCount?: number | null; rows?: unknown[] };

function scripted(steps: Script[]) {
  let index = 0;
  harness.queries = [];
  harness.client = {
    query: async (text: string) => {
      harness.queries.push(text);
      const step = steps[index];
      index += 1;
      if (step === undefined || !text.includes(step.match)) {
        throw new Error(`unexpected SQL at ${index}: ${text}`);
      }
      return { rowCount: step.rowCount === undefined ? 1 : step.rowCount, rows: step.rows ?? [] };
    },
  };
}

function submission(overrides: Partial<SaleProposalSubmission> = {}): SaleProposalSubmission {
  return {
    workspaceId,
    actorId,
    idempotencyKey: "proposal-1",
    commandId: "00000000-0000-4000-8000-000000000010",
    correlationId: "00000000-0000-4000-8000-000000000011",
    proposalId,
    customerPartyId,
    sellerPartyId,
    description: "Mesada",
    saleDate: "2026-12-01",
    dueDate: "2026-12-31",
    expectedCashDate: "2026-12-20",
    currency: "ARS",
    netAmountMinor: "100000",
    ...overrides,
  };
}

function versionRow(net = "100000") {
  return {
    customer_party_id: customerPartyId,
    seller_party_id: sellerPartyId,
    description: "Mesada",
    sale_date: "2026-12-01",
    due_date: "2026-12-31",
    expected_cash_date: "2026-12-20",
    currency: "ARS",
    net_amount_minor: net,
  };
}

function locked(version: string, status = "pending_review") {
  return {
    current_version: version,
    status,
    created_by_user_id: otherActorId,
  };
}

describe("sale proposal", () => {
  beforeEach(() => {
    harness.client = null;
    harness.queries = [];
  });

  it("stores a proposal apart from the sale and keeps the baseline states", () => {
    expect(migration).toContain("pending_review");
    expect(migration).toContain("corrected_and_accepted");
    expect(migration).toContain("rejected");
    expect(migration).toContain('ALTER TABLE "sales"."sale_proposal" FORCE ROW LEVEL SECURITY');
    expect(migration).toContain(
      'ALTER TABLE "sales"."sale_proposal_version" FORCE ROW LEVEL SECURITY',
    );
    expect(migration).not.toContain("vat_amount_minor");
    expect(migration).not.toContain("sales.receivable");
  });

  it("lets a seller submit only that seller's proposal and writes no sale", async () => {
    scripted([
      { match: "access.membership", rows: [{ role: "SELLER" }] },
      { match: "user_id = $2", rows: [{ party_id: otherSellerPartyId }] },
    ]);
    await expect(submitSaleProposal(pool, submission())).rejects.toBeInstanceOf(SaleProposalError);
    expect(harness.queries.join("\n")).not.toContain("INSERT INTO sales.sale");

    scripted([
      { match: "access.membership", rows: [{ role: "SELLER" }] },
      { match: "user_id = $2", rows: [{ party_id: sellerPartyId }] },
      { match: "parties.customer" },
      { match: "parties.seller" },
      { match: "INSERT INTO sales.sale_proposal (" },
      { match: "INSERT INTO sales.sale_proposal_version" },
    ]);
    const saved = await submitSaleProposal(pool, submission());
    expect(saved.result).toMatchObject({
      status: "pending_review",
      currentVersion: 1,
      confirmedSaleId: null,
      netAmountMinor: "100000",
    });
    expect(harness.queries.join("\n")).not.toContain("INSERT INTO sales.sale (");
    expect(harness.queries.join("\n")).not.toContain("vat_amount_minor");
  });

  it("adds a correction as a new version and confirms only that version", async () => {
    scripted([
      { match: "access.membership", rows: [{ role: "ADMIN" }] },
      { match: "FOR UPDATE", rows: [locked("1")] },
      { match: "parties.customer" },
      { match: "parties.seller" },
      { match: "INSERT INTO sales.sale_proposal_version" },
      { match: "SET current_version" },
    ]);
    const corrected = await correctSaleProposal(pool, { ...submission(), expectedVersion: 1 });
    expect(corrected.result.currentVersion).toBe(2);
    expect(corrected.result.status).toBe("pending_review");
    expect(harness.queries.join("\n")).not.toContain("INSERT INTO sales.sale (");

    scripted([
      { match: "access.membership", rows: [{ role: "ADMIN" }] },
      { match: "FOR UPDATE", rows: [locked("2")] },
    ]);
    await expect(
      confirmSaleProposal(pool, {
        ...submission(),
        expectedVersion: 1,
      }),
    ).rejects.toBeInstanceOf(SaleProposalError);

    scripted([{ match: "access.membership", rows: [{ role: "SELLER" }] }]);
    await expect(
      confirmSaleProposal(pool, { ...submission(), actorId, expectedVersion: 2 }),
    ).rejects.toBeInstanceOf(SaleProposalError);

    scripted([
      { match: "access.membership", rows: [{ role: "ADMIN" }] },
      { match: "FOR UPDATE", rows: [locked("2")] },
      { match: "version = $3", rows: [versionRow()] },
      { match: "organization.company", rows: [{ sales_vat_rate: "0.21" }] },
      { match: "parties.customer" },
      { match: "parties.seller", rows: [{ commission_rate: "0" }] },
      { match: "INSERT INTO sales.sale (" },
      { match: "INSERT INTO sales.receivable" },
      { match: "SET status" },
    ]);
    const confirmed = await confirmSaleProposal(pool, { ...submission(), expectedVersion: 2 });
    expect(confirmed.result.proposal.status).toBe("corrected_and_accepted");
    expect(confirmed.result.proposal.confirmedSaleId).toBe(confirmed.result.sale.saleId);
    expect(confirmed.result.sale).toMatchObject({
      netAmountMinor: "100000",
      vatAmountMinor: "21000",
      totalAmountMinor: "121000",
      billingStatus: "pending_invoice",
      cashMoved: false,
      commissionGenerated: false,
      commissionRateSnapshot: "0",
      commissionAmountMinor: "0",
    });

    scripted([
      { match: "access.membership", rows: [{ role: "ADMIN" }] },
      { match: "FOR UPDATE", rows: [locked("1")] },
      { match: "version = $3", rows: [versionRow()] },
      { match: "organization.company", rows: [{ sales_vat_rate: "0.21" }] },
      { match: "parties.customer" },
      { match: "parties.seller", rows: [{ commission_rate: "0" }] },
      { match: "INSERT INTO sales.sale (" },
      { match: "INSERT INTO sales.receivable" },
      { match: "SET status" },
    ]);
    const accepted = await confirmSaleProposal(pool, { ...submission(), expectedVersion: 1 });
    expect(accepted.result.proposal.status).toBe("accepted");
  });

  it("rejects a pending proposal without creating a sale", async () => {
    scripted([
      { match: "access.membership", rows: [{ role: "ADMIN" }] },
      { match: "FOR UPDATE", rows: [locked("1", "rejected")] },
    ]);
    await expect(
      rejectSaleProposal(pool, { ...submission(), expectedVersion: 1 }),
    ).rejects.toBeInstanceOf(SaleProposalError);

    scripted([
      { match: "access.membership", rows: [{ role: "ADMIN" }] },
      { match: "FOR UPDATE", rows: [locked("1")] },
      { match: "version = $3", rows: [versionRow()] },
      { match: "SET status" },
    ]);
    const rejected = await rejectSaleProposal(pool, { ...submission(), expectedVersion: 1 });
    expect(rejected.result).toMatchObject({ status: "rejected", confirmedSaleId: null });
    expect(harness.queries.join("\n")).not.toContain("INSERT INTO sales.sale (");
    expect(harness.queries.join("\n")).not.toContain("sales.receivable");
  });

  it("lists pending proposals and limits a seller to that seller", async () => {
    scripted([
      { match: "access.membership", rows: [{ role: "SELLER" }] },
      { match: "user_id = $2", rows: [{ party_id: sellerPartyId }] },
      {
        match: "pending_review",
        rows: [
          {
            id: proposalId,
            current_version: "1",
            created_by_user_id: actorId,
            ...versionRow(),
          },
        ],
      },
    ]);
    const own = await listPendingSaleProposals(pool, workspaceId, actorId);
    expect(own).toEqual([
      expect.objectContaining({
        proposalId,
        status: "pending_review",
        sellerPartyId,
        netAmountMinor: "100000",
        confirmedSaleId: null,
      }),
    ]);

    scripted([{ match: "access.membership", rowCount: 0 }]);
    await expect(listPendingSaleProposals(pool, workspaceId, actorId)).rejects.toBeInstanceOf(
      SaleProposalError,
    );
  });

  it("rejects an incomplete proposal before writing", async () => {
    await expect(
      submitSaleProposal(pool, { ...submission(), actorId: undefined, currency: "ARS" }),
    ).rejects.toBeInstanceOf(CommandInputError);
    await expect(
      submitSaleProposal(pool, { ...submission(), currency: "US" }),
    ).rejects.toBeInstanceOf(CommandInputError);
    await expect(
      submitSaleProposal(pool, { ...submission(), netAmountMinor: "0" }),
    ).rejects.toBeInstanceOf(CommandInputError);
    await expect(
      submitSaleProposal(pool, { ...submission(), saleDate: "2026-02-31" }),
    ).rejects.toBeInstanceOf(CommandInputError);
    await expect(
      correctSaleProposal(pool, { ...submission(), expectedVersion: 0 }),
    ).rejects.toBeInstanceOf(CommandInputError);
    expect(harness.queries).toEqual([]);
  });
});
