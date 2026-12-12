/**
 * Telegram long-polling client. The token stays in the request URL and is
 * never written to a log or an error message.
 */
import { MAX_DOCUMENT_BYTES } from "@controlpyme/persistence";
import type {
  InboundCallback,
  InboundMessage,
  MessagingChannelAdapter,
  OutboundMessage,
  OutboundPrompt,
  InlineButton,
} from "./intake.js";

type TelegramPhoto = { file_id?: string; file_size?: number };
type TelegramDocument = {
  file_id?: string;
  file_name?: string;
  mime_type?: string;
  file_size?: number;
};
type TelegramMessage = {
  message_id?: number;
  date?: number;
  text?: string;
  caption?: string;
  from?: { id?: number; username?: string };
  chat?: { id?: number; type?: string };
  photo?: TelegramPhoto[];
  document?: TelegramDocument;
};
type TelegramCallbackQuery = {
  id?: string;
  from?: { id?: number; username?: string };
  data?: string;
  message?: TelegramMessage;
};
type TelegramUpdate = {
  update_id?: number;
  message?: TelegramMessage;
  callback_query?: TelegramCallbackQuery;
};

export type TelegramClient = MessagingChannelAdapter & {
  getUpdates(offset: number, signal: AbortSignal): Promise<TelegramUpdate[]>;
  toInbound(update: TelegramUpdate): InboundMessage | null;
  toCallback(update: TelegramUpdate): InboundCallback | null;
};

/** Telegram accepts only these update kinds. Anything else is never requested. */
export const ALLOWED_UPDATES = ["message", "callback_query"] as const;

export function createTelegramClient(input: {
  token: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}): TelegramClient {
  const fetchImpl = input.fetchImpl ?? fetch;
  const timeoutMs = input.timeoutMs ?? 35000;
  const api = `https://api.telegram.org/bot${input.token}`;

  async function call(
    method: string,
    body: Record<string, unknown>,
    signal: AbortSignal,
  ): Promise<unknown> {
    let response: Response;
    try {
      response = await fetchImpl(`${api}/${method}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
        signal,
      });
    } catch (error) {
      throw redact(error);
    }
    if (!response.ok) {
      throw new Error("telegram request failed");
    }
    const payload = (await response.json()) as { ok?: boolean; result?: unknown };
    if (payload.ok !== true) {
      throw new Error("telegram request failed");
    }
    return payload.result;
  }

  return {
    channel: "telegram",
    async reply(targetExternalId: string, message: OutboundMessage) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        await call(
          "sendMessage",
          {
            chat_id: targetExternalId,
            text:
              message.linkUrl === undefined ? message.text : `${message.text}\n${message.linkUrl}`,
            disable_web_page_preview: true,
          },
          controller.signal,
        );
      } finally {
        clearTimeout(timer);
      }
    },
    async prompt(targetExternalId: string, message: OutboundPrompt) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const result = (await call(
          "sendMessage",
          {
            chat_id: targetExternalId,
            text: promptText(message),
            disable_web_page_preview: true,
            ...markup(message.buttons),
          },
          controller.signal,
        )) as { message_id?: unknown } | undefined;
        return typeof result?.message_id === "number" ? result.message_id : null;
      } finally {
        clearTimeout(timer);
      }
    },
    async edit(targetExternalId: string, messageId: number, message: OutboundPrompt) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        await call(
          "editMessageText",
          {
            chat_id: targetExternalId,
            message_id: messageId,
            text: promptText(message),
            disable_web_page_preview: true,
            reply_markup: { inline_keyboard: keyboard(message.buttons) },
          },
          controller.signal,
        );
      } finally {
        clearTimeout(timer);
      }
    },
    async answerCallback(callbackQueryId: string, text?: string) {
      await call(
        "answerCallbackQuery",
        text === undefined
          ? { callback_query_id: callbackQueryId }
          : { callback_query_id: callbackQueryId, text },
        AbortSignal.timeout(timeoutMs),
      );
    },
    async getUpdates(offset, signal) {
      const result = await call(
        "getUpdates",
        { offset, timeout: 25, allowed_updates: [...ALLOWED_UPDATES] },
        signal,
      );
      return Array.isArray(result) ? (result as TelegramUpdate[]) : [];
    },
    toCallback(update) {
      return inboundCallbackFromUpdate(update);
    },
    toInbound(update) {
      return inboundFromUpdate(update, async (fileId) => {
        const described = (await call(
          "getFile",
          { file_id: fileId },
          AbortSignal.timeout(timeoutMs),
        )) as {
          file_path?: string;
          file_size?: number;
        };
        if (
          typeof described.file_path !== "string" ||
          (described.file_size !== undefined && described.file_size > MAX_DOCUMENT_BYTES)
        ) {
          throw new Error("telegram file is not downloadable");
        }
        const response = await fetchImpl(
          `https://api.telegram.org/file/bot${input.token}/${described.file_path}`,
          { signal: AbortSignal.timeout(timeoutMs) },
        );
        if (!response.ok) {
          throw new Error("telegram request failed");
        }
        const bytes = Buffer.from(await response.arrayBuffer());
        if (bytes.byteLength > MAX_DOCUMENT_BYTES) {
          throw new Error("telegram file is not downloadable");
        }
        return bytes;
      });
    },
  };
}

export function inboundFromUpdate(
  update: TelegramUpdate,
  download: (fileId: string) => Promise<Buffer>,
): InboundMessage | null {
  const message = update.message;
  const sender = message?.from?.id;
  const chat = message?.chat;
  if (
    update.update_id === undefined ||
    message?.message_id === undefined ||
    sender === undefined ||
    chat?.id === undefined ||
    chat.type === undefined
  ) {
    return null;
  }
  const file = chosenFile(message);
  return {
    channel: "telegram",
    externalUpdateId: String(update.update_id),
    externalMessageId: String(message.message_id),
    senderExternalId: String(sender),
    ...(message.from?.username === undefined ? {} : { senderUsername: message.from.username }),
    chatType: chat.type === "private" ? "private" : "group",
    ...((message.text ?? message.caption) === undefined
      ? {}
      : { text: message.text ?? message.caption }),
    attachments:
      file === null
        ? []
        : [
            {
              ...(file.filename === undefined ? {} : { filename: file.filename }),
              ...(file.mimeType === undefined ? {} : { mimeType: file.mimeType }),
              ...(file.sizeBytes === undefined ? {} : { sizeBytes: file.sizeBytes }),
              download: () => download(file.fileId),
            },
          ],
    sentAt: new Date((message.date ?? 0) * 1000).toISOString(),
  };
}

/** Message text with an optional link on the next line. */
function promptText(message: OutboundPrompt): string {
  return message.linkUrl === undefined ? message.text : `${message.text}\n${message.linkUrl}`;
}

function keyboard(
  buttons: readonly (readonly InlineButton[])[] | undefined,
): Array<Array<{ text: string; callback_data: string }>> {
  return (buttons ?? []).map((row) =>
    row.map((button) => {
      if (Buffer.byteLength(button.callbackData, "utf8") > 64) {
        throw new Error("callback data exceeds the Telegram limit");
      }
      return { text: button.text, callback_data: button.callbackData };
    }),
  );
}

function markup(buttons: readonly (readonly InlineButton[])[] | undefined): {
  reply_markup?: { inline_keyboard: Array<Array<{ text: string; callback_data: string }>> };
} {
  if (buttons === undefined || buttons.length === 0) {
    return {};
  }
  return { reply_markup: { inline_keyboard: keyboard(buttons) } };
}

export function inboundCallbackFromUpdate(update: TelegramUpdate): InboundCallback | null {
  const query = update.callback_query;
  const sender = query?.from?.id;
  const message = query?.message;
  if (
    query?.id === undefined ||
    query.data === undefined ||
    sender === undefined ||
    message?.message_id === undefined ||
    message.chat?.id === undefined ||
    message.chat.type === undefined
  ) {
    return null;
  }
  return {
    channel: "telegram",
    externalCallbackId: query.id,
    externalUpdateId: String(update.update_id ?? ""),
    senderExternalId: String(sender),
    ...(query.from?.username === undefined ? {} : { senderUsername: query.from.username }),
    chatExternalId: String(message.chat.id),
    chatType: message.chat.type === "private" ? "private" : "group",
    messageId: message.message_id,
    data: query.data,
  };
}

function chosenFile(message: TelegramMessage): {
  fileId: string;
  filename?: string;
  mimeType?: string;
  sizeBytes?: number;
} | null {
  if (message.document?.file_id !== undefined) {
    const size = message.document.file_size;
    if (size !== undefined && size > MAX_DOCUMENT_BYTES) {
      return {
        fileId: message.document.file_id,
        ...(message.document.file_name === undefined
          ? {}
          : { filename: message.document.file_name }),
        ...(message.document.mime_type === undefined
          ? {}
          : { mimeType: message.document.mime_type }),
        sizeBytes: size,
      };
    }
    return {
      fileId: message.document.file_id,
      ...(message.document.file_name === undefined ? {} : { filename: message.document.file_name }),
      ...(message.document.mime_type === undefined ? {} : { mimeType: message.document.mime_type }),
      ...(size === undefined ? {} : { sizeBytes: size }),
    };
  }
  const photos = message.photo ?? [];
  const largest = photos.reduce<TelegramPhoto | undefined>((best, photo) => {
    if (photo.file_id === undefined) {
      return best;
    }
    if (best?.file_id === undefined || (photo.file_size ?? 0) >= (best.file_size ?? 0)) {
      return photo;
    }
    return best;
  }, undefined);
  if (largest?.file_id === undefined) {
    return null;
  }
  return {
    fileId: largest.file_id,
    mimeType: "image/jpeg",
    ...(largest.file_size === undefined ? {} : { sizeBytes: largest.file_size }),
  };
}

function redact(error: unknown): Error {
  const message = error instanceof Error ? error.message : "telegram request failed";
  return new Error(message.replace(/bot[^\s/]+/gi, "bot"));
}
