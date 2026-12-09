import { describe, expect, it } from "vitest";
import { nextOrdinal, validateEventOrdinal, validateOrdinalSequence } from "@controlpyme/contracts";

describe("Event ordinal validation", () => {
  it("should validate zero ordinal", () => {
    expect(validateEventOrdinal(0)).toBe(true);
  });

  it("should validate positive ordinal", () => {
    expect(validateEventOrdinal(42)).toBe(true);
  });

  it("should validate large ordinal", () => {
    expect(validateEventOrdinal(999999)).toBe(true);
  });

  it("should reject negative ordinal", () => {
    expect(validateEventOrdinal(-1)).toBe(false);
  });

  it("should reject non-integer ordinal", () => {
    expect(validateEventOrdinal(3.14)).toBe(false);
  });

  it("should reject NaN", () => {
    expect(validateEventOrdinal(NaN)).toBe(false);
  });

  it("should reject Infinity", () => {
    expect(validateEventOrdinal(Infinity)).toBe(false);
  });

  it("should reject non-number", () => {
    expect(validateEventOrdinal("0")).toBe(false);
  });

  it("should reject unsafe integer", () => {
    expect(validateEventOrdinal(Number.MAX_SAFE_INTEGER + 1)).toBe(false);
  });
});

describe("Ordinal sequence validation", () => {
  it("should validate empty sequence", () => {
    expect(validateOrdinalSequence([])).toBe(true);
  });

  it("should validate single-element sequence starting at 0", () => {
    expect(validateOrdinalSequence([0])).toBe(true);
  });

  it("should validate sequential sequence [0, 1, 2]", () => {
    expect(validateOrdinalSequence([0, 1, 2])).toBe(true);
  });

  it("should validate longer sequential sequence", () => {
    expect(validateOrdinalSequence([0, 1, 2, 3, 4, 5])).toBe(true);
  });

  it("should reject sequence not starting at 0", () => {
    expect(validateOrdinalSequence([1, 2, 3])).toBe(false);
  });

  it("should reject sequence with gap", () => {
    expect(validateOrdinalSequence([0, 1, 3])).toBe(false);
  });

  it("should reject sequence with duplicate", () => {
    expect(validateOrdinalSequence([0, 1, 1, 2])).toBe(false);
  });

  it("should reject unordered sequence", () => {
    expect(validateOrdinalSequence([0, 2, 1])).toBe(false);
  });

  it("should reject sequence starting with negative", () => {
    expect(validateOrdinalSequence([-1, 0, 1])).toBe(false);
  });
});

describe("Next ordinal", () => {
  it("should return 1 for ordinal 0", () => {
    expect(nextOrdinal(0)).toBe(1);
  });

  it("should return 43 for ordinal 42", () => {
    expect(nextOrdinal(42)).toBe(43);
  });

  it("should increment any valid ordinal", () => {
    for (let i = 0; i < 100; i++) {
      expect(nextOrdinal(i)).toBe(i + 1);
    }
  });
});
