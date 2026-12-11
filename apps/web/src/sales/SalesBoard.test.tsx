// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import type { CatalogAccount, CatalogParty, CatalogSeller, LoadResult } from "../catalog/types.js";
import { chooseOption, optionNames } from "../testing/ui.js";
import { SalesBoard } from "./SalesBoard.js";
import type {
  CollectionInput,
  ConfirmedSaleRow,
  InvoiceRegistrationInput,
  ProposalInput,
  SaleProposalRow,
  SalesSession,
} from "./types.js";

const CUSTOMER = "55555555-5555-4555-8555-555555555555";
const SELLER = "44444444-4444-4444-8444-444444444444";
const SALE = "88888888-8888-4888-8888-888888888888";
const PROPOSAL = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const CASH = "66666666-6666-4666-8666-666666666666";
const CANJE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const PENDING_SALE = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const INFORMAL_SALE = "ffffffff-ffff-4fff-8fff-ffffffffffff";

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
  billingStatus: "invoiced",
  invoiceType: "A",
  invoicePointOfSale: 3,
  invoiceNumber: 1234,
  invoiceCae: null,
  collectionState: "pending",
  receivableOpenAmountMinor: "121000",
};

const pendingSale: ConfirmedSaleRow = {
  ...sale,
  saleId: PENDING_SALE,
  description: "Portón de chapa",
  billingStatus: "pending_invoice",
  invoiceType: null,
  invoicePointOfSale: null,
  invoiceNumber: null,
  invoiceCae: null,
};

const informalSale: ConfirmedSaleRow = {
  ...sale,
  saleId: INFORMAL_SALE,
  description: "Reparación sin factura",
  netAmountMinor: "50000",
  vatAmountMinor: "0",
  totalAmountMinor: "50000",
  receivableOpenAmountMinor: "50000",
  billingStatus: "no_invoice",
  invoiceType: null,
  invoicePointOfSale: null,
  invoiceNumber: null,
  invoiceCae: null,
};

const ok = async <T,>(data: T): Promise<LoadResult<T>> => ({ status: "ok", data });
const session =
  (role: "ADMIN" | "SELLER", sellerPartyId?: string): (() => Promise<SalesSession>) =>
  async () => ({
    status: "ready",
    role,
    csrfToken: "csrf",
    ...(sellerPartyId === undefined ? {} : { sellerPartyId }),
  });

const proposal: SaleProposalRow = {
  proposalId: PROPOSAL,
  status: "pending_review",
  currentVersion: 2,
  confirmedSaleId: null,
  createdByUserId: "11111111-1111-4111-8111-111111111111",
  customerPartyId: CUSTOMER,
  sellerPartyId: SELLER,
  description: "Portón",
  saleDate: "2026-12-09",
  dueDate: "2026-12-20",
  expectedCashDate: "2026-12-20",
  currency: "ARS",
  netAmountMinor: "100000",
};

describe("sales board", () => {
  beforeEach(() => {
    cleanup();
  });

  it("keeps the idempotency key when the same confirmed sale fails and is sent again", async () => {
    const keys: string[] = [];
    render(
      <SalesBoard
        loadSales={() => ok([])}
        loadProposals={() => ok([])}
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
    chooseOption(within(form).getByRole("combobox", { name: "Cliente" }), "Ana");
    chooseOption(within(form).getByRole("combobox", { name: "Vendedor" }), "Luis");
    expect(within(form).getByRole("combobox", { name: "Cliente" })).toHaveTextContent("Ana");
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
        loadProposals={() => ok([])}
        loadCustomers={() => ok([customer])}
        loadSellers={() => ok([seller])}
        loadAccounts={() => ok([cash, canje])}
        session={session("SELLER", SELLER)}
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
    chooseOption(within(form).getByRole("combobox", { name: "Venta" }), "Mesada");
    expect(optionNames(within(form).getByRole("combobox", { name: "Cuenta" }))).toEqual(["Caja"]);
    chooseOption(within(form).getByRole("combobox", { name: "Cuenta" }), "Caja");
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
        loadProposals={() => ok([])}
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
    const medium = within(form).getByRole("radiogroup", { name: "Medio" });
    expect(within(medium).getByRole("radio", { name: "Efectivo" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    fireEvent.click(within(medium).getByRole("radio", { name: "Canje" }));
    expect(within(medium).getByRole("radio", { name: "Canje" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    chooseOption(within(form).getByRole("combobox", { name: "Cuenta" }), "Canje clientes");
    expect(
      within(form).getByText("El canje cancela la deuda y no entra en la caja."),
    ).toBeInTheDocument();
    expect(
      within(form).queryByRole("textbox", { name: "Aplicar a la venta" }),
    ).not.toBeInTheDocument();
    chooseOption(within(form).getByRole("combobox", { name: "Venta" }), "Mesada");
    fireEvent.change(within(form).getByRole("textbox", { name: "Importe" }), {
      target: { value: "1210,00" },
    });
    fireEvent.submit(form);
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0]?.allocations[0]?.amountMinor).toBe(saved[0]?.amountMinor);
    expect(saved[0]?.financialAccountId).toBe(CANJE);
  });

  it("lets a seller load a sale and an admin confirm or reject the pending draft", async () => {
    const submitted: ProposalInput[] = [];
    render(
      <SalesBoard
        loadSales={() => ok([])}
        loadProposals={() => ok([])}
        loadCustomers={() => ok([customer])}
        loadSellers={() => ok([seller])}
        loadAccounts={() => ok([])}
        session={session("SELLER", SELLER)}
        submitProposal={async (_csrf, input) => {
          submitted.push(input);
          return "ok";
        }}
      />,
    );
    const form = await screen.findByRole("group", { name: "Cargar venta" });
    expect(within(form).queryByRole("combobox", { name: "Vendedor" })).not.toBeInTheDocument();
    expect(within(form).getByText("Vendedor: Luis")).toBeInTheDocument();
    chooseOption(within(form).getByRole("combobox", { name: "Cliente" }), "Ana");
    fireEvent.change(within(form).getByRole("textbox", { name: "Descripción" }), {
      target: { value: "Portón" },
    });
    fireEvent.change(within(form).getByRole("textbox", { name: "Neto" }), {
      target: { value: "1.000,00" },
    });
    fireEvent.submit(form);
    await waitFor(() => expect(submitted).toHaveLength(1));
    expect(submitted[0]).toMatchObject({
      sellerPartyId: SELLER,
      customerPartyId: CUSTOMER,
      netAmountMinor: "100000",
      currency: "ARS",
    });
    cleanup();

    const confirmed: Array<{ proposalId: string; expectedVersion: number }> = [];
    const rejected: string[] = [];
    render(
      <SalesBoard
        loadSales={() => ok([])}
        loadProposals={() => ok([proposal])}
        loadCustomers={() => ok([customer])}
        loadSellers={() => ok([seller])}
        loadAccounts={() => ok([])}
        session={session("ADMIN")}
        confirmProposal={async (_csrf, input) => {
          confirmed.push({ proposalId: input.proposalId, expectedVersion: input.expectedVersion });
          return "error";
        }}
        rejectProposal={async (_csrf, input) => {
          rejected.push(input.idempotencyKey);
          return "ok";
        }}
      />,
    );
    expect(
      await screen.findByRole("heading", { name: "Borradores pendientes" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Portón/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Confirmar" }));
    await waitFor(() => expect(confirmed).toHaveLength(1));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar" }));
    await waitFor(() => expect(confirmed).toHaveLength(2));
    expect(confirmed[0]).toEqual({ proposalId: PROPOSAL, expectedVersion: 2 });
    expect(confirmed[1]).toEqual(confirmed[0]);
    fireEvent.click(screen.getByRole("button", { name: "Eliminar" }));
    const dialog = screen.getByRole("alertdialog", { name: "¿Eliminar este borrador?" });
    expect(rejected).toHaveLength(0);
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(rejected).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Eliminar" }));
    fireEvent.click(screen.getByRole("button", { name: "Eliminar borrador" }));
    await waitFor(() => expect(rejected).toHaveLength(1));
  });

  it("previews net, VAT and total before confirming a sale", async () => {
    render(
      <SalesBoard
        loadSales={() => ok([])}
        loadProposals={() => ok([])}
        loadCustomers={() => ok([customer])}
        loadSellers={() => ok([seller])}
        loadAccounts={() => ok([])}
        session={session("ADMIN")}
      />,
    );
    const form = await screen.findByRole("group", { name: "Confirmar venta" });
    fireEvent.change(within(form).getByRole("textbox", { name: "Neto" }), {
      target: { value: "1.000,00" },
    });
    expect(within(form).getByText("$ 210,00")).toBeInTheDocument();
    expect(within(form).getByText("$ 1.210,00")).toBeInTheDocument();
  });

  it("lists what was collected and the checks in the collections tab", async () => {
    render(
      <SalesBoard
        layout="drawers"
        initialTab="cobros"
        loadSales={() =>
          ok([{ ...sale, collectionState: "partial", receivableOpenAmountMinor: "21000" }])
        }
        loadProposals={() => ok([])}
        loadCustomers={() => ok([customer])}
        loadSellers={() => ok([seller])}
        loadAccounts={() => ok([])}
        loadChecks={() =>
          ok([
            {
              checkId: "c",
              collectionId: "k",
              customerName: "Ana",
              sellerName: "Luis",
              saleLabel: "Mesada",
              checkNumber: "5544",
              issuerBank: "Nación",
              dueDate: "2026-12-20",
              amountMinor: "100000",
              withholdingAmountMinor: "0",
              withholdingKind: null,
              receivableAppliedAmountMinor: "100000",
              status: "in_portfolio",
              clearedFinancialAccountId: null,
            },
          ])
        }
        session={session("ADMIN")}
      />,
    );
    const collected = await screen.findByRole("table", { name: "Cobrado por venta" });
    expect(within(collected).getByText("09/12/2026")).toBeInTheDocument();
    expect(within(collected).getByText("$ 1.000,00")).toBeInTheDocument();
    const checks = await screen.findByRole("table", { name: "Cobros con cheque" });
    expect(within(checks).getByText("5544 · Nación")).toBeInTheDocument();
  });

  it("opens the sale and collection forms from drawers", async () => {
    render(
      <SalesBoard
        layout="drawers"
        loadSales={() => ok([sale])}
        loadProposals={() => ok([proposal])}
        loadCustomers={() => ok([customer])}
        loadSellers={() => ok([seller])}
        loadAccounts={() => ok([cash, canje])}
        session={session("ADMIN")}
      />,
    );
    expect(screen.queryByRole("group", { name: "Confirmar venta" })).not.toBeInTheDocument();
    fireEvent.click(await screen.findByRole("button", { name: "Nueva venta" }));
    expect(await screen.findByRole("dialog", { name: "Nueva venta" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Confirmar venta" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cerrar" }));
    fireEvent.click(screen.getByRole("tab", { name: /Borradores/ }));
    expect(await screen.findByText(/Portón/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Confirmadas" }));
    fireEvent.click(screen.getByRole("button", { name: "Cobrar" }));
    const collection = await screen.findByRole("group", { name: "Cobrar" });
    expect(within(collection).getByRole("group", { name: "Retenciones" })).toBeInTheDocument();
    expect(within(collection).getByRole("combobox", { name: "Venta" })).toHaveTextContent("Mesada");
    fireEvent.click(within(collection).getByRole("radio", { name: "Cheque" }));
    expect(within(collection).queryByRole("combobox", { name: "Cuenta" })).not.toBeInTheDocument();
    expect(within(collection).getByRole("textbox", { name: "Número" })).toBeInTheDocument();
    fireEvent.change(within(collection).getByRole("textbox", { name: "Importe" }), {
      target: { value: "100,00" },
    });
    expect(within(collection).getByText(/^Cancela \$/)).toBeInTheDocument();
    expect(within(collection).getByRole("button", { name: "Cancelar" })).toBeInTheDocument();
    expect(within(collection).getByText(/Queda en cartera/)).toBeInTheDocument();
  });
  it("shows the billing status next to the collection and filters by it", async () => {
    render(
      <SalesBoard
        layout="drawers"
        loadSales={() => ok([sale, pendingSale, informalSale])}
        loadProposals={() => ok([])}
        loadCustomers={() => ok([customer])}
        loadSellers={() => ok([seller])}
        loadAccounts={() => ok([cash])}
        session={session("ADMIN")}
      />,
    );
    const table = await screen.findByRole("table", { name: "Ventas confirmadas" });
    expect(within(table).getByText("Facturada")).toBeInTheDocument();
    expect(within(table).getByText("Pendiente de factura")).toBeInTheDocument();
    expect(within(table).getByText("Sin factura")).toBeInTheDocument();
    expect(within(table).getByText("Factura A 0003-00001234")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Registrar factura" })).toBeInTheDocument();

    chooseOption(screen.getByRole("combobox", { name: "Facturación" }), "Sin factura");
    expect(await screen.findByText("Reparación sin factura")).toBeInTheDocument();
    expect(screen.queryByText("Portón de chapa")).not.toBeInTheDocument();
    expect(screen.queryByText("Mesada")).not.toBeInTheDocument();

    chooseOption(screen.getByRole("combobox", { name: "Facturación" }), "Toda la facturación");
    chooseOption(screen.getByRole("combobox", { name: "Cobro" }), "Cobrada");
    expect(await screen.findByText("No hay ventas con esos filtros.")).toBeInTheDocument();
  });

  it("registers an invoice for a pending sale without touching its collection", async () => {
    const sent: InvoiceRegistrationInput[] = [];
    render(
      <SalesBoard
        layout="drawers"
        loadSales={() => ok([pendingSale])}
        loadProposals={() => ok([])}
        loadCustomers={() => ok([customer])}
        loadSellers={() => ok([seller])}
        loadAccounts={() => ok([cash])}
        session={session("ADMIN")}
        registerInvoice={async (_csrf, input) => {
          sent.push(input);
          return { outcome: "ok" };
        }}
      />,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Registrar factura" }));
    const dialog = await screen.findByRole("dialog", { name: "Registrar factura" });
    const invoice = within(dialog);
    fireEvent.change(invoice.getByRole("textbox", { name: "Punto de venta" }), {
      target: { value: "3" },
    });
    fireEvent.change(invoice.getByRole("textbox", { name: "Número" }), {
      target: { value: "1234" },
    });
    fireEvent.change(invoice.getByRole("textbox", { name: "CAE" }), {
      target: { value: "123" },
    });
    fireEvent.submit(invoice.getByRole("group", { name: "Registrar factura" }).closest("form")!);
    expect(await invoice.findByText("Revisá los datos.")).toBeInTheDocument();
    expect(sent).toHaveLength(0);

    fireEvent.change(invoice.getByRole("textbox", { name: "CAE" }), {
      target: { value: "12345678901234" },
    });
    fireEvent.submit(invoice.getByRole("group", { name: "Registrar factura" }).closest("form")!);
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({
      saleId: PENDING_SALE,
      invoice: { invoiceType: "A", pointOfSale: 3, invoiceNumber: 1234, cae: "12345678901234" },
    });
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Registrar factura" })).not.toBeInTheDocument(),
    );
  });

  it("shows the server reason when an invoice transition is refused", async () => {
    render(
      <SalesBoard
        layout="drawers"
        loadSales={() => ok([pendingSale])}
        loadProposals={() => ok([])}
        loadCustomers={() => ok([customer])}
        loadSellers={() => ok([seller])}
        loadAccounts={() => ok([cash])}
        session={session("ADMIN")}
        registerInvoice={async () => ({
          outcome: "conflict",
          message: "La venta ya está facturada.",
        })}
      />,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Registrar factura" }));
    const invoice = within(await screen.findByRole("dialog", { name: "Registrar factura" }));
    fireEvent.change(invoice.getByRole("textbox", { name: "Punto de venta" }), {
      target: { value: "3" },
    });
    fireEvent.change(invoice.getByRole("textbox", { name: "Número" }), {
      target: { value: "1234" },
    });
    fireEvent.submit(invoice.getByRole("group", { name: "Registrar factura" }).closest("form")!);
    expect(await invoice.findByText("La venta ya está facturada.")).toBeInTheDocument();
  });

  it("previews a sale without invoice with no VAT and explains it", async () => {
    render(
      <SalesBoard
        layout="drawers"
        loadSales={() => ok([])}
        loadProposals={() => ok([])}
        loadCustomers={() => ok([customer])}
        loadSellers={() => ok([seller])}
        loadAccounts={() => ok([])}
        session={session("ADMIN")}
      />,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Nueva venta" }));
    const dialog = await screen.findByRole("dialog", { name: "Nueva venta" });
    const form = within(dialog).getByRole("group", { name: "Confirmar venta" });
    expect(within(form).getByRole("button", { name: /no suma IVA estimado/ })).toBeInTheDocument();
    fireEvent.click(within(form).getByRole("radio", { name: "Sin factura" }));
    expect(within(form).queryByRole("textbox", { name: "Punto de venta" })).not.toBeInTheDocument();
    fireEvent.change(within(form).getByRole("textbox", { name: "Neto" }), {
      target: { value: "1.000,00" },
    });
    expect(within(form).getByText("$ 0,00")).toBeInTheDocument();
    // Neto and total are the same amount: the sale carries no VAT.
    expect(within(form).getAllByText("$ 1.000,00")).toHaveLength(2);
    expect(within(form).queryByText("$ 1.210,00")).not.toBeInTheDocument();
  });
});
