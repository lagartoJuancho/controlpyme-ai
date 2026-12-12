import { describe, expect, it } from "vitest";
import { handleCallbackQuery, handleInboundMessage } from "./intake.js";
import { createReceiptNotifier } from "./receipt-notifier.js";
import { parseExpenseText } from "./expense-flow.js";
import {
  ACCOUNTANT_USER,
  CHAT,
  createFakeAdapter,
  createFakeCatalog,
  docTriage,
  emptyState,
  lastButtons,
  NOW,
  SELLER_USER,
  tap,
  textMessage,
  WORKSPACE,
  type FakeState,
} from "./test-doubles.js";

const PUBLIC = "http://127.0.0.1:5174";

function setup(state: FakeState = emptyState()) {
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
  const button = (label: string) => {
    const found = lastButtons(adapter).find((item) => item.text === label);
    if (found === undefined) {
      throw new Error(
        `no button ${label}: ${lastButtons(adapter)
          .map((b) => b.text)
          .join(", ")}`,
      );
    }
    return found.data;
  };
  return { state, adapter, catalog, say, press, button };
}

const lastText = (t: { adapter: ReturnType<typeof createFakeAdapter> }) =>
  [...t.adapter.sent].reverse().find((item) => item.text !== undefined)?.text;

const calls = (state: FakeState, name: string) =>
  state.calls
    .filter((call) => call.name === name)
    .map((call) => call.input as Record<string, unknown>);

describe("parseExpenseText", () => {
  it("reads amount and concept", () => {
    expect(parseExpenseText("Pagamos $85.000 de EPEC luz")).toEqual({
      amountMinor: 8500000n,
      description: "EPEC luz",
    });
    expect(parseExpenseText("Gasté $45.000 en combustible")).toEqual({
      amountMinor: 4500000n,
      description: "combustible",
    });
  });
});

describe("Flujo 4: gasto por texto", () => {
  it("paid from a company account creates the expense and its payment", async () => {
    const t = setup();
    expect(await t.say("Pagamos $85.000 de EPEC luz", "1")).toBe("conversation");
    expect(lastButtons(t.adapter).map((b) => b.text)).toEqual(["Santander", "Caja", "Socio: Juan"]);
    await t.press(t.button("Santander"), "2");
    const [expense] = calls(t.state, "confirmExpense");
    expect(expense).toMatchObject({
      supplierPartyId: "sup-epec",
      totalAmountMinor: "8500000",
      invoiceKind: "C",
      costType: "variable",
      allowedRoles: ["ADMIN", "OPERATOR", "ACCOUNTANT"],
    });
    expect(expense?.paidByPartnerPartyId).toBeUndefined();
    const [payment] = calls(t.state, "recordPayment");
    expect(payment).toMatchObject({ financialAccountId: "acc-bank", amountMinor: "8500000" });
    const last = [...t.adapter.sent].reverse().find((item) => item.text !== undefined);
    expect(last?.text).toContain("✓ Gasto registrado");
    expect(last?.text).toContain("Pagado desde Santander");
    expect(lastButtons(t.adapter).map((b) => b.text)).toEqual([
      "Anular",
      "Es una venta",
      "Marcar como fijo",
    ]);
  });

  it("paid by a partner uses paid_by_partner_id and records no payment", async () => {
    const t = setup();
    await t.say("Gasté $45.000 en combustible", "1");
    await t.press(t.button("Socio: Juan"), "2");
    const [expense] = calls(t.state, "confirmExpense");
    expect(expense).toMatchObject({
      paidByPartnerPartyId: "partner-1",
      totalAmountMinor: "4500000",
    });
    expect(calls(t.state, "recordPayment")).toHaveLength(0);
    expect(calls(t.state, "registerParty")[0]).toMatchObject({
      displayName: "combustible",
      supplier: true,
    });
    expect(lastText(t)).toContain("suma a deuda con socios");
  });

  it("asks only for the missing amount", async () => {
    const t = setup();
    await t.say("Pagamos la luz", "1");
    expect(lastText(t)).toContain("¿Cuánto se pagó?");
    await t.say("85000", "2");
    expect(lastButtons(t.adapter).map((b) => b.text)).toContain("Caja");
  });

  it("offers a pending fixed expense of the month and links it", async () => {
    const state = emptyState();
    state.recurring.push({
      templateId: "tpl-luz",
      name: "Luz EPEC",
      category: null,
      defaultSupplierPartyId: "sup-epec",
      defaultSupplierName: "EPEC",
      expectedAmountMinor: "8000000",
      status: "missing",
      loadedAmountMinor: "0",
      expenses: [],
    });
    const t = setup(state);
    await t.say("Pagamos $85.000 de EPEC luz", "1");
    await t.press(t.button("Caja"), "2");
    expect(lastButtons(t.adapter).map((b) => b.text)).toEqual(["Fijo: Luz EPEC", "Es variable"]);
    await t.press(t.button("Fijo: Luz EPEC"), "3");
    expect(calls(t.state, "confirmExpense")[0]).toMatchObject({
      costType: "fixed",
      recurringTemplateId: "tpl-luz",
    });
    expect(lastButtons(t.adapter).map((b) => b.text)).toEqual(["Anular", "Es una venta"]);
  });

  it("Marcar como fijo turns a variable expense into fixed", async () => {
    const t = setup();
    await t.say("Gasté $45.000 en combustible", "1");
    await t.press(t.button("Caja"), "2");
    await t.press(t.button("Marcar como fijo"), "3");
    expect(calls(t.state, "markExpenseFixed")).toHaveLength(1);
    expect(t.state.expenses[0]?.costType).toBe("fixed");
    expect(lastText(t)).toContain("Fijo");
  });

  it("Anular removes the expense and its payment", async () => {
    const t = setup();
    await t.say("Pagamos $85.000 de EPEC luz", "1");
    await t.press(t.button("Santander"), "2");
    const paymentId = calls(t.state, "recordPayment")[0]?.paymentId;
    await t.press(t.button("Anular"), "3");
    expect(calls(t.state, "voidChatExpense")[0]).toMatchObject({ paymentId });
    expect(t.state.expenses).toHaveLength(0);
    await t.press(t.button("Anular"), "4").catch(() => undefined);
  });

  it("Es una venta from a text expense voids it and asks for the sale", async () => {
    const t = setup();
    await t.say("Gasté $45.000 en combustible", "1");
    await t.press(t.button("Caja"), "2");
    await t.press(t.button("Es una venta"), "3");
    expect(t.state.expenses).toHaveLength(0);
    expect(t.adapter.replies.at(-1)?.text).toContain("Escribime la venta");
  });

  it("a failed payment leaves nothing loaded", async () => {
    const state = emptyState();
    state.failPayment = true;
    const t = setup(state);
    await t.say("Pagamos $85.000 de EPEC luz", "1");
    await t.press(t.button("Santander"), "2");
    expect(calls(t.state, "voidChatExpense")).toHaveLength(1);
    expect(t.state.expenses).toHaveLength(0);
  });

  it("a seller cannot load expenses by text", async () => {
    const state = emptyState();
    state.chats[CHAT] = { ...state.chats[CHAT]!, userId: SELLER_USER, role: "SELLER" };
    const t = setup(state);
    expect(await t.say("Pagamos $85.000 de EPEC luz", "1")).toBe("forbidden");
    expect(calls(t.state, "openConversation")).toHaveLength(0);
  });

  it("an accountant can load an expense", async () => {
    const state = emptyState();
    state.chats[CHAT] = {
      ...state.chats[CHAT]!,
      userId: ACCOUNTANT_USER,
      role: "ACCOUNTANT",
      identityId: "id-acc",
    };
    const t = setup(state);
    await t.say("Pagamos $85.000 de EPEC luz", "1");
    await t.press(t.button("Caja"), "2");
    expect(calls(t.state, "confirmExpense")).toHaveLength(1);
  });

  it("a button from another chat is rejected", async () => {
    const t = setup();
    await t.say("Pagamos $85.000 de EPEC luz", "1");
    const data = t.button("Caja");
    await handleCallbackQuery({
      callback: { ...tap(data, "9", 100, "777"), chatExternalId: CHAT },
      catalog: t.catalog,
      adapter: t.adapter,
      publicWebUrl: PUBLIC,
      now: NOW,
    });
    expect(calls(t.state, "confirmExpense")).toHaveLength(0);
  });
});

describe("Flujo 4: gasto desde comprobante", () => {
  it("Es un gasto on a supplier invoice asks who paid and creates an A expense", async () => {
    const state = emptyState();
    state.documents["doc-1"] = docTriage({
      documentId: "doc-1",
      fields: {
        voucherType: "A",
        pointOfSale: "5",
        voucherNumber: "77",
        issueDate: "2026-12-05",
        issuerName: "EPEC",
        issuerCuit: "30999999991",
        recipientName: "Mi Empresa SA",
        recipientCuit: "30500000001",
        currency: "ARS",
        netAmountMinor: "7000000",
        vatAmountMinor: "1470000",
        totalAmountMinor: "8470000",
        cae: null,
        caeDueDate: null,
        concept: null,
        direction: "received",
      },
    });
    const t = setup(state);
    await createReceiptNotifier({ catalog: t.catalog, adapter: t.adapter, publicWebUrl: PUBLIC })({
      workspaceId: WORKSPACE,
      documentId: "doc-1",
    });
    expect(lastButtons(t.adapter).map((b) => b.text)).toEqual(["Es una venta", "Es un gasto"]);
    await t.press(t.button("Es un gasto"), "2");
    expect(lastButtons(t.adapter).map((b) => b.text)).toContain("Socio: Juan");
    await t.press(t.button("Santander"), "3");
    expect(calls(t.state, "confirmExpense")[0]).toMatchObject({
      invoiceKind: "A",
      netAmountMinor: "7000000",
      vatAmountMinor: "1470000",
      supplierPartyId: "sup-epec",
      expenseDate: "2026-12-05",
    });
    expect(calls(t.state, "recordPayment")[0]).toMatchObject({ amountMinor: "8470000" });
    await t.press(t.button("Es una venta"), "4");
    expect(t.state.expenses).toHaveLength(0);
    expect(calls(t.state, "setDocumentDirection").at(-1)).toMatchObject({ direction: "issued" });
  });
});
