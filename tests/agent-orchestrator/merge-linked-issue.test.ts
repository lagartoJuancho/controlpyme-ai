import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { linkedIssueNumberFromPrBody } from "../../scripts/agent-orchestrator/review-merge.mjs";

const repoRoot = join(import.meta.dirname, "../..");

describe("managed merge linked issue", () => {
  it("accepts exactly one explicit Closes #N reference", () => {
    expect(linkedIssueNumberFromPrBody("Closes #39\n\nImplementation details.")).toBe(39);
    expect(linkedIssueNumberFromPrBody("closes   #40")).toBe(40);
  });

  it("fails closed when linkage is missing, ambiguous, or invalid", () => {
    expect(() => linkedIssueNumberFromPrBody("Implements issue #39")).toThrow(
      /expected exactly one/,
    );
    expect(() => linkedIssueNumberFromPrBody("Closes #39\nCloses #40")).toThrow(/found 2/);
    expect(() => linkedIssueNumberFromPrBody("Closes #39 and closes #39")).toThrow(/found 2/);
    expect(() => linkedIssueNumberFromPrBody("Closes #0")).toThrow(/expected exactly one/);
    expect(() => linkedIssueNumberFromPrBody(null)).toThrow(/PR body must be a string/);
  });

  it("keeps merge handoff fail-closed and orders completion before continuation", () => {
    const workflow = readFileSync(join(repoRoot, ".github/workflows/agent-merge.yml"), "utf8");

    expect(workflow).not.toContain("rg -o 'Closes");
    expect(workflow).toContain("linkedIssueNumberFromPrBody");
    expect(workflow).toContain("ISSUE_OPEN=false");
    expect(workflow).not.toContain('ISSUE_OPEN=true\n          if [ -n "$ISSUE" ]');
    expect(workflow).toContain('gh issue close "$ISSUE_NUMBER" --reason completed');
    expect(workflow).toContain('if [ "$FINAL_ISSUE_STATE" != "closed" ]');

    const mergeIndex = workflow.indexOf('gh pr merge "$PR_NUMBER"');
    const closeIndex = workflow.indexOf('gh issue close "$ISSUE_NUMBER"');
    const verifyIndex = workflow.indexOf('if [ "$FINAL_ISSUE_STATE" != "closed" ]');
    const continueIndex = workflow.indexOf("gh workflow run agent-continue.yml");

    expect(mergeIndex).toBeGreaterThan(-1);
    expect(closeIndex).toBeGreaterThan(mergeIndex);
    expect(verifyIndex).toBeGreaterThan(closeIndex);
    expect(continueIndex).toBeGreaterThan(verifyIndex);
  });
});
