import "@testing-library/jest-dom/vitest";
import { act, cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";

afterEach(async () => {
  cleanup();
  await act(async () => {
    await new Promise((resolve) => setImmediate(resolve));
  });
});

vi.stubGlobal(
  "fetch",
  async () =>
    new Response(JSON.stringify({ error: "unauthenticated" }), {
      status: 401,
      headers: { "content-type": "application/json" },
    }),
);
