import { describe, expect, it } from "vitest";
import {
  type Actor,
  type ActorType,
  invariantAiNotHumanConfirmation,
  validateActor,
} from "@controlpyme/contracts";

describe("Actor validation", () => {
  it("should validate a minimal valid human actor", () => {
    const actor: Actor = {
      type: "HUMAN",
      id: "user-123",
    };
    expect(validateActor(actor)).toBe(true);
  });

  it("should validate an actor with snapshot", () => {
    const actor: Actor = {
      type: "HUMAN",
      id: "user-456",
      snapshot: {
        email: "test@example.com",
        display_name: "Test User",
        role: "admin",
      },
    };
    expect(validateActor(actor)).toBe(true);
  });

  it("should validate an AI actor with model snapshot", () => {
    const actor: Actor = {
      type: "AI",
      id: "ai-model-1",
      snapshot: {
        ai_model: "gpt-4",
      },
    };
    expect(validateActor(actor)).toBe(true);
  });

  it("should validate a system actor", () => {
    const actor: Actor = {
      type: "SYSTEM",
      id: "system",
    };
    expect(validateActor(actor)).toBe(true);
  });

  it("should reject null", () => {
    expect(validateActor(null)).toBe(false);
  });

  it("should reject undefined", () => {
    expect(validateActor(undefined)).toBe(false);
  });

  it("should validate an external actor", () => {
    const actor: Actor = {
      type: "EXTERNAL",
      id: "external-system-1",
      snapshot: {
        external_system: "bank-api",
        external_client_id: "client-123",
      },
    };
    expect(validateActor(actor)).toBe(true);
  });

  it("should reject actor with invalid type", () => {
    const actor = {
      type: "INVALID_TYPE",
      id: "user-123",
    };
    expect(validateActor(actor)).toBe(false);
  });

  it("should reject actor with missing id", () => {
    const actor = {
      type: "HUMAN",
    };
    expect(validateActor(actor)).toBe(false);
  });

  it("should reject actor with empty id", () => {
    const actor = {
      type: "HUMAN",
      id: "",
    };
    expect(validateActor(actor)).toBe(false);
  });

  it("should reject actor with non-string id", () => {
    const actor = {
      type: "HUMAN",
      id: 123,
    };
    expect(validateActor(actor)).toBe(false);
  });

  it("should reject actor with invalid snapshot", () => {
    const actor = {
      type: "HUMAN",
      id: "user-123",
      snapshot: "invalid",
    };
    expect(validateActor(actor)).toBe(false);
  });

  it("should reject actor with invalid email in snapshot", () => {
    const actor = {
      type: "HUMAN",
      id: "user-123",
      snapshot: {
        email: 123,
      },
    };
    expect(validateActor(actor)).toBe(false);
  });

  it("should validate all actor types", () => {
    const types: ActorType[] = ["HUMAN", "SYSTEM", "AI", "EXTERNAL"];

    for (const type of types) {
      const actor: Actor = {
        type,
        id: `${type.toLowerCase()}-123`,
      };
      expect(validateActor(actor)).toBe(true);
    }
  });
});

describe("AI-not-human-confirmation invariant", () => {
  it("should allow human confirmation", () => {
    const actor: Actor = {
      type: "HUMAN",
      id: "user-123",
    };
    expect(invariantAiNotHumanConfirmation(actor, true)).toBe(true);
  });

  it("should allow AI proposal (not confirmation)", () => {
    const actor: Actor = {
      type: "AI",
      id: "ai-1",
    };
    expect(invariantAiNotHumanConfirmation(actor, false)).toBe(true);
  });

  it("should reject AI confirmation", () => {
    const actor: Actor = {
      type: "AI",
      id: "ai-1",
    };
    expect(invariantAiNotHumanConfirmation(actor, true)).toBe(false);
  });

  it("should allow system confirmation", () => {
    const actor: Actor = {
      type: "SYSTEM",
      id: "system",
    };
    expect(invariantAiNotHumanConfirmation(actor, true)).toBe(true);
  });

  it("should allow external confirmation", () => {
    const actor: Actor = {
      type: "EXTERNAL",
      id: "external-system-1",
    };
    expect(invariantAiNotHumanConfirmation(actor, true)).toBe(true);
  });
});
