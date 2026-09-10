import { describe, expect, it } from "vitest";
import { assertUuidV7, isUuidV7, newMaterialId } from "./ids.js";

describe("UUIDv7 material IDs", () => {
  it("generates UUIDv7 values with version nibble 7", () => {
    const id = newMaterialId();
    expect(isUuidV7(id)).toBe(true);
    expect(id[14]).toBe("7");
    expect(assertUuidV7(id)).toBe(id);
  });

  it("is time-ordered across distinct milliseconds", async () => {
    const first = newMaterialId();
    await new Promise((resolve) => setTimeout(resolve, 2));
    const second = newMaterialId();
    expect(first < second).toBe(true);
  });

  it("rejects non-v7 UUIDs and does not treat IDs as authorization", () => {
    expect(isUuidV7("00000000-0000-4000-8000-000000000000")).toBe(false);
    expect(() => assertUuidV7("not-a-uuid")).toThrow(/Expected UUIDv7/);
  });
});
