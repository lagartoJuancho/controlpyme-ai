import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const caddyfile = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), "../../infra/prod-pi/Caddyfile"),
  "utf8",
);

describe("prod-pi Caddy", () => {
  it("proxies messaging next to the other API prefixes", () => {
    const line = caddyfile.split("\n").find((item) => item.includes("@api path"));
    expect(line).toBeDefined();
    expect(line).toContain("/documents*");
    expect(line).toContain("/messaging*");
    expect(line).toContain("/access*");
  });
});
