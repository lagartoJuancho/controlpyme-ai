/**
 * Shared shape for the two conversational flows (sale text and receipt triage).
 * Every Telegram effect goes through the adapter, so tests use a fake. Every
 * domain effect goes through the catalog, so the flows reuse the sales and
 * documents commands instead of their own SQL.
 */
import { createHash } from "node:crypto";
import type { ChatContext, CatalogRead, Conversation } from "@controlpyme/persistence";
import type { InlineButton, MessagingChannelAdapter, OutboundPrompt } from "./channel-adapter.js";

export type FlowContext = {
  readonly catalog: CatalogRead;
  readonly adapter: MessagingChannelAdapter;
  readonly publicWebUrl: string;
  readonly now: Date;
  /** Telegram private chat id (equals the user id for private chats). */
  readonly chatId: string;
  readonly sender: ChatContext;
  /** Stable key part for this update or callback, so replays do not duplicate. */
  readonly updateKey: string;
};

export const SALE_TTL_MS = 30 * 60 * 1000;
export const RECEIPT_TTL_MS = 3 * 24 * 60 * 60 * 1000;

/** Buttons of a row of options, one button per row for long labels. */
export function column(buttons: InlineButton[]): InlineButton[][] {
  return buttons.map((button) => [button]);
}

/** Sends a prompt and stores its Telegram message id on the conversation. */
export async function sendPrompt(
  ctx: FlowContext,
  conversation: Conversation,
  prompt: OutboundPrompt,
): Promise<void> {
  const messageId = await ctx.adapter.prompt(ctx.chatId, prompt);
  if (messageId !== null) {
    await ctx.catalog.saveConversation({
      workspaceId: conversation.workspaceId,
      id: conversation.id,
      patch: { telegramMessageId: messageId },
    });
  }
}

/**
 * Edits the earlier prompt so its buttons cannot be pressed again. A failed edit
 * (message too old, or unchanged text) never blocks the flow.
 */
export async function closePrompt(
  ctx: FlowContext,
  messageId: number | null,
  text: string,
): Promise<void> {
  if (messageId === null) {
    return;
  }
  try {
    await ctx.adapter.edit(ctx.chatId, messageId, { text });
  } catch {
    // The conversation state is what matters; a stale message is harmless.
  }
}

/** Deterministic uuid from a seed, so a retried command reuses the same ids. */
export function uuidFrom(seed: string): string {
  const bytes = Buffer.from(createHash("sha256").update(seed).digest().subarray(0, 16));
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function commandIds(seed: string): {
  commandId: string;
  correlationId: string;
} {
  return { commandId: uuidFrom(`${seed}:command`), correlationId: uuidFrom(`${seed}:correlation`) };
}
