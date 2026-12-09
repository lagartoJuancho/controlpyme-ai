import { describe, expect, it } from "vitest";
import { argentinaToday, formatDay, monthStart } from "./range.js";

describe("dashboard dates", () => {
  it("uses the Argentina calendar, not UTC", () => {
    expect(argentinaToday(new Date("2026-12-09T02:30:00Z"))).toBe("2026-12-08");
    expect(argentinaToday(new Date("2026-12-09T03:00:00Z"))).toBe("2026-12-09");
  });

  it("starts the current month on the first", () => {
    expect(monthStart("2026-12-09")).toBe("2026-12-01");
    expect(formatDay("2026-12-09")).toBe("09/12/2026");
    expect(formatDay("2026")).toBe("2026");
  });
});
