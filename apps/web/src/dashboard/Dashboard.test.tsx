// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { Dashboard } from "./Dashboard.js";
import type { OperationalDashboard } from "./load.js";

const today = "2026-12-09";

describe("Dashboard", () => {
  beforeEach(() => {
    cleanup();
  });

  it("opens on the current month and can switch to today", async () => {
    const ranges: string[] = [];
    render(
      <Dashboard
        today={today}
        load={(from, to) => {
          ranges.push(`${from}:${to}`);
          return Promise.resolve({ status: "ok", data: workspace(from, to) });
        }}
      />,
    );
    expect(await screen.findByText("$ 3.000,00")).toBeInTheDocument();
    expect(screen.getByText(/US\$ 20,00/)).toBeInTheDocument();
    expect(screen.getByText(/1 sin cotización/)).toBeInTheDocument();
    expect(screen.getAllByText("IVA estimado").length).toBeGreaterThan(0);
    expect(
      screen.getByText(
        "No es una obligación fiscal confirmada. El débito es el IVA de ventas todavía sin facturar.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Revisar" })).toHaveAttribute(
      "href",
      "/comprobantes?tab=revisar",
    );
    expect(screen.getByText("Banco")).toBeInTheDocument();
    expect(screen.getByText("No")).toBeInTheDocument();
    const checks = screen.getByRole("region", { name: "Cheques por cobrar" });
    expect(within(checks).getByText("$ 250,00")).toBeInTheDocument();
    expect(within(checks).getByText("En cartera · no suma a Caja total")).toBeInTheDocument();
    expect(within(checks).getByRole("link", { name: "Ver cheques" })).toHaveAttribute(
      "href",
      "/tesoreria?tab=cheques",
    );
    const cash = screen.getByRole("region", { name: "Caja total" });
    expect(within(cash).getByText("$ 1.500,00")).toBeInTheDocument();
    expect(within(cash).queryByText("$ 250,00")).not.toBeInTheDocument();
    expect(screen.queryByText("$ 1.750,00")).not.toBeInTheDocument();
    expect(ranges).toEqual(["2026-12-01:2026-12-09"]);

    expect(screen.getByRole("radio", { name: "Este mes" })).toHaveAttribute("aria-checked", "true");
    fireEvent.click(screen.getByRole("radio", { name: "Hoy" }));
    expect(
      await screen.findByRole("button", { name: /del 09\/12\/2026 al 09\/12\/2026/ }),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole("region", { name: "Cheques por cobrar" })).getByText("$ 0,00"),
    ).toBeInTheDocument();
    expect(ranges).toEqual(["2026-12-01:2026-12-09", "2026-12-09:2026-12-09"]);
    expect(screen.getByRole("radio", { name: "Hoy" })).toHaveAttribute("aria-checked", "true");

    fireEvent.change(screen.getByLabelText("Desde"), { target: { value: "2026-12-05" } });
    expect(
      await screen.findByRole("button", { name: /del 05\/12\/2026 al 09\/12\/2026/ }),
    ).toBeInTheDocument();
    expect(ranges.at(-1)).toBe("2026-12-05:2026-12-09");
    expect(screen.getByRole("radio", { name: "Hoy" })).toHaveAttribute("aria-checked", "false");
    expect(screen.getByRole("radio", { name: "Este mes" })).toHaveAttribute(
      "aria-checked",
      "false",
    );
  });

  it("shows a failed read", async () => {
    render(<Dashboard today={today} load={() => Promise.resolve({ status: "error" })} />);
    expect(await screen.findByText("No pudimos cargar los datos.")).toBeInTheDocument();
  });

  it("hides company figures from a seller", async () => {
    render(
      <Dashboard today={today} load={() => Promise.resolve({ status: "ok", data: seller() })} />,
    );
    expect(
      await screen.findByText(
        "Ves tus ventas, los cobros imputados a esas ventas y tus comisiones.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver comisiones" })).toHaveAttribute(
      "href",
      "/comisiones",
    );
    expect(screen.queryByText("Gastos")).not.toBeInTheDocument();
    expect(screen.queryByText("IVA estimado")).not.toBeInTheDocument();
    expect(screen.queryByText("Caja total")).not.toBeInTheDocument();
    expect(screen.queryByText("Caja por cuenta")).not.toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    const checks = screen.getByRole("region", { name: "Cheques por cobrar" });
    expect(within(checks).getByText("$ 80,00")).toBeInTheDocument();
    expect(within(checks).getByRole("link", { name: "Ver cheques" })).toHaveAttribute(
      "href",
      "/tesoreria?tab=cheques",
    );
  });
});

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
