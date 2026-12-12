/**
 * Sale from free text (Bloque 2A, Flujo 1). The bot asks only for what is missing,
 * in this order: amount, customer, billing, seller. Once all four are known it
 * creates the sale through the same confirmSale command the web uses. The amount
 * the user types is the NET amount, which is how the domain stores a sale. With
 * factura, the system adds 21% VAT on top.
 */
import type { ConfirmedSale, Conversation } from "@controlpyme/persistence";
import type { DecodedCallback } from "./callbacks.js";
import { encodeCallback } from "./callbacks.js";
import { formatArs, todayInBuenosAires } from "./format.js";
import {
  closePrompt,
  column,
  commandIds,
  SALE_TTL_MS,
  sendPrompt,
  uuidFrom,
  type FlowContext,
} from "./flow-context.js";
import type { InlineButton } from "./channel-adapter.js";
import { canChangeSale, SALE_CHANGE_ROLES, SALE_TEXT_ROLES } from "./permissions.js";
import { normalizeName, parseArsAmount, parseSaleText, rankNameMatches } from "./sale-text.js";

type Billing = "pending_invoice" | "no_invoice";
type Option = { readonly label: string; readonly id: string };

export type SaleDraft = {
  customerName: string | null;
  customerPartyId: string | null;
  createCustomer: boolean;
  amountMinor: string | null;
  billingStatus: Billing | null;
  sellerPartyId: string | null;
  description: string;
  options: Option[];
};

const SAVE_FAILED = "No pude guardar la venta. Revisá los datos en la web.";

/** Starts a sale from a message that has a sale verb. */
export async function startSaleText(ctx: FlowContext, text: string): Promise<void> {
  const parsed = parseSaleText(text);
  const draft: SaleDraft = {
    customerName: parsed.customerName,
    customerPartyId: null,
    createCustomer: false,
    amountMinor: parsed.amountMinor === null ? null : parsed.amountMinor.toString(),
    billingStatus: parsed.billingStatus,
    sellerPartyId: null,
    description: parsed.description ?? `Venta a ${parsed.customerName ?? "cliente"}`,
    options: [],
  };
  const conversation = await ctx.catalog.openConversation({
    workspaceId: ctx.sender.workspaceId,
    externalChatId: ctx.chatId,
    identityId: ctx.sender.identityId,
    flowType: "sale_text",
    step: "awaiting_amount",
    draft: draft as unknown as Record<string, unknown>,
    expiresAt: new Date(ctx.now.getTime() + SALE_TTL_MS),
  });
  await advanceSale(ctx, conversation, draft);
}

/** Free text typed while a sale waits for an answer. */
export async function answerSaleText(
  ctx: FlowContext,
  conversation: Conversation,
  text: string,
): Promise<void> {
  const draft = readDraft(conversation);
  if (conversation.step === "awaiting_amount") {
    const amount = parseArsAmount(text);
    if (amount === null) {
      await ctx.adapter.reply(ctx.chatId, {
        text: "No entendí el monto. Escribilo como 450000, 450k o 1,5 M.",
      });
      return;
    }
    draft.amountMinor = amount.toString();
  } else if (conversation.step === "awaiting_customer") {
    draft.customerName = text.trim();
    draft.customerPartyId = null;
    draft.createCustomer = false;
  } else if (conversation.step === "awaiting_billing_status") {
    const billing = parseSaleText(text).billingStatus;
    if (billing === null) {
      await ctx.adapter.reply(ctx.chatId, {
        text: "Tocá Con factura o Sin factura, o escribí cancelar.",
      });
      return;
    }
    draft.billingStatus = billing;
  } else {
    await ctx.adapter.reply(ctx.chatId, {
      text: "Tocá una de las opciones de arriba, o escribí cancelar.",
    });
    return;
  }
  await advanceSale(ctx, conversation, draft);
}

/**
 * A button of a sale prompt, or Anular / cambiar facturación on a created sale.
 * Returns a Spanish notice when nothing changes, or null when the tap was applied.
 */
export async function handleSaleCallback(
  ctx: FlowContext,
  conversation: Conversation,
  decoded: DecodedCallback,
  messageId: number | null,
): Promise<string | null> {
  const draft = readDraft(conversation);
  const gone = "Esa opción ya no está disponible.";
  switch (decoded.code) {
    case "ck": {
      const option = draft.options[decoded.index ?? -1];
      if (conversation.step !== "awaiting_customer" || option === undefined) {
        return gone;
      }
      draft.customerPartyId = option.id;
      draft.customerName = option.label;
      draft.createCustomer = false;
      await closePrompt(ctx, messageId, `✓ Cliente: ${option.label}`);
      await advanceSale(ctx, conversation, draft);
      return null;
    }
    case "cn": {
      if (conversation.step !== "awaiting_customer" || draft.customerName === null) {
        return gone;
      }
      draft.createCustomer = true;
      draft.customerPartyId = null;
      await closePrompt(ctx, messageId, `✓ Cliente nuevo: ${draft.customerName}`);
      await advanceSale(ctx, conversation, draft);
      return null;
    }
    case "bp":
    case "bn": {
      if (conversation.step !== "awaiting_billing_status") {
        return gone;
      }
      draft.billingStatus = decoded.code === "bp" ? "pending_invoice" : "no_invoice";
      await closePrompt(ctx, messageId, `✓ ${billingLabel(draft.billingStatus)}`);
      await advanceSale(ctx, conversation, draft);
      return null;
    }
    case "sl": {
      const option = draft.options[decoded.index ?? -1];
      if (conversation.step !== "awaiting_seller" || option === undefined) {
        return gone;
      }
      draft.sellerPartyId = option.id;
      await closePrompt(ctx, messageId, `✓ Vendedor: ${option.label}`);
      await advanceSale(ctx, conversation, draft);
      return null;
    }
    case "an":
      return voidFromChat(ctx, conversation, messageId);
    case "cb":
      return changeBillingFromChat(ctx, conversation, messageId);
    default:
      return gone;
  }
}

/** Walks the draft forward and asks for the first missing piece, or creates the sale. */
export async function advanceSale(
  ctx: FlowContext,
  conversation: Conversation,
  draft: SaleDraft,
): Promise<void> {
  const save = (step: Conversation["step"]) =>
    ctx.catalog.saveConversation({
      workspaceId: conversation.workspaceId,
      id: conversation.id,
      patch: { step, draft: draft as unknown as Record<string, unknown> },
    });

  if (draft.amountMinor === null) {
    const current = await save("awaiting_amount");
    await sendPrompt(ctx, current, {
      text: "¿De cuánto fue la venta? Escribí el monto, por ejemplo 450000, 450k o 1,5 M.",
    });
    return;
  }

  if (draft.customerPartyId === null && !draft.createCustomer) {
    if (draft.customerName === null) {
      const current = await save("awaiting_customer");
      await sendPrompt(ctx, current, {
        text: "¿A quién le vendiste? Escribí el nombre del cliente.",
      });
      return;
    }
    const customers = await ctx.catalog.listCustomers(conversation.workspaceId);
    const wanted = normalizeName(draft.customerName);
    const exact = customers.find((customer) => normalizeName(customer.displayName) === wanted);
    if (exact !== undefined) {
      draft.customerPartyId = exact.partyId;
      draft.customerName = exact.displayName;
    } else {
      const matches = rankNameMatches(
        draft.customerName,
        customers.map((customer) => ({ id: customer.partyId, name: customer.displayName })),
        4,
      );
      draft.options = matches.map((match) => ({ label: match.name, id: match.id }));
      const buttons: InlineButton[] = draft.options.map((option, index) => ({
        text: option.label,
        callbackData: encodeCallback("ck", conversation.id, index),
      }));
      buttons.push({
        text: `Crear cliente "${draft.customerName}"`,
        callbackData: encodeCallback("cn", conversation.id),
      });
      const current = await save("awaiting_customer");
      await sendPrompt(ctx, current, {
        text:
          matches.length > 0
            ? "Encontré clientes parecidos. ¿Cuál es?"
            : `No tengo a "${draft.customerName}" como cliente. ¿Lo creo?`,
        buttons: column(buttons),
      });
      return;
    }
  }

  if (draft.billingStatus === null) {
    const current = await save("awaiting_billing_status");
    await sendPrompt(ctx, current, {
      text: "¿La venta lleva factura?",
      buttons: [
        [
          { text: "Con factura", callbackData: encodeCallback("bp", conversation.id) },
          { text: "Sin factura", callbackData: encodeCallback("bn", conversation.id) },
        ],
      ],
    });
    return;
  }

  if (draft.sellerPartyId === null) {
    const seller = await chooseSeller(ctx, conversation);
    if (seller.kind === "resolved") {
      draft.sellerPartyId = seller.sellerPartyId;
    } else if (seller.kind === "options") {
      draft.options = seller.options;
      const current = await save("awaiting_seller");
      await sendPrompt(ctx, current, {
        text: "¿Quién vendió?",
        buttons: column(
          seller.options.map((option, index) => ({
            text: option.label,
            callbackData: encodeCallback("sl", conversation.id, index),
          })),
        ),
      });
      return;
    } else {
      await ctx.catalog.saveConversation({
        workspaceId: conversation.workspaceId,
        id: conversation.id,
        patch: { step: "cancelled" },
      });
      await ctx.adapter.reply(ctx.chatId, { text: seller.message });
      return;
    }
  }

  await createSale(ctx, conversation, draft);
}

async function createSale(
  ctx: FlowContext,
  conversation: Conversation,
  draft: SaleDraft,
): Promise<void> {
  const billing = draft.billingStatus ?? "pending_invoice";
  const ids = commandIds(`${conversation.id}:sale`);
  const today = todayInBuenosAires(ctx.now);
  if (draft.sellerPartyId === null || draft.amountMinor === null) {
    throw new Error("sale draft is incomplete");
  }
  try {
    let customerPartyId = draft.customerPartyId;
    if (customerPartyId === null) {
      const party = await ctx.catalog.registerParty({
        workspaceId: ctx.sender.workspaceId,
        actorId: ctx.sender.userId,
        idempotencyKey: `telegram:${conversation.id}:customer`,
        commandId: ids.commandId,
        correlationId: ids.correlationId,
        partyId: uuidFrom(`${conversation.id}:customer`),
        displayName: draft.customerName ?? "Cliente",
        customer: true,
        seller: false,
      });
      customerPartyId = party.result.partyId;
    }
    const saved = await ctx.catalog.confirmSale({
      workspaceId: ctx.sender.workspaceId,
      actorId: ctx.sender.userId,
      idempotencyKey: `telegram:${conversation.id}:sale`,
      commandId: ids.commandId,
      correlationId: ids.correlationId,
      saleId: uuidFrom(`${conversation.id}:sale`),
      customerPartyId,
      sellerPartyId: draft.sellerPartyId,
      description: draft.description,
      saleDate: today,
      dueDate: today,
      expectedCashDate: today,
      currency: "ARS",
      netAmountMinor: draft.amountMinor,
      billingStatus: billing,
      actorRoles: SALE_TEXT_ROLES,
    });
    const done = await ctx.catalog.saveConversation({
      workspaceId: conversation.workspaceId,
      id: conversation.id,
      patch: {
        step: "completed",
        draft: { ...draft, customerPartyId } as unknown as Record<string, unknown>,
        createdEntity: { type: "sale", id: saved.result.saleId },
      },
    });
    await sendPrompt(
      ctx,
      done,
      saleSummary(conversation.id, saved.result, draft.customerName ?? "Cliente"),
    );
  } catch {
    await ctx.catalog.saveConversation({
      workspaceId: conversation.workspaceId,
      id: conversation.id,
      patch: { step: "cancelled" },
    });
    await ctx.adapter.reply(ctx.chatId, { text: SAVE_FAILED });
  }
}

/** Summary of a created or changed sale, with Anular and billing buttons. */
export function saleSummary(
  conversationId: string,
  sale: ConfirmedSale,
  customerName: string,
): { text: string; buttons: InlineButton[][] } {
  const billing = sale.billingStatus;
  const amounts =
    billing === "no_invoice"
      ? `Monto: ${formatArs(sale.netAmountMinor)} (sin factura, sin IVA)`
      : `Neto: ${formatArs(sale.netAmountMinor)} · IVA: ${formatArs(sale.vatAmountMinor)} · Total: ${formatArs(sale.totalAmountMinor)}`;
  const text = [
    "✓ Venta registrada",
    `Cliente: ${customerName}`,
    amounts,
    `Facturación: ${billingLabel(billing)}`,
    `Saldo pendiente: ${formatArs(sale.receivableOpenAmountMinor)}`,
  ].join("\n");
  const buttons: InlineButton[] = [
    { text: "Anular", callbackData: encodeCallback("an", conversationId) },
  ];
  if (billing === "pending_invoice" || billing === "no_invoice") {
    buttons.push({
      text: billing === "pending_invoice" ? "Cambiar a sin factura" : "Cambiar a con factura",
      callbackData: encodeCallback("cb", conversationId),
    });
  }
  return { text, buttons: column(buttons) };
}

async function voidFromChat(
  ctx: FlowContext,
  conversation: Conversation,
  messageId: number | null,
): Promise<string | null> {
  const saleId = completedSale(conversation);
  if (saleId === null) {
    return "Esa venta ya no se puede anular desde acá.";
  }
  if (!canChangeSale(ctx.sender.role) || conversation.userId !== ctx.sender.userId) {
    return "No tenés permiso para anular esta venta.";
  }
  const sale = await ctx.catalog.readConfirmedSale(
    conversation.workspaceId,
    saleId,
    ctx.sender.userId,
  );
  if (sale.billingStatus === "invoiced") {
    return "La venta ya está facturada. Pedí a un admin que la revise en la web.";
  }
  if (sale.collectionState !== "pending") {
    return "La venta ya tiene cobros y no se puede anular desde Telegram.";
  }
  try {
    await ctx.catalog.voidConfirmedSale({
      workspaceId: ctx.sender.workspaceId,
      actorId: ctx.sender.userId,
      idempotencyKey: `telegram-callback:${ctx.updateKey}:void`,
      ...commandIds(`${ctx.updateKey}:void`),
      saleId,
      reason: "Anulada desde Telegram",
      actorRoles: SALE_CHANGE_ROLES,
    });
  } catch {
    return "No pude anular la venta. Revisala en la web.";
  }
  await editOrReply(ctx, messageId, "✗ Venta anulada");
  return null;
}

async function changeBillingFromChat(
  ctx: FlowContext,
  conversation: Conversation,
  messageId: number | null,
): Promise<string | null> {
  const saleId = completedSale(conversation);
  if (saleId === null) {
    return "Esa venta ya no se puede cambiar desde acá.";
  }
  if (!canChangeSale(ctx.sender.role) || conversation.userId !== ctx.sender.userId) {
    return "No tenés permiso para cambiar esta venta.";
  }
  const current = await ctx.catalog.readConfirmedSale(
    conversation.workspaceId,
    saleId,
    ctx.sender.userId,
  );
  if (current.billingStatus === "invoiced") {
    return "La venta ya está facturada y no se puede cambiar.";
  }
  if (current.collectionState !== "pending") {
    return "La venta ya tiene cobros y no se puede cambiar.";
  }
  const next: Billing =
    current.billingStatus === "pending_invoice" ? "no_invoice" : "pending_invoice";
  try {
    const changed = await ctx.catalog.changeSaleBillingStatus({
      workspaceId: ctx.sender.workspaceId,
      actorId: ctx.sender.userId,
      idempotencyKey: `telegram-callback:${ctx.updateKey}:billing`,
      ...commandIds(`${ctx.updateKey}:billing`),
      saleId,
      billingStatus: next,
      actorRoles: SALE_CHANGE_ROLES,
    });
    const customerName = readDraft(conversation).customerName ?? "Cliente";
    const summary = saleSummary(conversation.id, changed.result, customerName);
    if (messageId === null) {
      await ctx.adapter.prompt(ctx.chatId, summary);
    } else {
      await ctx.adapter.edit(ctx.chatId, messageId, summary);
    }
    return null;
  } catch {
    return "No pude cambiar la facturación. Revisala en la web.";
  }
}

/** The sale this conversation created, when the conversation is completed. */
export function completedSale(conversation: Conversation): string | null {
  if (conversation.step !== "completed" || conversation.createdEntityType !== "sale") {
    return null;
  }
  return conversation.createdEntityId;
}

async function editOrReply(
  ctx: FlowContext,
  messageId: number | null,
  text: string,
): Promise<void> {
  if (messageId === null) {
    await ctx.adapter.reply(ctx.chatId, { text });
    return;
  }
  try {
    await ctx.adapter.edit(ctx.chatId, messageId, { text });
  } catch {
    await ctx.adapter.reply(ctx.chatId, { text });
  }
}

export type SellerChoice =
  | { kind: "resolved"; sellerPartyId: string }
  | { kind: "options"; options: Option[] }
  | { kind: "none"; message: string };

/**
 * Seller of the sale. A linked seller is their own seller. Otherwise the single
 * seller of the workspace, or the choice among up to five sellers.
 */
export async function chooseSeller(
  ctx: FlowContext,
  conversation: Conversation,
): Promise<SellerChoice> {
  const association = await ctx.catalog.resolveSeller(conversation.workspaceId, ctx.sender.userId);
  if (association.outcome === "resolved") {
    return { kind: "resolved", sellerPartyId: association.sellerId };
  }
  if (ctx.sender.role === "SELLER") {
    return {
      kind: "none",
      message:
        "Tu usuario no tiene un vendedor asociado. Pedí que te lo asocien desde Configuración.",
    };
  }
  const sellers = await ctx.catalog.listSellers(conversation.workspaceId);
  const only = sellers.length === 1 ? sellers[0] : undefined;
  if (only !== undefined) {
    return { kind: "resolved", sellerPartyId: only.partyId };
  }
  if (sellers.length === 0) {
    return { kind: "none", message: "No hay vendedores cargados. Cargá uno desde la web." };
  }
  return {
    kind: "options",
    options: sellers
      .slice(0, 5)
      .map((seller) => ({ label: seller.displayName, id: seller.partyId })),
  };
}

export function billingLabel(billing: string): string {
  if (billing === "invoiced") {
    return "Facturada";
  }
  if (billing === "no_invoice") {
    return "Sin factura";
  }
  return "Con factura (falta cargar la factura)";
}

export function readDraft(conversation: Conversation): SaleDraft {
  const raw = conversation.draft as Partial<SaleDraft>;
  return {
    customerName: raw.customerName ?? null,
    customerPartyId: raw.customerPartyId ?? null,
    createCustomer: raw.createCustomer === true,
    amountMinor: raw.amountMinor ?? null,
    billingStatus: raw.billingStatus ?? null,
    sellerPartyId: raw.sellerPartyId ?? null,
    description: raw.description ?? "Venta",
    options: Array.isArray(raw.options) ? raw.options : [],
  };
}
