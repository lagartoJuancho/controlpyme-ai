import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const repoRoot = join(import.meta.dirname, "../..");
const implementWorkflow = readFileSync(
  join(repoRoot, ".github/workflows/agent-implement.yml"),
  "utf8",
);
const reviewWorkflow = readFileSync(
  join(repoRoot, ".github/workflows/agent-review.yml"),
  "utf8",
);

describe("agent bootstrap hardening", () => {
  it("does not depend on ripgrep being installed on the hosted runner", () => {
    expect(implementWorkflow).not.toMatch(/\brg\b/);
    expect(reviewWorkflow).not.toMatch(/\brg\b/);
    expect(implementWorkflow).toContain("sed -nE");
    expect(reviewWorkflow).toContain("sed -nE");
  });

  it("normalizes formatting after Cursor and before trusted write auth", () => {
    const cursor = implementWorkflow.indexOf("Run Cursor Agent CLI (headless)");
    const format = implementWorkflow.indexOf("Normalize formatting before trusted commit");
    const push = implementWorkflow.indexOf("Commit, push, upsert managed PR");

    expect(cursor).toBeGreaterThanOrEqual(0);
    expect(format).toBeGreaterThan(cursor);
    expect(push).toBeGreaterThan(format);
    expect(implementWorkflow.slice(format, push)).toContain("pnpm format:write");
    expect(implementWorkflow.slice(format, push)).toContain("pnpm format");
    expect(implementWorkflow.slice(format, push)).toContain(
      "unset GITHUB_TOKEN GH_TOKEN CURSOR_API_KEY",
    );
  });

  it("turns completed required-CI failure into bounded remediation without reviewer Cursor", () => {
    expect(reviewWorkflow).toContain("id: ci");
    expect(reviewWorkflow).toContain("ci_failed=true");
    expect(reviewWorkflow).toContain("Required CI check failed:");
    expect(reviewWorkflow).toContain("steps.ci.outputs.ci_failed != 'true'");
    expect(reviewWorkflow).toContain("reviewer_cursor_invoked=false");
    expect(reviewWorkflow).toContain("gh workflow run agent-implement.yml");
    expect(reviewWorkflow).toContain('disposition:"CHANGES_REQUIRED"');
  });
});
