import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { SafeError } from "../../scripts/staging-promote.mjs";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "../..");

describe("staging promote logging hygiene", () => {
  it("does not interpolate CLI stderr/stdout or process.env into thrown errors", () => {
    const src = readFileSync(join(repoRoot, "scripts/staging-promote.mjs"), "utf8");
    expect(src).not.toMatch(/failed:\s*\$\{result\.(stderr|stdout)/);
    expect(src).not.toMatch(/console\.(log|error|warn)\([^)]*process\.env/);
    expect(src).not.toMatch(/JSON\.stringify\(process\.env/);
    expect(src).toContain("class SafeError");
    expect(src).toContain("COMMAND_FAILED:");
  });

  it("exposes only stable SafeError codes to callers", () => {
    const err = new SafeError("CLOUDFRONT_DOMAIN_MISSING");
    expect(err.message).toBe("CLOUDFRONT_DOMAIN_MISSING");
    expect(err.code).toBe("CLOUDFRONT_DOMAIN_MISSING");
  });
});
