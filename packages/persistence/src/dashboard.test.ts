import type pg from "pg";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CommandInputError } from "./command-runtime.js";
import { DashboardReadError, readOperationalDashboard } from "./dashboard.js";

const WORKSPACE = "22222222-2222-4222-8222-222222222222";
const SELLER = "44444444-4444-4444-8444-444444444444";
const CASH = "66666666-6666-4666-8666-666666666666";
const BANK = "77777777-7777-4777-8777-777777777777";

const harness = vi.hoisted(() => ({
  queries: [] as string[],
  client: null as {
    query: (
      text: string,
      values?: readonly unknown[],
    ) => Promise<{ rowCount: number; rows: unknown[] }>;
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

describe("operational dashboard", () => {
  beforeEach(() => {
    harness.queries = [];
    harness.client = null;
  });

  it("rejects a range that is not a real calendar span", async () => {
    await expect(read(null, { from: "2026/12/01", to: "2026-12-01" })).rejects.toBeInstanceOf(
      CommandInputError,
    );
    await expect(read(null, { from: "2026-02-31", to: "2026-03-01" })).rejects.toBeInstanceOf(
      CommandInputError,
    );
    await expect(read(null, { from: "2026-12-10", to: "2026-12-01" })).rejects.toBeInstanceOf(
      CommandInputError,
    );
    await expect(
      read("not-a-seller", { from: "2026-12-01", to: "2026-12-01" }),
    ).rejects.toBeInstanceOf(CommandInputError);
  });

  it("projects workspace figures and keeps excluded cash out of the total", async () => {
    script(workspaceRow(), [
      account(BANK, "Banco reservado", "bank", false, "55000"),
      account(CASH, "Efectivo local", "cash", true, "150000"),
    ]);
    const dashboard = await read(null, { from: "2026-12-01", to: "2026-12-31" });
    expect(dashboard).toMatchObject({
      currency: "ARS",
      scope: "workspace",
      sales: {
        netAmountMinor: "300000",
        vatAmountMinor: "63000",
        totalAmountMinor: "363000",
        invoiced: false,
      },
      collectedAmountMinor: "90000",
      receivableOpenAmountMinor: "363500",
      commissions: {
        accruedAmountMinor: "10000",
        paidAmountMinor: "4000",
        pendingAmountMinor: "6000",
      },
      checksInPortfolioAmountMinor: "25000",
      withholdingsAmountMinor: "3000",
      economicExpenseAmountMinor: "18000",
      paidAmountMinor: "5000",
      payableOpenAmountMinor: "15100",
      cashIncludedAmountMinor: "150000",
      estimatedVat: {
        basis: "uninvoiced_sales",
        debitAmountMinor: "63000",
        creditAmountMinor: "2100",
        netAmountMinor: "60900",
      },
      partnerWithdrawalsAmountMinor: "20000",
      partnerWithdrawalsUsdAmountMinor: "20",
      partnerWithdrawalsMissingQuoteCount: 1,
      pendingReviewCount: 1,
      pendingProposalCount: 1,
    });
    expect(dashboard.cashAccounts).toEqual([
      {
        accountId: BANK,
        name: "Banco reservado",
        kind: "bank",
        includedInCash: false,
        balanceMinor: "55000",
      },
      {
        accountId: CASH,
        name: "Efectivo local",
        kind: "cash",
        includedInCash: true,
        balanceMinor: "150000",
      },
    ]);
    const sql = harness.queries.join("\n");
    expect(sql).toContain("collection_sale_allocation");
    expect(sql).toContain("payment_expense_allocation");
    expect(sql).toContain("cash_position_movement");
    expect(sql).toContain("commission_cash_movement");
    expect(sql).toContain("commissions.sale_commission");
    expect(sql).toContain("treasury.received_check");
    expect(sql).toContain("collection_allocation_reversal");
    expect(sql).not.toContain("open_amount_minor");
  });

  it("lets a negative VAT estimate stay visible", async () => {
    script({ ...workspaceRow(), sales_vat: "100", vat_credit: "250" }, []);
    const dashboard = await read(null, { from: "2026-12-09", to: "2026-12-09" });
    expect(dashboard.estimatedVat?.netAmountMinor).toBe("-150");
  });

  it("returns only the seller's sales, allocated collections and receivables", async () => {
    script(sellerRow(), []);
    const dashboard = await read(SELLER, { from: "2026-12-01", to: "2026-12-31" });
    expect(dashboard).toEqual({
      currency: "ARS",
      from: "2026-12-01",
      to: "2026-12-31",
      scope: "seller",
      sales: {
        netAmountMinor: "100000",
        vatAmountMinor: "21000",
        totalAmountMinor: "121000",
        invoiced: false,
      },
      collectedAmountMinor: "60000",
      receivableOpenAmountMinor: "121500",
      commissions: {
        accruedAmountMinor: "10000",
        paidAmountMinor: "0",
        pendingAmountMinor: "10000",
      },
      checksInPortfolioAmountMinor: "8000",
      withholdingsAmountMinor: "500",
    });
  });

  it("fails closed when a seller read still contains cash accounts", async () => {
    script(sellerRow(), [account(CASH, "Efectivo local", "cash", true, "1")]);
    await expect(read(SELLER, { from: "2026-12-01", to: "2026-12-01" })).rejects.toBeInstanceOf(
      DashboardReadError,
    );
  });

  it("fails closed when a money figure is not an integer", async () => {
    script({ ...workspaceRow(), sales_net: "10.5" }, []);
    await expect(read(null, { from: "2026-12-01", to: "2026-12-01" })).rejects.toBeInstanceOf(
      DashboardReadError,
    );
    script({ ...workspaceRow(), sales_net: "-1" }, []);
    await expect(read(null, { from: "2026-12-01", to: "2026-12-01" })).rejects.toBeInstanceOf(
      DashboardReadError,
    );
    script({ ...workspaceRow(), expense_economic: null }, []);
    await expect(read(null, { from: "2026-12-01", to: "2026-12-01" })).rejects.toBeInstanceOf(
      DashboardReadError,
    );
    script({ ...workspaceRow(), pending_review: "1.5" }, []);
    await expect(read(null, { from: "2026-12-01", to: "2026-12-01" })).rejects.toBeInstanceOf(
      DashboardReadError,
    );
    script({ ...workspaceRow(), pending_proposals: "9007199254740993" }, []);
    await expect(read(null, { from: "2026-12-01", to: "2026-12-01" })).rejects.toBeInstanceOf(
      DashboardReadError,
    );
  });

  it("fails closed when cash or the result row cannot be read", async () => {
    harness.client = {
      query: (text) => {
        harness.queries.push(text);
        if (text.includes("financial_account")) {
          return Promise.resolve({ rowCount: 0, rows: [] });
        }
        return Promise.resolve({ rowCount: 0, rows: [] });
      },
    };
    await expect(read(null, { from: "2026-12-01", to: "2026-12-01" })).rejects.toBeInstanceOf(
      DashboardReadError,
    );
    for (const broken of [
      account("nope", "Caja", "cash", true, "1"),
      account(CASH, " ", "cash", true, "1"),
      account(CASH, "Caja", "canje", true, "1"),
      account(CASH, "Caja", "cash", "yes" as unknown as boolean, "1"),
      account(CASH, "Caja", "cash", true, "1.5"),
    ]) {
      script(workspaceRow(), [broken]);
      await expect(read(null, { from: "2026-12-01", to: "2026-12-01" })).rejects.toBeInstanceOf(
        DashboardReadError,
      );
    }
  });

  it("rejects an empty workspace id", async () => {
    await expect(
      readOperationalDashboard({} as pg.Pool, {
        workspaceId: " ",
        from: "2026-12-01",
        to: "2026-12-01",
        sellerPartyId: null,
      }),
    ).rejects.toBeInstanceOf(CommandInputError);
  });
});

function read(sellerPartyId: string | null, range: { from: string; to: string }) {
  return readOperationalDashboard({} as pg.Pool, {
    workspaceId: WORKSPACE,
    from: range.from,
    to: range.to,
    sellerPartyId,
  });
}

function script(scalar: Record<string, unknown>, accounts: readonly Record<string, unknown>[]) {
  harness.client = {
    query: (text) => {
      harness.queries.push(text);
      if (text.includes("financial_account")) {
        return Promise.resolve({ rowCount: accounts.length, rows: [...accounts] });
      }
      return Promise.resolve({ rowCount: 1, rows: [scalar] });
    },
  };
}

function workspaceRow(): Record<string, string | null> {
  return {
    sales_net: "300000",
    sales_vat: "63000",
    sales_total: "363000",
    commissions_accrued: "10000",
    commissions_paid: "4000",
    commissions_pending: "6000",
    checks_in_portfolio: "25000",
    withholdings: "3000",
    collected: "90000",
    receivable_open: "363500",
    expense_economic: "18000",
    paid: "5000",
    payable_open: "15100",
    vat_credit: "2100",
    withdrawals: "20000",
    withdrawals_usd: "20",
    withdrawals_missing_quote: "1",
    pending_review: "1",
    pending_proposals: "1",
  };
}

function sellerRow(): Record<string, string | null> {
  return {
    sales_net: "100000",
    sales_vat: "21000",
    sales_total: "121000",
    commissions_accrued: "10000",
    commissions_paid: "0",
    commissions_pending: "10000",
    checks_in_portfolio: "8000",
    withholdings: "500",
    collected: "60000",
    receivable_open: "121500",
    expense_economic: null,
    paid: null,
    payable_open: null,
    vat_credit: null,
    withdrawals: null,
    withdrawals_usd: null,
    withdrawals_missing_quote: null,
    pending_review: null,
    pending_proposals: null,
  };
}

function account(
  accountId: string,
  name: string,
  kind: string,
  includedInCash: boolean,
  balanceMinor: string,
) {
  return {
    account_id: accountId,
    name,
    kind,
    included_in_cash: includedInCash,
    balance_minor: balanceMinor,
  };
}
