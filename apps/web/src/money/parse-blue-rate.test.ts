import { describe, expect, it } from "vitest";
import { parseBlueRate } from "./parse-blue-rate.js";

describe("parseBlueRate", () => {
  it("accepts an Argentine quote and an exact decimal", () => {
    expect(parseBlueRate("1.450")).toBe("1450");
    expect(parseBlueRate("1.450,50")).toBe("1450.50");
    expect(parseBlueRate("1450.50")).toBe("1450.50");
    expect(parseBlueRate("")).toBeUndefined();
  });

  it("rejects zero and text", () => {
    expect(parseBlueRate("0")).toBeUndefined();
    expect(parseBlueRate("0,00")).toBeUndefined();
    expect(parseBlueRate("blue")).toBeUndefined();
  });
});
