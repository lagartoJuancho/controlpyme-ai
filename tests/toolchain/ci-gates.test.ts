import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "../..");

function read(relativePath: string): string {
  return readFileSync(join(repoRoot, relativePath), "utf8");
}

describe("CI PR gates", () => {
  it("keeps frozen lockfile as the only install authority", () => {
    const pkg = JSON.parse(read("package.json")) as { scripts: Record<string, string> };
    const workflows = [read(".github/workflows/ci.yml"), read(".github/workflows/codeql.yml")];
    for (const workflow of workflows) {
      expect(workflow).not.toMatch(/\bnpm (?:install|ci)\b|\byarn /);
      expect(workflow).not.toMatch(/python|setup-python|pytest|pip install/i);
    }
    expect(read(".github/workflows/ci.yml")).toContain("pnpm install --frozen-lockfile");
    expect(read(".github/workflows/ci.yml")).not.toMatch(/pnpm install(?! --frozen-lockfile)/);
    expect(pkg.scripts.test).not.toContain("architecture");
    expect(pkg.scripts.architecture).toBe("node ./scripts/architecture.mjs");
    expect(pkg.scripts.coverage).toContain("vitest.coverage.config.ts");
  });

  it("does not mask material failures with retries or allow-failure", () => {
    const workflows = [read(".github/workflows/ci.yml"), read(".github/workflows/codeql.yml")].join(
      "\n",
    );
    expect(workflows).not.toMatch(/continue-on-error:\s*true/);
    expect(workflows).not.toMatch(/allow-failure/);
    expect(workflows).not.toMatch(/\|\|\s*true/);
    expect(workflows).not.toMatch(/retry-on|max-attempts|retry failed/i);
  });

  it("runs architecture as an explicit Quality step", () => {
    const ci = read(".github/workflows/ci.yml");
    expect(ci).toMatch(/name:\s*Architecture[\s\S]*pnpm architecture/);
    expect(ci).toMatch(/name:\s*Coverage[\s\S]*pnpm coverage/);
    expect(ci).toMatch(/name:\s*Secrets[\s\S]*pnpm security:secrets/);
    expect(ci).toMatch(/name:\s*Dependencies[\s\S]*pnpm security:dependencies/);
  });

  it("does not claim Trivy or IaC scans while those paths are absent", () => {
    const applicability = spawnSync(
      process.execPath,
      [join(repoRoot, "scripts/security-applicability.mjs"), "--require-deferred"],
      { cwd: repoRoot, encoding: "utf8" },
    );
    expect(applicability.status, `${applicability.stdout}\n${applicability.stderr}`).toBe(0);
    const report = JSON.parse(applicability.stdout) as { trivy: string; iac: string; zap: string };
    expect(report.trivy).toBe("DEFERRED_NO_ARTIFACT");
    expect(report.iac).toBe("DEFERRED_NO_IAC");
    expect(report.zap).toBe("DEFERRED_NO_STAGING");
    const workflows = [read(".github/workflows/ci.yml"), read(".github/workflows/codeql.yml")].join(
      "\n",
    );
    expect(workflows).not.toMatch(/aquasecurity\/trivy-action|trivy image/i);
    expect(workflows).not.toMatch(/terraform|opentofu|tflint/i);
    expect(workflows).not.toMatch(/\bzap\b/i);
  });

  it("limits CodeQL to JavaScript/TypeScript and gates SARIF without GitHub code scanning upload", () => {
    const codeql = read(".github/workflows/codeql.yml");
    expect(codeql).toMatch(/javascript-typescript/);
    expect(codeql).toMatch(/upload:\s*never/);
    expect(codeql).toContain("scripts/codeql-sarif-gate.mjs");
    expect(codeql).not.toMatch(/languages:[\s\S]*python/);
    expect(codeql).not.toMatch(/matrix:[\s\S]*python/);
  });
});
