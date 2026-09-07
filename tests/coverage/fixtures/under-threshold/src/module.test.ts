import { describe, expect, it } from "vitest";
import { uncoveredBranch } from "./module.ts";

describe("under-threshold fixture", () => {
  it("covers only one branch of one function", () => {
    expect(uncoveredBranch(true)).toBe("taken");
  });
});
