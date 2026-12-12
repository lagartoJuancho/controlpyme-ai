import { describe, expect, it, vi } from "vitest";
import type { CatalogRead, MessagingOutcome } from "@controlpyme/persistence";
import { handleInboundMessage, type InboundMessage, type OutboundMessage } from "./intake.js";

const WORKSPACE = "22222222-2222-4222-8222-222222222222";
const USER = "11111111-1111-4111-8111-111111111111";
const IDENTITY = "33333333-3333-4333-8333-333333333333";

describe("messaging intake", () => {
  it("links a private chat once and rejects a second use of the same code", async () => {
    const consumed: string[] = [];
    const replies: OutboundMessage[] = [];
    const catalog = memory({
      consumeTelegramLinkCode: async (input) => {
        consumed.push(input.code);
        return consumed.length === 1 ? "linked" : "link_rejected";
      },
    });
    const first = await handleInboundMessage({
      message: message({ text: "/start ABCD2345", externalUpdateId: "1" }),
      catalog,
      adapter: adapter(replies),
      publicWebUrl: "http://127.0.0.1:5174",
    });
    const second = await handleInboundMessage({
      message: message({ text: "/start ABCD2345", externalUpdateId: "2" }),
      catalog,
      adapter: adapter(replies),
      publicWebUrl: "http://127.0.0.1:5174/",
    });
    expect(first).toBe("linked");
    expect(second).toBe("link_rejected");
    expect(replies[0]?.text).toMatch(/vinculado/);
    expect(replies[1]?.text).toMatch(/no sirve/);
    expect(JSON.stringify(replies)).not.toMatch(/Acme|22222222/);
  });

  it("replays a stored update without consuming the code again", async () => {
    const consume = vi.fn();
    const replies: OutboundMessage[] = [];
    const catalog = memory({
      messagingUpdateOutcome: async () => "linked",
      consumeTelegramLinkCode: consume,
    });
    const outcome = await handleInboundMessage({
      message: message({ text: "/start ABCD2345", externalUpdateId: "9" }),
      catalog,
      adapter: adapter(replies),
      publicWebUrl: "http://127.0.0.1:5174",
    });
    expect(outcome).toBe("linked");
    expect(consume).not.toHaveBeenCalled();
    expect(replies).toHaveLength(1);
  });

  it("ignores groups and unknown or read-only senders without storing a document", async () => {
    const received: string[] = [];
    const replies: OutboundMessage[] = [];
    const catalog = memory({
      receiveDocument: async () => {
        received.push("yes");
        throw new Error("should not receive");
      },
      readChatContext: async () => null,
    });
    const group = await handleInboundMessage({
      message: message({ chatType: "group", externalUpdateId: "3", text: "/start ABCD2345" }),
      catalog,
      adapter: adapter(replies),
      publicWebUrl: "http://127.0.0.1:5174",
    });
    const stranger = await handleInboundMessage({
      message: message({
        externalUpdateId: "4",
        attachments: [{ download: async () => Buffer.from("%PDF-1.4\n") }],
      }),
      catalog,
      adapter: adapter(replies),
      publicWebUrl: "http://127.0.0.1:5174",
    });
    expect(group).toBe("ignored_group");
    expect(stranger).toBe("unlinked");
    expect(received).toEqual([]);
    expect(replies).toHaveLength(1);
    expect(replies[0]?.text).toMatch(/no está vinculado/);
    expect(replies[0]?.linkUrl).toBeUndefined();
  });

  it("stores a new PDF and a duplicate with the review link", async () => {
    const channels: string[] = [];
    const captions: Array<string | null | undefined> = [];
    const replies: OutboundMessage[] = [];
    const catalog = memory({
      readChatContext: async () => ({
        workspaceId: WORKSPACE,
        userId: USER,
        identityId: IDENTITY,
        role: "ADMIN",
      }),
      receiveDocument: async (input) => {
        channels.push(input.channel ?? "web");
        captions.push(input.channelCaption);
        return {
          replayed: false,
          commandId: input.commandId,
          result: {
            documentId: input.documentId,
            storedBlobId: input.blobId,
            sha256: "a".repeat(64),
            byteSize: input.bytes.byteLength,
            detectedMediaType: "application/pdf" as const,
            classification: "ticket" as const,
            linkStatus: "unlinked" as const,
            duplicateOfDocumentId: input.idempotencyKey.endsWith(":6") ? input.documentId : null,
            reviewItemId: null,
            subject: null,
            financialMovementCreated: false as const,
          },
        };
      },
    });
    const pdf = Buffer.from("%PDF-1.4\nfactura\n");
    const created = await handleInboundMessage({
      message: message({
        externalUpdateId: "5",
        text: "EPEC luz $85k",
        attachments: [
          { filename: "factura.pdf", mimeType: "application/pdf", download: async () => pdf },
        ],
      }),
      catalog,
      adapter: adapter(replies),
      publicWebUrl: "http://127.0.0.1:5174",
    });
    const duplicate = await handleInboundMessage({
      message: message({
        externalUpdateId: "6",
        attachments: [{ download: async () => pdf }],
      }),
      catalog,
      adapter: adapter(replies),
      publicWebUrl: "http://127.0.0.1:5174",
    });
    const textOnly = await handleInboundMessage({
      message: message({ externalUpdateId: "7", text: "hola" }),
      catalog,
      adapter: adapter(replies),
      publicWebUrl: "http://127.0.0.1:5174",
    });
    expect(created).toBe("ingested");
    expect(duplicate).toBe("duplicate_file");
    expect(textOnly).toBe("instruction");
    expect(channels).toEqual(["telegram", "telegram"]);
    // The Telegram caption travels with the file for the chat flows ($0, no model).
    expect(captions).toEqual(["EPEC luz $85k", null]);
    expect(replies[0]?.linkUrl).toBe("http://127.0.0.1:5174/comprobantes?tab=revisar");
    expect(replies[1]?.text).toMatch(/ya estaba cargado/);
    expect(replies[2]?.text).toMatch(/como archivo/);

    const photo = Buffer.from([0xff, 0xd8, 0xff, 0x00]);
    const pictured = await handleInboundMessage({
      message: message({
        externalUpdateId: "8",
        attachments: [{ mimeType: "image/jpeg", download: async () => photo }],
      }),
      catalog,
      adapter: adapter(replies),
      publicWebUrl: "http://127.0.0.1:5174",
    });
    expect(pictured).toBe("ingested");
    expect(channels[2]).toBe("telegram");
  });
});

function message(overrides: Partial<InboundMessage> = {}): InboundMessage {
  return {
    channel: "telegram",
    externalUpdateId: "1",
    externalMessageId: "10",
    senderExternalId: "555",
    senderUsername: "ada",
    chatType: "private",
    attachments: [],
    sentAt: "2026-12-11T12:00:00.000Z",
    ...overrides,
  };
}

function adapter(replies: OutboundMessage[]) {
  return {
    channel: "telegram" as const,
    reply: async (_target: string, message: OutboundMessage) => {
      replies.push(message);
    },
    prompt: async () => null,
    edit: async () => undefined,
    answerCallback: async () => undefined,
  };
}

function memory(overrides: Partial<CatalogRead>): CatalogRead {
  const stored = new Map<string, MessagingOutcome>();
  const base = {
    messagingUpdateOutcome: async (_channel: string, id: string) => stored.get(id) ?? null,
    rememberMessagingUpdate: async (input: {
      externalUpdateId: string;
      outcome: MessagingOutcome;
    }) => {
      const previous = stored.get(input.externalUpdateId);
      if (previous !== undefined) {
        return previous;
      }
      stored.set(input.externalUpdateId, input.outcome);
      return input.outcome;
    },
    consumeTelegramLinkCode: async () => "link_rejected" as const,
    readChatContext: async () => null,
    readActiveConversation: async () => null,
    cancelActiveConversation: async () => undefined,
    receiveDocument: async () => {
      throw new Error("not used");
    },
  };
  return { ...base, ...overrides } as unknown as CatalogRead;
}
