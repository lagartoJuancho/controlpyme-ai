// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import type { CatalogAccount, CatalogParty, LoadResult } from "../catalog/types.js";
import { chooseOption, optionNames } from "../testing/ui.js";
import { ExpenseBoard } from "./ExpenseBoard.js";
import type {
  ExpenseInput,
  ExpenseRow,
  ExpenseSession,
  MonthlyRecurring,
  PaymentInput,
  RecurringTemplate,
  RecurringTemplateInput,
} from "./types.js";

const SUPPLIER = "55555555-5555-4555-8555-555555555555";
const EXPENSE = "88888888-8888-4888-8888-888888888888";
const TEMPLATE = "12121212-1212-4121-8121-121212121212";
const INTERNET = "13131313-1313-4131-8131-131313131313";
const FIXED_EXPENSE = "14141414-1414-4141-8141-141414141414";
const CASH = "66666666-6666-4666-8666-666666666666";
const CANJE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const PARTNER = "77777777-7777-4777-8777-777777777777";

const supplier: CatalogParty = {
  partyId: SUPPLIER,
  displayName: "Proveedor Sur",
  taxId: null,
  status: "active",
};
const partner: CatalogParty = {
  partyId: PARTNER,
  displayName: "Socio Norte",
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
  costType: "variable",
  recurringTemplateId: null,
  paidByPartnerId: null,
  paidByPartnerName: null,
};
const partnerPaidExpense: ExpenseRow = {
  ...expense,
  expenseId: "99999999-9999-4999-8999-999999999991",
  description: "Flete de mercadería",
  paymentState: "paid_by_partner",
  payableOpenAmountMinor: "0",
  paidByPartnerId: PARTNER,
  paidByPartnerName: "Socio Norte",
};
const fixedExpense: ExpenseRow = {
  ...expense,
  expenseId: FIXED_EXPENSE,
  description: "Alquiler diciembre",
  costType: "fixed",
  recurringTemplateId: TEMPLATE,
};
const rentTemplate: RecurringTemplate = {
  templateId: TEMPLATE,
  name: "Alquiler oficina",
  category: "Alquiler",
  defaultSupplierPartyId: SUPPLIER,
  defaultSupplierName: "Proveedor Sur",
  expectedAmountMinor: "150000",
  active: true,
};
const internetTemplate: RecurringTemplate = {
  templateId: INTERNET,
  name: "Internet",
  category: null,
  defaultSupplierPartyId: null,
  defaultSupplierName: null,
  expectedAmountMinor: null,
  active: true,
};
const december: MonthlyRecurring = {
  year: 2026,
  month: 12,
  rows: [
    { ...rentTemplate, status: "missing", loadedAmountMinor: "0", expenses: [] },
    {
      ...internetTemplate,
      status: "loaded",
      loadedAmountMinor: "9000",
      expenses: [
        {
          expenseId: EXPENSE,
          expenseDate: "2026-12-03",
          description: "Internet diciembre",
          totalAmountMinor: "9000",
        },
      ],
    },
  ],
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
          return { outcome: "error" };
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
          return { outcome: "ok" };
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
        confirmExpense={async () => ({ outcome: "error" })}
        recordPayment={async () => "error"}
      />,
    );
    expect(await screen.findByText("Repuesto")).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Cargar gasto" })).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Pagar" })).not.toBeInTheDocument();
  });

  it("sends a fixed expense with its template and fills the supplier from the template", async () => {
    const seen: ExpenseInput[] = [];
    render(
      <ExpenseBoard
        loadExpenses={() => ok([])}
        loadSuppliers={() => ok([supplier])}
        loadAccounts={() => ok([cash])}
        loadTemplates={() => ok([rentTemplate, internetTemplate])}
        loadMonthly={async () => ok(december)}
        session={session("ADMIN")}
        confirmExpense={async (_csrf, input) => {
          seen.push(input);
          return { outcome: "ok" };
        }}
        recordPayment={async () => "error"}
      />,
    );
    const form = await screen.findByRole("group", { name: "Cargar gasto" });
    fireEvent.click(within(form).getByRole("radio", { name: "Fijo" }));
    chooseOption(
      within(form).getByRole("combobox", { name: "Plantilla de gasto fijo" }),
      "Alquiler oficina",
    );
    expect(within(form).getByRole("combobox", { name: "Proveedor" })).toHaveTextContent(
      "Proveedor Sur",
    );
    expect(within(form).getByRole("textbox", { name: "Descripción" })).toHaveValue(
      "Alquiler oficina",
    );
    fireEvent.click(within(form).getByRole("radio", { name: "C" }));
    fireEvent.change(within(form).getByRole("textbox", { name: "Total" }), {
      target: { value: "1.500,00" },
    });
    fireEvent.submit(form);
    await waitFor(() => expect(seen).toHaveLength(1));
    expect(seen[0]).toMatchObject({
      costType: "fixed",
      recurringTemplateId: TEMPLATE,
      supplierPartyId: SUPPLIER,
      invoiceKind: "C",
      totalAmountMinor: "150000",
    });
  });

  it("sends an expense a partner paid with that partner and no payable to the supplier", async () => {
    const seen: ExpenseInput[] = [];
    render(
      <ExpenseBoard
        loadExpenses={() => ok([])}
        loadSuppliers={() => ok([supplier])}
        loadPartners={() => ok([partner])}
        loadAccounts={() => ok([cash])}
        session={session("OPERATOR")}
        confirmExpense={async (_csrf, input) => {
          seen.push(input);
          return { outcome: "ok" };
        }}
        recordPayment={async () => "error"}
      />,
    );
    const form = await screen.findByRole("group", { name: "Cargar gasto" });
    chooseOption(within(form).getByRole("combobox", { name: "Proveedor" }), "Proveedor Sur");
    fireEvent.change(within(form).getByRole("textbox", { name: "Descripción" }), {
      target: { value: "Flete de mercadería" },
    });
    fireEvent.click(within(form).getByRole("radio", { name: "Un socio" }));
    chooseOption(within(form).getByRole("combobox", { name: "Socio que pagó" }), "Socio Norte");
    fireEvent.change(within(form).getByRole("textbox", { name: "Neto" }), {
      target: { value: "1.000,00" },
    });
    fireEvent.change(within(form).getByRole("textbox", { name: "IVA" }), {
      target: { value: "210,00" },
    });
    fireEvent.submit(form);
    await waitFor(() => expect(seen).toHaveLength(1));
    expect(seen[0]).toMatchObject({
      supplierPartyId: SUPPLIER,
      paidByPartnerPartyId: PARTNER,
      currency: "ARS",
      invoiceKind: "A",
    });
  });

  it("asks for the partner and keeps a company-paid expense without a partner", async () => {
    const seen: ExpenseInput[] = [];
    render(
      <ExpenseBoard
        loadExpenses={() => ok([])}
        loadSuppliers={() => ok([supplier])}
        loadPartners={() => ok([partner])}
        loadAccounts={() => ok([cash])}
        session={session("OPERATOR")}
        confirmExpense={async (_csrf, input) => {
          seen.push(input);
          return { outcome: "ok" };
        }}
        recordPayment={async () => "error"}
      />,
    );
    const form = await screen.findByRole("group", { name: "Cargar gasto" });
    chooseOption(within(form).getByRole("combobox", { name: "Proveedor" }), "Proveedor Sur");
    fireEvent.change(within(form).getByRole("textbox", { name: "Descripción" }), {
      target: { value: "Repuesto" },
    });
    fireEvent.click(within(form).getByRole("radio", { name: "Un socio" }));
    fireEvent.change(within(form).getByRole("textbox", { name: "Neto" }), {
      target: { value: "1.000,00" },
    });
    fireEvent.change(within(form).getByRole("textbox", { name: "IVA" }), {
      target: { value: "0,00" },
    });
    fireEvent.submit(form);
    expect(await screen.findByText("Elegí el socio que pagó.")).toBeInTheDocument();
    expect(seen).toHaveLength(0);
    fireEvent.click(within(form).getByRole("radio", { name: "La empresa" }));
    expect(within(form).queryByRole("combobox", { name: "Socio que pagó" })).toBeNull();
  });

  it("shows a partner-paid expense as paid by that partner in the expense table", async () => {
    render(
      <ExpenseBoard
        loadExpenses={() => ok([partnerPaidExpense, expense])}
        loadSuppliers={() => ok([supplier])}
        loadPartners={() => ok([partner])}
        loadAccounts={() => ok([cash])}
        session={session("OPERATOR")}
        confirmExpense={async () => ({ outcome: "ok" })}
        recordPayment={async () => "error"}
      />,
    );
    const row = (await screen.findByText("Pagado por Socio Norte")).closest("tr");
    expect(row).not.toBeNull();
    expect(row).not.toHaveTextContent("Pendiente");
  });

  it("filters the expenses by cost type", async () => {
    render(
      <ExpenseBoard
        layout="drawers"
        loadExpenses={() => ok([expense, fixedExpense])}
        loadSuppliers={() => ok([supplier])}
        loadAccounts={() => ok([cash])}
        loadTemplates={() => ok([rentTemplate])}
        loadMonthly={async () => ok(december)}
        session={session("ADMIN")}
      />,
    );
    const table = await screen.findByRole("table", { name: "Gastos" });
    expect(within(table).getByText("Repuesto")).toBeInTheDocument();
    expect(within(table).getByText("Alquiler diciembre")).toBeInTheDocument();
    chooseOption(screen.getByRole("combobox", { name: "Tipo de costo" }), "Fijos");
    expect(within(table).queryByText("Repuesto")).not.toBeInTheDocument();
    expect(within(table).getByText("Alquiler diciembre")).toBeInTheDocument();
    expect(within(table).getByText("Fijo")).toBeInTheDocument();
  });

  it("shows the monthly checklist and opens the expense form already set to a missing template", async () => {
    render(
      <ExpenseBoard
        layout="drawers"
        loadExpenses={() => ok([])}
        loadSuppliers={() => ok([supplier])}
        loadAccounts={() => ok([cash])}
        loadTemplates={() => ok([rentTemplate, internetTemplate])}
        loadMonthly={async () => ok(december)}
        session={session("ADMIN")}
      />,
    );
    fireEvent.click(await screen.findByRole("tab", { name: "Fijos del mes" }));
    const checklist = await screen.findByRole("table", { name: "Gastos fijos del mes" });
    const rows = within(checklist.querySelector("tbody") as HTMLElement);
    expect(rows.getByText("Falta cargar")).toBeInTheDocument();
    expect(rows.getByText("Cargado")).toBeInTheDocument();
    fireEvent.click(rows.getByRole("button", { name: "Cargar gasto" }));
    const dialog = await screen.findByRole("dialog", { name: "Nuevo gasto" });
    expect(within(dialog).getByRole("textbox", { name: "Descripción" })).toHaveValue(
      "Alquiler oficina",
    );
    expect(within(dialog).getByRole("radio", { name: "Fijo" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    expect(
      within(dialog).getByRole("combobox", { name: "Plantilla de gasto fijo" }),
    ).toHaveTextContent("Alquiler oficina");
    expect(within(dialog).getByRole("combobox", { name: "Proveedor" })).toHaveTextContent(
      "Proveedor Sur",
    );
  });

  it("creates a template with a client id and shows the reason the server gives when it refuses", async () => {
    const sent: Array<{ input: RecurringTemplateInput; mode: "create" | "update" }> = [];
    render(
      <ExpenseBoard
        layout="drawers"
        loadExpenses={() => ok([])}
        loadSuppliers={() => ok([supplier])}
        loadAccounts={() => ok([cash])}
        loadTemplates={() => ok([])}
        loadMonthly={async () => ok({ year: 2026, month: 12, rows: [] })}
        session={session("OPERATOR")}
        saveTemplate={async (_csrf, input, mode) => {
          sent.push({ input, mode });
          return {
            outcome: "error",
            message: "El proveedor predeterminado debe ser un proveedor activo.",
          };
        }}
      />,
    );
    fireEvent.click(await screen.findByRole("tab", { name: "Fijos del mes" }));
    fireEvent.click(await screen.findByRole("button", { name: "Nueva plantilla" }));
    const dialog = await screen.findByRole("dialog", { name: "Nueva plantilla" });
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Nombre" }), {
      target: { value: "Internet" },
    });
    fireEvent.submit(
      within(dialog).getByRole("group", { name: "Nueva plantilla" }).closest("form")!,
    );
    expect(
      await within(dialog).findByText("El proveedor predeterminado debe ser un proveedor activo."),
    ).toBeInTheDocument();
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      mode: "create",
      input: { name: "Internet", active: true },
    });
    expect(sent[0]?.input.templateId).toMatch(/^[0-9a-f-]{36}$/);
  });
});
