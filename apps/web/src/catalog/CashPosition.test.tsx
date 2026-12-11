// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { CashPosition } from "./CashPosition.js";
import type { CashView } from "./types.js";

const view: CashView = {
  accounts: {
    status: "ok",
    data: [
      {
        accountId: "cash",
        name: "Caja chica",
        kind: "cash",
        currency: "ARS",
        includedInCash: true,
        movesCash: true,
        status: "active",
      },
      {
        accountId: "bank",
        name: "Banco afuera",
        kind: "bank",
        currency: "ARS",
        includedInCash: false,
        movesCash: true,
        status: "active",
      },
    ],
  },
  balances: {
    status: "ok",
    data: [
      { accountId: "cash", balanceMinor: "100000" },
      { accountId: "bank", balanceMinor: "50000" },
    ],
  },
  cash: { status: "ok", data: { balanceMinor: "100000" } },
};

describe("CashPosition", () => {
  beforeEach(() => {
    cleanup();
  });

  it("shows consolidated cash and each account balance in pesos", async () => {
    render(<CashPosition load={async () => view} />);
    expect(await screen.findAllByText("$ 1.000,00")).toHaveLength(2);
    expect(screen.getByText("Caja consolidada")).toBeInTheDocument();
    expect(screen.getByText("Caja chica")).toBeInTheDocument();
    expect(screen.getByText("Efectivo")).toBeInTheDocument();
    expect(screen.getByText("$ 500,00")).toBeInTheDocument();
    expect(screen.getByText("Banco afuera")).toBeInTheDocument();
    expect(screen.getAllByText("No").length).toBeGreaterThan(0);
  });

  it("shows portfolio checks beside the accounts and keeps them out of consolidated cash", async () => {
    render(
      <CashPosition
        showMovements={false}
        load={async () => view}
        loadChecks={async () => ({
          status: "ok",
          data: [
            {
              checkId: "cheque",
              collectionId: "cobro",
              customerName: "Ana",
              sellerName: "Luis",
              saleLabel: "Mesada",
              checkNumber: "100",
              issuerBank: "Nación",
              dueDate: "2026-12-20",
              amountMinor: "40000",
              withholdingAmountMinor: "0",
              withholdingKind: null,
              receivableAppliedAmountMinor: "40000",
              status: "in_portfolio",
              clearedFinancialAccountId: null,
            },
          ],
        })}
      />,
    );
    const cash = await screen.findByRole("region", { name: "Caja consolidada" });
    expect(within(cash).getByText("$ 1.000,00")).toBeInTheDocument();
    expect(within(cash).getByText("No incluye cheques en cartera.")).toBeInTheDocument();
    expect(within(cash).queryByText("$ 400,00")).not.toBeInTheDocument();
    const checks = screen.getByRole("region", { name: "Cheques por cobrar" });
    expect(within(checks).getByText("$ 400,00")).toBeInTheDocument();
    expect(within(checks).getByText("En cartera · no suma a Caja total")).toBeInTheDocument();
    expect(within(checks).getByRole("link", { name: "Ver cheques" })).toHaveAttribute(
      "href",
      "/tesoreria?tab=cheques",
    );
    expect(screen.queryByText("$ 1.400,00")).not.toBeInTheDocument();
  });

  it("shows an empty account list without inventing a balance", async () => {
    const empty: CashView = {
      accounts: { status: "ok", data: [] },
      balances: { status: "ok", data: [] },
      cash: { status: "ok", data: { balanceMinor: "0" } },
    };
    render(<CashPosition load={async () => empty} />);
    expect(await screen.findByText("Todavía no hay cuentas.")).toBeInTheDocument();
    expect(screen.getByText("$ 0,00")).toBeInTheDocument();
  });

  it("tells a seller the cash position is not available", async () => {
    const denied: CashView = {
      accounts: { status: "ok", data: view.accounts.status === "ok" ? view.accounts.data : [] },
      balances: { status: "forbidden" },
      cash: { status: "forbidden" },
    };
    render(<CashPosition load={async () => denied} />);
    expect(await screen.findByText("Caja chica")).toBeInTheDocument();
    expect(screen.getAllByText("No tenés permiso para ver este dato.").length).toBe(2);
    expect(screen.getAllByText("—").length).toBe(2);
    expect(screen.queryByText("$ 1.000,00")).not.toBeInTheDocument();
  });

  it("asks for a session when the read is unauthenticated", async () => {
    const denied: CashView = {
      accounts: { status: "unauthorized" },
      balances: { status: "unauthorized" },
      cash: { status: "unauthorized" },
    };
    render(<CashPosition load={async () => denied} />);
    // Two of the nine sections are the partner debt and the reimbursements inside Caja's TreasuryPanel.
    expect(await screen.findAllByText("Tenés que iniciar sesión.")).toHaveLength(9);
  });
});
