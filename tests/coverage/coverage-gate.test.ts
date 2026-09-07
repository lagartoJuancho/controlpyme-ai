import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "../..");
const vitestBin = join(repoRoot, "node_modules/.bin/vitest");
const fixtureConfig = join(repoRoot, "tests/coverage/fixtures/under-threshold/vitest.config.ts");

describe("coverage threshold gate", () => {
  it("fails a controlled suite below 80/75 without changing production sources", () => {
    const result = spawnSync(
      vitestBin,
      ["run", "--config", fixtureConfig, "--coverage", "--coverage.reporter=text"],
      {
        cwd: join(repoRoot, "tests/coverage/fixtures/under-threshold"),
        encoding: "utf8",
        env: process.env,
      },
    );
    expect(result.status, `${result.stdout}\n${result.stderr}`).not.toBe(0);
    expect(`${result.stdout}\n${result.stderr}`).toMatch(/threshold|ERROR/i);
  }, 60_000);
});
