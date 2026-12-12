import { describe, expect, it } from "vitest";
import type { ExtractedDocumentFields } from "@controlpyme/persistence";
import { emptyExtractedFields } from "@controlpyme/persistence";
import { handleCallbackQuery, handleInboundMessage } from "./intake.js";
import { createReceiptNotifier } from "./receipt-notifier.js";
import { parseCaption } from "./caption.js";
import {
  createFakeAdapter,
  createFakeCatalog,
  docTriage,
  emptyState,
  lastButtons,
  NOW,
  tap,
  textMessage,
  WORKSPACE,
  type FakeSale,
  type FakeState,
} from "./test-doubles.js";

const PUBLIC = "http://127.0.0.1:5174";

function saleOf(overrides: Partial<FakeSale> = {}): FakeSale {
  return {
    saleId: "sale-cm",
    customerPartyId: "cli-cm",
    customerName: "Clínica Modelo",
    customerTaxId: null,
    sellerPartyId: "seller-1",
    description: "Pantalla",
    netAmountMinor: "30000000",
    vatAmountMinor: "0",
    totalAmountMinor: "30000000",
    billingStatus: "no_invoice",
    collectionState: "pending",
    status: "confirmed",
    invoice: null,
    ...overrides,
  };
}

function setup(state: FakeState = emptyState()) {
  state.customers.push(
    { partyId: "cli-cm", displayName: "Clínica Modelo", taxId: null },
    { partyId: "cli-cc", displayName: "Café Central", taxId: null },
  );
  state.sales.push(
    saleOf(),
    saleOf({
      saleId: "sale-cc",
      customerPartyId: "cli-cc",
      customerName: "Café Central",
      totalAmountMinor: "18000000",
      netAmountMinor: "18000000",
    }),
  );
  const adapter = createFakeAdapter();
  const catalog = createFakeCatalog(state);
  const notify = (documentId: string) =>
    createReceiptNotifier({ catalog, adapter, publicWebUrl: PUBLIC })({
      workspaceId: WORKSPACE,
      documentId,
    });
  const say = (text: string, id: string) =>
    handleInboundMessage({
      message: textMessage(text, id),
      catalog,
      adapter,
      publicWebUrl: PUBLIC,
      now: NOW,
    });
  const press = (data: string, id: string) =>
    handleCallbackQuery({
      callback: tap(data, id),
      catalog,
      adapter,
      publicWebUrl: PUBLIC,
      now: NOW,
    });
  const labels = () => lastButtons(adapter).map((b) => b.text);
  const button = (prefix: string) => {
    const found = lastButtons(adapter).find((b) => b.text.startsWith(prefix));
    if (found === undefined) {
      throw new Error(`no button ${prefix}: ${labels().join(", ")}`);
    }
    return found.data;
  };
  const lastText = () => [...adapter.sent].reverse().find((item) => item.text !== undefined)?.text;
  return { state, adapter, catalog, notify, say, press, labels, button, lastText };
}

const calls = (state: FakeState, name: string) =>
  state.calls
    .filter((call) => call.name === name)
    .map((call) => call.input as Record<string, unknown>);

function fields(overrides: Partial<ExtractedDocumentFields>): ExtractedDocumentFields {
  return { ...emptyExtractedFields(), currency: "ARS", ...overrides };
}

describe("parseCaption", () => {
  it("reads intent, amount and counterparty without a model", () => {
    expect(parseCaption("Cobro Clínica Modelo $300.000")).toEqual({
      intent: "collection",
      amountMinor: "30000000",
      counterparty: "Clínica Modelo",
    });
    expect(parseCaption("EPEC luz $85k")).toEqual({
      intent: null,
      amountMinor: "8500000",
      counterparty: "EPEC luz",
    });
    expect(parseCaption("pagué EPEC luz $85k")).toMatchObject({ intent: "expense" });
    expect(parseCaption("cheque Café Central $180k")).toEqual({
      intent: "check",
      amountMinor: "18000000",
      counterparty: "Café Central",
    });
    expect(parseCaption(null)).toEqual({ intent: null, amountMinor: null, counterparty: null });
    expect(parseCaption("   ")).toEqual({ intent: null, amountMinor: null, counterparty: null });
  });
});

describe("captions and vision in the Telegram receipt flows", () => {
  it("a photo with caption 'Cobro Clínica Modelo $300.000' and no API key skips the questions", async () => {
    const state = emptyState();
    state.documents["img-1"] = docTriage({
      documentId: "img-1",
      extractionStatus: "skipped",
      fields: null,
      channelCaption: "Cobro Clínica Modelo $300.000",
    });
    const t = setup(state);
    await t.notify("img-1");
    expect(t.lastText()).not.toContain("¿Cuánto se cobró?");
    expect(t.labels()[0]).toContain("Clínica Modelo");
    await t.press(t.button("Clínica Modelo"), "2");
    expect(calls(t.state, "recordCollection")[0]).toMatchObject({
      amountMinor: "30000000",
      customerPartyId: "cli-cm",
      financialAccountId: "acc-bank",
    });
  });

  it("an incoming Santander transfer read by vision goes straight to the collection", async () => {
    const state = emptyState();
    state.documents["img-2"] = docTriage({
      documentId: "img-2",
      fields: fields({
        paymentKind: "bank_transfer",
        transferDirection: "incoming",
        totalAmountMinor: "30000000",
        issueDate: "2026-12-11",
        senderName: "Clínica Modelo",
        operationNumber: "998877",
        bankName: "Santander",
      }),
    });
    const t = setup(state);
    await t.notify("img-2");
    expect(t.labels()).not.toContain("Es una venta");
    await t.press(t.button("Clínica Modelo"), "2");
    expect(calls(t.state, "recordCollection")[0]).toMatchObject({
      amountMinor: "30000000",
      collectionDate: "2026-12-11",
      note: "Registrado desde Telegram · Operación: 998877",
    });
  });

  it("an outgoing Santander transfer read by vision opens the expense with amount and payee", async () => {
    const state = emptyState();
    state.documents["img-3"] = docTriage({
      documentId: "img-3",
      fields: fields({
        paymentKind: "bank_transfer",
        transferDirection: "outgoing",
        totalAmountMinor: "8500000",
        recipientName: "EPEC",
      }),
    });
    const t = setup(state);
    await t.notify("img-3");
    expect(calls(t.state, "setDocumentDirection")[0]).toMatchObject({ direction: "received" });
    expect(t.lastText()).toContain("¿Quién o desde dónde se pagó?");
    expect(t.lastText()).toContain("EPEC");
  });

  it("a check photo read by vision records number, bank, due date and drawer", async () => {
    const state = emptyState();
    state.documents["img-4"] = docTriage({
      documentId: "img-4",
      fields: fields({
        paymentKind: "check",
        totalAmountMinor: "18000000",
        bankName: "Banco Nación",
        checkNumber: "00012345",
        issueDate: "2026-12-01",
        checkDueDate: "2027-01-15",
        issuerName: "Café Central",
      }),
    });
    const t = setup(state);
    await t.notify("img-4");
    expect(t.labels()[0]).toContain("Café Central");
    await t.press(t.button("Café Central"), "2");
    const input = calls(t.state, "recordCollection")[0];
    expect(input?.check).toEqual({
      checkNumber: "00012345",
      issuerBank: "Banco Nación",
      issueDate: "2026-12-01",
      dueDate: "2027-01-15",
    });
    expect(input?.note).toBe("Registrado desde Telegram · Librador: Café Central");
    expect(t.lastText()).toContain("Cheque N° 00012345 · Banco Nación · vence 15/01/2027");
  });

  it("a check photo with caption and no API key uses the caption amount and customer", async () => {
    const state = emptyState();
    state.documents["img-5"] = docTriage({
      documentId: "img-5",
      extractionStatus: "skipped",
      fields: null,
      channelCaption: "cheque Café Central $180k",
    });
    const t = setup(state);
    await t.notify("img-5");
    await t.press(t.button("Café Central"), "2");
    expect(calls(t.state, "recordCollection")[0]).toMatchObject({
      amountMinor: "18000000",
      check: { checkNumber: "S/N", issuerBank: "A completar" },
    });
  });

  it("a caption without intent keeps the buttons and prefills the expense", async () => {
    const state = emptyState();
    state.documents["img-6"] = docTriage({
      documentId: "img-6",
      extractionStatus: "skipped",
      fields: null,
      channelCaption: "EPEC luz $85k",
    });
    const t = setup(state);
    await t.notify("img-6");
    expect(t.labels()).toEqual(["Es una venta", "Es un gasto", "Cobro de venta", "Es un cheque"]);
    expect(t.lastText()).toContain("Tu nota: EPEC luz $85k");
    await t.press(t.button("Es un gasto"), "2");
    expect(t.lastText()).not.toContain("¿Cuánto se pagó?");
    expect(t.lastText()).toContain("EPEC luz");
    expect(t.lastText()).toContain("¿Quién o desde dónde se pagó?");
  });

  it("no caption and no API key keeps the original buttons and questions", async () => {
    const state = emptyState();
    state.documents["img-7"] = docTriage({ documentId: "img-7", extractionStatus: "skipped" });
    const t = setup(state);
    await t.notify("img-7");
    expect(t.labels()).toEqual(["Es una venta", "Es un gasto", "Cobro de venta", "Es un cheque"]);
    await t.press(t.button("Cobro de venta"), "2");
    expect(t.lastText()).toContain("¿Cuánto se cobró?");
    expect(await t.say("cancelar", "3")).toBeDefined();
  });
});
