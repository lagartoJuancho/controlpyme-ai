// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import type { CatalogAccount, CatalogParty, LoadResult } from "../catalog/types.js";
import { TreasuryPanel } from "./TreasuryPanel.js";
import type {
  OpeningInput,
  OpeningRow,
  TransferInput,
  TreasurySession,
  WithdrawalInput,
} from "./types.js";

const CASH = "66666666-6666-4666-8666-666666666666";
const BANK = "77777777-7777-4777-8777-777777777777";
const CANJE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const PARTNER = "55555555-5555-4555-8555-555555555555";

const cash: CatalogAccount = {
  accountId: CASH,
  name: "Caja",
  kind: "cash",
  currency: "ARS",
  includedInCash: true,
  movesCash: true,
  status: "active",
};
const bank: CatalogAccount = {
  ...cash,
  accountId: BANK,
  name: "Banco",
  kind: "bank",
};
const canje: CatalogAccount = {
  ...cash,
  accountId: CANJE,
  name: "Canje",
  kind: "canje",
  includedInCash: false,
  movesCash: false,
};
const partner: CatalogParty = {
  partyId: PARTNER,
  displayName: "Socio Norte",
  taxId: null,
  status: "active",
};
const opening: OpeningRow = {
  openingBalanceId: "88888888-8888-4888-8888-888888888888",
  financialAccountId: CASH,
  amountMinor: "100000",
  currency: "ARS",
  balanceDate: "2026-11-15",
  provenance: "arqueo de noviembre",
  countedAsPeriodIncome: false,
};

const ok = async <T,>(data: T): Promise<LoadResult<T>> => ({ status: "ok", data });
const empty = async () => ok([]);
const session =
  (role: "ADMIN" | "OPERATOR" | "OWNER" | "SELLER"): (() => Promise<TreasurySession>) =>
  async () => ({ status: "ready", role, csrfToken: "csrf" });

describe("treasury panel", () => {
  beforeEach(() => {
    cleanup();
  });

  it("sends the cutoff date the operator chose and reuses the idempotency key", async () => {
    const seen: OpeningInput[] = [];
    render(
      <TreasuryPanel
        loadOpenings={() => ok([])}
        loadWithdrawals={empty}
        loadTransfers={empty}
        loadPartners={() => ok([])}
        loadAccounts={() => ok([cash, canje])}
        session={session("OPERATOR")}
        recordOpening={async (_csrf, input) => {
          seen.push(input);
          return "error";
        }}
        recordWithdrawal={async () => "error"}
        recordTransfer={async () => "error"}
      />,
    );
    const form = await screen.findByRole("group", { name: "Saldo inicial" });
    expect(within(form).queryByRole("option", { name: "Canje" })).not.toBeInTheDocument();
    fireEvent.change(within(form).getByRole("combobox", { name: "Cuenta" }), {
      target: { value: CASH },
    });
    fireEvent.change(within(form).getByRole("textbox", { name: "Importe" }), {
      target: { value: "1.000,00" },
    });
    fireEvent.change(within(form).getByLabelText("Fecha de corte"), {
      target: { value: "2026-11-15" },
    });
    fireEvent.change(within(form).getByRole("textbox", { name: "Procedencia" }), {
      target: { value: "arqueo de noviembre" },
    });
    fireEvent.submit(form);
    await waitFor(() => expect(seen).toHaveLength(1));
    fireEvent.submit(form);
    await waitFor(() => expect(seen).toHaveLength(2));
    expect(seen[0]?.idempotencyKey).toBe(seen[1]?.idempotencyKey);
    expect(seen[0]).toMatchObject({
      financialAccountId: CASH,
      amountMinor: "100000",
      balanceDate: "2026-11-15",
      currency: "ARS",
      provenance: "arqueo de noviembre",
    });
  });

  it("withdraws from cash and hides the forms from a seller", async () => {
    const saved: WithdrawalInput[] = [];
    const transfers: TransferInput[] = [];
    const { unmount } = render(
      <TreasuryPanel
        loadOpenings={() => ok([opening])}
        loadWithdrawals={() =>
          ok([
            {
              withdrawalId: "99999999-9999-4999-8999-999999999999",
              partnerPartyId: PARTNER,
              financialAccountId: CASH,
              amountMinor: "15000",
              currency: "ARS",
              withdrawalDate: "2026-12-09",
              reference: null,
              blueRateArsPerUsd: null,
              usdAmountMinor: null,
            },
          ])
        }
        loadTransfers={empty}
        loadPartners={() => ok([partner])}
        loadAccounts={() => ok([cash, bank])}
        session={session("ADMIN")}
        recordOpening={async () => "error"}
        recordWithdrawal={async (_csrf, input) => {
          saved.push(input);
          return "ok";
        }}
        recordTransfer={async (_csrf, input) => {
          transfers.push(input);
          return "ok";
        }}
      />,
    );
    expect(await screen.findByText(/arqueo de noviembre/)).toBeInTheDocument();
    const withdrawals = screen.getByRole("table", { name: "Retiros de socios" });
    expect(
      within(withdrawals).getByRole("row", {
        name: /09\/12\/2026 Socio Norte Caja — \$ 150,00 Sin cotización/,
      }),
    ).toBeInTheDocument();
    const form = screen.getByRole("group", { name: "Retiro de socio" });
    fireEvent.change(within(form).getByRole("combobox", { name: "Socio" }), {
      target: { value: PARTNER },
    });
    fireEvent.change(within(form).getByRole("combobox", { name: "Cuenta" }), {
      target: { value: CASH },
    });
    fireEvent.change(within(form).getByRole("textbox", { name: "Importe" }), {
      target: { value: "150,00" },
    });
    expect(within(form).getByText("sin cotización")).toBeInTheDocument();
    fireEvent.change(within(form).getByRole("textbox", { name: "Cotización dólar blue" }), {
      target: { value: "1.450" },
    });
    expect(within(form).getByText("Equivalente US$ 0,10")).toBeInTheDocument();
    fireEvent.submit(form);
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0]).toMatchObject({
      partnerPartyId: PARTNER,
      financialAccountId: CASH,
      amountMinor: "15000",
      currency: "ARS",
      blueRateArsPerUsd: "1450",
    });
    const transfer = screen.getByRole("group", { name: "Transferir" });
    fireEvent.change(within(transfer).getByRole("combobox", { name: "Desde" }), {
      target: { value: CASH },
    });
    fireEvent.change(within(transfer).getByRole("combobox", { name: "Hacia" }), {
      target: { value: CASH },
    });
    fireEvent.change(within(transfer).getByRole("textbox", { name: "Importe" }), {
      target: { value: "200,00" },
    });
    fireEvent.submit(transfer);
    expect(transfers).toHaveLength(0);
    expect(within(transfer).getByText("Revisá los datos.")).toBeInTheDocument();
    fireEvent.change(within(transfer).getByRole("combobox", { name: "Hacia" }), {
      target: { value: BANK },
    });
    fireEvent.submit(transfer);
    await waitFor(() => expect(transfers).toHaveLength(1));
    expect(transfers[0]).toMatchObject({
      sourceAccountId: CASH,
      destinationAccountId: BANK,
      amountMinor: "20000",
      currency: "ARS",
    });
    unmount();

    render(
      <TreasuryPanel
        loadOpenings={() => ok([opening])}
        loadWithdrawals={empty}
        loadTransfers={empty}
        loadPartners={() => ok([partner])}
        loadAccounts={() => ok([cash])}
        session={session("SELLER")}
        recordOpening={async () => "error"}
        recordWithdrawal={async () => "error"}
        recordTransfer={async () => "error"}
      />,
    );
    expect(await screen.findByText(/arqueo de noviembre/)).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Saldo inicial" })).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Retiro de socio" })).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Transferir" })).not.toBeInTheDocument();
  });
});
