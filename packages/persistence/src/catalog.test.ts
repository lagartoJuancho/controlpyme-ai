import type pg from "pg";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  CatalogReadError,
  listAccounts,
  listBalances,
  listCustomers,
  listSellers,
  resolveSeller,
} from "./catalog.js";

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

const pool = {} as pg.Pool;
const workspaceId = "00000000-0000-4000-8000-000000000001";

function scripted(rows: unknown[], match: string) {
  harness.client = {
    query: async (text: string) => {
      if (!text.includes(match)) {
        throw new Error(`unexpected SQL: ${text}`);
      }
      return { rowCount: rows.length, rows };
    },
  };
}

describe("catalog reads", () => {
  beforeEach(() => {
    harness.client = null;
  });

  it("lists customers from the customer role", async () => {
    scripted(
      [
        {
          party_id: "00000000-0000-4000-8000-000000000031",
          display_name: "Ana",
          tax_id: null,
          status: "active",
        },
      ],
      "parties.customer",
    );
    await expect(listCustomers(pool, workspaceId)).resolves.toEqual([
      {
        partyId: "00000000-0000-4000-8000-000000000031",
        displayName: "Ana",
        taxId: null,
        status: "active",
      },
    ]);
  });

  it("lists sellers with the linked user", async () => {
    scripted(
      [
        {
          party_id: "00000000-0000-4000-8000-000000000032",
          display_name: "Luis",
          tax_id: "20-1",
          status: "inactive",
          user_id: "00000000-0000-4000-8000-000000000002",
        },
      ],
      "parties.seller",
    );
    await expect(listSellers(pool, workspaceId)).resolves.toEqual([
      {
        partyId: "00000000-0000-4000-8000-000000000032",
        displayName: "Luis",
        taxId: "20-1",
        status: "inactive",
        userId: "00000000-0000-4000-8000-000000000002",
      },
    ]);
  });

  it("rejects a party status outside the catalog", async () => {
    scripted(
      [
        {
          party_id: "00000000-0000-4000-8000-000000000031",
          display_name: "Ana",
          tax_id: null,
          status: "archived",
        },
      ],
      "parties.customer",
    );
    await expect(listCustomers(pool, workspaceId)).rejects.toBeInstanceOf(CatalogReadError);
  });

  it("lists accounts and trims the stored currency", async () => {
    scripted(
      [
        {
          account_id: "00000000-0000-4000-8000-000000000060",
          name: "Caja",
          kind: "cash",
          currency: "ARS ",
          included_in_cash: true,
          moves_cash: true,
          status: "active",
        },
      ],
      "treasury.financial_account",
    );
    await expect(listAccounts(pool, workspaceId)).resolves.toEqual([
      {
        accountId: "00000000-0000-4000-8000-000000000060",
        name: "Caja",
        kind: "cash",
        currency: "ARS",
        includedInCash: true,
        movesCash: true,
        status: "active",
      },
    ]);
  });

  it("sums confirmed movements from both cash tables", async () => {
    let sql = "";
    harness.client = {
      query: async (text: string) => {
        sql = text;
        return {
          rowCount: 1,
          rows: [{ account_id: "00000000-0000-4000-8000-000000000060", balance_minor: "100000" }],
        };
      },
    };
    await expect(listBalances(pool, workspaceId)).resolves.toEqual([
      { accountId: "00000000-0000-4000-8000-000000000060", balanceMinor: "100000" },
    ]);
    expect(sql).toContain("treasury.cash_movement");
    expect(sql).toContain("treasury.cash_position_movement");
  });

  it("resolves the seller association inside the tenant read", async () => {
    scripted([{ party_id: "00000000-0000-4000-8000-000000000032" }], "parties.seller");
    await expect(
      resolveSeller(pool, workspaceId, "00000000-0000-4000-8000-000000000002"),
    ).resolves.toEqual({
      outcome: "resolved",
      sellerId: "00000000-0000-4000-8000-000000000032",
    });
  });
});
