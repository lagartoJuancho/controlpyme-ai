import { describe, expect, it } from "vitest";
import type { ExtractedDocumentFields } from "@controlpyme/persistence";
import { handleCallbackQuery, handleInboundMessage } from "./intake.js";
import { createReceiptNotifier } from "./receipt-notifier.js";
import {
  ACCOUNTANT_USER,
  ADMIN,
  CHAT,
  createFakeAdapter,
  createFakeCatalog,
  docTriage,
  emptyState,
  lastButtons,
  NOW,
  OTHER_CHAT,
  SELLER_USER,
  tap,
  textMessage,
  WORKSPACE,
  type FakeSale,
  type FakeState,
} from "./test-doubles.js";

const PUBLIC = "http://127.0.0.1:5174";

function setup(state: FakeState = emptyState()) {
  const adapter = createFakeAdapter();
  const catalog = createFakeCatalog(state);
  const say = (text: string, id: string, now = NOW) =>
    handleInboundMessage({
      message: textMessage(text, id),
      catalog,
      adapter,
      publicWebUrl: PUBLIC,
      now,
    });
  const press = (data: string, id: string, messageId = 100, chat = CHAT, now = NOW) =>
    handleCallbackQuery({
      callback: tap(data, id, messageId, chat),
      catalog,
      adapter,
      publicWebUrl: PUBLIC,
      now,
    });
  return { state, adapter, catalog, say, press };
}

function sale(overrides: Partial<FakeSale> = {}): FakeSale {
  return {
    saleId: "sale-1",
    customerPartyId: "cli-1",
    customerName: "Panadería Sol",
    customerTaxId: "30711111111",
    sellerPartyId: "seller-1",
    description: "Venta",
    netAmountMinor: "10000000",
    vatAmountMinor: "2100000",
    totalAmountMinor: "12100000",
    billingStatus: "pending_invoice",
    collectionState: "pending",
    status: "confirmed",
    invoice: null,
    ...overrides,
  };
}

function receipt(overrides: Partial<ExtractedDocumentFields> = {}): ExtractedDocumentFields {
  return {
    voucherType: "A",
    pointOfSale: "3",
    voucherNumber: "1234",
    issueDate: "2026-12-10",
    issuerName: "Mi Empresa SA",
    issuerCuit: "30500000001",
    recipientName: "Panadería Sol",
    recipientCuit: "30711111111",
    currency: "ARS",
    netAmountMinor: "10000000",
    vatAmountMinor: "2100000",
    totalAmountMinor: "12100000",
    cae: "12345678901234",
    caeDueDate: "2026-12-20",
    concept: "Servicios",
    direction: "issued",
    ...overrides,
  };
}

/** What the user sees last: the answer to a tap (spinner) always comes after the edit. */
function lastVisible(adapter: ReturnType<typeof createFakeAdapter>) {
  return adapter.sent.filter((item) => item.kind !== "answer").at(-1);
}

function callsNamed(state: FakeState, name: string) {
  return state.calls.filter((call) => call.name === name);
}

describe("Flujo 1: venta por texto", () => {
  it("creates the sale in one message when everything is there", async () => {
    const { state, adapter, say } = setup();
    state.customers.push({ partyId: "cli-1", displayName: "Clínica Modelo SRL", taxId: null });
    const outcome = await say(
      "Vendí a Clínica Modelo 3 meses de pantalla por $450.000, con factura",
      "u1",
    );
    expect(outcome).toBe("conversation");
    const [created] = callsNamed(state, "confirmSale");
    expect(created?.input).toMatchObject({
      netAmountMinor: "45000000",
      billingStatus: "pending_invoice",
      customerPartyId: "cli-1",
      sellerPartyId: "seller-1",
      currency: "ARS",
      actorRoles: ["ADMIN", "OPERATOR", "SELLER"],
    });
    const summary = adapter.prompts.at(-1);
    expect(summary?.text).toContain("Venta registrada");
    expect(summary?.text).toContain("Neto: $450.000 · IVA: $94.500 · Total: $544.500");
    expect(summary?.text).toContain("Saldo pendiente: $544.500");
    expect(lastButtons(adapter).map((button) => button.text)).toEqual([
      "Anular",
      "Cambiar a sin factura",
    ]);
  });

  it("asks only for the missing amount, then the customer, then billing", async () => {
    const { state, adapter, say, press } = setup();
    await say("vendí a Café Central", "u1");
    expect(adapter.prompts.at(-1)?.text).toMatch(/De cuánto fue/);
    await say("180k", "u2");
    expect(adapter.prompts.at(-1)?.text).toMatch(/No tengo a "Café Central"/);
    const create = lastButtons(adapter).find((button) => button.text.startsWith("Crear cliente"));
    expect(create).toBeDefined();
    await press(create?.data ?? "", "u3");
    expect(adapter.prompts.at(-1)?.text).toMatch(/lleva factura/);
    const noInvoice = lastButtons(adapter).find((button) => button.text === "Sin factura");
    await press(noInvoice?.data ?? "", "u4");
    expect(callsNamed(state, "registerParty")).toHaveLength(1);
    expect(callsNamed(state, "confirmSale")[0]?.input).toMatchObject({
      netAmountMinor: "18000000",
      billingStatus: "no_invoice",
    });
    expect(adapter.prompts.at(-1)?.text).toContain("Sin factura");
  });

  it("offers the similar customers as buttons and uses the one the user picks", async () => {
    const { state, adapter, say, press } = setup();
    state.customers.push(
      { partyId: "cli-1", displayName: "Clínica Modelo SRL", taxId: null },
      { partyId: "cli-2", displayName: "Clínica Modelo Norte", taxId: null },
    );
    await say("vendí a Clínica Modelo Sur 1000 con factura", "u1");
    expect(adapter.prompts.at(-1)?.text).toMatch(/parecidos/);
    const options = lastButtons(adapter);
    expect(options.map((button) => button.text)).toEqual([
      "Clínica Modelo SRL",
      "Clínica Modelo Norte",
      'Crear cliente "Clínica Modelo Sur"',
    ]);
    await press(options[1]?.data ?? "", "u2");
    expect(callsNamed(state, "confirmSale")[0]?.input).toMatchObject({ customerPartyId: "cli-2" });
  });

  it("asks the seller when an admin has several sellers and none is linked", async () => {
    const { state, adapter, say, press } = setup();
    state.sellers.push({ partyId: "seller-2", displayName: "Vendedor Dos", userId: null });
    state.customers.push({ partyId: "cli-1", displayName: "Taller Norte", taxId: null });
    await say("vendí a Taller Norte 90k con factura", "u1");
    expect(adapter.prompts.at(-1)?.text).toMatch(/Quién vendió/);
    await press(lastButtons(adapter)[1]?.data ?? "", "u2");
    expect(callsNamed(state, "confirmSale")[0]?.input).toMatchObject({ sellerPartyId: "seller-2" });
  });

  it("a seller with no linked seller party is told so and nothing is created", async () => {
    const { state, adapter, say } = setup();
    state.chats[CHAT] = {
      workspaceId: WORKSPACE,
      userId: SELLER_USER,
      identityId: "id-s",
      role: "SELLER",
      externalChatId: CHAT,
    };
    state.customers.push({ partyId: "cli-1", displayName: "Taller Norte", taxId: null });
    await say("vendí a Taller Norte 90k con factura", "u1");
    expect(adapter.replies.at(-1)?.text).toMatch(/no tiene un vendedor asociado/);
    expect(callsNamed(state, "confirmSale")).toHaveLength(0);
  });

  it("an accountant gets a polite refusal and no conversation", async () => {
    const { state, adapter, say } = setup();
    state.chats[CHAT] = {
      workspaceId: WORKSPACE,
      userId: ACCOUNTANT_USER,
      identityId: "id-c",
      role: "ACCOUNTANT",
      externalChatId: CHAT,
    };
    const outcome = await say("vendí a Taller Norte 90k con factura", "u1");
    expect(outcome).toBe("forbidden");
    expect(adapter.replies.at(-1)?.text).toMatch(/No tenés permiso/);
    expect(state.conversations.size).toBe(0);
    expect(callsNamed(state, "confirmSale")).toHaveLength(0);
  });

  it("cancelar closes the open sale and creates nothing", async () => {
    const { state, adapter, say } = setup();
    await say("vendí a Café Central", "u1");
    await say("cancelar", "u2");
    expect([...state.conversations.values()][0]?.step).toBe("cancelled");
    expect(adapter.replies.at(-1)?.text).toMatch(/No creé nada/);
    expect(callsNamed(state, "confirmSale")).toHaveLength(0);
  });

  it("an open sale that expired is dropped and the next text is not taken as its answer", async () => {
    const { state, adapter, say } = setup();
    await say("vendí a Café Central", "u1");
    const later = new Date(NOW.getTime() + 31 * 60 * 1000);
    await say("450000", "u2", later);
    expect([...state.conversations.values()][0]?.step).toBe("cancelled");
    expect(callsNamed(state, "confirmSale")).toHaveLength(0);
    expect(adapter.replies.at(-1)?.text).toMatch(/venta en texto/);
  });

  it("anular voids the sale and edits the summary", async () => {
    const { state, adapter, say, press } = setup();
    state.customers.push({ partyId: "cli-1", displayName: "Clínica Modelo SRL", taxId: null });
    await say("vendí a Clínica Modelo 450000 con factura", "u1");
    const anular = lastButtons(adapter).find((button) => button.text === "Anular");
    await press(anular?.data ?? "", "u2");
    expect(callsNamed(state, "voidConfirmedSale")).toHaveLength(1);
    expect(lastVisible(adapter)).toMatchObject({ kind: "edit", text: "✗ Venta anulada" });
  });

  it("anular is refused when the sale is already invoiced", async () => {
    const { state, adapter, say, press } = setup();
    state.customers.push({ partyId: "cli-1", displayName: "Clínica Modelo SRL", taxId: null });
    await say("vendí a Clínica Modelo 450000 con factura", "u1");
    state.sales[0] = { ...state.sales[0]!, billingStatus: "invoiced" };
    await press(lastButtons(adapter).find((button) => button.text === "Anular")?.data ?? "", "u2");
    expect(callsNamed(state, "voidConfirmedSale")).toHaveLength(0);
    expect(adapter.sent.at(-1)).toMatchObject({
      kind: "answer",
      answer: expect.stringContaining("ya está facturada"),
    });
  });

  it("anular is refused when the sale already has a collection", async () => {
    const { state, adapter, say, press } = setup();
    state.customers.push({ partyId: "cli-1", displayName: "Clínica Modelo SRL", taxId: null });
    await say("vendí a Clínica Modelo 450000 con factura", "u1");
    state.sales[0] = { ...state.sales[0]!, collectionState: "partial" };
    await press(lastButtons(adapter).find((button) => button.text === "Anular")?.data ?? "", "u2");
    expect(callsNamed(state, "voidConfirmedSale")).toHaveLength(0);
    expect(adapter.sent.at(-1)).toMatchObject({
      kind: "answer",
      answer: expect.stringContaining("cobros"),
    });
  });

  it("cambiar facturación switches pending_invoice to no_invoice and recalculates the total", async () => {
    const { state, adapter, say, press } = setup();
    state.customers.push({ partyId: "cli-1", displayName: "Clínica Modelo SRL", taxId: null });
    await say("vendí a Clínica Modelo 450000 con factura", "u1");
    await press(
      lastButtons(adapter).find((button) => button.text.startsWith("Cambiar"))?.data ?? "",
      "u2",
    );
    expect(callsNamed(state, "changeSaleBillingStatus")[0]?.input).toMatchObject({
      billingStatus: "no_invoice",
    });
    expect(lastVisible(adapter)).toMatchObject({ kind: "edit" });
    expect(lastVisible(adapter)?.text).toContain("sin factura, sin IVA");
  });

  it("a tap from another chat is refused and changes nothing", async () => {
    const { state, adapter, say, press } = setup();
    state.chats[OTHER_CHAT] = {
      workspaceId: WORKSPACE,
      userId: "66666666-6666-4666-8666-666666666666",
      identityId: "id-o",
      role: "ADMIN",
      externalChatId: OTHER_CHAT,
    };
    state.customers.push({ partyId: "cli-1", displayName: "Clínica Modelo SRL", taxId: null });
    await say("vendí a Clínica Modelo 450000 con factura", "u1");
    const anular = lastButtons(adapter).find((button) => button.text === "Anular")?.data ?? "";
    await press(anular, "u2", 100, OTHER_CHAT);
    expect(callsNamed(state, "voidConfirmedSale")).toHaveLength(0);
    expect(adapter.sent.at(-1)).toMatchObject({
      kind: "answer",
      answer: expect.stringContaining("ya no está disponible"),
    });
  });

  it("a replayed tap is answered without repeating the command", async () => {
    const { state, adapter, say, press } = setup();
    state.customers.push({ partyId: "cli-1", displayName: "Clínica Modelo SRL", taxId: null });
    await say("vendí a Clínica Modelo 450000 con factura", "u1");
    const anular = lastButtons(adapter).find((button) => button.text === "Anular")?.data ?? "";
    await press(anular, "u2");
    await press(anular, "u2");
    expect(callsNamed(state, "voidConfirmedSale")).toHaveLength(1);
  });
});

describe("Flujo 2: comprobante de Telegram", () => {
  function linkedDocument(
    state: FakeState,
    overrides: Partial<ExtractedDocumentFields> = {},
    documentId = "doc-1",
    actorUserId: string = ADMIN,
  ) {
    state.documents[documentId] = docTriage({
      documentId,
      actorUserId,
      fields: receipt(overrides),
    }) as FakeState["documents"][string];
    return documentId;
  }

  async function notify(
    state: FakeState,
    adapter: ReturnType<typeof createFakeAdapter>,
    documentId: string,
  ) {
    const catalog = createFakeCatalog(state);
    const notifier = createReceiptNotifier({ catalog, adapter, publicWebUrl: PUBLIC });
    await notifier({ workspaceId: WORKSPACE, documentId });
  }

  it("invoices and links one clear match, then offers Deshacer and Es un gasto", async () => {
    const { state, adapter, press } = setup();
    state.customers.push({ partyId: "cli-1", displayName: "Panadería Sol", taxId: "30711111111" });
    state.sales.push(sale());
    const id = linkedDocument(state);
    await notify(state, adapter, id);
    expect(callsNamed(state, "invoiceConfirmedSale")[0]?.input).toMatchObject({
      saleId: "sale-1",
      invoice: { invoiceType: "A", pointOfSale: 3, invoiceNumber: 1234, cae: "12345678901234" },
      actorRoles: ["ADMIN", "OPERATOR", "ACCOUNTANT"],
    });
    expect(callsNamed(state, "linkDocumentReview")[0]?.input).toMatchObject({
      subject: { type: "sale", id: "sale-1" },
    });
    expect(adapter.prompts.at(-1)?.text).toMatch(/Factura vinculada/);
    expect(lastButtons(adapter).map((button) => button.text)).toEqual(["Deshacer", "Es un gasto"]);
    expect(state.sales[0]?.billingStatus).toBe("invoiced");
    void press;
  });

  it("Deshacer unlinks the receipt, reverts the invoice and offers the candidates again", async () => {
    const { state, adapter, press } = setup();
    state.customers.push({ partyId: "cli-1", displayName: "Panadería Sol", taxId: "30711111111" });
    state.sales.push(sale());
    const id = linkedDocument(state);
    await notify(state, adapter, id);
    await press(
      lastButtons(adapter).find((button) => button.text === "Deshacer")?.data ?? "",
      "u2",
    );
    expect(callsNamed(state, "unlinkDocumentFromSale")).toHaveLength(1);
    expect(callsNamed(state, "revertSaleInvoice")).toHaveLength(1);
    expect(state.sales[0]?.billingStatus).toBe("pending_invoice");
    expect(state.documents[id]?.linkStatus).toBe("unlinked");
    expect(lastVisible(adapter)).toMatchObject({ kind: "edit" });
    expect(
      lastButtons(adapter).some(
        (button) => button.text === "Cliente" || button.text.startsWith("Panadería Sol"),
      ),
    ).toBe(true);
  });

  it("several candidates are offered as buttons and the tapped one is invoiced", async () => {
    const { state, adapter, press } = setup();
    state.customers.push({ partyId: "cli-1", displayName: "Panadería Sol", taxId: "30711111111" });
    state.sales.push(
      sale({
        saleId: "sale-1",
        totalAmountMinor: "9000000",
        netAmountMinor: "7438017",
        vatAmountMinor: "1561983",
      }),
      sale({
        saleId: "sale-2",
        totalAmountMinor: "30000000",
        netAmountMinor: "24793388",
        vatAmountMinor: "5206612",
      }),
    );
    const id = linkedDocument(state, { recipientName: null });
    await notify(state, adapter, id);
    expect(adapter.prompts.at(-1)?.text).toMatch(/No encontré una venta que coincida sin dudas/);
    const options = lastButtons(adapter);
    expect(options.filter((button) => button.data.startsWith("dm:"))).toHaveLength(2);
    await press(options[1]?.data ?? "", "u2");
    expect(callsNamed(state, "invoiceConfirmedSale")[0]?.input).toMatchObject({ saleId: "sale-2" });
  });

  it("with no matching sale it can create an invoiced sale and link the receipt to it", async () => {
    const { state, adapter, press } = setup();
    const id = linkedDocument(state);
    await notify(state, adapter, id);
    expect(lastButtons(adapter).map((button) => button.text)).toEqual([
      "Crear venta nueva facturada",
      "Es un gasto",
    ]);
    await press(lastButtons(adapter)[0]?.data ?? "", "u2");
    expect(callsNamed(state, "registerParty")).toHaveLength(1);
    expect(callsNamed(state, "confirmSale")[0]?.input).toMatchObject({
      billingStatus: "invoiced",
      netAmountMinor: "10000000",
      invoice: { invoiceType: "A", pointOfSale: 3, invoiceNumber: 1234 },
    });
    expect(callsNamed(state, "linkDocumentReview")).toHaveLength(1);
    expect(lastVisible(adapter)?.text).toMatch(/Venta creada desde el comprobante/);
    expect(lastButtons(adapter).map((button) => button.text)).toEqual(["Anular"]);
  });

  it("with no direction it asks Es una venta or Es un gasto, and Es un gasto then Cambiar a Venta", async () => {
    const { state, adapter, press } = setup();
    const id = linkedDocument(state, { direction: null, recipientCuit: null, issuerCuit: null });
    await notify(state, adapter, id);
    expect(lastButtons(adapter).map((button) => button.text)).toEqual([
      "Es una venta",
      "Es un gasto",
    ]);
    await press(lastButtons(adapter)[1]?.data ?? "", "u2");
    expect(callsNamed(state, "setDocumentDirection")[0]?.input).toMatchObject({
      direction: "received",
    });
    expect(lastVisible(adapter)).toMatchObject({
      kind: "edit",
      text: expect.stringContaining("✓ Marcado como Gasto"),
    });
    expect(lastButtons(adapter).map((button) => button.text)).toEqual(["Cambiar a Venta"]);
    await press(lastButtons(adapter)[0]?.data ?? "", "u3");
    expect(callsNamed(state, "setDocumentDirection")[1]?.input).toMatchObject({
      direction: "issued",
    });
    expect(lastVisible(adapter)?.text).toMatch(/No encontré una venta pendiente/);
  });

  it("a received supplier invoice waits for Es una venta", async () => {
    const { state, adapter, press } = setup();
    const id = linkedDocument(state, { direction: "received" });
    await notify(state, adapter, id);
    expect(lastButtons(adapter).map((button) => button.text)).toEqual(["Es una venta"]);
    await press(lastButtons(adapter)[0]?.data ?? "", "u2");
    expect(callsNamed(state, "setDocumentDirection")[0]?.input).toMatchObject({
      direction: "issued",
    });
  });

  it("a receipt the web already confirmed is not prompted, and a stale tap says so", async () => {
    const { state, adapter, press } = setup();
    const id = linkedDocument(state, { direction: null });
    await notify(state, adapter, id);
    const esVenta =
      lastButtons(adapter).find((button) => button.text === "Es una venta")?.data ?? "";
    state.documents[id] = { ...state.documents[id]!, linkStatus: "linked", reviewStatus: "linked" };
    await press(esVenta, "u2");
    expect(callsNamed(state, "setDocumentDirection")).toHaveLength(0);
    expect(adapter.sent.at(-1)).toMatchObject({
      kind: "answer",
      answer: expect.stringContaining("ya fue confirmado en la web"),
    });
    const quiet = linkedDocument(state, { direction: null }, "doc-2");
    state.documents[quiet] = {
      ...state.documents[quiet]!,
      linkStatus: "linked",
      reviewStatus: "linked",
    };
    const before = adapter.prompts.length;
    await notify(state, adapter, quiet);
    expect(adapter.prompts.length).toBe(before);
  });

  it("a seller who uploads a receipt is told a manager classifies it", async () => {
    const { state, adapter } = setup();
    state.chats[CHAT] = {
      workspaceId: WORKSPACE,
      userId: SELLER_USER,
      identityId: "id-s",
      role: "SELLER",
      externalChatId: CHAT,
    };
    const id = linkedDocument(state, {}, "doc-1", SELLER_USER);
    await notify(state, adapter, id);
    expect(adapter.prompts.at(-1)?.text).toMatch(/Lo clasifica un admin, operador o contador/);
    expect(adapter.prompts.at(-1)?.buttons).toBeUndefined();
  });

  it("the accountant can invoice a pending sale from a receipt", async () => {
    const { state, adapter, press } = setup();
    state.chats[CHAT] = {
      workspaceId: WORKSPACE,
      userId: ACCOUNTANT_USER,
      identityId: "id-c",
      role: "ACCOUNTANT",
      externalChatId: CHAT,
    };
    state.customers.push({ partyId: "cli-1", displayName: "Panadería Sol", taxId: "30711111111" });
    state.sales.push(sale());
    const id = linkedDocument(state, {}, "doc-1", ACCOUNTANT_USER);
    await notify(state, adapter, id);
    expect(callsNamed(state, "invoiceConfirmedSale")[0]?.input).toMatchObject({
      actorRoles: ["ADMIN", "OPERATOR", "ACCOUNTANT"],
    });
    void press;
  });

  it("the admin's own chat is the only one that receives the prompt", async () => {
    const { state, adapter } = setup();
    state.chats[OTHER_CHAT] = {
      workspaceId: WORKSPACE,
      userId: ADMIN,
      identityId: "id-x",
      role: "ADMIN",
      externalChatId: OTHER_CHAT,
    };
    const id = linkedDocument(state, { direction: null });
    await notify(state, adapter, id);
    expect(adapter.sent.filter((item) => item.kind === "prompt")).toHaveLength(1);
  });
});
