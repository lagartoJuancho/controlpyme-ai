import { describe, expect, it } from "vitest";
import { API_PROXY_PREFIXES, apiDevProxy } from "./dev-proxy.js";

describe("vite api proxy", () => {
  it("forwards the app prefixes to the local API and keeps cookies on this origin", () => {
    const proxy = apiDevProxy("http://127.0.0.1:3999");
    expect(Object.keys(proxy)).toEqual([...API_PROXY_PREFIXES]);
    expect(proxy["/auth"]).toEqual({
      target: "http://127.0.0.1:3999",
      changeOrigin: true,
      cookieDomainRewrite: "",
    });
    expect(proxy["/sales"]).toMatchObject({ target: "http://127.0.0.1:3999" });
    expect(proxy["/checks"]).toBeDefined();
    expect(proxy["/documents"]).toBeDefined();
    expect(proxy["/messaging"]).toBeDefined();
    expect(proxy["/dashboard"]).toBeDefined();
  });

  it("defaults to the API port used by .env.example", () => {
    expect(apiDevProxy()["/health"]).toMatchObject({ target: "http://127.0.0.1:3001" });
  });
});
