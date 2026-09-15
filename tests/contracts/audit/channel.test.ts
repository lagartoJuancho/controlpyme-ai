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
      type: "WEB_UI",
    };
    expect(validateChannel(channel)).toBe(true);
  });

  it("should validate a channel with metadata", () => {
    const channel: Channel = {
      type: "WEB_UI",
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
      },
    };
    expect(validateChannel(channel)).toBe(true);
  });

  it("should validate background job channel", () => {
    const channel: Channel = {
      type: "BACKGROUND_JOB",
      metadata: {
        job_name: "daily-reconciliation",
      },
    };
    expect(validateChannel(channel)).toBe(true);
  });

  it("should validate migration channel", () => {
    const channel: Channel = {
      type: "MIGRATION",
      metadata: {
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
      type: "WEB_UI",
      metadata: "invalid",
    };
    expect(validateChannel(channel)).toBe(false);
  });

  it("should validate all channel types", () => {
    const types: ChannelType[] = [
      "WEB_UI",
      "API",
      "WHATSAPP",
      "SYSTEM",
      "BACKGROUND_JOB",
      "MIGRATION",
      "ADMIN_TOOL",
    ];

    for (const type of types) {
      const channel: Channel = {
        type,
      };
      expect(validateChannel(channel)).toBe(true);
    }
  });
});

describe("Actor-channel combination validation", () => {
  it("should allow valid USER + WEB_UI", () => {
    expect(validateActorChannelCombination("USER", "WEB_UI")).toBe(true);
  });

  it("should allow valid USER + API", () => {
    expect(validateActorChannelCombination("USER", "API")).toBe(true);
  });

  it("should allow valid USER + WHATSAPP", () => {
    expect(validateActorChannelCombination("USER", "WHATSAPP")).toBe(true);
  });

  it("should reject USER + BACKGROUND_JOB", () => {
    expect(validateActorChannelCombination("USER", "BACKGROUND_JOB")).toBe(false);
  });

  it("should reject AI + WEB_UI", () => {
    expect(validateActorChannelCombination("AI", "WEB_UI")).toBe(false);
  });

  it("should allow AI + SYSTEM", () => {
    expect(validateActorChannelCombination("AI", "SYSTEM")).toBe(true);
  });

  it("should allow SYSTEM + BACKGROUND_JOB", () => {
    expect(validateActorChannelCombination("SYSTEM", "BACKGROUND_JOB")).toBe(true);
  });

  it("should reject BACKGROUND_JOB actor + WEB_UI", () => {
    expect(validateActorChannelCombination("BACKGROUND_JOB", "WEB_UI")).toBe(false);
  });

  it("should reject BACKGROUND_JOB actor + API", () => {
    expect(validateActorChannelCombination("BACKGROUND_JOB", "API")).toBe(false);
  });

  it("should reject BACKGROUND_JOB actor + WHATSAPP", () => {
    expect(validateActorChannelCombination("BACKGROUND_JOB", "WHATSAPP")).toBe(false);
  });

  it("should allow BACKGROUND_JOB actor + BACKGROUND_JOB channel", () => {
    expect(validateActorChannelCombination("BACKGROUND_JOB", "BACKGROUND_JOB")).toBe(true);
  });
});
