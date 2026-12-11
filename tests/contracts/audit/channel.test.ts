import { describe, expect, it } from "vitest";
import {
  type Channel,
  type ChannelType,
  validateActorChannelCombination,
  validateChannel,
} from "@controlpyme/contracts";

describe("Channel validation", () => {
  it("should validate a minimal valid channel", () => {
    const channel: Channel = {
      type: "WEB",
    };
    expect(validateChannel(channel)).toBe(true);
  });

  it("should validate a channel with metadata", () => {
    const channel: Channel = {
      type: "WEB",
      metadata: {
        user_agent: "Mozilla/5.0",
        ip_address: "192.168.1.1",
      },
    };
    expect(validateChannel(channel)).toBe(true);
  });

  it("should validate API channel with client ID", () => {
    const channel: Channel = {
      type: "API",
      metadata: {
        api_client_id: "client-123",
        ip_address: "10.0.0.1",
      },
    };
    expect(validateChannel(channel)).toBe(true);
  });

  it("should validate WhatsApp channel with phone number", () => {
    const channel: Channel = {
      type: "WHATSAPP",
      metadata: {
        phone_number: "+5491112345678",
        wa_message_id: "wamid.123456",
      },
    };
    expect(validateChannel(channel)).toBe(true);
  });

  it("should validate import channel", () => {
    const channel: Channel = {
      type: "IMPORT",
      metadata: {
        import_batch_id: "batch-123",
        import_source: "bank-santander",
      },
    };
    expect(validateChannel(channel)).toBe(true);
  });

  it("should validate system channel", () => {
    const channel: Channel = {
      type: "SYSTEM",
      metadata: {
        job_name: "daily-reconciliation",
        job_type: "scheduled",
      },
    };
    expect(validateChannel(channel)).toBe(true);
  });

  it("should validate system channel with migration subtype", () => {
    const channel: Channel = {
      type: "SYSTEM",
      metadata: {
        subtype: "migration",
        migration_version: "20240101000000",
      },
    };
    expect(validateChannel(channel)).toBe(true);
  });

  it("should reject null", () => {
    expect(validateChannel(null)).toBe(false);
  });

  it("should reject invalid channel type", () => {
    const channel = {
      type: "INVALID",
    };
    expect(validateChannel(channel)).toBe(false);
  });

  it("should reject channel with invalid metadata", () => {
    const channel = {
      type: "WEB",
      metadata: "invalid",
    };
    expect(validateChannel(channel)).toBe(false);
  });

  it("should validate all channel types", () => {
    const types: ChannelType[] = ["WEB", "WHATSAPP", "TELEGRAM", "IMPORT", "SYSTEM", "API"];

    for (const type of types) {
      const channel: Channel = {
        type,
      };
      expect(validateChannel(channel)).toBe(true);
    }
  });
});

describe("Actor-channel combination validation", () => {
  it("should allow valid HUMAN + WEB", () => {
    expect(validateActorChannelCombination("HUMAN", "WEB")).toBe(true);
  });

  it("should allow valid HUMAN + API", () => {
    expect(validateActorChannelCombination("HUMAN", "API")).toBe(true);
  });

  it("should allow valid HUMAN + WHATSAPP", () => {
    expect(validateActorChannelCombination("HUMAN", "WHATSAPP")).toBe(true);
  });

  it("should allow HUMAN + IMPORT", () => {
    expect(validateActorChannelCombination("HUMAN", "IMPORT")).toBe(true);
  });

  it("should allow HUMAN + SYSTEM", () => {
    expect(validateActorChannelCombination("HUMAN", "SYSTEM")).toBe(true);
  });

  it("should reject AI + WEB", () => {
    expect(validateActorChannelCombination("AI", "WEB")).toBe(false);
  });

  it("should reject AI + WHATSAPP", () => {
    expect(validateActorChannelCombination("AI", "WHATSAPP")).toBe(false);
  });

  it("should reject AI + TELEGRAM", () => {
    expect(validateActorChannelCombination("AI", "TELEGRAM")).toBe(false);
  });

  it("should allow HUMAN + TELEGRAM", () => {
    expect(validateActorChannelCombination("HUMAN", "TELEGRAM")).toBe(true);
  });

  it("should allow AI + SYSTEM", () => {
    expect(validateActorChannelCombination("AI", "SYSTEM")).toBe(true);
  });

  it("should allow AI + API", () => {
    expect(validateActorChannelCombination("AI", "API")).toBe(true);
  });

  it("should allow AI + IMPORT", () => {
    expect(validateActorChannelCombination("AI", "IMPORT")).toBe(true);
  });

  it("should allow SYSTEM + SYSTEM", () => {
    expect(validateActorChannelCombination("SYSTEM", "SYSTEM")).toBe(true);
  });

  it("should allow SYSTEM + IMPORT", () => {
    expect(validateActorChannelCombination("SYSTEM", "IMPORT")).toBe(true);
  });

  it("should allow EXTERNAL + API", () => {
    expect(validateActorChannelCombination("EXTERNAL", "API")).toBe(true);
  });

  it("should allow EXTERNAL + IMPORT", () => {
    expect(validateActorChannelCombination("EXTERNAL", "IMPORT")).toBe(true);
  });

  it("should allow EXTERNAL + SYSTEM", () => {
    expect(validateActorChannelCombination("EXTERNAL", "SYSTEM")).toBe(true);
  });
});
