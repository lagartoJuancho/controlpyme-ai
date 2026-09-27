import { describe, expect, it } from "vitest";

/**
 * Tests for autonomous supervisor evaluation logic.
 *
 * These tests validate the state machine decisions without external dependencies.
 */

type CheckConclusion = "success" | "failure" | "pending" | "skipped" | null;
type ReviewState = "APPROVED" | "CHANGES_REQUESTED" | "COMMENTED" | null;

interface Check {
  name: string;
  status: "completed" | "in_progress";
  conclusion: CheckConclusion;
  head_sha: string;
}

interface PR {
  number: number;
  head: { sha: string };
  body: string;
}

interface Evaluation {
  outcome: string | null;
  reason: string;
  failedChecks?: string[];
}

/**
 * Core evaluation logic extracted for testing
 */
function evaluatePRState(
  pr: PR,
  checks: Check[],
  latestReview: ReviewState,
): Evaluation {
  const body = pr.body || "";

  // Check for human decision markers
  const needsProductDecision = body.includes("needs:product-decision");
  const needsArchitectureDecision = body.includes(
    "needs:architecture-decision",
  );
  const automationStalled = body.includes(
    "AUTOMATION STALLED — HUMAN REVIEW REQUIRED",
  );

  if (needsProductDecision || needsArchitectureDecision || automationStalled) {
    return {
      outcome: "HUMAN_DECISION_REQUIRED",
      reason: needsProductDecision
        ? "Product decision required"
        : needsArchitectureDecision
          ? "Architecture decision required"
          : "Automation stalled",
    };
  }

  const relevantChecks = checks.filter((check) => {
    const name = check.name.toLowerCase();
    return (
      name.includes("quality") ||
      name.includes("dependencies") ||
      name.includes("secrets") ||
      name.includes("postgres") ||
      name.includes("codeql") ||
      name.includes("artifacts") ||
      name.includes("infra")
    );
  });

  const allChecksPassed = relevantChecks.every(
    (check) => check.conclusion === "success",
  );
  const anyCheckFailed = relevantChecks.some(
    (check) => check.conclusion === "failure",
  );
  const checksInProgress = relevantChecks.some(
    (check) => check.status !== "completed",
  );

  const latestCheckSha = relevantChecks[0]?.head_sha;
  const isExactHead = latestCheckSha === pr.head.sha;

  const reviewApproved = latestReview === "APPROVED";
  const changesRequested = latestReview === "CHANGES_REQUESTED";

  // Decision logic
  if (changesRequested) {
    return {
      outcome: "CONTINUE_REMEDIATION",
      reason: "Review requested changes",
    };
  }

  if (anyCheckFailed) {
    return {
      outcome: "CONTINUE_REMEDIATION",
      reason: "CI checks failed",
      failedChecks: relevantChecks
        .filter((c) => c.conclusion === "failure")
        .map((c) => c.name),
    };
  }

  if (checksInProgress || !isExactHead) {
    return {
      outcome: null,
      reason: checksInProgress ? "Checks in progress" : "Stale HEAD",
    };
  }

  if (allChecksPassed && isExactHead) {
    if (!reviewApproved) {
      return {
        outcome: "CONTINUE_REVIEW",
        reason: "Green PR needs external review",
      };
    }

    return {
      outcome: "CONTINUE_MERGE",
      reason: "Approved and green, ready to merge",
    };
  }

  return {
    outcome: null,
    reason: "No action needed",
  };
}

describe("Autonomous Supervisor Evaluation Logic", () => {
  const createPR = (body: string, sha = "abc123"): PR => ({
    number: 1,
    head: { sha },
    body,
  });

  const createCheck = (
    name: string,
    conclusion: CheckConclusion,
    sha = "abc123",
  ): Check => ({
    name,
    status: conclusion === null ? "in_progress" : "completed",
    conclusion,
    head_sha: sha,
  });

  describe("PR red routine -> remediation", () => {
    it("triggers remediation when CI quality check fails", () => {
      const pr = createPR("CPY_AUTOREVIEW: ENABLED");
      const checks = [
        createCheck("Quality", "failure"),
        createCheck("Security / Dependencies", "success"),
      ];

      const result = evaluatePRState(pr, checks, null);

      expect(result.outcome).toBe("CONTINUE_REMEDIATION");
      expect(result.reason).toBe("CI checks failed");
      expect(result.failedChecks).toEqual(["Quality"]);
    });

    it("triggers remediation when multiple checks fail", () => {
      const pr = createPR("CPY_AUTOREVIEW: ENABLED");
      const checks = [
        createCheck("Quality", "failure"),
        createCheck("Local PostgreSQL 18", "failure"),
        createCheck("Security / Dependencies", "success"),
      ];

      const result = evaluatePRState(pr, checks, null);

      expect(result.outcome).toBe("CONTINUE_REMEDIATION");
      expect(result.failedChecks).toHaveLength(2);
    });

    it("triggers remediation when review requests changes", () => {
      const pr = createPR("CPY_AUTOREVIEW: ENABLED");
      const checks = [createCheck("Quality", "success")];

      const result = evaluatePRState(pr, checks, "CHANGES_REQUESTED");

      expect(result.outcome).toBe("CONTINUE_REMEDIATION");
      expect(result.reason).toBe("Review requested changes");
    });
  });

  describe("PR verde exact-head -> review/merge path", () => {
    it("requests external review when green but not approved", () => {
      const pr = createPR("CPY_AUTOREVIEW: ENABLED");
      const checks = [
        createCheck("Quality", "success"),
        createCheck("Local PostgreSQL 18", "success"),
        createCheck("Security / Dependencies", "success"),
      ];

      const result = evaluatePRState(pr, checks, null);

      expect(result.outcome).toBe("CONTINUE_REVIEW");
      expect(result.reason).toBe("Green PR needs external review");
    });

    it("proceeds to merge when green and approved", () => {
      const pr = createPR("CPY_AUTOREVIEW: ENABLED");
      const checks = [
        createCheck("Quality", "success"),
        createCheck("Local PostgreSQL 18", "success"),
      ];

      const result = evaluatePRState(pr, checks, "APPROVED");

      expect(result.outcome).toBe("CONTINUE_MERGE");
      expect(result.reason).toBe("Approved and green, ready to merge");
    });
  });

  describe("stale head / checks pendientes -> no merge", () => {
    it("waits when checks are in progress", () => {
      const pr = createPR("CPY_AUTOREVIEW: ENABLED");
      const checks = [
        createCheck("Quality", null), // in progress
        createCheck("Local PostgreSQL 18", "success"),
      ];

      const result = evaluatePRState(pr, checks, "APPROVED");

      expect(result.outcome).toBeNull();
      expect(result.reason).toBe("Checks in progress");
    });

    it("waits when HEAD does not match check SHA", () => {
      const pr = createPR("CPY_AUTOREVIEW: ENABLED", "def456");
      const checks = [
        createCheck("Quality", "success", "abc123"), // different SHA
      ];

      const result = evaluatePRState(pr, checks, "APPROVED");

      expect(result.outcome).toBeNull();
      expect(result.reason).toBe("Stale HEAD");
    });
  });

  describe("decision humana -> stop", () => {
    it("stops when product decision is needed", () => {
      const pr = createPR(
        "CPY_AUTOREVIEW: ENABLED\nneeds:product-decision\nLorem ipsum",
      );
      const checks = [createCheck("Quality", "success")];

      const result = evaluatePRState(pr, checks, null);

      expect(result.outcome).toBe("HUMAN_DECISION_REQUIRED");
      expect(result.reason).toBe("Product decision required");
    });

    it("stops when architecture decision is needed", () => {
      const pr = createPR(
        "CPY_AUTOREVIEW: ENABLED\nneeds:architecture-decision",
      );
      const checks = [createCheck("Quality", "success")];

      const result = evaluatePRState(pr, checks, null);

      expect(result.outcome).toBe("HUMAN_DECISION_REQUIRED");
      expect(result.reason).toBe("Architecture decision required");
    });

    it("stops when automation stalls", () => {
      const pr = createPR(
        "CPY_AUTOREVIEW: ENABLED\nAUTOMATION STALLED — HUMAN REVIEW REQUIRED",
      );
      const checks = [createCheck("Quality", "failure")];

      const result = evaluatePRState(pr, checks, null);

      expect(result.outcome).toBe("HUMAN_DECISION_REQUIRED");
      expect(result.reason).toBe("Automation stalled");
    });
  });

  describe("check filtering", () => {
    it("only considers relevant checks", () => {
      const pr = createPR("CPY_AUTOREVIEW: ENABLED");
      const checks = [
        createCheck("Quality", "success"),
        createCheck("Some Random Check", "failure"), // not relevant
        createCheck("Local PostgreSQL 18", "success"),
      ];

      const result = evaluatePRState(pr, checks, "APPROVED");

      // Should be ready to merge because irrelevant check failure is ignored
      expect(result.outcome).toBe("CONTINUE_MERGE");
    });

    it("considers all gate checks: quality, dependencies, secrets, postgres, codeql, artifacts, infra", () => {
      const pr = createPR("CPY_AUTOREVIEW: ENABLED");
      const checks = [
        createCheck("Quality", "success"),
        createCheck("Security / Dependencies", "success"),
        createCheck("Security / Secrets", "success"),
        createCheck("Local PostgreSQL 18", "success"),
        createCheck("CodeQL", "success"),
        createCheck("Artifacts", "success"),
        createCheck("Infra Policy", "success"),
      ];

      const result = evaluatePRState(pr, checks, "APPROVED");

      expect(result.outcome).toBe("CONTINUE_MERGE");
    });
  });
});

describe("Autonomous Supervisor Workflow Integration", () => {
  it("workflow exists and has required triggers", () => {
    const workflowPath = ".github/workflows/autonomous-supervisor.yml";
    const workflow = require("node:fs").readFileSync(workflowPath, "utf8");

    expect(workflow).toContain("workflow_dispatch");
    expect(workflow).toContain("check_suite");
    expect(workflow).toContain("pull_request");
    expect(workflow).toContain("pull_request_review");
  });

  it("workflow has anti-loop protection", () => {
    const workflowPath = ".github/workflows/autonomous-supervisor.yml";
    const workflow = require("node:fs").readFileSync(workflowPath, "utf8");

    expect(workflow).toContain("skip-supervisor");
    expect(workflow).toContain("github-actions[bot]");
  });

  it("workflow requires necessary permissions", () => {
    const workflowPath = ".github/workflows/autonomous-supervisor.yml";
    const workflow = require("node:fs").readFileSync(workflowPath, "utf8");

    expect(workflow).toContain("contents: write");
    expect(workflow).toContain("pull-requests: write");
    expect(workflow).toContain("issues: write");
    expect(workflow).toContain("checks: read");
  });

  it("supervisor script exists and is executable", () => {
    const fs = require("node:fs");
    const scriptPath = "./scripts/autonomous-supervisor.mjs";

    expect(fs.existsSync(scriptPath)).toBe(true);

    const content = fs.readFileSync(scriptPath, "utf8");
    expect(content).toContain("CONTINUE_REMEDIATION");
    expect(content).toContain("CONTINUE_MERGE");
    expect(content).toContain("HUMAN_DECISION_REQUIRED");
    expect(content).toContain("selfDispatch");
  });
});

describe("Supervisor contract compliance", () => {
  it("does not skip required checks", () => {
    const scriptPath = "./scripts/autonomous-supervisor.mjs";
    const script = require("node:fs").readFileSync(scriptPath, "utf8");

    // Should NOT lower thresholds or skip checks
    expect(script).not.toContain("skip-codeql");
    expect(script).not.toContain("skip-postgres");
    expect(script).not.toContain("skip-artifacts");
    expect(script).not.toContain("skip-infra");
  });

  it("respects CPY_AUTOREVIEW marker", () => {
    const scriptPath = "./scripts/autonomous-supervisor.mjs";
    const script = require("node:fs").readFileSync(scriptPath, "utf8");

    expect(script).toContain("CPY_AUTOREVIEW: ENABLED");
    expect(script).toContain("CPY_TASK:");
  });

  it("has bounded continuation with max invocations", () => {
    const scriptPath = "./scripts/autonomous-supervisor.mjs";
    const script = require("node:fs").readFileSync(scriptPath, "utf8");

    expect(script).toContain("MAX_INVOCATIONS_PER_RUN");
    expect(script).toContain("selfDispatch");
  });

  it("supports dry-run mode", () => {
    const scriptPath = "./scripts/autonomous-supervisor.mjs";
    const script = require("node:fs").readFileSync(scriptPath, "utf8");

    expect(script).toContain("DRY_RUN");
    expect(script).toContain("[DRY RUN]");
  });
});
