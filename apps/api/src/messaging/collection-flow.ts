/**
 * Collection from Telegram (Bloque 2B, Flujo 3). A sentence like "Cobramos
 * $300.000 de Clínica Modelo", or a transfer screenshot or a check photo the user
 * marked as a collection, is matched to an uncollected or partial sale and
 * recorded at once: a transfer in a bank account, a check in the portfolio
 * (Cheques por cobrar). It needs no model: regex, the extraction fields when
 * there are any, and buttons for everything else.
 */
import type { Conversation, ExtractedDocumentFields } from "@controlpyme/persistence";
import { encodeCallback, type DecodedCallback } from "./callbacks.js";
import { formatArs, formatDayMonthYear, todayInBuenosAires } from "./format.js";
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
import { COLLECTION_ROLES, canRecordCollection } from "./permissions.js";
import { nameScore, normalizeName, parseArsAmount, pickAmount } from "./sale-text.js";
import type { CaptionHints } from "./caption.js";

type SaleOption = {
  readonly saleId: string;
  readonly customerPartyId: string;
  readonly label: string;
  readonly openMinor: string;
};
type AccountOption = { readonly id: string; readonly label: string };

export type CollectionDraft = {
  kind: "transfer" | "check";
  amountMinor: string | null;
  customerName: string | null;
  collectionDate: string;
  sales: SaleOption[];
  sale: SaleOption | null;
  accounts: AccountOption[];
  account: AccountOption | null;
  collectionId: string | null;
  allocatedMinor: string | null;
  /** Read from a check photo (vision) when there is one. */
  checkNumber?: string | null;
  checkBank?: string | null;
  checkIssueDate?: string | null;
  checkDueDate?: string | null;
  checkIssuer?: string | null;
  operationNumber?: string | null;
};

const COLLECTION_VERB =
  /(?<![\p{L}\d])(cobr[eé]|cobramos|cobranza|me transfirieron|nos transfirieron|transfirieron|me pagaron|nos pagaron|pag[oó] el cliente)(?![\p{L}\d])/iu;
const CHECK_WORD = /(?<![\p{L}\d])cheques?(?![\p{L}\d])/iu;
const GONE = "Esa opción ya no está disponible.";

export function isCollectionText(text: string): boolean {
  return COLLECTION_VERB.test(text);
}

/** "Cobramos $300.000 de Clínica Modelo" -> 30000000, "Clínica Modelo", transfer. */
export function parseCollectionText(text: string): {
  amountMinor: bigint | null;
  customerName: string | null;
  kind: "transfer" | "check";
} {
  const amount = pickAmount(text);
  let rest = amount === null ? text : text.slice(0, amount.start) + " " + text.slice(amount.end);
  rest = rest.replace(COLLECTION_VERB, " ");
  const named = /(?:^|\s)(?:de|del|a)\s+(.+)$/iu.exec(rest);
  const name = (named?.[1] ?? "")
    .replace(/\b(con|en|por)\s+(un\s+)?cheques?\b.*$/iu, "")
    .replace(/\b(por|con|en)\s+transferencia\b.*$/iu, "")
    .replace(/[\s,.;:-]+$/, "")
    .trim();
  return {
    amountMinor: amount?.minor ?? null,
    customerName: name === "" ? null : name.slice(0, 120),
    kind: CHECK_WORD.test(text) ? "check" : "transfer",
  };
}

export async function startCollectionText(ctx: FlowContext, text: string): Promise<void> {
  const parsed = parseCollectionText(text);
  await open(
    ctx,
    null,
    {
      kind: parsed.kind,
      amountMinor: parsed.amountMinor?.toString() ?? null,
      customerName: parsed.customerName,
    },
    null,
  );
}

/** "Cobro de venta" or "Es un cheque" on a receipt (a transfer screenshot or a check photo). */
export async function startCollectionFromReceipt(
  ctx: FlowContext,
  documentId: string,
  fields: ExtractedDocumentFields | null,
  kind: "transfer" | "check",
  messageId: number | null,
  hints?: CaptionHints,
): Promise<void> {
  const total = fields?.totalAmountMinor ?? null;
  const read = total !== null && /^\d+$/.test(total) && total !== "0" ? total : null;
  const party =
    kind === "transfer" && fields?.paymentKind === "bank_transfer"
      ? (fields.senderName ?? null)
      : (fields?.issuerName ?? null);
  const isCheck = kind === "check" && fields?.paymentKind === "check";
  await open(
    ctx,
    documentId,
    {
      kind,
      amountMinor: read ?? hints?.amountMinor ?? null,
      customerName: hints?.counterparty ?? party,
      ...(fields?.issueDate == null ? {} : { collectionDate: fields.issueDate }),
      ...(isCheck
        ? {
            checkNumber: fields.checkNumber ?? null,
            checkBank: fields.bankName ?? null,
            checkIssueDate: fields.issueDate,
            checkDueDate: fields.checkDueDate ?? null,
            checkIssuer: fields.issuerName,
          }
        : {}),
      ...(fields?.operationNumber == null ? {} : { operationNumber: fields.operationNumber }),
    },
    messageId,
  );
}

/** The check the collection records: what the photo showed, or placeholders for the web. */
export function checkInput(draft: CollectionDraft): {
  checkNumber: string;
  issuerBank: string;
  issueDate?: string;
  dueDate: string;
} {
  const dueDate = validDate(draft.checkDueDate) ?? draft.collectionDate;
  const issueDate = validDate(draft.checkIssueDate);
  return {
    checkNumber: (draft.checkNumber ?? "").trim().slice(0, 40) || "S/N",
    issuerBank: (draft.checkBank ?? "").trim().slice(0, 120) || "A completar",
    ...(issueDate !== null && issueDate <= dueDate ? { issueDate } : {}),
    dueDate,
  };
}

function validDate(value: string | null | undefined): string | null {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
}

function collectionNote(draft: CollectionDraft): string {
  const parts = ["Registrado desde Telegram"];
  if (draft.kind === "check" && draft.checkIssuer) {
    parts.push(`Librador: ${draft.checkIssuer}`);
  }
  if (draft.operationNumber) {
    parts.push(`Operación: ${draft.operationNumber}`);
  }
  return parts.join(" · ").slice(0, 500);
}

async function open(
  ctx: FlowContext,
  documentId: string | null,
  values: Partial<CollectionDraft> & Pick<CollectionDraft, "kind" | "amountMinor" | "customerName">,
  messageId: number | null,
): Promise<void> {
  const draft: CollectionDraft = {
    collectionDate: todayInBuenosAires(ctx.now),
    sales: [],
    sale: null,
    accounts: [],
    account: null,
    collectionId: null,
    allocatedMinor: null,
    ...values,
  };
  const conversation = await ctx.catalog.openConversation({
    workspaceId: ctx.sender.workspaceId,
    externalChatId: ctx.chatId,
    identityId: ctx.sender.identityId,
    flowType: "collection_entry",
    step: "awaiting_amount",
    draft: draft as unknown as Record<string, unknown>,
    ...(documentId === null ? {} : { documentId }),
    expiresAt: new Date(ctx.now.getTime() + SALE_TTL_MS),
  });
  await advance(ctx, conversation, draft, messageId);
}

export async function answerCollectionText(
  ctx: FlowContext,
  conversation: Conversation,
  text: string,
): Promise<void> {
  if (conversation.step !== "awaiting_amount") {
    await ctx.adapter.reply(ctx.chatId, {
      text: "Elegí una de las opciones de arriba, o escribí cancelar.",
    });
    return;
  }
  const amount = parseArsAmount(text) ?? pickAmount(text)?.minor ?? null;
  if (amount === null || amount <= 0n) {
    await ctx.adapter.reply(ctx.chatId, {
      text: "No entendí el monto. Escribilo así: 300000 o $300.000.",
    });
    return;
  }
  const draft = readCollectionDraft(conversation);
  draft.amountMinor = amount.toString();
  await advance(ctx, conversation, draft, null);
}

async function advance(
  ctx: FlowContext,
  conversation: Conversation,
  draft: CollectionDraft,
  messageId: number | null,
): Promise<void> {
  if (draft.amountMinor === null) {
    const saved = await save(ctx, conversation, "awaiting_amount", draft);
    await ask(ctx, saved, messageId, {
      text:
        draft.kind === "check"
          ? "No pude leer el monto del cheque. ¿De cuánto es?"
          : "¿Cuánto se cobró? Escribí el monto.",
    });
    return;
  }
  draft.sales = await saleOptions(ctx, draft);
  const saved = await save(ctx, conversation, "awaiting_customer", draft);
  if (draft.sales.length === 0) {
    await ask(ctx, saved, messageId, {
      text: `${line(draft)}\nNo encontré ventas pendientes de cobro que coincidan. Cargá el cobro desde la web.`,
    });
    return;
  }
  await ask(ctx, saved, messageId, {
    text: `${line(draft)}\n¿A qué venta corresponde?`,
    buttons: column(
      draft.sales.map((sale, index) => ({
        text: sale.label,
        callbackData: encodeCallback("cs", saved.id, index),
      })),
    ),
  });
}

export async function handleCollectionCallback(
  ctx: FlowContext,
  conversation: Conversation,
  decoded: DecodedCallback,
  messageId: number | null,
): Promise<string | null> {
  if (!canRecordCollection(ctx.sender.role) || conversation.userId !== ctx.sender.userId) {
    return "No tenés permiso para registrar cobros desde Telegram.";
  }
  const draft = readCollectionDraft(conversation);
  switch (decoded.code) {
    case "cs": {
      const sale = draft.sales[decoded.index ?? -1];
      if (conversation.step !== "awaiting_customer" || sale === undefined) {
        return GONE;
      }
      draft.sale = sale;
      if (draft.kind === "check") {
        return record(ctx, conversation, draft, messageId);
      }
      const accounts = (await ctx.catalog.listAccounts(ctx.sender.workspaceId)).filter(
        (account) =>
          account.status === "active" &&
          account.kind === "bank" &&
          account.movesCash &&
          account.currency === "ARS",
      );
      draft.accounts = accounts
        .slice(0, 8)
        .map((account) => ({ id: account.accountId, label: account.name }));
      if (draft.accounts.length === 0) {
        return "No hay una cuenta bancaria activa. Cargá el cobro desde la web.";
      }
      if (draft.accounts.length === 1) {
        draft.account = draft.accounts[0] ?? null;
        return record(ctx, conversation, draft, messageId);
      }
      const saved = await save(ctx, conversation, "awaiting_payment_source", draft);
      await ask(ctx, saved, messageId, {
        text: `${line(draft)}\n¿En qué cuenta entró?`,
        buttons: column(
          draft.accounts.map((account, index) => ({
            text: account.label,
            callbackData: encodeCallback("cc", saved.id, index),
          })),
        ),
      });
      return null;
    }
    case "cc": {
      const account = draft.accounts[decoded.index ?? -1];
      if (
        conversation.step !== "awaiting_payment_source" ||
        draft.sale === null ||
        account === undefined
      ) {
        return GONE;
      }
      draft.account = account;
      return record(ctx, conversation, draft, messageId);
    }
    case "ka":
      return voidFromChat(ctx, conversation, draft, messageId);
    default:
      return GONE;
  }
}

async function record(
  ctx: FlowContext,
  conversation: Conversation,
  draft: CollectionDraft,
  messageId: number | null,
): Promise<string | null> {
  const sale = draft.sale;
  if (sale === null || draft.amountMinor === null) {
    return GONE;
  }
  const amount = BigInt(draft.amountMinor);
  const open = BigInt(sale.openMinor);
  if (draft.kind === "check" && amount > open) {
    return "El cheque supera el saldo de esa venta. Cargalo desde la web.";
  }
  const allocated = amount < open ? amount : open;
  const collectionId = uuidFrom(`${conversation.id}:collection`);
  try {
    await ctx.catalog.recordCollection({
      workspaceId: ctx.sender.workspaceId,
      actorId: ctx.sender.userId,
      idempotencyKey: `telegram:${conversation.id}:collection`,
      ...commandIds(`${conversation.id}:collection`),
      collectionId,
      customerPartyId: sale.customerPartyId,
      amountMinor: draft.amountMinor,
      collectionDate: draft.collectionDate,
      currency: "ARS",
      note: collectionNote(draft),
      allocations: [{ saleId: sale.saleId, amountMinor: allocated.toString() }],
      ...(draft.kind === "check"
        ? { check: checkInput(draft) }
        : { financialAccountId: draft.account?.id ?? "" }),
      allowedRoles: COLLECTION_ROLES,
    });
  } catch {
    return "No pude registrar el cobro. Cargalo desde la web.";
  }
  const next: CollectionDraft = { ...draft, collectionId, allocatedMinor: allocated.toString() };
  const done = await ctx.catalog.saveConversation({
    workspaceId: conversation.workspaceId,
    id: conversation.id,
    patch: {
      step: "completed",
      draft: next as unknown as Record<string, unknown>,
      createdEntity: { type: "collection", id: collectionId },
    },
  });
  await ask(ctx, done, messageId, {
    text: `✓ Cobro registrado\n${collectionSummary(next)}`,
    buttons: column([{ text: "Anular", callbackData: encodeCallback("ka", done.id) }]),
  });
  return null;
}

export function collectionSummary(draft: CollectionDraft): string {
  const lines = [line(draft)];
  if (draft.sale !== null) {
    lines.push(`Venta: ${draft.sale.label}`);
  }
  if (draft.kind === "check") {
    const check = checkInput(draft);
    const known = check.checkNumber !== "S/N" && check.issuerBank !== "A completar";
    lines.push(
      known
        ? `Cheque N° ${check.checkNumber} · ${check.issuerBank} · vence ${formatDayMonthYear(check.dueDate)}`
        : "Cheque en cartera (Cheques por cobrar). Completá número y banco en la web.",
    );
    if (known) {
      lines.push("En cartera (Cheques por cobrar)");
    }
  } else {
    lines.push(`Entró en ${draft.account?.label ?? "la cuenta"}`);
  }
  return lines.join("\n");
}

function line(draft: CollectionDraft): string {
  const amount = draft.amountMinor === null ? "monto a confirmar" : formatArs(draft.amountMinor);
  const who = draft.customerName === null ? "" : ` · ${draft.customerName}`;
  return `${draft.kind === "check" ? "Cheque" : "Cobro"}: ${amount}${who}`;
}

async function voidFromChat(
  ctx: FlowContext,
  conversation: Conversation,
  draft: CollectionDraft,
  messageId: number | null,
): Promise<string | null> {
  if (
    conversation.step !== "completed" ||
    conversation.createdEntityType !== "collection" ||
    conversation.createdEntityId === null ||
    draft.collectionId !== conversation.createdEntityId
  ) {
    return GONE;
  }
  try {
    await ctx.catalog.voidChatCollection({
      workspaceId: ctx.sender.workspaceId,
      actorId: ctx.sender.userId,
      idempotencyKey: `telegram-callback:${ctx.updateKey}:void-collection`,
      ...commandIds(`${ctx.updateKey}:void-collection`),
      collectionId: conversation.createdEntityId,
      allowedRoles: COLLECTION_ROLES,
    });
  } catch (error) {
    return error instanceof Error && /web/.test(error.message)
      ? error.message
      : "No pude anular el cobro. Revisalo en la web.";
  }
  await ctx.catalog.saveConversation({
    workspaceId: conversation.workspaceId,
    id: conversation.id,
    patch: { step: "cancelled" },
  });
  const text = "✗ Cobro anulado. La venta volvió a quedar pendiente.";
  if (messageId === null) {
    await ctx.adapter.reply(ctx.chatId, { text });
  } else {
    await closePrompt(ctx, messageId, text);
  }
  return null;
}

/** Uncollected or partial sales, best first by customer name, then by open amount. */
async function saleOptions(ctx: FlowContext, draft: CollectionDraft): Promise<SaleOption[]> {
  const [sales, customers] = await Promise.all([
    ctx.catalog.listConfirmedSales(ctx.sender.workspaceId, ctx.sender.userId),
    ctx.catalog.listCustomers(ctx.sender.workspaceId),
  ]);
  const names = new Map(customers.map((customer) => [customer.partyId, customer.displayName]));
  const wanted = normalizeName(draft.customerName ?? "");
  const amount = draft.amountMinor === null ? null : BigInt(draft.amountMinor);
  return sales
    .filter((sale) => sale.collectionState === "pending" || sale.collectionState === "partial")
    .map((sale) => {
      const name = names.get(sale.customerPartyId) ?? "Cliente";
      const open = BigInt(sale.receivableOpenAmountMinor);
      const byName = wanted === "" ? 0 : nameScore(wanted, normalizeName(name));
      const byAmount = amount !== null && near(amount, open) ? 1 : 0;
      return { sale, name, open, score: (byName >= 0.6 ? 2 : 0) + byAmount };
    })
    .filter((item) => item.score > 0 || wanted === "")
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map((item) => ({
      saleId: item.sale.saleId,
      customerPartyId: item.sale.customerPartyId,
      label: `${item.name} · saldo ${formatArs(item.open)}`,
      openMinor: item.open.toString(),
    }));
}

export function readCollectionDraft(conversation: Conversation): CollectionDraft {
  const raw = conversation.draft as Partial<CollectionDraft>;
  return {
    kind: raw.kind === "check" ? "check" : "transfer",
    amountMinor: typeof raw.amountMinor === "string" ? raw.amountMinor : null,
    customerName: typeof raw.customerName === "string" ? raw.customerName : null,
    collectionDate: typeof raw.collectionDate === "string" ? raw.collectionDate : "1970-01-01",
    sales: Array.isArray(raw.sales) ? raw.sales : [],
    sale: raw.sale ?? null,
    accounts: Array.isArray(raw.accounts) ? raw.accounts : [],
    account: raw.account ?? null,
    collectionId: raw.collectionId ?? null,
    allocatedMinor: raw.allocatedMinor ?? null,
    checkNumber: typeof raw.checkNumber === "string" ? raw.checkNumber : null,
    checkBank: typeof raw.checkBank === "string" ? raw.checkBank : null,
    checkIssueDate: typeof raw.checkIssueDate === "string" ? raw.checkIssueDate : null,
    checkDueDate: typeof raw.checkDueDate === "string" ? raw.checkDueDate : null,
    checkIssuer: typeof raw.checkIssuer === "string" ? raw.checkIssuer : null,
    operationNumber: typeof raw.operationNumber === "string" ? raw.operationNumber : null,
  };
}

async function save(
  ctx: FlowContext,
  conversation: Conversation,
  step: "awaiting_amount" | "awaiting_customer" | "awaiting_payment_source",
  draft: CollectionDraft,
): Promise<Conversation> {
  return ctx.catalog.saveConversation({
    workspaceId: conversation.workspaceId,
    id: conversation.id,
    patch: { step, draft: draft as unknown as Record<string, unknown> },
  });
}

async function ask(
  ctx: FlowContext,
  conversation: Conversation,
  messageId: number | null,
  prompt: { text: string; buttons?: InlineButton[][] },
): Promise<void> {
  if (messageId !== null) {
    try {
      await ctx.adapter.edit(ctx.chatId, messageId, {
        text: prompt.text,
        buttons: prompt.buttons ?? [],
      });
      return;
    } catch {
      // Fall back to a new message.
    }
  }
  await sendPrompt(ctx, conversation, { text: prompt.text, buttons: prompt.buttons ?? [] });
}

function near(a: bigint, b: bigint): boolean {
  const diff = a > b ? a - b : b - a;
  const tolerance = b / 10n > 100n ? b / 10n : 100n;
  return diff <= tolerance;
}
