// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import type { CatalogAccount, LoadResult } from "../catalog/types.js";
import { optionNames } from "../testing/ui.js";
import { CommissionsPanel } from "./CommissionsPanel.js";
import type {
  CommissionSession,
  PaymentInput,
  RateInput,
  SaleCommission,
  SellerRate,
} from "./types.js";

const SELLER = "44444444-4444-4444-8444-444444444444";
const OTHER = "55555555-5555-4555-8555-555555555555";
const COMMISSION = "88888888-8888-4888-8888-888888888888";
const CASH = "66666666-6666-4666-8666-666666666666";

const ada: SellerRate = {
  sellerPartyId: SELLER,
  displayName: "Ada",
  commissionPercent: "10",
};
const nora: SellerRate = {
  sellerPartyId: OTHER,
  displayName: "Nora",
  commissionPercent: "0",
};
const row: SaleCommission = {
  saleCommissionId: COMMISSION,
  saleId: "99999999-9999-4999-8999-999999999999",
  saleDate: "2026-12-01",
  description: "Mesada",
  sellerPartyId: SELLER,
  sellerName: "Ada",
  netAmountMinor: "100000",
  commissionPercent: "10",
  accruedAmountMinor: "10000",
  paidAmountMinor: "0",
  pendingAmountMinor: "10000",
};
const cash: CatalogAccount = {
  accountId: CASH,
  name: "Caja",
  kind: "cash",
  currency: "ARS",
  includedInCash: true,
  movesCash: true,
  status: "active",
};
const canje: CatalogAccount = {
  ...cash,
  accountId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  name: "Canje",
  kind: "canje",
  includedInCash: false,
  movesCash: false,
};

const ok = async <T,>(data: T): Promise<LoadResult<T>> => ({ status: "ok", data });
const session =
  (role: "ADMIN" | "OPERATOR" | "OWNER" | "SELLER"): (() => Promise<CommissionSession>) =>
  async () => ({ status: "ready", role, csrfToken: "csrf" });

describe("commissions panel", () => {
  beforeEach(() => {
    cleanup();
  });

  it("lets an operator save a percent and pay part of one commission", async () => {
    const rates: RateInput[] = [];
    const payments: PaymentInput[] = [];
    render(
      <CommissionsPanel
        loadRates={() => ok([ada, nora])}
        loadCommissions={() => ok([row])}
        loadAccounts={() => ok([cash, canje])}
        session={session("OPERATOR")}
        saveRate={async (_csrf, input) => {
          rates.push(input);
          return "ok";
        }}
        savePayment={async (_csrf, input) => {
          payments.push(input);
          return "ok";
        }}
      />,
    );
    expect((await screen.findAllByText(/Mesada/)).length).toBeGreaterThan(0);
    expect(screen.getByText("$ 1.000,00")).toBeInTheDocument();
    expect(screen.getAllByText("$ 100,00").length).toBeGreaterThan(0);
    fireEvent.change(screen.getByLabelText("Porcentaje"), { target: { value: "10.5" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar porcentaje" }));
    expect(await screen.findByText(/Porcentaje guardado/)).toBeInTheDocument();
    expect(rates[0]).toMatchObject({ sellerPartyId: SELLER, commissionPercent: "10.5" });
    expect(rates[0]?.idempotencyKey).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    );

    expect(screen.getByRole("combobox", { name: "Comisión" })).toHaveTextContent("Ada · Mesada");
    expect(optionNames(screen.getByRole("combobox", { name: "Cuenta" }))).toEqual(["Caja"]);
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Importe"), { target: { value: "40,00" } });
    fireEvent.change(screen.getByLabelText("Fecha"), { target: { value: "2026-12-09" } });
    fireEvent.click(screen.getByRole("button", { name: "Registrar pago" }));
    expect(await screen.findByText(/Pago registrado/)).toBeInTheDocument();
    expect(payments[0]).toMatchObject({
      saleCommissionId: COMMISSION,
      financialAccountId: CASH,
      amountMinor: "4000",
      paymentDate: "2026-12-09",
      currency: "ARS",
    });
    expect(screen.queryByRole("option", { name: "Canje" })).not.toBeInTheDocument();
  });

  it("keeps the rate form away from a seller and an owner", async () => {
    const { unmount } = render(
      <CommissionsPanel
        loadRates={() => ok([ada])}
        loadCommissions={() => ok([row])}
        loadAccounts={() => ok([cash])}
        session={session("SELLER")}
        saveRate={async () => "forbidden"}
        savePayment={async () => "forbidden"}
      />,
    );
    expect((await screen.findAllByText("Ada")).length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: "Guardar porcentaje" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Registrar pago" })).not.toBeInTheDocument();
    unmount();

    render(
      <CommissionsPanel
        loadRates={() => ok([ada, nora])}
        loadCommissions={() => ok([row])}
        loadAccounts={() => ok([cash])}
        session={session("OWNER")}
        saveRate={async () => "forbidden"}
        savePayment={async () => "forbidden"}
      />,
    );
    expect(await screen.findByText("Nora")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Guardar porcentaje" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Registrar pago" })).not.toBeInTheDocument();
  });

  it("does not send a percent outside 0 to 100", async () => {
    const rates: RateInput[] = [];
    render(
      <CommissionsPanel
        loadRates={() => ok([ada])}
        loadCommissions={() => ok([])}
        loadAccounts={() => ok([])}
        session={session("ADMIN")}
        saveRate={async (_csrf, input) => {
          rates.push(input);
          return "ok";
        }}
        savePayment={async () => "error"}
      />,
    );
    expect(await screen.findByText("No hay comisiones devengadas.")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Porcentaje"), { target: { value: "100.01" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar porcentaje" }));
    expect(await screen.findByText(/hasta dos decimales/)).toBeInTheDocument();
    expect(rates).toEqual([]);
  });
});
