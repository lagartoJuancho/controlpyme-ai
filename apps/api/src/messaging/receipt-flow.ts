/**
 * Receipt triage for a PDF or photo that came by Telegram (Bloque 2A, Flujo 2).
 *
 * Opened by the extraction worker once a receipt is processed. An issued receipt
 * (the company sold) is matched to a pending_invoice sale: one clear match is
 * invoiced at once and linked, the rest are offered as buttons. A received
 * receipt (a supplier invoice) waits for "Es una venta". An unknown direction
 * offers both choices. Nothing here creates an expense (that is 2B).
 */
import {
  normalizeCuit,
  type Conversation,
  type DocumentTriage,
  type ExtractedDocumentFields,
} from "@controlpyme/persistence";
import { encodeCallback, type DecodedCallback } from "./callbacks.js";
import { formatArs, formatDayMonthYear, todayInBuenosAires, voucherLabel } from "./format.js";
import {
  closePrompt,
  column,
  commandIds,
  RECEIPT_TTL_MS,
  sendPrompt,
  uuidFrom,
  type FlowContext,
} from "./flow-context.js";
import type { InlineButton } from "./channel-adapter.js";
import { canTriageReceipt, RECEIPT_TRIAGE_ROLES } from "./permissions.js";
import { nameScore, normalizeName } from "./sale-text.js";
import { billingLabel, chooseSeller, completedSale } from "./sale-flow.js";
import { startExpenseFromReceipt } from "./expense-flow.js";
import { startCollectionFromReceipt } from "./collection-flow.js";
import { canCreateExpense, canRecordCollection } from "./permissions.js";
import { parseCaption, type CaptionHints } from "./caption.js";

type Invoice = {
  readonly invoiceType: "A" | "B" | "C";
  readonly pointOfSale: number;
  readonly invoiceNumber: number;
  readonly cae?: string;
};

type Candidate = { readonly saleId: string; readonly label: string };

export type ReceiptDraft = {
  direction: "issued" | "received" | null;
  candidates: Candidate[];
  pendingSellers: Array<{ readonly label: string; readonly id: string }>;
  customerPartyId: string | null;
};

/** Opens the triage for one processed receipt and tells the linked user about it. */
export async function triageReceipt(ctx: FlowContext, documentId: string): Promise<void> {
  const triage = await ctx.catalog.readDocumentTriage(ctx.sender.workspaceId, documentId);
  if (triage === null || triage.channel !== "telegram") {
    return;
  }
  if (triage.linkStatus === "linked" || triage.reviewStatus !== "pending") {
    return;
  }
  if (!canTriageReceipt(ctx.sender.role)) {
    await ctx.adapter.prompt(ctx.chatId, {
      text: "Recibimos el comprobante. Lo clasifica un admin, operador o contador desde Comprobantes.",
    });
    return;
  }
  const direction = triage.fields?.direction ?? null;
  const hints = parseCaption(triage.channelCaption);
  const route = autoRoute(direction, triage.fields, hints, ctx.sender.role);
  if (route === "check" || route === "collection") {
    // The caption or the vision read already says it is a collection: skip the question.
    await startCollectionFromReceipt(
      ctx,
      documentId,
      triage.fields,
      route === "check" ? "check" : "transfer",
      null,
      hints,
    );
    return;
  }
  const conversation = await ctx.catalog.openConversation({
    workspaceId: ctx.sender.workspaceId,
    externalChatId: ctx.chatId,
    identityId: ctx.sender.identityId,
    flowType: "document_triage",
    step: "awaiting_direction",
    draft: {
      direction,
      candidates: [],
      pendingSellers: [],
      customerPartyId: null,
    } as ReceiptDraft as unknown as Record<string, unknown>,
    documentId,
    expiresAt: new Date(ctx.now.getTime() + RECEIPT_TTL_MS),
  });
  if (direction === "issued") {
    await offerMatch(ctx, conversation, triage, null, true);
    return;
  }
  if (route === "expense") {
    const notice = await classify(ctx, conversation, null, "received");
    if (notice !== null) {
      await ctx.adapter.reply(ctx.chatId, { text: notice });
    }
    return;
  }
  const choices: InlineButton[] = [
    { text: "Es una venta", callbackData: encodeCallback("dv", conversation.id) },
  ];
  choices.push({ text: "Es un gasto", callbackData: encodeCallback("dg", conversation.id) });
  if (direction === null && canRecordCollection(ctx.sender.role)) {
    // A transfer screenshot or a check photo has no direction: offer the collection paths.
    choices.push({ text: "Cobro de venta", callbackData: encodeCallback("dc", conversation.id) });
    choices.push({ text: "Es un cheque", callbackData: encodeCallback("dk", conversation.id) });
  }
  await sendPrompt(ctx, conversation, {
    text: `${receiptSummary(triage.fields)}${captionLine(triage.channelCaption)}\n${direction === "received" ? "Parece una factura de proveedor." : "No pude saber si es una venta o un gasto."}`,
    buttons: column(choices),
  });
}

/** A button of a receipt prompt. Returns a notice, or null when applied. */
export async function handleReceiptCallback(
  ctx: FlowContext,
  conversation: Conversation,
  decoded: DecodedCallback,
  messageId: number | null,
): Promise<string | null> {
  const documentId = conversation.documentId;
  if (documentId === null) {
    return "Esa opción ya no está disponible.";
  }
  const gone = "Esa opción ya no está disponible.";
  const draft = readReceiptDraft(conversation);
  switch (decoded.code) {
    case "dv":
      return classify(ctx, conversation, messageId, "issued");
    case "dg":
      return classify(ctx, conversation, messageId, "received");
    case "dx":
      return classify(ctx, conversation, messageId, "issued");
    case "dc":
    case "dk": {
      if (!canRecordCollection(ctx.sender.role) || conversation.userId !== ctx.sender.userId) {
        return "No tenés permiso para registrar cobros desde Telegram.";
      }
      const triage = await ctx.catalog.readDocumentTriage(ctx.sender.workspaceId, documentId);
      if (triage === null || triage.linkStatus === "linked") {
        return "Ese comprobante ya fue confirmado en la web.";
      }
      await startCollectionFromReceipt(
        ctx,
        documentId,
        triage.fields,
        decoded.code === "dk" ? "check" : "transfer",
        messageId,
        parseCaption(triage.channelCaption),
      );
      return null;
    }
    case "dm": {
      const candidate = draft.candidates[decoded.index ?? -1];
      if (conversation.step !== "awaiting_sale_match" || candidate === undefined) {
        return gone;
      }
      return applyMatch(ctx, conversation, documentId, candidate.saleId, messageId);
    }
    case "dz":
      if (conversation.step !== "awaiting_sale_match") {
        return gone;
      }
      return createInvoicedSale(ctx, conversation, documentId, messageId);
    case "sl": {
      const seller = draft.pendingSellers[decoded.index ?? -1];
      if (conversation.step !== "awaiting_sale_match" || seller === undefined) {
        return gone;
      }
      return createInvoicedSale(ctx, conversation, documentId, messageId, seller.id);
    }
    case "du":
      return undoFromChat(ctx, conversation, documentId, messageId);
    case "da":
      return voidCreatedFromChat(ctx, conversation, documentId, messageId);
    default:
      return gone;
  }
}

/** "Es una venta" or "Es un gasto", from the prompt or from a finished match. */
async function classify(
  ctx: FlowContext,
  conversation: Conversation,
  messageId: number | null,
  direction: "issued" | "received",
): Promise<string | null> {
  const documentId = conversation.documentId;
  if (documentId === null) {
    return "Esa opción ya no está disponible.";
  }
  if (!canTriageReceipt(ctx.sender.role) || conversation.userId !== ctx.sender.userId) {
    return "No tenés permiso para clasificar este comprobante.";
  }
  const triage = await ctx.catalog.readDocumentTriage(ctx.sender.workspaceId, documentId);
  if (triage === null) {
    return "No encontré el comprobante.";
  }
  const matchedSale = completedSale(conversation);
  if (matchedSale !== null) {
    // A finished match is undone first, so the receipt is unlinked again.
    const undone = await undoMatch(ctx, documentId, matchedSale, triage.reviewItemId);
    if (undone !== null) {
      return undone;
    }
  } else if (triage.linkStatus === "linked") {
    return "Ese comprobante ya fue confirmado en la web.";
  }
  if (direction === "received") {
    try {
      await ctx.catalog.setDocumentDirection({
        workspaceId: ctx.sender.workspaceId,
        actorId: ctx.sender.userId,
        idempotencyKey: `telegram-callback:${ctx.updateKey}:direction`,
        ...commandIds(`${ctx.updateKey}:direction`),
        documentId,
        direction: "received",
        allowedRoles: RECEIPT_TRIAGE_ROLES,
      });
    } catch {
      return "No pude marcar el comprobante. Revisalo en la web.";
    }
    await ctx.catalog.saveConversation({
      workspaceId: conversation.workspaceId,
      id: conversation.id,
      patch: {
        step: "completed",
        draft: { ...readReceiptDraft(conversation), direction: "received" } as unknown as Record<
          string,
          unknown
        >,
      },
    });
    if (canCreateExpense(ctx.sender.role)) {
      await startExpenseFromReceipt(
        ctx,
        documentId,
        triage.fields,
        messageId,
        parseCaption(triage.channelCaption),
      );
      return null;
    }
    const text = `✓ Marcado como Gasto\n${receiptSummary(triage.fields)}`;
    const buttons = column([
      { text: "Cambiar a Venta", callbackData: encodeCallback("dx", conversation.id) },
    ]);
    if (messageId === null) {
      await ctx.adapter.prompt(ctx.chatId, { text, buttons });
    } else {
      await ctx.adapter.edit(ctx.chatId, messageId, { text, buttons });
    }
    return null;
  }
  try {
    await ctx.catalog.setDocumentDirection({
      workspaceId: ctx.sender.workspaceId,
      actorId: ctx.sender.userId,
      idempotencyKey: `telegram-callback:${ctx.updateKey}:direction`,
      ...commandIds(`${ctx.updateKey}:direction`),
      documentId,
      direction: "issued",
      allowedRoles: RECEIPT_TRIAGE_ROLES,
    });
  } catch {
    return "No pude marcar el comprobante. Revisalo en la web.";
  }
  const fresh = await ctx.catalog.readDocumentTriage(ctx.sender.workspaceId, documentId);
  if (fresh === null) {
    return "No encontré el comprobante.";
  }
  await offerMatch(ctx, conversation, fresh, messageId, true);
  return null;
}

/**
 * Looks for the pending sale this receipt pays. One clear match is invoiced and
 * linked. Otherwise the candidates become buttons, with the option to create an
 * invoiced sale when the receipt has the data for one.
 */
async function offerMatch(
  ctx: FlowContext,
  conversation: Conversation,
  triage: DocumentTriage,
  messageId: number | null,
  allowAuto: boolean,
): Promise<void> {
  const fields = triage.fields;
  const documentId = triage.documentId;
  const sales = await ctx.catalog.listPendingInvoiceSales(
    ctx.sender.workspaceId,
    ctx.sender.userId,
  );
  const invoice = invoiceOf(fields);
  const total = minorOf(fields?.totalAmountMinor ?? null);
  const cuit = normalizeCuit(fields?.recipientCuit ?? null);
  const recipient = fields?.recipientName ?? null;
  const scored = sales.map((sale) => ({
    sale,
    cuitMatch: cuit !== null && normalizeCuit(sale.customerTaxId) === cuit,
    amountMatch: total !== null && withinTolerance(BigInt(sale.totalAmountMinor), total),
    nameMatch:
      recipient !== null &&
      nameScore(normalizeName(recipient), normalizeName(sale.customerName)) >= 0.9,
  }));
  const strong = scored.filter((item) => (item.cuitMatch || item.nameMatch) && item.amountMatch);
  if (allowAuto && strong.length === 1 && invoice !== null && strong[0] !== undefined) {
    await applyMatch(ctx, conversation, documentId, strong[0].sale.saleId, messageId);
    return;
  }
  const ranked = scored
    .filter((item) => item.cuitMatch || item.nameMatch || item.amountMatch)
    .sort((a, b) => score(b) - score(a))
    .slice(0, 4);
  const candidates: Candidate[] = ranked.map((item) => ({
    saleId: item.sale.saleId,
    label: `${item.sale.customerName} · ${formatArs(item.sale.totalAmountMinor)}`,
  }));
  const buttons: InlineButton[] = candidates.map((candidate, index) => ({
    text: candidate.label,
    callbackData: encodeCallback("dm", conversation.id, index),
  }));
  if (invoice !== null && createsInvoicedSale(fields)) {
    buttons.push({
      text: "Crear venta nueva facturada",
      callbackData: encodeCallback("dz", conversation.id),
    });
  }
  buttons.push({ text: "Es un gasto", callbackData: encodeCallback("dg", conversation.id) });
  const draft = readReceiptDraft(conversation);
  const next = { ...draft, direction: "issued" as const, candidates };
  const saved = await ctx.catalog.saveConversation({
    workspaceId: conversation.workspaceId,
    id: conversation.id,
    patch: { step: "awaiting_sale_match", draft: next as unknown as Record<string, unknown> },
  });
  const text = [
    receiptSummary(fields),
    candidates.length > 0
      ? "No encontré una venta que coincida sin dudas. Elegí una:"
      : "No encontré una venta pendiente de facturar que coincida.",
  ].join("\n");
  if (messageId !== null) {
    await ctx.adapter.edit(ctx.chatId, messageId, { text, buttons: column(buttons) });
    await ctx.catalog.saveConversation({
      workspaceId: saved.workspaceId,
      id: saved.id,
      patch: { telegramMessageId: messageId },
    });
    return;
  }
  await sendPrompt(ctx, saved, { text, buttons: column(buttons) });
}

/** Invoices the chosen sale with the receipt data and links the receipt to it. */
async function applyMatch(
  ctx: FlowContext,
  conversation: Conversation,
  documentId: string,
  saleId: string,
  messageId: number | null,
): Promise<string | null> {
  const triage = await ctx.catalog.readDocumentTriage(ctx.sender.workspaceId, documentId);
  if (triage === null || triage.reviewItemId === null) {
    return "Ese comprobante ya fue confirmado en la web.";
  }
  if (triage.linkStatus === "linked") {
    return "Ese comprobante ya fue confirmado en la web.";
  }
  const invoice = invoiceOf(triage.fields);
  if (invoice === null) {
    return "No pude leer los datos de la factura. Revisala en la web.";
  }
  try {
    await ctx.catalog.invoiceConfirmedSale({
      workspaceId: ctx.sender.workspaceId,
      actorId: ctx.sender.userId,
      idempotencyKey: `telegram-callback:${ctx.updateKey}:invoice`,
      ...commandIds(`${ctx.updateKey}:invoice`),
      saleId,
      invoice,
      actorRoles: RECEIPT_TRIAGE_ROLES,
    });
  } catch {
    return "Esa venta ya no está pendiente de factura.";
  }
  try {
    await ctx.catalog.linkDocumentReview({
      workspaceId: ctx.sender.workspaceId,
      actorId: ctx.sender.userId,
      idempotencyKey: `telegram-callback:${ctx.updateKey}:link`,
      ...commandIds(`${ctx.updateKey}:link`),
      reviewItemId: triage.reviewItemId,
      linkId: uuidFrom(`${documentId}:link`),
      subject: { type: "sale", id: saleId },
      allowedRoles: RECEIPT_TRIAGE_ROLES,
    });
  } catch {
    await ctx.catalog.revertSaleInvoice({
      workspaceId: ctx.sender.workspaceId,
      actorId: ctx.sender.userId,
      idempotencyKey: `telegram-callback:${ctx.updateKey}:revert`,
      ...commandIds(`${ctx.updateKey}:revert`),
      saleId,
      actorRoles: RECEIPT_TRIAGE_ROLES,
    });
    return "No pude vincular el comprobante. La venta quedó como estaba.";
  }
  const sale = await ctx.catalog.readConfirmedSale(
    ctx.sender.workspaceId,
    saleId,
    ctx.sender.userId,
  );
  const done = await ctx.catalog.saveConversation({
    workspaceId: conversation.workspaceId,
    id: conversation.id,
    patch: {
      step: "completed",
      draft: { ...readReceiptDraft(conversation), direction: "issued" } as unknown as Record<
        string,
        unknown
      >,
      createdEntity: { type: "sale", id: saleId },
    },
  });
  const text = [
    "✓ Factura vinculada a la venta",
    receiptSummary(triage.fields),
    `Venta: ${formatArs(sale.totalAmountMinor)} · Facturación: ${billingLabel(sale.billingStatus)}`,
  ].join("\n");
  const buttons = column([
    { text: "Deshacer", callbackData: encodeCallback("du", done.id) },
    { text: "Es un gasto", callbackData: encodeCallback("dg", done.id) },
  ]);
  if (messageId === null) {
    await ctx.adapter.prompt(ctx.chatId, { text, buttons });
  } else {
    await ctx.adapter.edit(ctx.chatId, messageId, { text, buttons });
  }
  return null;
}

/** Creates an invoiced sale from the receipt, then links the receipt to it. */
async function createInvoicedSale(
  ctx: FlowContext,
  conversation: Conversation,
  documentId: string,
  messageId: number | null,
  chosenSellerId?: string,
): Promise<string | null> {
  const triage = await ctx.catalog.readDocumentTriage(ctx.sender.workspaceId, documentId);
  if (triage === null || triage.reviewItemId === null || triage.linkStatus === "linked") {
    return "Ese comprobante ya fue confirmado en la web.";
  }
  const fields = triage.fields;
  const invoice = invoiceOf(fields);
  const net = minorOf(fields?.netAmountMinor ?? null);
  if (invoice === null || net === null || !createsInvoicedSale(fields)) {
    return "No tengo los datos para crear la venta. Creala desde la web.";
  }
  const draft = readReceiptDraft(conversation);
  let sellerPartyId = chosenSellerId ?? null;
  if (sellerPartyId === null) {
    const association = await chooseSeller(ctx, conversation);
    if (association.kind === "resolved") {
      sellerPartyId = association.sellerPartyId;
    } else if (association.kind === "options") {
      const next = { ...draft, pendingSellers: association.options };
      await ctx.catalog.saveConversation({
        workspaceId: conversation.workspaceId,
        id: conversation.id,
        patch: { step: "awaiting_sale_match", draft: next as unknown as Record<string, unknown> },
      });
      const buttons = column(
        association.options.map((option, index) => ({
          text: option.label,
          callbackData: encodeCallback("sl", conversation.id, index),
        })),
      );
      const text = "¿Quién vendió? Elegí el vendedor:";
      if (messageId === null) {
        await ctx.adapter.prompt(ctx.chatId, { text, buttons });
      } else {
        await ctx.adapter.edit(ctx.chatId, messageId, { text, buttons });
      }
      return null;
    } else {
      return association.message;
    }
  }
  const customerPartyId = await customerForReceipt(ctx, conversation, fields);
  const day = fields?.issueDate ?? todayInBuenosAires(ctx.now);
  const ids = commandIds(`${conversation.id}:receipt-sale`);
  const saleId = uuidFrom(`${conversation.id}:receipt-sale`);
  try {
    await ctx.catalog.confirmSale({
      workspaceId: ctx.sender.workspaceId,
      actorId: ctx.sender.userId,
      idempotencyKey: `telegram:${conversation.id}:receipt-sale`,
      commandId: ids.commandId,
      correlationId: ids.correlationId,
      saleId,
      customerPartyId,
      sellerPartyId,
      description: `Factura ${voucherLabel(fields?.voucherType ?? null, fields?.pointOfSale ?? null, fields?.voucherNumber ?? null)}`,
      saleDate: day,
      dueDate: day,
      expectedCashDate: day,
      currency: "ARS",
      netAmountMinor: net.toString(),
      billingStatus: "invoiced",
      invoice,
      actorRoles: RECEIPT_TRIAGE_ROLES,
    });
  } catch {
    return "No pude crear la venta. Creala desde la web.";
  }
  try {
    await ctx.catalog.linkDocumentReview({
      workspaceId: ctx.sender.workspaceId,
      actorId: ctx.sender.userId,
      idempotencyKey: `telegram:${conversation.id}:receipt-link`,
      commandId: ids.commandId,
      correlationId: ids.correlationId,
      reviewItemId: triage.reviewItemId,
      linkId: uuidFrom(`${documentId}:link`),
      subject: { type: "sale", id: saleId },
      allowedRoles: RECEIPT_TRIAGE_ROLES,
    });
  } catch {
    return "No pude vincular el comprobante a la venta nueva. Revisalo en la web.";
  }
  const sale = await ctx.catalog.readConfirmedSale(
    ctx.sender.workspaceId,
    saleId,
    ctx.sender.userId,
  );
  const done = await ctx.catalog.saveConversation({
    workspaceId: conversation.workspaceId,
    id: conversation.id,
    patch: {
      step: "completed",
      draft: { ...draft, direction: "issued", customerPartyId } as unknown as Record<
        string,
        unknown
      >,
      createdEntity: { type: "sale", id: saleId },
    },
  });
  const text = [
    "✓ Venta creada desde el comprobante",
    receiptSummary(fields),
    `Neto: ${formatArs(sale.netAmountMinor)} · Total: ${formatArs(sale.totalAmountMinor)} · Facturada`,
  ].join("\n");
  const buttons = column([{ text: "Anular", callbackData: encodeCallback("da", done.id) }]);
  if (messageId === null) {
    await ctx.adapter.prompt(ctx.chatId, { text, buttons });
  } else {
    await ctx.adapter.edit(ctx.chatId, messageId, { text, buttons });
  }
  return null;
}

async function customerForReceipt(
  ctx: FlowContext,
  conversation: Conversation,
  fields: ExtractedDocumentFields | null,
): Promise<string> {
  const cuit = normalizeCuit(fields?.recipientCuit ?? null);
  const customers = await ctx.catalog.listCustomers(ctx.sender.workspaceId);
  const byCuit =
    cuit === null
      ? undefined
      : customers.find((customer) => normalizeCuit(customer.taxId) === cuit);
  if (byCuit !== undefined) {
    return byCuit.partyId;
  }
  const wanted = normalizeName(fields?.recipientName ?? "");
  const byName =
    wanted === ""
      ? undefined
      : customers.find((customer) => normalizeName(customer.displayName) === wanted);
  if (byName !== undefined) {
    return byName.partyId;
  }
  const ids = commandIds(`${conversation.id}:receipt-customer`);
  const party = await ctx.catalog.registerParty({
    workspaceId: ctx.sender.workspaceId,
    actorId: ctx.sender.userId,
    idempotencyKey: `telegram:${conversation.id}:receipt-customer`,
    commandId: ids.commandId,
    correlationId: ids.correlationId,
    partyId: uuidFrom(`${conversation.id}:receipt-customer`),
    displayName: fields?.recipientName ?? "Cliente",
    ...(cuit === null ? {} : { taxId: cuit }),
    customer: true,
    seller: false,
  });
  return party.result.partyId;
}

/** Deshacer: the receipt goes back to the pending list and the sale back to pending_invoice. */
async function undoFromChat(
  ctx: FlowContext,
  conversation: Conversation,
  documentId: string,
  messageId: number | null,
): Promise<string | null> {
  const saleId = completedSale(conversation);
  if (saleId === null) {
    return "Esa opción ya no está disponible.";
  }
  if (!canTriageReceipt(ctx.sender.role) || conversation.userId !== ctx.sender.userId) {
    return "No tenés permiso para deshacer este comprobante.";
  }
  const triage = await ctx.catalog.readDocumentTriage(ctx.sender.workspaceId, documentId);
  if (triage === null || triage.reviewItemId === null) {
    return "No encontré el comprobante.";
  }
  const notice = await undoMatch(ctx, documentId, saleId, triage.reviewItemId);
  if (notice !== null) {
    return notice;
  }
  const fresh = await ctx.catalog.readDocumentTriage(ctx.sender.workspaceId, documentId);
  if (fresh === null) {
    return "No encontré el comprobante.";
  }
  await offerMatch(ctx, conversation, fresh, messageId, false);
  return null;
}

/** Anular for the sale created from a receipt: unlink, revert the invoice, then void. */
async function voidCreatedFromChat(
  ctx: FlowContext,
  conversation: Conversation,
  documentId: string,
  messageId: number | null,
): Promise<string | null> {
  const saleId = completedSale(conversation);
  if (saleId === null) {
    return "Esa venta ya no se puede anular desde acá.";
  }
  if (!canTriageReceipt(ctx.sender.role) || conversation.userId !== ctx.sender.userId) {
    return "No tenés permiso para anular esta venta.";
  }
  const triage = await ctx.catalog.readDocumentTriage(ctx.sender.workspaceId, documentId);
  if (triage === null || triage.reviewItemId === null) {
    return "No encontré el comprobante.";
  }
  const sale = await ctx.catalog.readConfirmedSale(
    conversation.workspaceId,
    saleId,
    ctx.sender.userId,
  );
  if (sale.collectionState !== "pending") {
    return "La venta ya tiene cobros y no se puede anular desde Telegram.";
  }
  const notice = await undoMatch(ctx, documentId, saleId, triage.reviewItemId);
  if (notice !== null) {
    return notice;
  }
  try {
    await ctx.catalog.voidConfirmedSale({
      workspaceId: ctx.sender.workspaceId,
      actorId: ctx.sender.userId,
      idempotencyKey: `telegram-callback:${ctx.updateKey}:void-created`,
      ...commandIds(`${ctx.updateKey}:void-created`),
      saleId,
      reason: "Anulada desde Telegram",
      actorRoles: RECEIPT_TRIAGE_ROLES,
    });
  } catch {
    return "No pude anular la venta. Revisala en la web.";
  }
  const text = "✗ Venta anulada. El comprobante quedó en la cola de revisión.";
  if (messageId === null) {
    await ctx.adapter.reply(ctx.chatId, { text });
  } else {
    await closePrompt(ctx, messageId, text);
  }
  return null;
}

/** Unlinks the receipt and reverts the sale's invoice. Returns a notice on failure. */
async function undoMatch(
  ctx: FlowContext,
  documentId: string,
  saleId: string,
  reviewItemId: string | null,
): Promise<string | null> {
  void reviewItemId;
  const unlinked = await ctx.catalog
    .unlinkDocumentFromSale({
      workspaceId: ctx.sender.workspaceId,
      actorId: ctx.sender.userId,
      idempotencyKey: `telegram-callback:${ctx.updateKey}:unlink`,
      ...commandIds(`${ctx.updateKey}:unlink`),
      documentId,
      saleId,
      allowedRoles: RECEIPT_TRIAGE_ROLES,
    })
    .catch(() => null);
  if (unlinked === null) {
    return "No pude deshacer el vínculo. Revisalo en la web.";
  }
  try {
    await ctx.catalog.revertSaleInvoice({
      workspaceId: ctx.sender.workspaceId,
      actorId: ctx.sender.userId,
      idempotencyKey: `telegram-callback:${ctx.updateKey}:revert`,
      ...commandIds(`${ctx.updateKey}:revert`),
      saleId,
      actorRoles: RECEIPT_TRIAGE_ROLES,
    });
  } catch {
    await ctx.catalog
      .linkDocumentReview({
        workspaceId: ctx.sender.workspaceId,
        actorId: ctx.sender.userId,
        idempotencyKey: `telegram-callback:${ctx.updateKey}:relink`,
        ...commandIds(`${ctx.updateKey}:relink`),
        reviewItemId: unlinked.result.reviewItemId,
        linkId: uuidFrom(`${documentId}:relink:${ctx.updateKey}`),
        subject: { type: "sale", id: saleId },
        allowedRoles: RECEIPT_TRIAGE_ROLES,
      })
      .catch(() => undefined);
    return "No pude deshacer la factura: la venta ya tiene cobros.";
  }
  return null;
}

/**
 * Where a receipt goes without asking. The caption wins over the vision read.
 * An issued AFIP invoice always keeps its sale match.
 */
export function autoRoute(
  direction: "issued" | "received" | null,
  fields: ExtractedDocumentFields | null,
  hints: CaptionHints,
  role: string,
): "collection" | "check" | "expense" | null {
  if (direction === "issued") {
    return null;
  }
  const kind = fields?.paymentKind ?? null;
  const flow = fields?.transferDirection ?? null;
  const intent =
    hints.intent ??
    (kind === "check"
      ? "check"
      : kind === "bank_transfer" && flow === "incoming"
        ? "collection"
        : kind === "bank_transfer" && flow === "outgoing"
          ? "expense"
          : null);
  if ((intent === "check" || intent === "collection") && canRecordCollection(role)) {
    return intent === "check" || kind === "check" ? "check" : "collection";
  }
  if (intent === "expense" && canCreateExpense(role)) {
    return "expense";
  }
  return null;
}

function captionLine(caption: string | null): string {
  return caption === null ? "" : `\nTu nota: ${caption.slice(0, 200)}`;
}

export function receiptSummary(fields: ExtractedDocumentFields | null): string {
  if (fields === null) {
    return "Recibí un comprobante pero no pude leer sus datos. Podés revisarlo en la web.";
  }
  if (fields.paymentKind === "bank_transfer" || fields.paymentKind === "check") {
    return paymentSummary(fields);
  }
  const lines = [
    `Comprobante: ${voucherLabel(fields.voucherType, fields.pointOfSale, fields.voucherNumber)}`,
  ];
  if (fields.issueDate !== null) {
    lines.push(`Fecha: ${formatDayMonthYear(fields.issueDate)}`);
  }
  if (fields.issuerName !== null) {
    lines.push(`Emisor: ${fields.issuerName}`);
  }
  if (fields.recipientName !== null) {
    lines.push(`Receptor: ${fields.recipientName}`);
  }
  if (fields.totalAmountMinor !== null) {
    lines.push(`Total: ${formatArs(fields.totalAmountMinor)}`);
  }
  return lines.join("\n");
}

function paymentSummary(fields: ExtractedDocumentFields): string {
  const check = fields.paymentKind === "check";
  const lines = [
    check
      ? `Cheque${fields.checkNumber ? ` N° ${fields.checkNumber}` : ""}${fields.bankName ? ` · ${fields.bankName}` : ""}`
      : `Transferencia${fields.bankName ? ` · ${fields.bankName}` : ""}${
          fields.transferDirection === "incoming"
            ? " recibida"
            : fields.transferDirection === "outgoing"
              ? " enviada"
              : ""
        }`,
  ];
  if (fields.totalAmountMinor !== null) {
    lines.push(`Monto: ${formatArs(fields.totalAmountMinor)}`);
  }
  if (fields.issueDate !== null) {
    lines.push(`Fecha: ${formatDayMonthYear(fields.issueDate)}`);
  }
  if (check) {
    if (fields.checkDueDate) {
      lines.push(`Vence: ${formatDayMonthYear(fields.checkDueDate)}`);
    }
    if (fields.issuerName !== null) {
      lines.push(`Librador: ${fields.issuerName}`);
    }
  } else {
    if (fields.senderName) {
      lines.push(`De: ${fields.senderName}`);
    }
    if (fields.recipientName !== null) {
      lines.push(`Para: ${fields.recipientName}`);
    }
    if (fields.operationNumber) {
      lines.push(`Operación: ${fields.operationNumber}`);
    }
  }
  return lines.join("\n");
}

export function readReceiptDraft(conversation: Conversation): ReceiptDraft {
  const raw = conversation.draft as Partial<ReceiptDraft>;
  return {
    direction: raw.direction ?? null,
    candidates: Array.isArray(raw.candidates) ? raw.candidates : [],
    pendingSellers: Array.isArray(raw.pendingSellers) ? raw.pendingSellers : [],
    customerPartyId: raw.customerPartyId ?? null,
  };
}

/** The invoice reference the domain accepts (A, B or C), or null. */
export function invoiceOf(fields: ExtractedDocumentFields | null): Invoice | null {
  if (
    fields === null ||
    fields.voucherType === null ||
    fields.pointOfSale === null ||
    fields.voucherNumber === null
  ) {
    return null;
  }
  if (fields.voucherType !== "A" && fields.voucherType !== "B" && fields.voucherType !== "C") {
    return null;
  }
  const pointOfSale = Number(fields.pointOfSale);
  const invoiceNumber = Number(fields.voucherNumber);
  if (!Number.isInteger(pointOfSale) || !Number.isInteger(invoiceNumber)) {
    return null;
  }
  return {
    invoiceType: fields.voucherType,
    pointOfSale,
    invoiceNumber,
    ...(fields.cae === null ? {} : { cae: fields.cae }),
  };
}

/** A receipt with type A or B, net and total that carry the 21% VAT, can become a sale. */
function createsInvoicedSale(fields: ExtractedDocumentFields | null): boolean {
  if (fields === null || (fields.voucherType !== "A" && fields.voucherType !== "B")) {
    return false;
  }
  const net = minorOf(fields.netAmountMinor);
  const total = minorOf(fields.totalAmountMinor);
  if (net === null || total === null) {
    return false;
  }
  const vat = (net * 21n + 50n) / 100n;
  return withinTolerance(net + vat, total);
}

function minorOf(value: string | null): bigint | null {
  if (value === null || !/^\d+$/.test(value)) {
    return null;
  }
  return BigInt(value);
}

/** Within 1 peso or 0.5%, whichever is larger. */
function withinTolerance(sale: bigint, receipt: bigint): boolean {
  const diff = sale > receipt ? sale - receipt : receipt - sale;
  const tolerance = sale / 200n > 100n ? sale / 200n : 100n;
  return diff <= tolerance;
}

function score(item: { cuitMatch: boolean; nameMatch: boolean; amountMatch: boolean }): number {
  return (item.cuitMatch ? 2 : 0) + (item.nameMatch ? 2 : 0) + (item.amountMatch ? 1 : 0);
}

/** "Es una venta" after an expense from this receipt was removed: back to the sale match. */
export async function reopenReceiptAsSale(
  ctx: FlowContext,
  documentId: string,
): Promise<string | null> {
  try {
    await ctx.catalog.setDocumentDirection({
      workspaceId: ctx.sender.workspaceId,
      actorId: ctx.sender.userId,
      idempotencyKey: `telegram-callback:${ctx.updateKey}:direction-sale`,
      ...commandIds(`${ctx.updateKey}:direction-sale`),
      documentId,
      direction: "issued",
      allowedRoles: RECEIPT_TRIAGE_ROLES,
    });
  } catch {
    return "No pude marcar el comprobante como venta. Revisalo en la web.";
  }
  await triageReceipt(ctx, documentId);
  return null;
}
