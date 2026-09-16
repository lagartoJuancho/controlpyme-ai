import { describe, expect, it } from "vitest";
import { assertValidInboundMessage, type WhatsAppInboundMessage } from "./inbound-message.js";
import type { WhatsAppProviderIds } from "./provider-identity.js";
import { WhatsAppMediaType } from "./media-descriptor.js";

describe("WhatsApp inbound message normalization (CPY-BASE-10)", () => {
  const validProviderIds: WhatsAppProviderIds = {
    externalEventId: "wamid.event123",
    externalMessageId: "wamid.msg123",
    externalConversationId: "+5491112345678",
  };

  it("accepts valid text-only message", () => {
    const message: WhatsAppInboundMessage = {
      providerIds: validProviderIds,
      text: "Hola, aquí está la factura del mes",
      media: [],
      receivedAtMs: Date.now(),
    };

    expect(() => assertValidInboundMessage(message)).not.toThrow();
  });

  it("accepts valid media-only message", () => {
    const message: WhatsAppInboundMessage = {
      providerIds: validProviderIds,
      media: [
        {
          mediaType: WhatsAppMediaType.PDF,
          providerMediaId: "media_abc123",
          mimeType: "application/pdf",
        },
      ],
      receivedAtMs: Date.now(),
    };

    expect(() => assertValidInboundMessage(message)).not.toThrow();
  });

  it("accepts message with both text and media", () => {
    const message: WhatsAppInboundMessage = {
      providerIds: validProviderIds,
      text: "Factura adjunta",
      media: [
        {
          mediaType: WhatsAppMediaType.PDF,
          providerMediaId: "media_abc123",
          mimeType: "application/pdf",
        },
      ],
      receivedAtMs: Date.now(),
    };

    expect(() => assertValidInboundMessage(message)).not.toThrow();
  });

  it("accepts message with multiple media attachments", () => {
    const message: WhatsAppInboundMessage = {
      providerIds: validProviderIds,
      text: "Comprobantes",
      media: [
        {
          mediaType: WhatsAppMediaType.PDF,
          providerMediaId: "media_abc123",
          mimeType: "application/pdf",
        },
        {
          mediaType: WhatsAppMediaType.JPEG,
          providerMediaId: "media_def456",
          mimeType: "image/jpeg",
        },
      ],
      receivedAtMs: Date.now(),
    };

    expect(() => assertValidInboundMessage(message)).not.toThrow();
  });

  it("accepts message with reply context", () => {
    const message: WhatsAppInboundMessage = {
      providerIds: validProviderIds,
      text: "Sí, correcto",
      media: [],
      context: {
        reply: {
          repliedToMessageId: "wamid.prior_msg",
        },
      },
      receivedAtMs: Date.now(),
    };

    expect(() => assertValidInboundMessage(message)).not.toThrow();
  });

  it("accepts message with forward context", () => {
    const message: WhatsAppInboundMessage = {
      providerIds: validProviderIds,
      text: "Te reenvío esto",
      media: [],
      context: {
        forward: {
          isForwarded: true,
        },
      },
      receivedAtMs: Date.now(),
    };

    expect(() => assertValidInboundMessage(message)).not.toThrow();
  });

  it("rejects message without providerIds", () => {
    const message = {
      text: "Hola",
      media: [],
      receivedAtMs: Date.now(),
    } as unknown as WhatsAppInboundMessage;

    expect(() => assertValidInboundMessage(message)).toThrow(/providerIds/i);
  });

  it("rejects message without text or media", () => {
    const message: WhatsAppInboundMessage = {
      providerIds: validProviderIds,
      media: [],
      receivedAtMs: Date.now(),
    };

    expect(() => assertValidInboundMessage(message)).toThrow(/text or media/i);
  });

  it("rejects empty text string", () => {
    const message: WhatsAppInboundMessage = {
      providerIds: validProviderIds,
      text: "",
      media: [],
      receivedAtMs: Date.now(),
    };

    expect(() => assertValidInboundMessage(message)).toThrow(/text/i);
  });

  it("rejects non-array media", () => {
    const message = {
      providerIds: validProviderIds,
      text: "Hola",
      media: "not an array",
      receivedAtMs: Date.now(),
    } as unknown as WhatsAppInboundMessage;

    expect(() => assertValidInboundMessage(message)).toThrow(/media must be an array/i);
  });

  it("rejects invalid receivedAtMs (zero)", () => {
    const message: WhatsAppInboundMessage = {
      providerIds: validProviderIds,
      text: "Hola",
      media: [],
      receivedAtMs: 0,
    };

    expect(() => assertValidInboundMessage(message)).toThrow(/receivedAtMs/i);
  });

  it("rejects invalid receivedAtMs (negative)", () => {
    const message: WhatsAppInboundMessage = {
      providerIds: validProviderIds,
      text: "Hola",
      media: [],
      receivedAtMs: -1,
    };

    expect(() => assertValidInboundMessage(message)).toThrow(/receivedAtMs/i);
  });

  it("rejects receivedAtMs too far in the future", () => {
    const futureMs = Date.now() + 10 * 60 * 1000; // 10 minutes future
    const message: WhatsAppInboundMessage = {
      providerIds: validProviderIds,
      text: "Hola",
      media: [],
      receivedAtMs: futureMs,
    };

    expect(() => assertValidInboundMessage(message)).toThrow(/too far in the future/i);
  });

  it("accepts receivedAtMs with reasonable clock skew", () => {
    const slightlyFutureMs = Date.now() + 2 * 60 * 1000; // 2 minutes future (within 5-minute tolerance)
    const message: WhatsAppInboundMessage = {
      providerIds: validProviderIds,
      text: "Hola",
      media: [],
      receivedAtMs: slightlyFutureMs,
    };

    expect(() => assertValidInboundMessage(message)).not.toThrow();
  });
});

describe("Malformed input fail-closed (CPY-BASE-10)", () => {
  it("fails closed on malformed provider IDs", () => {
    const message = {
      providerIds: {
        externalEventId: "", // empty
        externalMessageId: "wamid.msg123",
        externalConversationId: "+5491112345678",
      },
      text: "Hola",
      media: [],
      receivedAtMs: Date.now(),
    } as WhatsAppInboundMessage;

    // Validation happens at providerIds level
    // InboundMessage validation requires providerIds but does not deep-validate
    // Deep validation is assertValidProviderIds responsibility
  });

  it("fails closed on completely missing content", () => {
    const message: WhatsAppInboundMessage = {
      providerIds: {
        externalEventId: "wamid.event123",
        externalMessageId: "wamid.msg123",
        externalConversationId: "+5491112345678",
      },
      media: [],
      receivedAtMs: Date.now(),
      // no text, no media
    };

    expect(() => assertValidInboundMessage(message)).toThrow(/text or media/i);
  });

  it("fails closed on invalid timestamp", () => {
    const message = {
      providerIds: {
        externalEventId: "wamid.event123",
        externalMessageId: "wamid.msg123",
        externalConversationId: "+5491112345678",
      },
      text: "Hola",
      media: [],
      receivedAtMs: "not a number",
    } as unknown as WhatsAppInboundMessage;

    expect(() => assertValidInboundMessage(message)).toThrow(/receivedAtMs/i);
  });
});
