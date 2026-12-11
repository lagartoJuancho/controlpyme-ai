// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { CatalogAccount } from "../catalog/types.js";
import { chooseOption } from "../testing/ui.js";
import { ChecksPanel } from "./ChecksPanel.js";
import type { ClearInput, ReceivedCheckRow } from "./types.js";

const CHECK = "88888888-8888-4888-8888-888888888888";
const BANK = "66666666-6666-4666-8666-666666666666";

const row: ReceivedCheckRow = {
  checkId: CHECK,
  collectionId: "77777777-7777-4777-8777-777777777777",
  customerName: "Cliente",
  sellerName: "Ada",
  saleLabel: "Mesada",
  checkNumber: "5544",
  issuerBank: "Nación",
  dueDate: "2026-12-20",
  amountMinor: "100000",
  withholdingAmountMinor: "21000",
  withholdingKind: "iibb",
  receivableAppliedAmountMinor: "121000",
  status: "deposited",
  clearedFinancialAccountId: null,
};

const bank: CatalogAccount = {
  accountId: BANK,
  name: "Banco Nación",
  kind: "bank",
  currency: "ARS",
  includedInCash: true,
  movesCash: true,
  status: "active",
};

describe("ChecksPanel", () => {
  beforeEach(() => {
    cleanup();
  });

  it("shows a seller their check and no actions", async () => {
    render(
      <ChecksPanel
        loadChecks={async () => ({ status: "ok", data: [row] })}
        loadAccounts={async () => ({ status: "ok", data: [bank] })}
        session={async () => ({ status: "ready", role: "SELLER", csrfToken: "csrf" })}
      />,
    );
    expect(await screen.findByText("Ada")).toBeInTheDocument();
    expect(screen.getAllByText("Depositado").length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: "Acreditar" })).not.toBeInTheDocument();
  });

  it("lets an operator clear a deposited check into a bank", async () => {
    const cleared: ClearInput[] = [];
    render(
      <ChecksPanel
        loadChecks={async () => ({ status: "ok", data: [row] })}
        loadAccounts={async () => ({ status: "ok", data: [bank] })}
        session={async () => ({ status: "ready", role: "OPERATOR", csrfToken: "csrf" })}
        clear={async (_csrf, input) => {
          cleared.push(input);
          return "ok";
        }}
      />,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Acreditar" }));
    const confirm = screen.getByRole("button", { name: "Confirmar acreditación" });
    expect(confirm).toBeDisabled();
    expect(screen.getByRole("dialog", { name: "Acreditar cheque" })).toBeInTheDocument();
    chooseOption(screen.getByRole("combobox", { name: "Cuenta para acreditar" }), "Banco Nación");
    expect(confirm).toBeEnabled();
    fireEvent.click(confirm);
    await waitFor(() => expect(cleared).toHaveLength(1));
    expect(cleared[0]).toMatchObject({ checkId: CHECK, financialAccountId: BANK });
    expect(cleared[0]?.idempotencyKey).toEqual(expect.any(String));
  });
});
