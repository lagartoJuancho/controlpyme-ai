/**
 * Channel-agnostic intake. Groups are ignored (D-WA-064). An unknown or
 * read-only sender creates no document and learns nothing about the workspace
 * (D-WA-007). A file only opens a review item; it never confirms a movement
 * (D-WA-005).
 */
import { createHash } from "node:crypto";
import {
  CommandInputError,
  DocumentIntakeError,
  MAX_DOCUMENT_BYTES,
  type CatalogRead,
  type MessagingOutcome,
} from "@controlpyme/persistence";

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

export type OutboundMessage = {
  readonly text: string;
  readonly linkUrl?: string;
};

export type MessagingChannelAdapter = {
  readonly channel: "telegram";
  reply(targetExternalId: string, message: OutboundMessage): Promise<void>;
};

const ALLOWED = new Set(["application/pdf", "image/jpeg", "image/png", "image/webp"]);

export async function handleInboundMessage(input: {
  message: InboundMessage;
  catalog: CatalogRead;
  adapter: MessagingChannelAdapter;
  publicWebUrl: string;
}): Promise<MessagingOutcome> {
  const { message, catalog, adapter } = input;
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
  const sender = await catalog.resolveTelegramSender(message.senderExternalId);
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
  const attachment = message.attachments[0];
  if (attachment === undefined) {
    const outcome = await catalog.rememberMessagingUpdate({
      channel: message.channel,
      externalUpdateId: message.externalUpdateId,
      workspaceId: sender.workspaceId,
      outcome: "instruction",
    });
    await replyFor(adapter, message, outcome, reviewUrl);
    return outcome;
  }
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
    return "Listo. Este chat quedó vinculado. Mandame una foto o un PDF del comprobante, preferentemente como archivo.";
  }
  if (outcome === "link_rejected") {
    return "Ese código no sirve. Generá uno nuevo desde Configuración y volvé a intentar.";
  }
  if (outcome === "unlinked") {
    return "Este chat no está vinculado a una cuenta. Si ya usás ControlPyme, generá un código en Configuración.";
  }
  if (outcome === "instruction") {
    return "Mandame una foto o un PDF del comprobante. Si podés, envialo como archivo para que se lea mejor.";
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

function uuidFrom(value: string): string {
  const hash = createHash("sha256").update(value).digest();
  const bytes = Buffer.from(hash.subarray(0, 16));
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
