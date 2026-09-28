import { describe, expect, it } from "vitest";
import {
  WhatsAppProvider,
  assertValidProviderIds,
  type WhatsAppProviderIds,
} from "./provider-identity.js";

describe("WhatsApp provider identity (CPY-BASE-10 D-WA-006)", () => {
  it("defines META_CLOUD_API as canonical M8 provider", () => {
    expect(WhatsAppProvider.META_CLOUD_API).toBe("meta_cloud_api");
  });

  it("accepts valid provider IDs", () => {
    const validIds: WhatsAppProviderIds = {
      externalEventId: "wamid.event123",
      externalMessageId: "wamid.msg123",
      externalConversationId: "+5491112345678",
    };

    expect(() => assertValidProviderIds(validIds)).not.toThrow();
  });

  it("rejects empty externalEventId", () => {
    const invalidIds: WhatsAppProviderIds = {
      externalEventId: "",
      externalMessageId: "wamid.msg123",
      externalConversationId: "+5491112345678",
    };

    expect(() => assertValidProviderIds(invalidIds)).toThrow(/externalEventId/i);
  });

  it("rejects empty externalMessageId", () => {
    const invalidIds: WhatsAppProviderIds = {
      externalEventId: "wamid.event123",
      externalMessageId: "",
      externalConversationId: "+5491112345678",
    };

    expect(() => assertValidProviderIds(invalidIds)).toThrow(/externalMessageId/i);
  });

  it("rejects empty externalConversationId", () => {
    const invalidIds: WhatsAppProviderIds = {
      externalEventId: "wamid.event123",
      externalMessageId: "wamid.msg123",
      externalConversationId: "",
    };

    expect(() => assertValidProviderIds(invalidIds)).toThrow(/externalConversationId/i);
  });

  it("rejects non-string externalEventId", () => {
    const invalidIds = {
      externalEventId: 123,
      externalMessageId: "wamid.msg123",
      externalConversationId: "+5491112345678",
    } as unknown as WhatsAppProviderIds;

    expect(() => assertValidProviderIds(invalidIds)).toThrow(/externalEventId/i);
  });
});
