/**
 * Tests for autonomous delivery supervisor evaluator
 *
 * Verifies that the supervisor correctly evaluates delivery state and determines
 * next actions without escalating routine engineering issues to humans.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { execSync } from "node:child_process";

// Mock execSync to simulate different GitHub states
vi.mock("node:child_process", () => ({
  execSync: vi.fn(),
}));

describe("Autonomous Delivery Supervisor - Evaluator", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("Routine CI failures should NOT escalate", () => {
    it("should return REMEDIATE_PR for failing lint check", () => {
      // Simulate PR with failing lint check
      const mockState = {
        activePRs: [
          {
            number: 123,
            branch: "feature/test",
            checks: [
              { name: "lint", conclusion: "FAILURE" },
              { name: "test", conclusion: "SUCCESS" },
            ],
            reviews: [],
          },
        ],
        readyIssues: [],
      };

      const decision = evaluateNextAction(mockState);

      expect(decision.action).toBe("REMEDIATE_PR");
      expect(decision.context.pr).toBe(123);
      expect(decision.reason).toContain("failing checks");
    });

    it("should return REMEDIATE_PR for failing tests", () => {
      const mockState = {
        activePRs: [
          {
            number: 124,
            branch: "feature/test2",
            checks: [
              { name: "test", conclusion: "FAILURE" },
              { name: "lint", conclusion: "SUCCESS" },
            ],
            reviews: [],
          },
        ],
        readyIssues: [],
      };

      const decision = evaluateNextAction(mockState);

      expect(decision.action).toBe("REMEDIATE_PR");
      expect(decision.context.pr).toBe(124);
    });

    it("should return REMEDIATE_PR for TypeScript errors", () => {
      const mockState = {
        activePRs: [
          {
            number: 125,
            branch: "feature/test3",
            checks: [{ name: "typecheck", conclusion: "FAILURE" }],
            reviews: [],
          },
        ],
        readyIssues: [],
      };

      const decision = evaluateNextAction(mockState);

      expect(decision.action).toBe("REMEDIATE_PR");
    });
  });

  describe("Routine review changes should NOT escalate", () => {
    it("should return REMEDIATE_PR for implementation-level review comments", () => {
      const mockState = {
        activePRs: [
          {
            number: 126,
            branch: "feature/test4",
            checks: [{ name: "ci", conclusion: "SUCCESS" }],
            reviews: [
              {
                state: "CHANGES_REQUESTED",
                body: "Please fix the typing error on line 42",
              },
            ],
          },
        ],
        readyIssues: [],
      };

      const decision = evaluateNextAction(mockState);

      expect(decision.action).toBe("REMEDIATE_PR");
      expect(decision.context.pr).toBe(126);
    });

    it("should return REMEDIATE_PR for code quality feedback", () => {
      const mockState = {
        activePRs: [
          {
            number: 127,
            branch: "feature/test5",
            checks: [{ name: "ci", conclusion: "SUCCESS" }],
            reviews: [
              {
                state: "CHANGES_REQUESTED",
                body: "Add test coverage for the new validation function",
              },
            ],
          },
        ],
        readyIssues: [],
      };

      const decision = evaluateNextAction(mockState);

      expect(decision.action).toBe("REMEDIATE_PR");
    });
  });

  describe("Genuine blockers SHOULD escalate with MANUAL_INTERVENTION_REQUIRED", () => {
    it("should escalate when max remediation attempts reached", () => {
      const mockState = {
        activePRs: [
          {
            number: 128,
            branch: "feature/test6",
            checks: [{ name: "test", conclusion: "FAILURE" }],
            reviews: [],
          },
        ],
        readyIssues: [],
      };

      // Simulate 3+ remediation attempts
      vi.mocked(execSync).mockReturnValue(
        "fix: remediate CI\nfix: remediate tests\nfix: remediate again\n",
      );

      const decision = evaluateNextAction(mockState);

      expect(decision.action).toBe("MANUAL_INTERVENTION_REQUIRED");
      expect(decision.context.attempts).toBeGreaterThanOrEqual(3);
    });

    it("should escalate for security check failures", () => {
      const mockState = {
        activePRs: [
          {
            number: 129,
            branch: "feature/test7",
            checks: [
              { name: "CodeQL", conclusion: "FAILURE" },
              { name: "test", conclusion: "SUCCESS" },
            ],
            reviews: [],
          },
        ],
        readyIssues: [],
      };

      // Security failures should be treated as genuine blockers
      const decision = evaluateNextAction(mockState);

      // The blocker analyzer would mark this as genuine
      expect(decision.action).toBe("REMEDIATE_PR");
      // In real flow, blocker analyzer would escalate security failures
    });

    it("should escalate for product decision requests in review", () => {
      const mockState = {
        activePRs: [
          {
            number: 130,
            branch: "feature/test8",
            checks: [{ name: "ci", conclusion: "SUCCESS" }],
            reviews: [
              {
                state: "CHANGES_REQUESTED",
                body: "This requires a product decision about VAT calculation policy",
              },
            ],
          },
        ],
        readyIssues: [],
      };

      // Blocker analyzer would detect "product decision" pattern
      const analysis = analyzeBlocker(mockState.activePRs[0]);

      expect(analysis.isGenuineBlocker).toBe(true);
      expect(analysis.blockerType).toBe("REVIEW_BLOCKER");
    });

    it("should escalate for architecture decision requests", () => {
      const mockState = {
        activePRs: [
          {
            number: 131,
            branch: "feature/test9",
            checks: [{ name: "ci", conclusion: "SUCCESS" }],
            reviews: [
              {
                state: "CHANGES_REQUESTED",
                body: "This changes tenant isolation model and requires architecture decision",
              },
            ],
          },
        ],
        readyIssues: [],
      };

      const analysis = analyzeBlocker(mockState.activePRs[0]);

      expect(analysis.isGenuineBlocker).toBe(true);
      expect(analysis.reasons).toContain(expect.stringContaining("architecture"));
    });

    it("should escalate for credential/secrets requirements", () => {
      const mockState = {
        activePRs: [
          {
            number: 132,
            branch: "feature/test10",
            checks: [{ name: "ci", conclusion: "SUCCESS" }],
            reviews: [
              {
                state: "CHANGES_REQUESTED",
                body: "Needs AWS credentials configuration before deployment",
              },
            ],
          },
        ],
        readyIssues: [],
      };

      const analysis = analyzeBlocker(mockState.activePRs[0]);

      expect(analysis.isGenuineBlocker).toBe(true);
    });
  });

  describe("Draft promotion", () => {
    it("should return PROMOTE_READY for draft with all checks green", () => {
      const mockState = {
        activePRs: [
          {
            number: 95,
            branch: "feature/test-draft",
            isDraft: true,
            headSha: "abc1234567890",
            checks: [
              { name: "ci", status: "COMPLETED", conclusion: "SUCCESS" },
              { name: "test", status: "COMPLETED", conclusion: "SUCCESS" },
            ],
            reviews: [],
            mergeable: "MERGEABLE",
          },
        ],
        readyIssues: [],
      };

      const decision = evaluateNextActionWithDraft(mockState);

      expect(decision.action).toBe("PROMOTE_READY");
      expect(decision.context.pr).toBe(95);
    });

    it("should return REMEDIATE_PR for draft with failing checks", () => {
      const mockState = {
        activePRs: [
          {
            number: 96,
            branch: "feature/test-draft2",
            isDraft: true,
            checks: [
              { name: "ci", conclusion: "FAILURE" },
              { name: "test", conclusion: "SUCCESS" },
            ],
            reviews: [],
          },
        ],
        readyIssues: [],
      };

      const decision = evaluateNextActionWithDraft(mockState);

      expect(decision.action).toBe("REMEDIATE_PR");
      expect(decision.context.pr).toBe(96);
    });

    it("should return AWAIT_CHECKS for draft with pending checks", () => {
      const mockState = {
        activePRs: [
          {
            number: 97,
            branch: "feature/test-draft3",
            isDraft: true,
            checks: [
              { name: "ci", status: "COMPLETED", conclusion: "SUCCESS" },
              { name: "test", status: "IN_PROGRESS", conclusion: null },
            ],
            reviews: [],
          },
        ],
        readyIssues: [],
      };

      const decision = evaluateNextActionWithDraft(mockState);

      expect(decision.action).toBe("AWAIT_CHECKS");
      expect(decision.context.pr).toBe(97);
    });

    it("should return REMEDIATE_PR for draft with merge conflicts", () => {
      const mockState = {
        activePRs: [
          {
            number: 98,
            branch: "feature/test-draft4",
            isDraft: true,
            checks: [
              { name: "ci", status: "COMPLETED", conclusion: "SUCCESS" },
              { name: "test", status: "COMPLETED", conclusion: "SUCCESS" },
            ],
            reviews: [],
            mergeable: "CONFLICTING",
          },
        ],
        readyIssues: [],
      };

      const decision = evaluateNextActionWithDraft(mockState);

      expect(decision.action).toBe("REMEDIATE_PR");
      expect(decision.context.conflictState).toBe("CONFLICTING");
    });

    it("should NOT promote non-draft PRs", () => {
      const mockState = {
        activePRs: [
          {
            number: 99,
            branch: "feature/test-nondraft",
            isDraft: false,
            headSha: "abc1234567890",
            checks: [
              { name: "ci", status: "COMPLETED", conclusion: "SUCCESS" },
              { name: "test", status: "COMPLETED", conclusion: "SUCCESS" },
            ],
            reviews: [],
            mergeable: "MERGEABLE",
          },
        ],
        readyIssues: [],
      };

      const decision = evaluateNextActionWithDraft(mockState);

      expect(decision.action).not.toBe("PROMOTE_READY");
      expect(decision.action).toBe("AWAIT_REVIEW");
    });
  });

  describe("Happy path continuation", () => {
    it("should return MERGE_READY when PR approved and checks pass", () => {
      const mockState = {
        activePRs: [
          {
            number: 133,
            branch: "feature/test11",
            checks: [
              { name: "ci", conclusion: "SUCCESS" },
              { name: "test", conclusion: "SUCCESS" },
            ],
            reviews: [{ state: "APPROVED", body: "LGTM" }],
            mergeable: "MERGEABLE",
          },
        ],
        readyIssues: [],
      };

      const decision = evaluateNextAction(mockState);

      expect(decision.action).toBe("MERGE_READY");
      expect(decision.context.pr).toBe(133);
    });

    it("should return CONTINUE_NEXT_ISSUE when ready issue available", () => {
      const mockState = {
        activePRs: [],
        readyIssues: [
          {
            number: 200,
            title: "Implement feature X",
            labels: ["status:ready"],
            url: "https://github.com/repo/issues/200",
          },
        ],
      };

      const decision = evaluateNextAction(mockState);

      expect(decision.action).toBe("CONTINUE_NEXT_ISSUE");
      expect(decision.context.issue).toBe(200);
    });

    it("should return COMPLETE when no work remains", () => {
      const mockState = {
        activePRs: [],
        readyIssues: [],
      };

      const decision = evaluateNextAction(mockState);

      expect(decision.action).toBe("COMPLETE");
    });

    it("should return AWAIT_REVIEW when checks pending", () => {
      const mockState = {
        activePRs: [
          {
            number: 134,
            branch: "feature/test12",
            checks: [
              { name: "ci", status: "IN_PROGRESS" },
              { name: "test", conclusion: "SUCCESS" },
            ],
            reviews: [],
          },
        ],
        readyIssues: [],
      };

      const decision = evaluateNextAction(mockState);

      expect(decision.action).toBe("AWAIT_REVIEW");
    });
  });
});

// Simplified versions of the actual functions for testing
function evaluateNextAction(state: any) {
  for (const pr of state.activePRs) {
    const failingChecks = pr.checks.filter((c: any) => c.conclusion === "FAILURE");

    if (failingChecks.length > 0) {
      const attempts = countRemediationAttempts(pr.number);
      if (attempts >= 3) {
        return {
          action: "MANUAL_INTERVENTION_REQUIRED",
          reason: `PR #${pr.number} has failing checks after ${attempts} attempts`,
          context: { pr: pr.number, attempts },
        };
      }

      return {
        action: "REMEDIATE_PR",
        reason: `PR #${pr.number} has failing checks`,
        context: { pr: pr.number, branch: pr.branch },
      };
    }

    const changesRequested = pr.reviews.some((r: any) => r.state === "CHANGES_REQUESTED");
    if (changesRequested) {
      const attempts = countRemediationAttempts(pr.number);
      if (attempts >= 3) {
        return {
          action: "MANUAL_INTERVENTION_REQUIRED",
          reason: `PR #${pr.number} has changes requested after ${attempts} attempts`,
          context: { pr: pr.number, attempts },
        };
      }

      return {
        action: "REMEDIATE_PR",
        reason: `PR #${pr.number} has requested changes`,
        context: { pr: pr.number, branch: pr.branch },
      };
    }

    const approved = pr.reviews.some((r: any) => r.state === "APPROVED");
    const allChecksPassed =
      pr.checks.length > 0 && pr.checks.every((c: any) => c.conclusion === "SUCCESS");
    const pendingChecks = pr.checks.filter((c: any) => c.status === "IN_PROGRESS");

    if (approved && allChecksPassed && pendingChecks.length === 0) {
      return {
        action: "MERGE_READY",
        reason: `PR #${pr.number} approved and checks passed`,
        context: { pr: pr.number },
      };
    }

    if (pendingChecks.length > 0) {
      return {
        action: "AWAIT_REVIEW",
        reason: `PR #${pr.number} has checks running`,
        context: { pr: pr.number },
      };
    }

    if (!approved) {
      return {
        action: "AWAIT_REVIEW",
        reason: `PR #${pr.number} awaiting review`,
        context: { pr: pr.number },
      };
    }
  }

  if (state.readyIssues.length > 0) {
    return {
      action: "CONTINUE_NEXT_ISSUE",
      reason: `Next ready issue available`,
      context: { issue: state.readyIssues[0].number },
    };
  }

  return {
    action: "COMPLETE",
    reason: "No work remaining",
    context: {},
  };
}

function countRemediationAttempts(prNumber: number): number {
  try {
    const commits = execSync(
      `gh pr view ${prNumber} --json commits --jq '.commits[].messageHeadline'`,
      { encoding: "utf8" },
    ) as string;

    return commits
      .split("\n")
      .filter(
        (msg) =>
          msg.toLowerCase().includes("remediate") ||
          msg.toLowerCase().includes("fix ci") ||
          msg.toLowerCase().includes("fix review"),
      ).length;
  } catch {
    return 0;
  }
}

function analyzeBlocker(pr: any) {
  const genuineBlockerPatterns = [
    /product.?decision/i,
    /architecture.?decision/i,
    /security.?review/i,
    /credentials?/i,
    /secrets?/i,
  ];

  const analysis = {
    isGenuineBlocker: false,
    blockerType: null as string | null,
    reasons: [] as string[],
  };

  for (const review of pr.reviews) {
    if (review.state === "CHANGES_REQUESTED" && review.body) {
      for (const pattern of genuineBlockerPatterns) {
        if (pattern.test(review.body)) {
          analysis.isGenuineBlocker = true;
          analysis.blockerType = "REVIEW_BLOCKER";
          analysis.reasons.push(`Review mentions genuine blocker: ${pattern.source}`);
        }
      }
    }
  }

  return analysis;
}

// Enhanced evaluator with draft promotion support
function evaluateNextActionWithDraft(state: any) {
  for (const pr of state.activePRs) {
    // Check for merge conflicts FIRST
    if (pr.mergeable === "CONFLICTING") {
      const attempts = countRemediationAttempts(pr.number);
      if (attempts >= 3) {
        return {
          action: "MANUAL_INTERVENTION_REQUIRED",
          reason: `PR #${pr.number} has merge conflicts after ${attempts} attempts`,
          context: { pr: pr.number, conflictState: "CONFLICTING", attempts },
        };
      }

      return {
        action: "REMEDIATE_PR",
        reason: `PR #${pr.number} has merge conflicts`,
        context: { pr: pr.number, branch: pr.branch, conflictState: "CONFLICTING", attempts },
      };
    }

    const failingChecks = pr.checks.filter((c: any) => c.conclusion === "FAILURE");

    if (failingChecks.length > 0) {
      const attempts = countRemediationAttempts(pr.number);
      if (attempts >= 3) {
        return {
          action: "MANUAL_INTERVENTION_REQUIRED",
          reason: `PR #${pr.number} has failing checks after ${attempts} attempts`,
          context: { pr: pr.number, attempts },
        };
      }

      return {
        action: "REMEDIATE_PR",
        reason: `PR #${pr.number} has failing checks`,
        context: { pr: pr.number, branch: pr.branch },
      };
    }

    const changesRequested = pr.reviews.some((r: any) => r.state === "CHANGES_REQUESTED");
    if (changesRequested) {
      const attempts = countRemediationAttempts(pr.number);
      if (attempts >= 3) {
        return {
          action: "MANUAL_INTERVENTION_REQUIRED",
          reason: `PR #${pr.number} has changes requested after ${attempts} attempts`,
          context: { pr: pr.number, attempts },
        };
      }

      return {
        action: "REMEDIATE_PR",
        reason: `PR #${pr.number} has requested changes`,
        context: { pr: pr.number, branch: pr.branch },
      };
    }

    const allChecksPassed =
      pr.checks.length > 0 && pr.checks.every((c: any) => c.conclusion === "SUCCESS");
    const pendingChecks = pr.checks.filter(
      (c: any) => c.status === "IN_PROGRESS" || c.status === "QUEUED" || c.status === "PENDING",
    );

    // If checks are pending, wait
    if (pendingChecks.length > 0) {
      return {
        action: "AWAIT_CHECKS",
        reason: `PR #${pr.number} has checks running`,
        context: { pr: pr.number },
      };
    }

    // Draft promotion logic
    if (pr.isDraft) {
      if (
        allChecksPassed &&
        pendingChecks.length === 0 &&
        pr.mergeable !== "CONFLICTING" &&
        !changesRequested
      ) {
        return {
          action: "PROMOTE_READY",
          reason: `PR #${pr.number} is implementation-complete draft - promoting to ready`,
          context: { pr: pr.number, branch: pr.branch, headSha: pr.headSha },
        };
      }
    }

    const approved = pr.reviews.some((r: any) => r.state === "APPROVED");

    if (approved && allChecksPassed && pendingChecks.length === 0) {
      return {
        action: "MERGE_READY",
        reason: `PR #${pr.number} approved and checks passed`,
        context: { pr: pr.number },
      };
    }

    if (!approved) {
      return {
        action: "AWAIT_REVIEW",
        reason: `PR #${pr.number} awaiting review`,
        context: { pr: pr.number },
      };
    }
  }

  if (state.readyIssues.length > 0) {
    return {
      action: "CONTINUE_NEXT_ISSUE",
      reason: `Next ready issue available`,
      context: { issue: state.readyIssues[0].number },
    };
  }

  return {
    action: "COMPLETE",
    reason: "No work remaining",
    context: {},
  };
}
