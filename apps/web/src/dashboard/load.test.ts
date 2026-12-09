// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadDashboard } from "./load.js";

describe("dashboard request", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("reads the projection and the failure statuses", async () => {
    const fetchMock = vi.fn(async (path: string) => {
      if (path === "/dashboard?from=2026-12-01&to=2026-12-09") {
        return json(200, { scope: "seller" });
      }
      if (path === "/dashboard?from=2026-12-02&to=2026-12-02") {
        return json(401, {});
      }
      if (path === "/dashboard?from=2026-12-03&to=2026-12-03") {
        return json(403, {});
      }
      if (path === "/dashboard?from=2026-12-04&to=2026-12-04") {
        return json(500, {});
      }
      throw new Error("offline");
    });
    vi.stubGlobal("fetch", fetchMock);
    await expect(loadDashboard("2026-12-01", "2026-12-09")).resolves.toEqual({
      status: "ok",
      data: { scope: "seller" },
    });
    await expect(loadDashboard("2026-12-02", "2026-12-02")).resolves.toEqual({
      status: "unauthorized",
    });
    await expect(loadDashboard("2026-12-03", "2026-12-03")).resolves.toEqual({
      status: "forbidden",
    });
    await expect(loadDashboard("2026-12-04", "2026-12-04")).resolves.toEqual({ status: "error" });
    await expect(loadDashboard("2026-12-05", "2026-12-05")).resolves.toEqual({ status: "error" });
  });
});

function json(status: number, body: unknown) {
  return { status, ok: status >= 200 && status < 300, json: async () => body };
}
