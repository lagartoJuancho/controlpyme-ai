/** Prefixes the SPA calls on the API. Vite proxies them so cookies stay on one origin. */
export const API_PROXY_PREFIXES = [
  "/auth",
  "/api",
  "/health",
  "/ready",
  "/catalog",
  "/sales",
  "/expenses",
  "/treasury",
  "/commissions",
  "/checks",
  "/documents",
  "/messaging",
  "/dashboard",
  "/access",
] as const;

export function apiDevProxy(target = process.env.VITE_API_PROXY_TARGET || "http://127.0.0.1:3001") {
  return Object.fromEntries(
    API_PROXY_PREFIXES.map((prefix) => [
      prefix,
      { target, changeOrigin: true, cookieDomainRewrite: "" },
    ]),
  );
}
