import { describe, expect, it } from "vitest";
import { handleCallbackQuery, handleInboundMessage } from "./intake.js";
import { createReceiptNotifier } from "./receipt-notifier.js";
import { parseCollectionText } from "./collection-flow.js";
import {
  CHAT,
  createFakeAdapter,
  createFakeCatalog,
  docTriage,
  emptyState,
  lastButtons,
  NOW,
  SELLER_USER,
  ACCOUNTANT_USER,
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
      totalAmountMinor: "45000000",
    }),
  );
  const adapter = createFakeAdapter();
  const catalog = createFakeCatalog(state);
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
  return { state, adapter, catalog, say, press, labels, button, lastText };
}

const calls = (state: FakeState, name: string) =>
  state.calls
    .filter((call) => call.name === name)
    .map((call) => call.input as Record<string, unknown>);

describe("parseCollectionText", () => {
  it("reads amount, customer and instrument", () => {
    expect(parseCollectionText("Cobramos $300.000 de Clínica Modelo")).toEqual({
      amountMinor: 30000000n,
      customerName: "Clínica Modelo",
      kind: "transfer",
    });
    expect(parseCollectionText("Me transfirieron $450k de Café Central")).toMatchObject({
      amountMinor: 45000000n,
      customerName: "Café Central",
    });
    expect(parseCollectionText("Cobramos con cheque $300.000 de Clínica Modelo").kind).toBe(
      "check",
    );
  });
});

describe("Flujo 3: cobros", () => {
  it("a text collection matches the pending sale and asks the bank account when there are several", async () => {
    const state = emptyState();
    state.accounts.push({ ...state.accounts[0]!, accountId: "acc-bank-2", name: "Galicia" });
    const t = setup(state);
    expect(await t.say("Cobramos $300.000 de Clínica Modelo", "1")).toBe("conversation");
    expect(t.labels()[0]).toContain("Clínica Modelo");
    await t.press(t.button("Clínica Modelo"), "2");
    expect(t.labels()).toEqual(["Santander", "Galicia"]);
    await t.press(t.button("Galicia"), "3");
    expect(calls(t.state, "recordCollection")[0]).toMatchObject({
      customerPartyId: "cli-cm",
      financialAccountId: "acc-bank-2",
      amountMinor: "30000000",
      allocations: [{ saleId: "sale-cm", amountMinor: "30000000" }],
      allowedRoles: ["ADMIN", "OPERATOR", "ACCOUNTANT"],
    });
    expect(t.lastText()).toContain("✓ Cobro registrado");
    expect(t.labels()).toEqual(["Anular"]);
    await t.press(t.button("Anular"), "4");
    expect(calls(t.state, "voidChatCollection")).toHaveLength(1);
    expect(t.state.sales[0]?.collectionState).toBe("pending");
  });

  it("uses the only bank account directly and allocates a partial collection", async () => {
    const t = setup();
    await t.say("Me transfirieron $100k de Café Central", "1");
    await t.press(t.button("Café Central"), "2");
    expect(calls(t.state, "recordCollection")[0]).toMatchObject({
      financialAccountId: "acc-bank",
      allocations: [{ saleId: "sale-cc", amountMinor: "10000000" }],
    });
    expect(t.state.sales[1]?.collectionState).toBe("partial");
  });

  it("a check by text goes to the portfolio with no account", async () => {
    const t = setup();
    await t.say("Cobramos con cheque $300.000 de Clínica Modelo", "1");
    await t.press(t.button("Clínica Modelo"), "2");
    const [input] = calls(t.state, "recordCollection");
    expect(input?.financialAccountId).toBeUndefined();
    expect(input?.check).toMatchObject({ checkNumber: "S/N" });
    expect(t.lastText()).toContain("Cheques por cobrar");
  });

  it("a seller cannot record collections by text", async () => {
    const state = emptyState();
    state.chats[CHAT] = { ...state.chats[CHAT]!, userId: SELLER_USER, role: "SELLER" };
    const t = setup(state);
    expect(await t.say("Cobramos $300.000 de Clínica Modelo", "1")).toBe("forbidden");
    expect(calls(t.state, "openConversation")).toHaveLength(0);
  });

  it("an accountant can record a collection", async () => {
    const state = emptyState();
    state.chats[CHAT] = {
      ...state.chats[CHAT]!,
      userId: ACCOUNTANT_USER,
      role: "ACCOUNTANT",
      identityId: "id-acc",
    };
    const t = setup(state);
    await t.say("Cobramos $300.000 de Clínica Modelo", "1");
    await t.press(t.button("Clínica Modelo"), "2");
    expect(calls(t.state, "recordCollection")).toHaveLength(1);
  });

  it("a Santander screenshot with no readable data (no API key) asks with buttons, then the amount", async () => {
    const state = emptyState();
    state.documents["img-1"] = docTriage({
      documentId: "img-1",
      extractionStatus: "skipped",
      fields: null,
    });
    const t = setup(state);
    await createReceiptNotifier({ catalog: t.catalog, adapter: t.adapter, publicWebUrl: PUBLIC })({
      workspaceId: WORKSPACE,
      documentId: "img-1",
    });
    expect(t.labels()).toEqual(["Es una venta", "Es un gasto", "Cobro de venta", "Es un cheque"]);
    await t.press(t.button("Cobro de venta"), "2");
    expect(t.lastText()).toContain("¿Cuánto se cobró?");
    await t.say("300000", "3");
    await t.press(t.button("Clínica Modelo"), "4");
    expect(calls(t.state, "recordCollection")[0]).toMatchObject({
      amountMinor: "30000000",
      financialAccountId: "acc-bank",
    });
  });

  it("a check photo goes to the portfolio; Pago de gasto stays available as Es un gasto", async () => {
    const state = emptyState();
    state.documents["img-2"] = docTriage({
      documentId: "img-2",
      extractionStatus: "skipped",
      fields: null,
    });
    const t = setup(state);
    await createReceiptNotifier({ catalog: t.catalog, adapter: t.adapter, publicWebUrl: PUBLIC })({
      workspaceId: WORKSPACE,
      documentId: "img-2",
    });
    await t.press(t.button("Es un cheque"), "2");
    expect(t.lastText()).toContain("¿De cuánto es?");
    await t.say("$300.000", "3");
    await t.press(t.button("Clínica Modelo"), "4");
    expect(calls(t.state, "recordCollection")[0]?.check).toBeDefined();
  });
});
