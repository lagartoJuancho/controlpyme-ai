import type { LoadResult } from "../catalog/types.js";

export type DashboardCashAccount = {
  accountId: string;
  name: string;
  kind: "bank" | "cash";
  includedInCash: boolean;
  balanceMinor: string;
};

export type OperationalDashboard = {
  currency: "ARS";
  from: string;
  to: string;
  scope: "workspace" | "seller";
  sales: {
    netAmountMinor: string;
    vatAmountMinor: string;
    totalAmountMinor: string;
    invoiced: false;
  };
  collectedAmountMinor: string;
  receivableOpenAmountMinor: string;
  commissions: {
    accruedAmountMinor: string;
    paidAmountMinor: string;
    pendingAmountMinor: string;
  };
  checksInPortfolioAmountMinor: string;
  withholdingsAmountMinor: string;
  economicExpenseAmountMinor?: string;
  paidAmountMinor?: string;
  payableOpenAmountMinor?: string;
  cashAccounts?: DashboardCashAccount[];
  cashIncludedAmountMinor?: string;
  estimatedVat?: {
    basis: "uninvoiced_sales";
    debitAmountMinor: string;
    creditAmountMinor: string;
    netAmountMinor: string;
  };
  partnerWithdrawalsAmountMinor?: string;
  partnerWithdrawalsUsdAmountMinor?: string;
  partnerWithdrawalsMissingQuoteCount?: number;
  pendingReviewCount?: number;
  pendingProposalCount?: number;
};

export function loadDashboard(from: string, to: string): Promise<LoadResult<OperationalDashboard>> {
  const params = new URLSearchParams({ from, to });
  return getJson(`/dashboard?${params.toString()}`);
}

async function getJson<T>(path: string): Promise<LoadResult<T>> {
  try {
    const response = await fetch(path, { credentials: "same-origin" });
    if (response.status === 401) {
      return { status: "unauthorized" };
    }
    if (response.status === 403) {
      return { status: "forbidden" };
    }
    if (!response.ok) {
      return { status: "error" };
    }
    return { status: "ok", data: (await response.json()) as T };
  } catch {
    return { status: "error" };
  }
}

export type MonthEndDashboard = {
  currency: "ARS";
  year: number;
  month: number;
  from: string;
  to: string;
  cutoff: string;
  profitability: {
    basis: "net";
    sales: {
      invoicedAmountMinor: string;
      pendingInvoiceAmountMinor: string;
      noInvoiceAmountMinor: string;
      totalAmountMinor: string;
    };
    fixedExpensesAmountMinor: string;
    variableExpensesAmountMinor: string;
    partnerPaidExpensesAmountMinor: string;
    commissionsAmountMinor: string;
    netProfitAmountMinor: string;
  };
  missingFixedExpenses: {
    count: number;
    expectedAmountMinor: string;
    withoutAmountCount: number;
    items: { templateId: string; name: string; expectedAmountMinor: string | null }[];
  };
  availableForWithdrawals: {
    liquidCashAmountMinor: string;
    partnerDebtAmountMinor: string;
    pendingFixedExpensesAmountMinor: string;
    pendingFixedWithoutAmountCount: number;
    estimatedVat: {
      basis: "invoiced_sales";
      debitAmountMinor: string;
      creditAmountMinor: string;
      netAmountMinor: string;
      payableAmountMinor: string;
    };
    pendingCommissionsAmountMinor: string;
    availableAmountMinor: string;
  };
  checksReceivable: { amountMinor: string; count: number };
};

export function loadMonthEndDashboard(
  year: number,
  month: number,
): Promise<LoadResult<MonthEndDashboard>> {
  const params = new URLSearchParams({ year: String(year), month: String(month) });
  return getJson(`/dashboard/month-end?${params.toString()}`);
}
