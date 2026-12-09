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
    const workflows = [
      read(".github/workflows/ci.yml"),
      read(".github/workflows/codeql.yml"),
      read(".github/workflows/artifacts.yml"),
      read(".github/workflows/infra-validate.yml"),
    ];
    for (const workflow of workflows) {
      expect(workflow).not.toMatch(/\bnpm (?:install|ci)\b|\byarn /);
      expect(workflow).not.toMatch(/python|setup-python|pytest|pip install/i);
    }
    expect(pkg.scripts["agent:orchestrator"]).toBeUndefined();
    expect(read(".github/workflows/ci.yml")).toContain("pnpm install --frozen-lockfile");
    expect(read(".github/workflows/ci.yml")).not.toMatch(/pnpm install(?! --frozen-lockfile)/);
    expect(pkg.scripts.test).not.toContain("architecture");
    expect(pkg.scripts.architecture).toBe("node ./scripts/architecture.mjs");
    expect(pkg.scripts.coverage).toContain("vitest.coverage.config.ts");
  });

  it("does not mask material failures with retries or allow-failure", () => {
    const workflows = [
      read(".github/workflows/ci.yml"),
      read(".github/workflows/codeql.yml"),
      read(".github/workflows/artifacts.yml"),
    ].join("\n");
    expect(workflows).not.toMatch(/continue-on-error:\s*true/);
    expect(workflows).not.toMatch(/allow-failure/);
    expect(workflows).not.toMatch(/\|\|\s*true/);
    expect(workflows).not.toMatch(/retry-on|max-attempts|retry failed/i);
  });

  it("runs the cheap PR quality steps once dependencies are installed", () => {
    const ci = read(".github/workflows/ci.yml");
    expect(ci).toMatch(/name:\s*Format[\s\S]*pnpm format/);
    expect(ci).toMatch(/name:\s*Lint[\s\S]*pnpm lint/);
    expect(ci).toMatch(/name:\s*Architecture[\s\S]*pnpm architecture/);
    expect(ci).toMatch(/name:\s*Typecheck[\s\S]*pnpm typecheck/);
    expect(ci).toMatch(/name:\s*Test[\s\S]*pnpm test/);
    expect(ci).toMatch(/name:\s*Reject Node major other than 24/);
    expect(ci).not.toMatch(/pnpm coverage/);
    expect(ci).not.toMatch(/pnpm security:secrets/);
    expect(ci).not.toMatch(/pnpm security:dependencies/);
    expect(ci).not.toContain("persistence:harness");
    expect(ci).not.toContain("access-integration-harness");
    expect(read("scripts/delivery-v2/verify-local.mjs")).toContain(
      "access-integration-harness.mjs",
    );
  });

  it("keeps Trivy active, IaC active via dedicated workflow, and ZAP deferred", () => {
    const applicability = spawnSync(
      process.execPath,
      [join(repoRoot, "scripts/security-applicability.mjs"), "--require-current"],
      { cwd: repoRoot, encoding: "utf8" },
    );
    expect(applicability.status, `${applicability.stdout}\n${applicability.stderr}`).toBe(0);
    const report = JSON.parse(applicability.stdout) as { trivy: string; iac: string; zap: string };
    expect(report.trivy).toBe("ACTIVE");
    expect(report.iac).toBe("ACTIVE");
    expect(report.zap).toBe("DEFERRED_NO_STAGING");
    const qualityWorkflows = [
      read(".github/workflows/ci.yml"),
      read(".github/workflows/codeql.yml"),
    ].join("\n");
    expect(qualityWorkflows).not.toMatch(/aquasecurity\/trivy-action|trivy image/i);
    expect(qualityWorkflows).not.toMatch(/terraform|opentofu|tflint/i);
    expect(qualityWorkflows).not.toMatch(/\bzap\b/i);
    expect(read(".github/workflows/infra-validate.yml")).toMatch(
      /opentofu\/setup-opentofu@[0-9a-f]{40}/,
    );
    expect(read(".github/workflows/infra-validate.yml")).not.toMatch(/continue-on-error:/);
    expect(read("quality/pr-gates.yml")).toMatch(/when_real_iac:[\s\S]*status:\s*active/);
    expect(read("quality/pr-gates.yml")).toMatch(
      /when_persistence_harness_exists:[\s\S]*status:\s*active/,
    );
    expect(read(".github/workflows/ci.yml")).not.toContain("persistence:harness");
    expect(read(".github/workflows/artifacts.yml")).not.toMatch(/continue-on-error:/);
    expect(read(".github/workflows/artifacts.yml")).not.toMatch(/@v\d+\s*$/m);
  });

  it("limits CodeQL to JavaScript/TypeScript and gates SARIF without GitHub code scanning upload", () => {
    const codeql = read(".github/workflows/codeql.yml");
    expect(codeql).toMatch(/javascript-typescript/);
    expect(codeql).toMatch(/upload:\s*never/);
    expect(codeql).toContain("scripts/codeql-sarif-gate.mjs");
    expect(codeql).not.toMatch(/languages:[\s\S]*python/);
    expect(codeql).not.toMatch(/matrix:[\s\S]*python/);
  });

  it("pins CodeQL Action v4 with the same immutable SHA for init and analyze", () => {
    const codeql = read(".github/workflows/codeql.yml");
    const codeqlActionV4Sha = "cdf488f595d80d6e07e03d4674febd5ab45fa938";
    const codeqlActionV3Sha = "6f5948dfacef28e207b48d0905cf90c03365536d";
    const uses = [
      ...codeql.matchAll(
        /uses:\s+github\/codeql-action\/(init|analyze)@([0-9a-f]{40})(?:\s+#\s*(v[\d.]+))?/g,
      ),
    ];
    expect(uses.map((match) => match[1])).toEqual(["init", "analyze"]);
    const initSha = uses[0]?.[2];
    const analyzeSha = uses[1]?.[2];
    expect(initSha).toBe(codeqlActionV4Sha);
    expect(analyzeSha).toBe(codeqlActionV4Sha);
    expect(initSha).toBe(analyzeSha);
    expect(uses[0]?.[3]).toMatch(/^v4\./);
    expect(uses[1]?.[3]).toMatch(/^v4\./);
    expect(codeql).not.toContain(codeqlActionV3Sha);
    expect(codeql).not.toMatch(/github\/codeql-action\/(?:init|analyze)@v3(?:[\s.@]|$)/);
    expect(codeql).not.toMatch(
      /github\/codeql-action\/(?:init|analyze)@[0-9a-f]{40}[^\n]*#\s*v3\./,
    );
    expect(codeql).not.toMatch(/github\/codeql-action\/(?:init|analyze)@(?:v4|main|latest)\b/);
    expect(codeql).toMatch(/upload:\s*never/);
    expect(codeql).toMatch(/upload-database:\s*false/);
    expect(codeql).toContain("scripts/codeql-sarif-gate.mjs");
    expect(codeql).not.toMatch(/continue-on-error:/);
    expect(codeql).not.toMatch(/security-events:\s*(?:read|write)/);
    expect(codeql).toMatch(/actions:\s*read/);
    expect(codeql).not.toMatch(/packages:\s*read/);
  });
});
