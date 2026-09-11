import { describe, expect, it } from "vitest";
import {
  applyCanonicalLockOrder,
  canonicalLockOrder,
  DEFAULT_TRANSACTION_ISOLATION,
  isCanonicalLockOrder,
  NonCanonicalLockOrderError,
  qualifiedRelation,
} from "./index.js";

describe("canonical lock order (D-ARCH-051)", () => {
  it("sorts string IDs deterministically and deduplicates", () => {
    expect(canonicalLockOrder(["c", "a", "b", "a"])).toEqual(["a", "b", "c"]);
  });

  it("sorts bigint IDs numerically", () => {
    expect(canonicalLockOrder([10n, 2n, 1n])).toEqual([1n, 2n, 10n]);
  });

  it("normalize policy reorders reverse caller input", () => {
    expect(applyCanonicalLockOrder(["z", "m", "a"], "normalize")).toEqual(["a", "m", "z"]);
  });

  it("reject policy throws when caller passes reverse order", () => {
    expect(() => applyCanonicalLockOrder(["z", "a"], "reject")).toThrow(NonCanonicalLockOrderError);
    try {
      applyCanonicalLockOrder(["z", "a"], "reject");
    } catch (error) {
      expect(error).toBeInstanceOf(NonCanonicalLockOrderError);
      const typed = error as NonCanonicalLockOrderError;
      expect(typed.kind).toBe("non_canonical_lock_order");
      expect(typed.received).toEqual(["z", "a"]);
      expect(typed.expected).toEqual(["a", "z"]);
    }
  });

  it("detects already-canonical sequences", () => {
    expect(isCanonicalLockOrder(["a", "b"])).toBe(true);
    expect(isCanonicalLockOrder(["b", "a"])).toBe(false);
    expect(isCanonicalLockOrder(["a", "a"])).toBe(false);
  });
});

describe("isolation contract (D-ARCH-052)", () => {
  it("declares READ COMMITTED as the only default isolation", () => {
    expect(DEFAULT_TRANSACTION_ISOLATION).toBe("READ COMMITTED");
  });
});

describe("qualified relation guard", () => {
  it("accepts schema.table and rejects injection-like input", () => {
    expect(qualifiedRelation("persistence.concurrency_probe")).toBe(
      "persistence.concurrency_probe",
    );
    expect(() => qualifiedRelation("persistence.concurrency_probe; drop table x")).toThrow(
      /lowercase SQL identifiers/i,
    );
    expect(() => qualifiedRelation("ConcurrencyProbe")).toThrow(/lowercase SQL identifiers/i);
  });
});
