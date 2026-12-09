// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import type { CatalogAccount, CatalogParty, CatalogSeller, LoadResult } from "../catalog/types.js";
import { SalesBoard } from "./SalesBoard.js";
import type { CollectionInput, ConfirmedSaleRow, SalesSession } from "./types.js";

const CUSTOMER = "55555555-5555-4555-8555-555555555555";
const SELLER = "44444444-4444-4444-8444-444444444444";
const SALE = "88888888-8888-4888-8888-888888888888";
const CASH = "66666666-6666-4666-8666-666666666666";
const CANJE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

const customer: CatalogParty = {
  partyId: CUSTOMER,
  displayName: "Ana",
  taxId: null,
  status: "active",
};
const seller: CatalogSeller = { ...customer, partyId: SELLER, displayName: "Luis", userId: null };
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
  accountId: CANJE,
  name: "Canje clientes",
  kind: "canje",
  currency: "ARS",
  includedInCash: false,
  movesCash: false,
  status: "active",
};

const sale: ConfirmedSaleRow = {
  saleId: SALE,
  customerPartyId: CUSTOMER,
  sellerPartyId: SELLER,
  description: "Mesada",
  saleDate: "2026-12-09",
  dueDate: "2026-12-20",
  currency: "ARS",
  netAmountMinor: "100000",
  vatAmountMinor: "21000",
  totalAmountMinor: "121000",
  collectionState: "pending",
  receivableOpenAmountMinor: "121000",
};

const ok = async <T,>(data: T): Promise<LoadResult<T>> => ({ status: "ok", data });
const session =
  (role: "ADMIN" | "SELLER"): (() => Promise<SalesSession>) =>
  async () => ({ status: "ready", role, csrfToken: "csrf" });

describe("sales board", () => {
  beforeEach(() => {
    cleanup();
  });

  it("keeps the idempotency key when the same confirmed sale fails and is sent again", async () => {
    const keys: string[] = [];
    render(
      <SalesBoard
        loadSales={() => ok([])}
        loadCustomers={() => ok([customer])}
        loadSellers={() => ok([seller])}
        loadAccounts={() => ok([])}
        session={session("ADMIN")}
        confirmSale={async (_csrf, input) => {
          keys.push(input.idempotencyKey);
          expect(input.netAmountMinor).toBe("100000");
          expect(input.customerPartyId).toBe(CUSTOMER);
          expect(input.sellerPartyId).toBe(SELLER);
          return "error";
        }}
        recordCollection={async () => "error"}
      />,
    );
    const form = await screen.findByRole("group", { name: "Confirmar venta" });
    fireEvent.change(within(form).getByRole("combobox", { name: "Cliente" }), {
      target: { value: CUSTOMER },
    });
    fireEvent.change(within(form).getByRole("combobox", { name: "Vendedor" }), {
      target: { value: SELLER },
    });
    fireEvent.change(within(form).getByRole("textbox", { name: "Descripción" }), {
      target: { value: "Mesada" },
    });
    fireEvent.change(within(form).getByRole("textbox", { name: "Neto" }), {
      target: { value: "1.000,00" },
    });
    fireEvent.submit(form);
    await waitFor(() => expect(keys).toHaveLength(1));
    fireEvent.submit(form);
    await waitFor(() => expect(keys).toHaveLength(2));
    expect(keys[0]).toBe(keys[1]);
    expect(screen.getByText("No pudimos guardar.")).toBeInTheDocument();
  });

  it("lets a seller collect an own sale in full and hides confirmation", async () => {
    const saved: CollectionInput[] = [];
    render(
      <SalesBoard
        loadSales={() => ok([sale])}
        loadCustomers={() => ok([customer])}
        loadSellers={() => ok([seller])}
        loadAccounts={() => ok([cash, canje])}
        session={session("SELLER")}
        confirmSale={async () => "error"}
        recordCollection={async (_csrf, input) => {
          saved.push(input);
          return "ok";
        }}
      />,
    );
    expect(await screen.findByText("Mesada")).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Confirmar venta" })).not.toBeInTheDocument();
    expect(screen.getAllByText("$ 1.210,00").length).toBeGreaterThan(0);
    const form = await screen.findByRole("group", { name: "Cobrar" });
    expect(
      within(form).queryByRole("textbox", { name: "Aplicar a la venta" }),
    ).not.toBeInTheDocument();
    fireEvent.change(within(form).getByRole("combobox", { name: "Venta" }), {
      target: { value: SALE },
    });
    fireEvent.change(within(form).getByRole("combobox", { name: "Cuenta" }), {
      target: { value: CASH },
    });
    fireEvent.change(within(form).getByRole("textbox", { name: "Importe" }), {
      target: { value: "1.210,00" },
    });
    fireEvent.submit(form);
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0]).toMatchObject({
      customerPartyId: CUSTOMER,
      financialAccountId: CASH,
      amountMinor: "121000",
      currency: "ARS",
      allocations: [{ saleId: SALE, amountMinor: "121000" }],
    });
  });

  it("keeps a canje collection fully applied and out of cash", async () => {
    const saved: CollectionInput[] = [];
    render(
      <SalesBoard
        loadSales={() => ok([sale])}
        loadCustomers={() => ok([customer])}
        loadSellers={() => ok([seller])}
        loadAccounts={() => ok([canje])}
        session={session("ADMIN")}
        confirmSale={async () => "error"}
        recordCollection={async (_csrf, input) => {
          saved.push(input);
          return "ok";
        }}
      />,
    );
    const form = await screen.findByRole("group", { name: "Cobrar" });
    fireEvent.change(within(form).getByRole("combobox", { name: "Cuenta" }), {
      target: { value: CANJE },
    });
    expect(
      within(form).getByText("El canje cancela la deuda y no entra en la caja."),
    ).toBeInTheDocument();
    expect(
      within(form).queryByRole("textbox", { name: "Aplicar a la venta" }),
    ).not.toBeInTheDocument();
    fireEvent.change(within(form).getByRole("combobox", { name: "Venta" }), {
      target: { value: SALE },
    });
    fireEvent.change(within(form).getByRole("textbox", { name: "Importe" }), {
      target: { value: "1210,00" },
    });
    fireEvent.submit(form);
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0]?.allocations[0]?.amountMinor).toBe(saved[0]?.amountMinor);
  });
});
