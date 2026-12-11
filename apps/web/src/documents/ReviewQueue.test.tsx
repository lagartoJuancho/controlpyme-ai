// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import type { CatalogAccount, CatalogParty, CatalogSeller } from "../catalog/types.js";
import { chooseOption, optionNames } from "../testing/ui.js";
import { ReviewQueue } from "./ReviewQueue.js";
import type { LinkInput, MovementInput, PendingReview } from "./types.js";

const REVIEW = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const DOCUMENT = "88888888-8888-4888-8888-888888888888";
const CUSTOMER = "55555555-5555-4555-8555-555555555555";
const SELLER = "44444444-4444-4444-8444-444444444444";
const SUPPLIER = "33333333-3333-4333-8333-333333333333";
const ACCOUNT = "66666666-6666-4666-8666-666666666666";

const review: PendingReview = {
  reviewItemId: REVIEW,
  documentId: DOCUMENT,
  source: "ai_proposal",
  classification: "invoice",
  originalFilename: "factura.pdf",
  sha256: "a".repeat(64),
  byteSize: "12",
  duplicateOfDocumentId: null,
  processingStatus: "processed",
  extraction: null,
};

const customer: CatalogParty = {
  partyId: CUSTOMER,
  displayName: "Cliente Norte",
  taxId: null,
  status: "active",
};
const seller: CatalogSeller = {
  partyId: SELLER,
  displayName: "Ada",
  taxId: null,
  status: "active",
  userId: null,
};
const supplier: CatalogParty = {
  partyId: SUPPLIER,
  displayName: "Proveedor Sur",
  taxId: null,
  status: "active",
};
const account: CatalogAccount = {
  accountId: ACCOUNT,
  name: "Caja",
  kind: "cash",
  currency: "ARS",
  includedInCash: true,
  movesCash: true,
  status: "active",
};

describe("ReviewQueue", () => {
  beforeEach(() => {
    cleanup();
  });

  it("tells an admin when the queue is empty or the movement is refused", async () => {
    const { unmount } = render(
      <ReviewQueue
        session={async () => ({ status: "ready", role: "ADMIN", csrfToken: "csrf" })}
        loadReviews={async () => ({ status: "error" })}
        loadCustomers={async () => ({ status: "ok", data: [] })}
        loadSellers={async () => ({ status: "ok", data: [] })}
        loadSuppliers={async () => ({ status: "ok", data: [] })}
        loadAccounts={async () => ({ status: "ok", data: [] })}
      />,
    );
    expect(await screen.findByText("No pudimos leer la cola.")).toBeInTheDocument();
    unmount();
    const hidden = render(
      <ReviewQueue
        session={async () => ({ status: "hidden" })}
        loadReviews={async () => ({ status: "ok", data: [review] })}
        loadCustomers={async () => ({ status: "ok", data: [customer] })}
        loadSellers={async () => ({ status: "ok", data: [seller] })}
        loadSuppliers={async () => ({ status: "ok", data: [supplier] })}
        loadAccounts={async () => ({ status: "ok", data: [account] })}
      />,
    );
    expect(await screen.findByText("Iniciá sesión para ver la cola.")).toBeInTheDocument();
    hidden.unmount();
    const linkOutcomes = ["error", "forbidden"];
    render(
      <ReviewQueue
        session={async () => ({ status: "ready", role: "ADMIN", csrfToken: "csrf" })}
        loadReviews={async () => ({ status: "ok", data: [review] })}
        loadCustomers={async () => ({ status: "ok", data: [customer] })}
        loadSellers={async () => ({ status: "ok", data: [seller] })}
        loadSuppliers={async () => ({ status: "ok", data: [supplier] })}
        loadAccounts={async () => ({ status: "ok", data: [account] })}
        link={async () => linkOutcomes.shift() ?? "error"}
        create={async () => "forbidden"}
      />,
    );
    const linkForm = await screen.findByRole("group", { name: "Vincular" });
    fireEvent.submit(linkForm);
    expect(screen.getByText("Revisá los datos.")).toBeInTheDocument();
    fireEvent.change(within(linkForm).getByRole("textbox", { name: "Identificador" }), {
      target: { value: SUPPLIER },
    });
    fireEvent.submit(linkForm);
    expect(await screen.findByText("No pudimos guardar la operación.")).toBeInTheDocument();
    fireEvent.submit(linkForm);
    expect(await screen.findByText("No tenés permiso para esa operación.")).toBeInTheDocument();
    fireEvent.submit(screen.getByRole("group", { name: "Crear desde el comprobante" }));
    expect(screen.getAllByText("Revisá los datos.").length).toBeGreaterThan(0);
  });

  it("keeps the queue away from a seller and an owner", async () => {
    const { unmount } = render(
      <ReviewQueue
        session={async () => ({ status: "ready", role: "SELLER", csrfToken: "csrf" })}
      />,
    );
    expect(await screen.findByText("La cola es para un admin o un operador.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Vincular" })).not.toBeInTheDocument();
    unmount();
    render(
      <ReviewQueue session={async () => ({ status: "ready", role: "OWNER", csrfToken: "csrf" })} />,
    );
    expect(await screen.findByText("La cola es para un admin o un operador.")).toBeInTheDocument();
  });

  it("lets an admin create a confirmed sale and explains that a draft stays queued", async () => {
    const created: MovementInput[] = [];
    render(
      <ReviewQueue
        session={async () => ({ status: "ready", role: "ADMIN", csrfToken: "csrf" })}
        loadReviews={async () => ({ status: "ok", data: [review] })}
        loadCustomers={async () => ({ status: "ok", data: [customer] })}
        loadSellers={async () => ({ status: "ok", data: [seller] })}
        loadSuppliers={async () => ({ status: "ok", data: [supplier] })}
        loadAccounts={async () => ({ status: "ok", data: [account] })}
        create={async (_csrf, _reviewItemId, input) => {
          created.push(input);
          return "error";
        }}
      />,
    );
    expect(await screen.findByText("Propuesta de IA")).toBeInTheDocument();
    const form = screen.getByRole("group", { name: "Crear desde el comprobante" });
    const operation = within(form).getByRole("combobox", { name: "Operación" });
    expect(optionNames(operation)).toEqual([
      "Venta en borrador",
      "Venta confirmada",
      "Gasto",
      "Cobro",
      "Pago",
    ]);
    chooseOption(operation, "Venta en borrador");
    expect(
      screen.getByText(/El comprobante sigue en la cola hasta vincularlo/),
    ).toBeInTheDocument();
    chooseOption(operation, "Venta confirmada");
    chooseOption(within(form).getByRole("combobox", { name: "Cliente" }), "Cliente Norte");
    chooseOption(within(form).getByRole("combobox", { name: "Vendedor" }), "Ada");
    fireEvent.change(within(form).getByRole("textbox", { name: "Descripción" }), {
      target: { value: "Mesada" },
    });
    fireEvent.change(within(form).getByLabelText("Fecha"), { target: { value: "2026-12-09" } });
    fireEvent.change(within(form).getByLabelText("Vencimiento"), {
      target: { value: "2026-12-20" },
    });
    fireEvent.change(within(form).getByLabelText("Fecha esperada"), {
      target: { value: "2026-12-20" },
    });
    fireEvent.change(within(form).getByRole("textbox", { name: "Importe" }), {
      target: { value: "1000" },
    });
    fireEvent.click(within(form).getByRole("button", { name: "Crear y vincular" }));
    await waitFor(() => expect(created).toHaveLength(1));
    fireEvent.click(within(form).getByRole("button", { name: "Crear y vincular" }));
    await waitFor(() => expect(created).toHaveLength(2));
    expect(created[0]?.idempotencyKey).toBe(created[1]?.idempotencyKey);
    expect(created[0]).toMatchObject({
      kind: "sale",
      customerPartyId: CUSTOMER,
      sellerPartyId: SELLER,
      description: "Mesada",
      amountMinor: "100000",
    });
    expect(created[0]?.linkId).toBeDefined();
  });

  it("lets an operator link or discard, and hides sales and collections", async () => {
    const links: LinkInput[] = [];
    const discards: string[] = [];
    render(
      <ReviewQueue
        session={async () => ({ status: "ready", role: "OPERATOR", csrfToken: "csrf" })}
        loadReviews={async () => ({ status: "ok", data: [review] })}
        loadCustomers={async () => ({ status: "ok", data: [] })}
        loadSellers={async () => ({ status: "ok", data: [] })}
        loadSuppliers={async () => ({ status: "ok", data: [] })}
        loadAccounts={async () => ({ status: "ok", data: [] })}
        link={async (_csrf, _reviewItemId, input) => {
          links.push(input);
          return "ok";
        }}
        discard={async (_csrf, _reviewItemId, idempotencyKey) => {
          discards.push(idempotencyKey);
          return "ok";
        }}
      />,
    );
    expect(await screen.findByRole("link", { name: "Descargar" })).toHaveAttribute(
      "href",
      `/documents/${DOCUMENT}/file`,
    );
    const movement = screen.getByRole("group", { name: "Crear desde el comprobante" });
    expect(optionNames(within(movement).getByRole("combobox", { name: "Operación" }))).toEqual([
      "Gasto",
      "Pago",
    ]);
    const linkForm = screen.getByRole("group", { name: "Vincular" });
    chooseOption(within(linkForm).getByRole("combobox", { name: "Operación existente" }), "Cobro");
    chooseOption(within(linkForm).getByRole("combobox", { name: "Operación existente" }), "Gasto");
    fireEvent.change(within(linkForm).getByRole("textbox", { name: "Identificador" }), {
      target: { value: SUPPLIER },
    });
    fireEvent.submit(linkForm);
    await waitFor(() => expect(links).toHaveLength(1));
    expect(links[0]).toMatchObject({ subjectType: "expense", subjectId: SUPPLIER });
    fireEvent.click(screen.getByRole("button", { name: "Descartar" }));
    expect(discards).toHaveLength(0);
    fireEvent.click(
      within(screen.getByRole("alertdialog", { name: "¿Descartar este comprobante?" })).getByRole(
        "button",
        { name: "Descartar comprobante" },
      ),
    );
    await waitFor(() => expect(discards).toHaveLength(1));
    expect(screen.getAllByText("Listo.").length).toBeGreaterThan(0);
  });

  it("prefills a detected AFIP invoice and retries a failed extraction", async () => {
    const created: MovementInput[] = [];
    const retried: string[] = [];
    const detected = {
      ...review,
      processingStatus: "processed" as const,
      extraction: {
        extractorKind: "afip_pdf_local" as const,
        modelName: null,
        documentKind: "invoice" as const,
        status: "succeeded" as const,
        errorCode: null,
        suggestedPartyId: CUSTOMER,
        fields: {
          voucherType: "A",
          pointOfSale: "00003",
          voucherNumber: "00001234",
          issueDate: "2026-12-11",
          issuerName: "Proveedor SA",
          issuerCuit: "30-71234567-8",
          recipientName: "Cliente Norte",
          recipientCuit: null,
          currency: "ARS" as const,
          netAmountMinor: "100000",
          vatAmountMinor: "21000",
          totalAmountMinor: "130000",
          cae: null,
          caeDueDate: null,
          concept: null,
          direction: null,
        },
        conflicts: [
          {
            code: "net_vat_total_mismatch" as const,
            netAmountMinor: "100000",
            vatAmountMinor: "21000",
            totalAmountMinor: "130000",
          },
        ],
      },
    };
    const { unmount } = render(
      <ReviewQueue
        session={async () => ({ status: "ready", role: "ADMIN", csrfToken: "csrf" })}
        loadReviews={async () => ({ status: "ok", data: [detected] })}
        loadCustomers={async () => ({ status: "ok", data: [customer] })}
        loadSellers={async () => ({ status: "ok", data: [seller] })}
        loadSuppliers={async () => ({ status: "ok", data: [supplier] })}
        loadAccounts={async () => ({ status: "ok", data: [account] })}
        create={async (_csrf, _reviewItemId, input) => {
          created.push(input);
          return "ok";
        }}
      />,
    );
    expect(await screen.findByText("PDF AFIP detectado")).toBeInTheDocument();
    expect(
      screen.getByText(
        "El neto más el IVA no cierran con el total. Revisá los importes antes de confirmar.",
      ),
    ).toBeInTheDocument();
    const form = screen.getByRole("group", { name: "Crear desde el comprobante" });
    expect(within(form).getByLabelText("Fecha")).toHaveValue("2026-12-11");
    expect(within(form).getByRole("textbox", { name: "Importe" })).toHaveValue("1.000,00");
    expect(within(form).getByRole("textbox", { name: "Descripción" })).toHaveValue(
      "Comprobante A 00003-00001234",
    );
    chooseOption(within(form).getByRole("combobox", { name: "Operación" }), "Venta confirmada");
    await waitFor(() =>
      expect(within(form).getByRole("combobox", { name: "Cliente" })).toHaveTextContent(
        "Cliente Norte",
      ),
    );
    chooseOption(within(form).getByRole("combobox", { name: "Vendedor" }), "Ada");
    fireEvent.change(within(form).getByLabelText("Vencimiento"), {
      target: { value: "2026-12-20" },
    });
    fireEvent.change(within(form).getByLabelText("Fecha esperada"), {
      target: { value: "2026-12-20" },
    });
    fireEvent.click(within(form).getByRole("button", { name: "Crear y vincular" }));
    await waitFor(() => expect(created).toHaveLength(1));
    expect(created[0]).toMatchObject({
      kind: "sale",
      customerPartyId: CUSTOMER,
      operationDate: "2026-12-11",
      amountMinor: "100000",
      description: "Comprobante A 00003-00001234",
    });
    unmount();

    render(
      <ReviewQueue
        session={async () => ({ status: "ready", role: "OPERATOR", csrfToken: "csrf" })}
        loadReviews={async () => ({
          status: "ok",
          data: [{ ...review, processingStatus: "failed", extraction: null }],
        })}
        loadCustomers={async () => ({ status: "ok", data: [] })}
        loadSellers={async () => ({ status: "ok", data: [] })}
        loadSuppliers={async () => ({ status: "ok", data: [] })}
        loadAccounts={async () => ({ status: "ok", data: [] })}
        reprocess={async (_csrf, documentId) => {
          retried.push(documentId);
          return "ok";
        }}
      />,
    );
    expect(await screen.findByText("La extracción falló")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Reintentar extracción" }));
    await waitFor(() => expect(retried).toEqual([DOCUMENT]));
  });

  it("preselects a sale when the company issued the invoice", async () => {
    render(
      <ReviewQueue
        session={async () => ({ status: "ready", role: "ADMIN", csrfToken: "csrf" })}
        loadReviews={async () => ({ status: "ok", data: [detectedReview("issued")] })}
        loadCustomers={async () => ({ status: "ok", data: [] })}
        loadSellers={async () => ({ status: "ok", data: [] })}
        loadSuppliers={async () => ({ status: "ok", data: [] })}
        loadAccounts={async () => ({ status: "ok", data: [] })}
      />,
    );
    expect(await screen.findByText("Venta detectada")).toBeInTheDocument();
    const form = screen.getByRole("group", { name: "Crear desde el comprobante" });
    expect(within(form).getByRole("combobox", { name: "Operación" })).toHaveTextContent(
      "Venta confirmada",
    );
    chooseOption(within(form).getByRole("combobox", { name: "Operación" }), "Gasto");
    expect(within(form).getByRole("combobox", { name: "Operación" })).toHaveTextContent("Gasto");
    expect(screen.getByText("Venta detectada")).toBeInTheDocument();
  });

  it("preselects an expense when the company received the invoice", async () => {
    render(
      <ReviewQueue
        session={async () => ({ status: "ready", role: "ADMIN", csrfToken: "csrf" })}
        loadReviews={async () => ({ status: "ok", data: [detectedReview("received")] })}
        loadCustomers={async () => ({ status: "ok", data: [] })}
        loadSellers={async () => ({ status: "ok", data: [] })}
        loadSuppliers={async () => ({ status: "ok", data: [] })}
        loadAccounts={async () => ({ status: "ok", data: [] })}
      />,
    );
    expect(await screen.findByText("Gasto detectado")).toBeInTheDocument();
    const form = screen.getByRole("group", { name: "Crear desde el comprobante" });
    expect(within(form).getByRole("combobox", { name: "Operación" })).toHaveTextContent("Gasto");
  });
});

function detectedReview(direction: "issued" | "received"): PendingReview {
  return {
    ...review,
    processingStatus: "processed",
    extraction: {
      extractorKind: "afip_pdf_local",
      modelName: null,
      documentKind: "invoice",
      status: "succeeded",
      errorCode: null,
      suggestedPartyId: null,
      fields: {
        voucherType: "A",
        pointOfSale: "00001",
        voucherNumber: "00000817",
        issueDate: "2026-12-11",
        issuerName: null,
        issuerCuit: null,
        recipientName: null,
        recipientCuit: null,
        currency: "ARS",
        netAmountMinor: null,
        vatAmountMinor: null,
        totalAmountMinor: null,
        cae: null,
        caeDueDate: null,
        concept: null,
        direction,
      },
      conflicts: [],
    },
  };
}
