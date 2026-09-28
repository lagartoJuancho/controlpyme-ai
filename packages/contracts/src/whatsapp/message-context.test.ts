import { describe, expect, it } from "vitest";
import {
  assertValidMessageContext,
  type WhatsAppMessageContext,
  type WhatsAppReplyContext,
  type WhatsAppForwardContext,
} from "./message-context.js";

describe("WhatsApp message context (CPY-BASE-10 D-WA-043)", () => {
  it("accepts undefined context", () => {
    expect(() => assertValidMessageContext(undefined)).not.toThrow();
  });

  it("accepts empty context object", () => {
    const context: WhatsAppMessageContext = {};
    expect(() => assertValidMessageContext(context)).not.toThrow();
  });

  it("accepts valid reply context", () => {
    const context: WhatsAppMessageContext = {
      reply: {
        repliedToMessageId: "wamid.msg123",
      },
    };

    expect(() => assertValidMessageContext(context)).not.toThrow();
  });

  it("accepts valid forward context", () => {
    const context: WhatsAppMessageContext = {
      forward: {
        isForwarded: true,
        forwardedCount: 2,
      },
    };

    expect(() => assertValidMessageContext(context)).not.toThrow();
  });

  it("accepts combined reply and forward context", () => {
    const context: WhatsAppMessageContext = {
      reply: {
        repliedToMessageId: "wamid.msg123",
      },
      forward: {
        isForwarded: true,
      },
    };

    expect(() => assertValidMessageContext(context)).not.toThrow();
  });

  it("rejects empty repliedToMessageId", () => {
    const context: WhatsAppMessageContext = {
      reply: {
        repliedToMessageId: "",
      },
    };

    expect(() => assertValidMessageContext(context)).toThrow(/repliedToMessageId/i);
  });

  it("rejects non-string repliedToMessageId", () => {
    const context = {
      reply: {
        repliedToMessageId: 123,
      },
    } as unknown as WhatsAppMessageContext;

    expect(() => assertValidMessageContext(context)).toThrow(/repliedToMessageId/i);
  });

  it("rejects non-boolean isForwarded", () => {
    const context = {
      forward: {
        isForwarded: "true",
      },
    } as unknown as WhatsAppMessageContext;

    expect(() => assertValidMessageContext(context)).toThrow(/isForwarded/i);
  });

  it("rejects negative forwardedCount", () => {
    const context: WhatsAppMessageContext = {
      forward: {
        isForwarded: true,
        forwardedCount: -1,
      },
    };

    expect(() => assertValidMessageContext(context)).toThrow(/forwardedCount/i);
  });

  it("rejects non-number forwardedCount", () => {
    const context = {
      forward: {
        isForwarded: true,
        forwardedCount: "2",
      },
    } as unknown as WhatsAppMessageContext;

    expect(() => assertValidMessageContext(context)).toThrow(/forwardedCount/i);
  });
});

describe("Forwarded/replied context not authority (CPY-BASE-10 D-WA-044)", () => {
  it("documents that forwarded context does not grant authority", () => {
    // User forwards someone else's invoice
    const forwardedInvoice: WhatsAppMessageContext = {
      forward: {
        isForwarded: true,
        forwardedCount: 1,
      },
    };

    // The forwarder does NOT gain authority over the original invoice
    // Financial validation must verify the current sender's permissions
    expect(() => assertValidMessageContext(forwardedInvoice)).not.toThrow();
    // ^ Valid structure, but grants NO financial authority
  });

  it("documents that reply context does not grant authority", () => {
    // User replies to a prior message
    const replyContext: WhatsAppMessageContext = {
      reply: {
        repliedToMessageId: "wamid.prior_message",
      },
    };

    // Replying to a message does not inherit that message's authority
    // Financial validation must verify the current sender's permissions
    expect(() => assertValidMessageContext(replyContext)).not.toThrow();
    // ^ Valid structure, but grants NO financial authority
  });

  it("does not populate repliedToSameSender in #78", () => {
    // repliedToSameSender requires User/Membership mapping
    // Out of scope for #78 WhatsApp Foundation
    const replyContext: WhatsAppReplyContext = {
      repliedToMessageId: "wamid.msg123",
      // repliedToSameSender is optional and NOT populated in #78
    };

    expect(replyContext.repliedToSameSender).toBeUndefined();
  });
});
