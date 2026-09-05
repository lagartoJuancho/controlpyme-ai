import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "../..");

function dockerAvailable(): boolean {
  const result = spawnSync("docker", ["info"], { encoding: "utf8" });
  return result.status === 0;
}

describe("docker compose", () => {
  it("renders a valid compose file without Redis", () => {
    const result = spawnSync("docker", ["compose", "config"], {
      cwd: repoRoot,
      encoding: "utf8",
    });
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toMatch(/postgres:18/);
    expect(result.stdout).not.toMatch(/image:\s*redis/i);
  });

  it.runIf(dockerAvailable())(
    "starts PostgreSQL 18 healthy on an isolated compose project",
    () => {
      const script = join(repoRoot, "scripts/postgres-smoke.mjs");
      const result = spawnSync(process.execPath, [script], {
        cwd: repoRoot,
        encoding: "utf8",
        timeout: 120_000,
      });
      expect(result.status, `${result.stdout}\n${result.stderr}`).toBe(0);
      expect(`${result.stdout}${result.stderr}`).toMatch(/\b18\./);
    },
    120_000,
  );
});
