import { describe, expect, it } from "vitest";
import {
  deriveReplayIdentity,
  isSameReplay,
  type WhatsAppReplayIdentity,
} from "./replay-identity.js";
import type { WhatsAppProviderIds } from "./provider-identity.js";

describe("WhatsApp replay identity (CPY-BASE-10 D-WA-007)", () => {
  const providerIds: WhatsAppProviderIds = {
    externalEventId: "wamid.event123",
    externalMessageId: "wamid.msg123",
    externalConversationId: "+5491112345678",
  };

  it("derives replay identity from provider and provider IDs", () => {
    const replayId = deriveReplayIdentity("meta_cloud_api", providerIds);

    expect(replayId.provider).toBe("meta_cloud_api");
    expect(replayId.externalEventId).toBe("wamid.event123");
  });

  it("detects same replay with identical provider and externalEventId", () => {
    const id1: WhatsAppReplayIdentity = {
      provider: "meta_cloud_api",
      externalEventId: "wamid.event123",
    };

    const id2: WhatsAppReplayIdentity = {
      provider: "meta_cloud_api",
      externalEventId: "wamid.event123",
    };

    expect(isSameReplay(id1, id2)).toBe(true);
  });

  it("detects different replay with different externalEventId", () => {
    const id1: WhatsAppReplayIdentity = {
      provider: "meta_cloud_api",
      externalEventId: "wamid.event123",
    };

    const id2: WhatsAppReplayIdentity = {
      provider: "meta_cloud_api",
      externalEventId: "wamid.event456",
    };

    expect(isSameReplay(id1, id2)).toBe(false);
  });

  it("detects different replay with different provider", () => {
    const id1: WhatsAppReplayIdentity = {
      provider: "meta_cloud_api",
      externalEventId: "wamid.event123",
    };

    const id2: WhatsAppReplayIdentity = {
      provider: "other_provider",
      externalEventId: "wamid.event123",
    };

    expect(isSameReplay(id1, id2)).toBe(false);
  });

  it("uses externalEventId for replay detection, not externalMessageId", () => {
    // Two different message IDs but same event ID = same replay
    const providerIds1: WhatsAppProviderIds = {
      externalEventId: "wamid.event123",
      externalMessageId: "wamid.msg123",
      externalConversationId: "+5491112345678",
    };

    const providerIds2: WhatsAppProviderIds = {
      externalEventId: "wamid.event123",
      externalMessageId: "wamid.msg456", // different message ID
      externalConversationId: "+5491112345678",
    };

    const replayId1 = deriveReplayIdentity("meta_cloud_api", providerIds1);
    const replayId2 = deriveReplayIdentity("meta_cloud_api", providerIds2);

    // Same replay because externalEventId is the same
    expect(isSameReplay(replayId1, replayId2)).toBe(true);
  });
});

describe("Replay vs Economic dedupe distinction (CPY-BASE-10 D-WA-008)", () => {
  it("documents that replay identity is technical, not economic", () => {
    // Technical replay: same external event from provider
    // Block at ingestion boundary

    const event1 = {
      provider: "meta_cloud_api",
      externalEventId: "wamid.event123",
    };

    const event2 = {
      provider: "meta_cloud_api",
      externalEventId: "wamid.event123",
    };

    expect(isSameReplay(event1, event2)).toBe(true);

    // Economic dedupe: user sends identical message twice (different events)
    // This is a financial-domain concern, not replay detection
    // Requires User identity + content fingerprinting + temporal window
    // Out of scope for #78 WhatsApp Foundation
  });

  it("does not implement economic message identity in #78", () => {
    // Economic dedupe would require:
    // - User/Membership/Workspace mapping (out of scope)
    // - Message content normalization (out of scope)
    // - Temporal window rules (out of scope)
    // - Financial domain knowledge (out of scope)

    // Different technical events can have same economic meaning:
    const event1 = {
      provider: "meta_cloud_api",
      externalEventId: "wamid.event123",
    };

    const event2 = {
      provider: "meta_cloud_api",
      externalEventId: "wamid.event456", // different event
    };

    expect(isSameReplay(event1, event2)).toBe(false);
    // ^ Not a replay, but could still be economic duplicate
    // Economic dedupe is LATER financial-domain work
  });
});
