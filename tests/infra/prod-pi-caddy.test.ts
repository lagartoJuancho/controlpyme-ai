import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { API_PROXY_PREFIXES } from "../../apps/web/src/dev-proxy.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const caddyfile = readFileSync(join(root, "infra/prod-pi/Caddyfile"), "utf8");
const apiLine = caddyfile.split("\n").find((item) => item.includes("@api path")) ?? "";
const proxied = apiLine
  .split(/\s+/)
  .filter((token) => token.startsWith("/"))
  .map((token) => token.replace(/\*$/, ""));

function controllerPrefixes(): string[] {
  const dir = join(root, "apps/api/src");
  const prefixes = new Set<string>();
  for (const file of readdirSync(dir)) {
    if (!file.endsWith(".controller.ts")) {
      continue;
    }
    const source = readFileSync(join(dir, file), "utf8");
    for (const match of source.matchAll(/@Controller\((?:"([^"]*)")?\)/g)) {
      const base = match[1] ?? "";
      if (base !== "") {
        prefixes.add(`/${base.split("/")[0]}`);
        continue;
      }
      for (const route of source.matchAll(/@(?:Get|Post|Put|Patch|Delete)\("([^"/]+)/g)) {
        prefixes.add(`/${route[1]}`);
      }
    }
  }
  return [...prefixes].sort();
}

describe("prod-pi Caddy", () => {
  it("proxies messaging next to the other API prefixes", () => {
    expect(apiLine).toContain("/documents*");
    expect(apiLine).toContain("/messaging*");
    expect(apiLine).toContain("/access*");
  });

  it("proxies every API controller prefix", () => {
    const prefixes = controllerPrefixes();
    expect(prefixes).toEqual(expect.arrayContaining(["/dashboard", "/health", "/treasury"]));
    for (const prefix of prefixes) {
      expect(proxied, prefix).toContain(prefix);
    }
  });

  it("matches the Vite dev proxy list", () => {
    expect([...proxied].sort()).toEqual([...API_PROXY_PREFIXES].sort());
  });

  it("covers the newest routes through prefix matchers", () => {
    for (const path of [
      "/dashboard/month-end",
      "/expenses/fixed-templates",
      "/treasury/partner-reimbursements",
      "/messaging/telegram/link-code",
    ]) {
      expect(
        proxied.some((prefix) => path.startsWith(prefix)),
        path,
      ).toBe(true);
    }
  });
});
