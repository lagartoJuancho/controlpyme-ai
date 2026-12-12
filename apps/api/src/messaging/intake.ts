/**
 * Channel-agnostic intake. Groups are ignored (D-WA-064). An unknown or
 * unlinked sender creates no document and learns nothing about the workspace
 * (D-WA-007). A file only opens a review item; it never confirms a movement
 * (D-WA-005). Free text can start a sale (Flujo 1), and a button tap continues
 * a conversation after its chat, user and workspace have been checked (Bloque 2A).
 */
import {
  CommandInputError,
  DocumentIntakeError,
  MAX_DOCUMENT_BYTES,
  type CatalogRead,
  type ChatContext,
  type MessagingOutcome,
} from "@controlpyme/persistence";
import { decodeCallback } from "./callbacks.js";
import { handleReceiptCallback } from "./receipt-flow.js";
import { handleSaleCallback, answerSaleText, startSaleText } from "./sale-flow.js";
import {
  canCreateExpense,
  canCreateSaleText,
  canRecordCollection,
  LINK_AND_RECEIVE_ROLES,
} from "./permissions.js";
import {
  answerExpenseText,
  handleExpenseCallback,
  isExpenseText,
  startExpenseText,
} from "./expense-flow.js";
import { reopenReceiptAsSale } from "./receipt-flow.js";
import {
  answerCollectionText,
  handleCollectionCallback,
  isCollectionText,
  startCollectionText,
} from "./collection-flow.js";
import { parseSaleText } from "./sale-text.js";
import { uuidFrom, type FlowContext } from "./flow-context.js";

export type InboundAttachment = {
  readonly filename?: string;
  readonly mimeType?: string;
  readonly sizeBytes?: number;
  readonly download: () => Promise<Buffer>;
};

export type InboundMessage = {
  readonly channel: "telegram";
  readonly externalUpdateId: string;
  readonly externalMessageId: string;
  readonly senderExternalId: string;
  readonly senderUsername?: string;
  readonly chatType: "private" | "group";
  readonly text?: string;
  readonly attachments: readonly InboundAttachment[];
  readonly sentAt: string;
};

/** A button tap. Its data is only a pointer; the handler reads the state back. */
export type InboundCallback = {
  readonly channel: "telegram";
  readonly externalCallbackId: string;
  readonly externalUpdateId: string;
  readonly senderExternalId: string;
  readonly senderUsername?: string;
  readonly chatExternalId: string;
  readonly chatType: "private" | "group";
  readonly messageId: number;
  readonly data: string;
};

export type {
  InlineButton,
  MessagingChannelAdapter,
  OutboundMessage,
  OutboundPrompt,
} from "./channel-adapter.js";
import type { MessagingChannelAdapter } from "./channel-adapter.js";

const ALLOWED = new Set(["application/pdf", "image/jpeg", "image/png", "image/webp"]);
const CANCEL = /^cancelar[.!]?$/i;
const COLLECTION_PERMISSION_TEXT =
  "No tenés permiso para registrar cobros desde Telegram. Podés mandarme comprobantes.";
const EXPENSE_PERMISSION_TEXT =
  "No tenés permiso para cargar gastos desde Telegram. Podés mandarme comprobantes.";
const PERMISSION_TEXT =
  "No tenés permiso para cargar ventas desde Telegram. Podés mandarme comprobantes.";

export async function handleInboundMessage(input: {
  message: InboundMessage;
  catalog: CatalogRead;
  adapter: MessagingChannelAdapter;
  publicWebUrl: string;
  now?: Date;
}): Promise<MessagingOutcome> {
  const { message, catalog, adapter } = input;
  const now = input.now ?? new Date();
  const reviewUrl = `${input.publicWebUrl.replace(/\/$/, "")}/comprobantes?tab=revisar`;
  const prior = await catalog.messagingUpdateOutcome(message.channel, message.externalUpdateId);
  if (prior !== null) {
    await replyFor(adapter, message, prior, reviewUrl);
    return prior;
  }
  if (message.chatType !== "private") {
    return catalog.rememberMessagingUpdate({
      channel: message.channel,
      externalUpdateId: message.externalUpdateId,
      workspaceId: null,
      outcome: "ignored_group",
    });
  }
  const code = startCode(message.text);
  if (code !== null) {
    const outcome = await catalog.consumeTelegramLinkCode({
      code,
      externalUserId: message.senderExternalId,
      externalUsername: message.senderUsername ?? null,
      externalUpdateId: message.externalUpdateId,
    });
    await replyFor(adapter, message, outcome, reviewUrl);
    return outcome;
  }
  const sender = await catalog.readChatContext(message.senderExternalId);
  if (sender === null) {
    const outcome = await catalog.rememberMessagingUpdate({
      channel: message.channel,
      externalUpdateId: message.externalUpdateId,
      workspaceId: null,
      outcome: "unlinked",
    });
    await replyFor(adapter, message, outcome, reviewUrl);
    return outcome;
  }
  const flow = flowContext({
    input,
    sender,
    chatId: message.senderExternalId,
    updateKey: message.externalUpdateId,
    now,
  });
  const attachment = message.attachments[0];
  if (attachment === undefined) {
    const handled = await handleText(flow, catalog, message.text ?? "");
    if (handled !== null) {
      return remember(catalog, message, sender.workspaceId, handled);
    }
    const outcome = await catalog.rememberMessagingUpdate({
      channel: message.channel,
      externalUpdateId: message.externalUpdateId,
      workspaceId: sender.workspaceId,
      outcome: "instruction",
    });
    await replyFor(adapter, message, outcome, reviewUrl);
    return outcome;
  }
  // A new receipt wins over an unfinished conversation of the same chat.
  await catalog.cancelActiveConversation({
    workspaceId: sender.workspaceId,
    externalChatId: message.senderExternalId,
  });
  if (attachment.sizeBytes !== undefined && attachment.sizeBytes > MAX_DOCUMENT_BYTES) {
    return finish(catalog, adapter, message, sender.workspaceId, "rejected_file", reviewUrl);
  }
  const bytes = await attachment.download();
  const media = sniff(bytes);
  if (media === null || bytes.byteLength === 0 || bytes.byteLength > MAX_DOCUMENT_BYTES) {
    return finish(catalog, adapter, message, sender.workspaceId, "rejected_file", reviewUrl);
  }
  const ids = stableIds(message.externalUpdateId);
  try {
    const saved = await catalog.receiveDocument({
      workspaceId: sender.workspaceId,
      actorId: sender.userId,
      idempotencyKey: `telegram:${message.externalUpdateId}`,
      commandId: ids.commandId,
      correlationId: ids.correlationId,
      documentId: ids.documentId,
      blobId: ids.blobId,
      originalFilename: filenameOf(attachment, media),
      declaredMediaType: media,
      classification: "ticket",
      bytes,
      channel: "telegram",
      channelCaption: message.text ?? null,
      allowedRoles: LINK_AND_RECEIVE_ROLES,
    });
    const outcome = saved.result.duplicateOfDocumentId === null ? "ingested" : "duplicate_file";
    return finish(catalog, adapter, message, sender.workspaceId, outcome, reviewUrl);
  } catch (error) {
    if (error instanceof DocumentIntakeError || error instanceof CommandInputError) {
      return finish(catalog, adapter, message, null, "unlinked", reviewUrl);
    }
    throw error;
  }
}

/** A tap on an inline button. The conversation must belong to this chat and this user. */
export async function handleCallbackQuery(input: {
  callback: InboundCallback;
  catalog: CatalogRead;
  adapter: MessagingChannelAdapter;
  publicWebUrl: string;
  now?: Date;
}): Promise<MessagingOutcome> {
  const { callback, catalog, adapter } = input;
  const now = input.now ?? new Date();
  const GONE = "Esta opción ya no está disponible.";
  const prior = await catalog.messagingUpdateOutcome(callback.channel, callback.externalUpdateId);
  if (prior !== null) {
    await adapter.answerCallback(callback.externalCallbackId);
    return prior;
  }
  if (callback.chatType !== "private") {
    await adapter.answerCallback(callback.externalCallbackId);
    return catalog.rememberMessagingUpdate({
      channel: callback.channel,
      externalUpdateId: callback.externalUpdateId,
      workspaceId: null,
      outcome: "ignored_group",
    });
  }
  const sender = await catalog.readChatContext(callback.senderExternalId);
  if (sender === null) {
    await adapter.answerCallback(callback.externalCallbackId, "Este chat no está vinculado.");
    return catalog.rememberMessagingUpdate({
      channel: callback.channel,
      externalUpdateId: callback.externalUpdateId,
      workspaceId: null,
      outcome: "unlinked",
    });
  }
  const decoded = decodeCallback(callback.data);
  const conversation =
    decoded === null
      ? null
      : await catalog.readConversation({
          workspaceId: sender.workspaceId,
          id: decoded.conversationId,
        });
  if (
    decoded === null ||
    conversation === null ||
    conversation.externalChatId !== callback.chatExternalId ||
    conversation.userId !== sender.userId
  ) {
    await adapter.answerCallback(callback.externalCallbackId, GONE);
    return rememberCallback(catalog, callback, sender.workspaceId);
  }
  const flow = flowContext({
    input: { catalog, adapter, publicWebUrl: input.publicWebUrl },
    sender,
    chatId: callback.chatExternalId,
    updateKey: callback.externalCallbackId,
    now,
  });
  const notice =
    conversation.flowType === "sale_text"
      ? await handleSaleCallback(flow, conversation, decoded, callback.messageId)
      : conversation.flowType === "collection_entry"
        ? await handleCollectionCallback(flow, conversation, decoded, callback.messageId)
        : conversation.flowType === "expense_entry"
          ? await handleExpenseCallback(
              flow,
              conversation,
              decoded,
              callback.messageId,
              reopenReceiptAsSale,
            )
          : await handleReceiptCallback(flow, conversation, decoded, callback.messageId);
  await adapter.answerCallback(callback.externalCallbackId, notice ?? undefined);
  return rememberCallback(catalog, callback, sender.workspaceId);
}

/** Text from a linked chat: cancel, a sale in words, or an answer to an open sale. */
async function handleText(
  flow: FlowContext,
  catalog: CatalogRead,
  raw: string,
): Promise<MessagingOutcome | null> {
  const text = raw.trim();
  if (text === "") {
    return null;
  }
  if (CANCEL.test(text)) {
    await catalog.cancelActiveConversation({
      workspaceId: flow.sender.workspaceId,
      externalChatId: flow.chatId,
    });
    await flow.adapter.reply(flow.chatId, {
      text: "Listo, cancelé lo que estaba en curso. No creé nada.",
    });
    return "conversation";
  }
  const intent = parseSaleText(text).intent;
  if (intent) {
    if (!canCreateSaleText(flow.sender.role)) {
      await flow.adapter.reply(flow.chatId, { text: PERMISSION_TEXT });
      return "forbidden";
    }
    await startSaleText(flow, text);
    return "conversation";
  }
  if (isCollectionText(text)) {
    if (!canRecordCollection(flow.sender.role)) {
      await flow.adapter.reply(flow.chatId, { text: COLLECTION_PERMISSION_TEXT });
      return "forbidden";
    }
    await startCollectionText(flow, text);
    return "conversation";
  }
  if (isExpenseText(text)) {
    if (!canCreateExpense(flow.sender.role)) {
      await flow.adapter.reply(flow.chatId, { text: EXPENSE_PERMISSION_TEXT });
      return "forbidden";
    }
    await startExpenseText(flow, text);
    return "conversation";
  }
  const active = await catalog.readActiveConversation({
    workspaceId: flow.sender.workspaceId,
    externalChatId: flow.chatId,
    now: flow.now,
  });
  if (active === null) {
    return null;
  }
  if (active.flowType === "sale_text") {
    await answerSaleText(flow, active, text);
    return "conversation";
  }
  if (active.flowType === "collection_entry") {
    await answerCollectionText(flow, active, text);
    return "conversation";
  }
  if (active.flowType === "expense_entry") {
    await answerExpenseText(flow, active, text);
    return "conversation";
  }
  await flow.adapter.reply(flow.chatId, {
    text: "Elegí una de las opciones de arriba, o escribí cancelar.",
  });
  return "conversation";
}

function flowContext(input: {
  input: { catalog: CatalogRead; adapter: MessagingChannelAdapter; publicWebUrl: string };
  sender: ChatContext;
  chatId: string;
  updateKey: string;
  now: Date;
}): FlowContext {
  return {
    catalog: input.input.catalog,
    adapter: input.input.adapter,
    publicWebUrl: input.input.publicWebUrl,
    now: input.now,
    chatId: input.chatId,
    sender: input.sender,
    updateKey: input.updateKey,
  };
}

async function remember(
  catalog: CatalogRead,
  message: InboundMessage,
  workspaceId: string | null,
  outcome: MessagingOutcome,
): Promise<MessagingOutcome> {
  return catalog.rememberMessagingUpdate({
    channel: message.channel,
    externalUpdateId: message.externalUpdateId,
    workspaceId,
    outcome,
  });
}

async function rememberCallback(
  catalog: CatalogRead,
  callback: InboundCallback,
  workspaceId: string | null,
): Promise<MessagingOutcome> {
  return catalog.rememberMessagingUpdate({
    channel: callback.channel,
    externalUpdateId: callback.externalUpdateId,
    workspaceId,
    outcome: "callback",
  });
}

async function finish(
  catalog: CatalogRead,
  adapter: MessagingChannelAdapter,
  message: InboundMessage,
  workspaceId: string | null,
  outcome: MessagingOutcome,
  reviewUrl: string,
): Promise<MessagingOutcome> {
  const stored = await catalog.rememberMessagingUpdate({
    channel: message.channel,
    externalUpdateId: message.externalUpdateId,
    workspaceId,
    outcome,
  });
  await replyFor(adapter, message, stored, reviewUrl);
  return stored;
}

async function replyFor(
  adapter: MessagingChannelAdapter,
  message: InboundMessage,
  outcome: MessagingOutcome,
  reviewUrl: string,
): Promise<void> {
  const text = replyText(outcome);
  if (text === null || message.chatType !== "private") {
    return;
  }
  await adapter.reply(message.senderExternalId, {
    text,
    ...(outcome === "ingested" || outcome === "duplicate_file" ? { linkUrl: reviewUrl } : {}),
  });
}

function replyText(outcome: MessagingOutcome): string | null {
  if (outcome === "linked") {
    return "Listo. Este chat quedó vinculado. Mandame una venta en texto (por ejemplo: Vendí a Clínica Modelo 3 meses de pantalla por $450.000, con factura) o una foto o PDF del comprobante.";
  }
  if (outcome === "link_rejected") {
    return "Ese código no sirve. Generá uno nuevo desde Configuración y volvé a intentar.";
  }
  if (outcome === "unlinked") {
    return "Este chat no está vinculado a una cuenta. Si ya usás ControlPyme, generá un código en Configuración.";
  }
  if (outcome === "instruction") {
    return "Mandame una venta en texto, por ejemplo: Vendí a Clínica Modelo 3 meses de pantalla por $450.000, con factura. O una foto o un PDF del comprobante, preferentemente como archivo.";
  }
  if (outcome === "ingested") {
    return "Listo, recibimos el comprobante. Lo vas a ver en la cola de revisión.";
  }
  if (outcome === "duplicate_file") {
    return "Ese comprobante ya estaba cargado.";
  }
  if (outcome === "rejected_file") {
    return "Solo puedo recibir un PDF o una foto JPEG, PNG o WEBP de hasta 10 MB.";
  }
  return null;
}

function startCode(text: string | undefined): string | null {
  if (text === undefined) {
    return null;
  }
  const match = text.trim().match(/^\/start(?:@\w+)?(?:\s+([A-Za-z0-9_-]{4,64}))?\s*$/i);
  return match?.[1] ?? null;
}

function sniff(bytes: Buffer): string | null {
  if (bytes.subarray(0, 5).toString("latin1") === "%PDF-") {
    return "application/pdf";
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return "image/png";
  }
  if (
    bytes.subarray(0, 4).toString("latin1") === "RIFF" &&
    bytes.subarray(8, 12).toString("latin1") === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

function filenameOf(attachment: InboundAttachment, media: string): string {
  const raw = attachment.filename?.split(/[/\\]/).pop()?.trim() ?? "";
  const safe = raw.replace(/[^\w.\- ()]/g, "").slice(0, 120);
  if (safe !== "" && ALLOWED.has(attachment.mimeType ?? media)) {
    return safe;
  }
  if (media === "application/pdf") {
    return "comprobante.pdf";
  }
  if (media === "image/png") {
    return "comprobante.png";
  }
  if (media === "image/webp") {
    return "comprobante.webp";
  }
  return "comprobante.jpg";
}

function stableIds(updateId: string): {
  commandId: string;
  correlationId: string;
  documentId: string;
  blobId: string;
} {
  return {
    commandId: uuidFrom(`${updateId}:command`),
    correlationId: uuidFrom(`${updateId}:correlation`),
    documentId: uuidFrom(`${updateId}:document`),
    blobId: uuidFrom(`${updateId}:blob`),
  };
}
