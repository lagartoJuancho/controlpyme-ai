import { describe, expect, it } from "vitest";
import {
  formatSubjectReference,
  parseSubjectReference,
  subjectEquals,
  type SubjectReference,
  validateSubjectReference,
} from "@controlpyme/contracts";

describe("Subject reference validation", () => {
  it("should validate a valid subject reference", () => {
    const subject: SubjectReference = {
      subject_type: "sale",
      subject_id: "sale-123",
      workspace_id: "ws-456",
    };
    expect(validateSubjectReference(subject)).toBe(true);
  });

  it("should validate different subject types", () => {
    const types = ["sale", "collection", "commission", "customer"];

    for (const type of types) {
      const subject: SubjectReference = {
        subject_type: type,
        subject_id: `${type}-123`,
        workspace_id: "ws-456",
      };
      expect(validateSubjectReference(subject)).toBe(true);
    }
  });

  it("should reject null", () => {
    expect(validateSubjectReference(null)).toBe(false);
  });

  it("should reject missing subject_type", () => {
    const subject = {
      subject_id: "sale-123",
      workspace_id: "ws-456",
    };
    expect(validateSubjectReference(subject)).toBe(false);
  });

  it("should reject empty subject_type", () => {
    const subject = {
      subject_type: "",
      subject_id: "sale-123",
      workspace_id: "ws-456",
    };
    expect(validateSubjectReference(subject)).toBe(false);
  });

  it("should reject missing subject_id", () => {
    const subject = {
      subject_type: "sale",
      workspace_id: "ws-456",
    };
    expect(validateSubjectReference(subject)).toBe(false);
  });

  it("should reject empty subject_id", () => {
    const subject = {
      subject_type: "sale",
      subject_id: "",
      workspace_id: "ws-456",
    };
    expect(validateSubjectReference(subject)).toBe(false);
  });

  it("should reject missing workspace_id", () => {
    const subject = {
      subject_type: "sale",
      subject_id: "sale-123",
    };
    expect(validateSubjectReference(subject)).toBe(false);
  });

  it("should reject empty workspace_id", () => {
    const subject = {
      subject_type: "sale",
      subject_id: "sale-123",
      workspace_id: "",
    };
    expect(validateSubjectReference(subject)).toBe(false);
  });

  it("should reject uppercase subject_type", () => {
    const subject = {
      subject_type: "Sale",
      subject_id: "sale-123",
      workspace_id: "ws-456",
    };
    expect(validateSubjectReference(subject)).toBe(false);
  });

  it("should reject subject_type with spaces", () => {
    const subject = {
      subject_type: "cash movement",
      subject_id: "cm-1",
      workspace_id: "ws-456",
    };
    expect(validateSubjectReference(subject)).toBe(false);
  });
});

describe("Subject equality", () => {
  it("should identify equal subjects", () => {
    const a: SubjectReference = {
      subject_type: "sale",
      subject_id: "sale-123",
      workspace_id: "ws-456",
    };
    const b: SubjectReference = {
      subject_type: "sale",
      subject_id: "sale-123",
      workspace_id: "ws-456",
    };
    expect(subjectEquals(a, b)).toBe(true);
  });

  it("should detect different types", () => {
    const a: SubjectReference = {
      subject_type: "sale",
      subject_id: "sale-123",
      workspace_id: "ws-456",
    };
    const b: SubjectReference = {
      subject_type: "collection",
      subject_id: "sale-123",
      workspace_id: "ws-456",
    };
    expect(subjectEquals(a, b)).toBe(false);
  });

  it("should detect different IDs", () => {
    const a: SubjectReference = {
      subject_type: "sale",
      subject_id: "sale-123",
      workspace_id: "ws-456",
    };
    const b: SubjectReference = {
      subject_type: "sale",
      subject_id: "sale-789",
      workspace_id: "ws-456",
    };
    expect(subjectEquals(a, b)).toBe(false);
  });

  it("should detect different workspaces", () => {
    const a: SubjectReference = {
      subject_type: "sale",
      subject_id: "sale-123",
      workspace_id: "ws-456",
    };
    const b: SubjectReference = {
      subject_type: "sale",
      subject_id: "sale-123",
      workspace_id: "ws-789",
    };
    expect(subjectEquals(a, b)).toBe(false);
  });
});

describe("Subject reference formatting", () => {
  it("should format subject reference", () => {
    const subject: SubjectReference = {
      subject_type: "sale",
      subject_id: "sale-123",
      workspace_id: "ws-456",
    };
    expect(formatSubjectReference(subject)).toBe("ws-456:sale:sale-123");
  });

  it("should parse formatted reference", () => {
    const formatted = "ws-456:sale:sale-123";
    const parsed = parseSubjectReference(formatted);
    expect(parsed).toEqual({
      workspace_id: "ws-456",
      subject_type: "sale",
      subject_id: "sale-123",
    });
  });

  it("should roundtrip format and parse", () => {
    const original: SubjectReference = {
      subject_type: "collection",
      subject_id: "coll-789",
      workspace_id: "ws-abc",
    };
    const formatted = formatSubjectReference(original);
    const parsed = parseSubjectReference(formatted);
    expect(parsed).toEqual(original);
  });

  it("should return null for invalid format (missing parts)", () => {
    expect(parseSubjectReference("ws-456:sale")).toBe(null);
  });

  it("should return null for invalid format (too many parts)", () => {
    expect(parseSubjectReference("ws-456:sale:sale-123:extra")).toBe(null);
  });

  it("should return null for invalid format (empty parts)", () => {
    expect(parseSubjectReference("ws-456::sale-123")).toBe(null);
  });
});
