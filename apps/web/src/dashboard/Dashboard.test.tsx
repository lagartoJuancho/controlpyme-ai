// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { Dashboard } from "./Dashboard.js";
import type { MonthEndDashboard, OperationalDashboard } from "./load.js";
import { monthRange } from "./range.js";

const today = "2026-12-09";

describe("Dashboard", () => {
  beforeEach(() => {
    cleanup();
  });

  it("opens on the current month with the month-end close", async () => {
    const ranges: string[] = [];
    const months: string[] = [];
    render(
      <Dashboard
        today={today}
        load={(from, to) => {
          ranges.push(from + ":" + to);
          return Promise.resolve({ status: "ok", data: workspace(from, to) });
        }}
        loadMonthEnd={(year, month) => {
          months.push(year + "-" + month);
          return Promise.resolve({ status: "ok", data: monthEnd() });
        }}
      />,
    );
    const hero = await screen.findByRole("region", { name: "Disponible para retirar" });
    expect(within(hero).getByText("$ 4.492,60")).toBeInTheDocument();
    expect(ranges).toEqual(["2026-12-01:2026-12-09"]);
    expect(months).toEqual(["2026-12"]);

    const profit = screen.getByRole("region", { name: "Rentabilidad del mes" });
    expect(within(profit).getByText("Facturadas")).toBeInTheDocument();
    expect(within(profit).getByText("Pendientes de facturar")).toBeInTheDocument();
    expect(within(profit).getByText("Sin factura")).toBeInTheDocument();
    expect(within(profit).getByText("$ 200,00")).toBeInTheDocument();
    expect(within(profit).getByText("$ 1.130,00")).toBeInTheDocument();
    expect(within(profit).getByText("Alquiler")).toBeInTheDocument();
    expect(within(profit).getByText("Sin monto estimado")).toBeInTheDocument();
    expect(within(profit).getByText(/2 gastos fijos sin cargar/)).toBeInTheDocument();

    const available = screen.getByRole("region", { name: "Disponible para retiros" });
    expect(within(available).getByText("+ 1 sin monto estimado")).toBeInTheDocument();
    expect(within(available).getByText("$ 189,00")).toBeInTheDocument();
    expect(within(available).getByText("$ 48,40")).toBeInTheDocument();

    const checks = screen.getByRole("region", { name: "Cheques por cobrar" });
    expect(within(checks).getByText("$ 800,00")).toBeInTheDocument();
    expect(within(checks).getByText("2 cheques · no suma a Caja líquida")).toBeInTheDocument();
    const cash = screen.getByRole("region", { name: "Caja líquida" });
    expect(within(cash).getByText("$ 5.000,00")).toBeInTheDocument();
    expect(within(cash).queryByText("$ 800,00")).not.toBeInTheDocument();

    expect(screen.getByRole("link", { name: "Revisar" })).toHaveAttribute(
      "href",
      "/comprobantes?tab=revisar",
    );
    expect(screen.getByText(/US\$ 20,00/)).toBeInTheDocument();
    expect(document.querySelector("select")).toBeNull();
    expect(screen.getByRole("combobox", { name: "Mes" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Año" })).toBeInTheDocument();
  });

  it("bounds a past month at its last day and the open month at today", () => {
    expect(monthRange(2026, 11, today)).toEqual({ from: "2026-11-01", to: "2026-11-30" });
    expect(monthRange(2026, 12, today)).toEqual({ from: "2026-12-01", to: "2026-12-09" });
    expect(monthRange(2028, 2, "2028-05-01")).toEqual({ from: "2028-02-01", to: "2028-02-29" });
  });

  it("shows a failed read", async () => {
    render(
      <Dashboard
        today={today}
        load={() => Promise.resolve({ status: "error" })}
        loadMonthEnd={() => Promise.resolve({ status: "error" })}
      />,
    );
    expect(await screen.findByText("No pudimos cargar los datos.")).toBeInTheDocument();
  });

  it("hides company figures from a seller and never loads the close", async () => {
    let closes = 0;
    render(
      <Dashboard
        today={today}
        load={() => Promise.resolve({ status: "ok", data: seller() })}
        loadMonthEnd={() => {
          closes += 1;
          return Promise.resolve({ status: "ok", data: monthEnd() });
        }}
      />,
    );
    expect(
      await screen.findByText(
        "Ves tus ventas, los cobros imputados a esas ventas y tus comisiones.",
      ),
    ).toBeInTheDocument();
    expect(closes).toBe(0);
    expect(screen.queryByText("Disponible para retirar")).not.toBeInTheDocument();
    expect(screen.queryByText("Rentabilidad del mes")).not.toBeInTheDocument();
    expect(screen.queryByText("Caja por cuenta")).not.toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    const checks = screen.getByRole("region", { name: "Cheques por cobrar" });
    expect(within(checks).getByText("$ 80,00")).toBeInTheDocument();
  });
});

function monthEnd(): MonthEndDashboard {
  return {
    currency: "ARS",
    year: 2026,
    month: 12,
    from: "2026-12-01",
    to: "2026-12-31",
    cutoff: "2026-12-09",
    profitability: {
      basis: "net",
      sales: {
        invoicedAmountMinor: "100000",
        pendingInvoiceAmountMinor: "50000",
        noInvoiceAmountMinor: "20000",
        totalAmountMinor: "170000",
      },
      fixedExpensesAmountMinor: "30000",
      variableExpensesAmountMinor: "10000",
      partnerPaidExpensesAmountMinor: "4000",
      commissionsAmountMinor: "17000",
      netProfitAmountMinor: "113000",
    },
    missingFixedExpenses: {
      count: 2,
      expectedAmountMinor: "15000",
      withoutAmountCount: 1,
      items: [
        {
          templateId: "88888888-8888-4888-8888-888888888888",
          name: "Alquiler",
          expectedAmountMinor: "15000",
        },
        {
          templateId: "99999999-9999-4999-8999-999999999999",
          name: "Luz",
          expectedAmountMinor: null,
        },
      ],
    },
    availableForWithdrawals: {
      liquidCashAmountMinor: "500000",
      partnerDebtAmountMinor: "4840",
      pendingFixedExpensesAmountMinor: "15000",
      pendingFixedWithoutAmountCount: 1,
      estimatedVat: {
        basis: "invoiced_sales",
        debitAmountMinor: "21000",
        creditAmountMinor: "2100",
        netAmountMinor: "18900",
        payableAmountMinor: "18900",
      },
      pendingCommissionsAmountMinor: "12000",
      availableAmountMinor: "449260",
    },
    checksReceivable: { amountMinor: "80000", count: 2 },
  };
}

function workspace(from: string, to: string): OperationalDashboard {
  const empty = from === to;
  return {
    currency: "ARS",
    from,
    to,
    scope: "workspace",
    sales: {
      netAmountMinor: empty ? "0" : "300000",
      vatAmountMinor: empty ? "0" : "63000",
      totalAmountMinor: empty ? "0" : "363000",
      invoiced: false,
    },
    collectedAmountMinor: empty ? "0" : "90000",
    receivableOpenAmountMinor: "363500",
    commissions: {
      accruedAmountMinor: empty ? "0" : "10000",
      paidAmountMinor: empty ? "0" : "4000",
      pendingAmountMinor: empty ? "0" : "6000",
    },
    checksInPortfolioAmountMinor: empty ? "0" : "25000",
    withholdingsAmountMinor: empty ? "0" : "3000",
    economicExpenseAmountMinor: empty ? "0" : "18000",
    paidAmountMinor: empty ? "0" : "5000",
    payableOpenAmountMinor: "15100",
    cashAccounts: [
      {
        accountId: "77777777-7777-4777-8777-777777777777",
        name: "Banco reservado",
        kind: "bank",
        includedInCash: false,
        balanceMinor: "55000",
      },
      {
        accountId: "66666666-6666-4666-8666-666666666666",
        name: "Efectivo local",
        kind: "cash",
        includedInCash: true,
        balanceMinor: "150000",
      },
    ],
    cashIncludedAmountMinor: "150000",
    estimatedVat: {
      basis: "uninvoiced_sales",
      debitAmountMinor: empty ? "0" : "63000",
      creditAmountMinor: empty ? "0" : "2100",
      netAmountMinor: empty ? "0" : "60900",
    },
    partnerWithdrawalsAmountMinor: empty ? "0" : "20000",
    partnerWithdrawalsUsdAmountMinor: empty ? "0" : "2000",
    partnerWithdrawalsMissingQuoteCount: empty ? 0 : 1,
    pendingReviewCount: 1,
    pendingProposalCount: 2,
  };
}

function seller(): OperationalDashboard {
  return {
    currency: "ARS",
    from: "2026-12-01",
    to: "2026-12-09",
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
  };
}
