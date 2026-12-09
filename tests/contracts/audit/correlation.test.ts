import { describe, expect, it } from "vitest";
import {
  type CommandIdentity,
  isCausalChild,
  isRootCommand,
  validateCommandIdentity,
} from "@controlpyme/contracts";

describe("Command identity validation", () => {
  it("should validate a minimal command identity", () => {
    const identity: CommandIdentity = {
      command_id: "cmd-123",
    };
    expect(validateCommandIdentity(identity)).toBe(true);
  });

  it("should validate command with correlation", () => {
    const identity: CommandIdentity = {
      command_id: "cmd-123",
      correlation_id: "corr-456",
    };
    expect(validateCommandIdentity(identity)).toBe(true);
  });

  it("should validate command with causation", () => {
    const identity: CommandIdentity = {
      command_id: "cmd-123",
      causation_id: "cmd-000",
    };
    expect(validateCommandIdentity(identity)).toBe(true);
  });

  it("should validate command with all IDs", () => {
    const identity: CommandIdentity = {
      command_id: "cmd-123",
      correlation_id: "corr-456",
      causation_id: "cmd-000",
    };
    expect(validateCommandIdentity(identity)).toBe(true);
  });

  it("should reject null", () => {
    expect(validateCommandIdentity(null)).toBe(false);
  });

  it("should reject missing command_id", () => {
    const identity = {
      correlation_id: "corr-456",
    };
    expect(validateCommandIdentity(identity)).toBe(false);
  });

  it("should reject empty command_id", () => {
    const identity = {
      command_id: "",
    };
    expect(validateCommandIdentity(identity)).toBe(false);
  });

  it("should reject non-string command_id", () => {
    const identity = {
      command_id: 123,
    };
    expect(validateCommandIdentity(identity)).toBe(false);
  });

  it("should reject non-string correlation_id", () => {
    const identity = {
      command_id: "cmd-123",
      correlation_id: 456,
    };
    expect(validateCommandIdentity(identity)).toBe(false);
  });

  it("should reject empty correlation_id when present", () => {
    const identity = {
      command_id: "cmd-123",
      correlation_id: "",
    };
    expect(validateCommandIdentity(identity)).toBe(false);
  });

  it("should reject empty causation_id when present", () => {
    const identity = {
      command_id: "cmd-123",
      causation_id: "",
    };
    expect(validateCommandIdentity(identity)).toBe(false);
  });
});

describe("Root command detection", () => {
  it("should identify root command without causation", () => {
    const identity: CommandIdentity = {
      command_id: "cmd-root",
    };
    expect(isRootCommand(identity)).toBe(true);
  });

  it("should identify root command with correlation but no causation", () => {
    const identity: CommandIdentity = {
      command_id: "cmd-root",
      correlation_id: "corr-123",
    };
    expect(isRootCommand(identity)).toBe(true);
  });

  it("should identify non-root command with causation", () => {
    const identity: CommandIdentity = {
      command_id: "cmd-child",
      causation_id: "cmd-parent",
    };
    expect(isRootCommand(identity)).toBe(false);
  });
});

describe("Causal relationship validation", () => {
  it("should identify direct causal child", () => {
    const parent: CommandIdentity = {
      command_id: "cmd-parent",
    };
    const child: CommandIdentity = {
      command_id: "cmd-child",
      causation_id: "cmd-parent",
    };
    expect(isCausalChild(child, parent)).toBe(true);
  });

  it("should reject non-causal relationship", () => {
    const parent: CommandIdentity = {
      command_id: "cmd-parent",
    };
    const notChild: CommandIdentity = {
      command_id: "cmd-other",
      causation_id: "cmd-different",
    };
    expect(isCausalChild(notChild, parent)).toBe(false);
  });

  it("should reject root command as child", () => {
    const parent: CommandIdentity = {
      command_id: "cmd-parent",
    };
    const root: CommandIdentity = {
      command_id: "cmd-root",
    };
    expect(isCausalChild(root, parent)).toBe(false);
  });
});
