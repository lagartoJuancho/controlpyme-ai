// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import type { CatalogAccount, CatalogParty, LoadResult } from "../catalog/types.js";
import { chooseOption, optionNames } from "../testing/ui.js";
import { ExpenseBoard } from "./ExpenseBoard.js";
import type { ExpenseInput, ExpenseRow, ExpenseSession, PaymentInput } from "./types.js";

const SUPPLIER = "55555555-5555-4555-8555-555555555555";
const EXPENSE = "88888888-8888-4888-8888-888888888888";
const CASH = "66666666-6666-4666-8666-666666666666";
const CANJE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

const supplier: CatalogParty = {
  partyId: SUPPLIER,
  displayName: "Proveedor Sur",
  taxId: null,
  status: "active",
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
  accountId: CANJE,
  name: "Canje proveedores",
  kind: "canje",
  currency: "ARS",
  includedInCash: false,
  movesCash: false,
  status: "active",
};
const expense: ExpenseRow = {
  expenseId: EXPENSE,
  supplierPartyId: SUPPLIER,
  description: "Repuesto",
  category: null,
  expenseDate: "2026-12-09",
  currency: "ARS",
  invoiceKind: "A",
  vatComputable: true,
  netAmountMinor: "100000",
  vatAmountMinor: "21000",
  totalAmountMinor: "121000",
  economicAmountMinor: "100000",
  paymentState: "pending",
  payableOpenAmountMinor: "121000",
};

const ok = async <T,>(data: T): Promise<LoadResult<T>> => ({ status: "ok", data });
const session =
  (role: "ADMIN" | "OPERATOR" | "OWNER" | "SELLER"): (() => Promise<ExpenseSession>) =>
  async () => ({ status: "ready", role, csrfToken: "csrf" });

describe("expense board", () => {
  beforeEach(() => {
    cleanup();
  });

  it("keeps the idempotency key when the same invoice A fails and is sent again", async () => {
    const seen: ExpenseInput[] = [];
    render(
      <ExpenseBoard
        loadExpenses={() => ok([])}
        loadSuppliers={() => ok([supplier])}
        loadAccounts={() => ok([])}
        session={session("OPERATOR")}
        confirmExpense={async (_csrf, input) => {
          seen.push(input);
          return "error";
        }}
        recordPayment={async () => "error"}
      />,
    );
    const form = await screen.findByRole("group", { name: "Cargar gasto" });
    chooseOption(within(form).getByRole("combobox", { name: "Proveedor" }), "Proveedor Sur");
    fireEvent.change(within(form).getByRole("textbox", { name: "Descripción" }), {
      target: { value: "Repuesto" },
    });
    fireEvent.change(within(form).getByRole("textbox", { name: "Neto" }), {
      target: { value: "1.000,00" },
    });
    fireEvent.change(within(form).getByRole("textbox", { name: "IVA" }), {
      target: { value: "210,00" },
    });
    fireEvent.submit(form);
    await waitFor(() => expect(seen).toHaveLength(1));
    fireEvent.submit(form);
    await waitFor(() => expect(seen).toHaveLength(2));
    expect(seen[0]?.idempotencyKey).toBe(seen[1]?.idempotencyKey);
    expect(seen[0]?.expenseId).toBe(seen[1]?.expenseId);
    expect(seen[0]).toMatchObject({
      supplierPartyId: SUPPLIER,
      invoiceKind: "A",
      netAmountMinor: "100000",
      vatAmountMinor: "21000",
      currency: "ARS",
    });
    expect(seen[0]?.totalAmountMinor).toBeUndefined();
    expect(screen.getByText("No pudimos guardar.")).toBeInTheDocument();
  });

  it("sends invoice C as a total and pays part of an open expense from cash", async () => {
    const expenses: ExpenseInput[] = [];
    const payments: PaymentInput[] = [];
    render(
      <ExpenseBoard
        loadExpenses={() => ok([expense])}
        loadSuppliers={() => ok([supplier])}
        loadAccounts={() => ok([cash, canje])}
        session={session("ADMIN")}
        confirmExpense={async (_csrf, input) => {
          expenses.push(input);
          return "ok";
        }}
        recordPayment={async (_csrf, input) => {
          payments.push(input);
          return "ok";
        }}
      />,
    );
    const form = await screen.findByRole("group", { name: "Cargar gasto" });
    const invoice = within(form).getByRole("radiogroup", { name: "Factura" });
    fireEvent.click(within(invoice).getByRole("radio", { name: "C" }));
    expect(within(invoice).getByRole("radio", { name: "C" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    expect(within(form).queryByRole("textbox", { name: "Neto" })).not.toBeInTheDocument();
    expect(within(form).queryByRole("textbox", { name: "IVA" })).not.toBeInTheDocument();
    chooseOption(within(form).getByRole("combobox", { name: "Proveedor" }), "Proveedor Sur");
    fireEvent.change(within(form).getByRole("textbox", { name: "Descripción" }), {
      target: { value: "Flete" },
    });
    fireEvent.change(within(form).getByRole("textbox", { name: "Total" }), {
      target: { value: "800,00" },
    });
    fireEvent.submit(form);
    await waitFor(() => expect(expenses).toHaveLength(1));
    expect(expenses[0]).toMatchObject({
      invoiceKind: "C",
      totalAmountMinor: "80000",
    });
    expect(expenses[0]?.netAmountMinor).toBeUndefined();

    const pay = screen.getByRole("group", { name: "Pagar" });
    expect(optionNames(within(pay).getByRole("combobox", { name: "Cuenta" }))).toEqual(["Caja"]);
    chooseOption(within(pay).getByRole("combobox", { name: "Gasto" }), "Repuesto");
    expect(within(pay).getByRole("textbox", { name: "Importe" })).toHaveValue("1.210,00");
    chooseOption(within(pay).getByRole("combobox", { name: "Cuenta" }), "Caja");
    fireEvent.change(within(pay).getByRole("textbox", { name: "Importe" }), {
      target: { value: "1.210,00" },
    });
    fireEvent.change(within(pay).getByRole("textbox", { name: "Aplicar al gasto" }), {
      target: { value: "500,00" },
    });
    fireEvent.submit(pay);
    await waitFor(() => expect(payments).toHaveLength(1));
    expect(payments[0]).toMatchObject({
      supplierPartyId: SUPPLIER,
      financialAccountId: CASH,
      amountMinor: "121000",
      currency: "ARS",
      allocations: [{ expenseId: EXPENSE, amountMinor: "50000" }],
    });
  });

  it("hides the expense and payment forms from a seller", async () => {
    render(
      <ExpenseBoard
        loadExpenses={() => ok([expense])}
        loadSuppliers={() => ok([supplier])}
        loadAccounts={() => ok([cash])}
        session={session("SELLER")}
        confirmExpense={async () => "error"}
        recordPayment={async () => "error"}
      />,
    );
    expect(await screen.findByText("Repuesto")).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Cargar gasto" })).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Pagar" })).not.toBeInTheDocument();
  });
});
