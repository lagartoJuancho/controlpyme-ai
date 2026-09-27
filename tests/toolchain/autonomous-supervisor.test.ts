import { describe, expect, it } from "vitest";

/**
 * Tests for autonomous supervisor evaluation logic.
 * Ported from Event CRM & Operations autonomous delivery pattern.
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

interface Review {
  state: string;
  commit_id: string;
  body: string;
  user?: { login: string };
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
 * Check if independent review has approved this exact HEAD
 */
function hasIndependentReviewApproval(reviews: Review[], prHeadSha: string): boolean {
  const independentApproval = reviews.find((r) => {
    const isApproval = r.state === "APPROVED";
    const isForExactHead = r.commit_id === prHeadSha;
    const isIndependentReview = r.body && (
      r.body.includes("INDEPENDENT REVIEW") ||
      r.body.includes("code-review skill") ||
      r.user?.login.includes("cursor")
    );
    return isApproval && isForExactHead && isIndependentReview;
  });

  return !!independentApproval;
}

/**
 * Core evaluation logic extracted for testing
 */
function evaluatePRState(
  pr: PR,
  checks: Check[],
  reviews: Review[],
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
          : "Automation stalled after retries",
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
  const isExactHead = !relevantChecks.length || latestCheckSha === pr.head.sha;

  // CONTROL LOOP STEP 4: If any routine gate fails -> remediation
  if (anyCheckFailed && isExactHead) {
    return {
      outcome: "CONTINUE_REMEDIATION",
      reason: "CI gates failed on exact HEAD",
      failedChecks: relevantChecks
        .filter((c) => c.conclusion === "failure")
        .map((c) => c.name),
    };
  }

  // WAIT: Checks in progress or stale HEAD
  if (checksInProgress || !isExactHead) {
    return {
      outcome: "WAIT_FOR_CHECKS",
      reason: checksInProgress 
        ? "Checks in progress, waiting for completion" 
        : "Stale HEAD, waiting for fresh check run",
    };
  }

  // CONTROL LOOP STEP 5-7: All gates green on exact HEAD
  if (allChecksPassed && isExactHead) {
    const hasReviewApproval = hasIndependentReviewApproval(reviews, pr.head.sha);
    
    if (hasReviewApproval) {
      // STEP 7: Independent review approved + gates green -> MERGE
      return {
        outcome: "CONTINUE_MERGE",
        reason: "Independent review approved and all gates green on exact HEAD",
      };
    }

    // STEP 5: Gates green but no independent review -> invoke review
    return {
      outcome: "CONTINUE_INDEPENDENT_REVIEW",
      reason: "All gates green on exact HEAD, invoking independent review",
    };
  }

  return {
    outcome: null,
    reason: "No action needed",
  };
}

describe("Autonomous Supervisor Evaluation Logic (Event CRM Pattern)", () => {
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

  const createReview = (
    state: string,
    commitId: string,
    body: string,
    login = "user",
  ): Review => ({
    state,
    commit_id: commitId,
    body,
    user: { login },
  });

  describe("PR red routine -> remediation", () => {
    it("triggers remediation when CI quality check fails on exact HEAD", () => {
      const pr = createPR("CPY_AUTOREVIEW: ENABLED");
      const checks = [
        createCheck("Quality", "failure"),
        createCheck("Security / Dependencies", "success"),
      ];

      const result = evaluatePRState(pr, checks, []);

      expect(result.outcome).toBe("CONTINUE_REMEDIATION");
      expect(result.reason).toBe("CI gates failed on exact HEAD");
      expect(result.failedChecks).toEqual(["Quality"]);
    });

    it("triggers remediation when multiple checks fail", () => {
      const pr = createPR("CPY_AUTOREVIEW: ENABLED");
      const checks = [
        createCheck("Quality", "failure"),
        createCheck("Local PostgreSQL 18", "failure"),
        createCheck("Security / Dependencies", "success"),
      ];

      const result = evaluatePRState(pr, checks, []);

      expect(result.outcome).toBe("CONTINUE_REMEDIATION");
      expect(result.failedChecks).toHaveLength(2);
    });
  });

  describe("PR verde exact-head -> independent review -> merge path", () => {
    it("invokes independent review when green but not reviewed", () => {
      const pr = createPR("CPY_AUTOREVIEW: ENABLED");
      const checks = [
        createCheck("Quality", "success"),
        createCheck("Local PostgreSQL 18", "success"),
        createCheck("Security / Dependencies", "success"),
      ];

      const result = evaluatePRState(pr, checks, []);

      expect(result.outcome).toBe("CONTINUE_INDEPENDENT_REVIEW");
      expect(result.reason).toBe("All gates green on exact HEAD, invoking independent review");
    });

    it("proceeds to merge when independent review approved for exact HEAD", () => {
      const sha = "abc123";
      const pr = createPR("CPY_AUTOREVIEW: ENABLED", sha);
      const checks = [
        createCheck("Quality", "success", sha),
        createCheck("Local PostgreSQL 18", "success", sha),
      ];
      const reviews = [
        createReview("APPROVED", sha, "INDEPENDENT REVIEW: Approved after code-review skill verification", "cursor-bot"),
      ];

      const result = evaluatePRState(pr, checks, reviews);

      expect(result.outcome).toBe("CONTINUE_MERGE");
      expect(result.reason).toBe("Independent review approved and all gates green on exact HEAD");
    });

    it("does not merge if approval is for wrong HEAD", () => {
      const currentSha = "abc123";
      const oldSha = "def456";
      const pr = createPR("CPY_AUTOREVIEW: ENABLED", currentSha);
      const checks = [
        createCheck("Quality", "success", currentSha),
      ];
      const reviews = [
        createReview("APPROVED", oldSha, "INDEPENDENT REVIEW: Approved", "cursor-bot"),
      ];

      const result = evaluatePRState(pr, checks, reviews);

      // Should invoke fresh review because approval is stale
      expect(result.outcome).toBe("CONTINUE_INDEPENDENT_REVIEW");
    });

    it("recognizes independent review by body markers", () => {
      const sha = "abc123";
      const reviews = [
        createReview("APPROVED", sha, "INDEPENDENT REVIEW completed", "cursor-bot"),
      ];

      expect(hasIndependentReviewApproval(reviews, sha)).toBe(true);
    });

    it("recognizes independent review by code-review skill marker", () => {
      const sha = "abc123";
      const reviews = [
        createReview("APPROVED", sha, "Reviewed using code-review skill", "cursor-bot"),
      ];

      expect(hasIndependentReviewApproval(reviews, sha)).toBe(true);
    });

    it("does not recognize regular approval as independent review", () => {
      const sha = "abc123";
      const reviews = [
        createReview("APPROVED", sha, "Looks good to me!", "human-reviewer"),
      ];

      expect(hasIndependentReviewApproval(reviews, sha)).toBe(false);
    });
  });

  describe("stale head / checks pendientes -> wait", () => {
    it("waits when checks are in progress", () => {
      const pr = createPR("CPY_AUTOREVIEW: ENABLED");
      const checks = [
        createCheck("Quality", null), // in progress
        createCheck("Local PostgreSQL 18", "success"),
      ];

      const result = evaluatePRState(pr, checks, []);

      expect(result.outcome).toBe("WAIT_FOR_CHECKS");
      expect(result.reason).toBe("Checks in progress, waiting for completion");
    });

    it("waits when HEAD does not match check SHA", () => {
      const pr = createPR("CPY_AUTOREVIEW: ENABLED", "def456");
      const checks = [
        createCheck("Quality", "success", "abc123"), // different SHA
      ];

      const result = evaluatePRState(pr, checks, []);

      expect(result.outcome).toBe("WAIT_FOR_CHECKS");
      expect(result.reason).toBe("Stale HEAD, waiting for fresh check run");
    });
  });

  describe("decision humana -> stop", () => {
    it("stops when product decision is needed", () => {
      const pr = createPR(
        "CPY_AUTOREVIEW: ENABLED\nneeds:product-decision\nLorem ipsum",
      );
      const checks = [createCheck("Quality", "success")];

      const result = evaluatePRState(pr, checks, []);

      expect(result.outcome).toBe("HUMAN_DECISION_REQUIRED");
      expect(result.reason).toBe("Product decision required");
    });

    it("stops when architecture decision is needed", () => {
      const pr = createPR(
        "CPY_AUTOREVIEW: ENABLED\nneeds:architecture-decision",
      );
      const checks = [createCheck("Quality", "success")];

      const result = evaluatePRState(pr, checks, []);

      expect(result.outcome).toBe("HUMAN_DECISION_REQUIRED");
      expect(result.reason).toBe("Architecture decision required");
    });

    it("stops when automation stalls after retries", () => {
      const pr = createPR(
        "CPY_AUTOREVIEW: ENABLED\nAUTOMATION STALLED — HUMAN REVIEW REQUIRED",
      );
      const checks = [createCheck("Quality", "failure")];

      const result = evaluatePRState(pr, checks, []);

      expect(result.outcome).toBe("HUMAN_DECISION_REQUIRED");
      expect(result.reason).toBe("Automation stalled after retries");
    });
  });

  describe("check filtering", () => {
    it("only considers relevant checks", () => {
      const sha = "abc123";
      const pr = createPR("CPY_AUTOREVIEW: ENABLED", sha);
      const checks = [
        createCheck("Quality", "success", sha),
        createCheck("Some Random Check", "failure", sha), // not relevant
        createCheck("Local PostgreSQL 18", "success", sha),
      ];
      const reviews = [
        createReview("APPROVED", sha, "INDEPENDENT REVIEW: Approved", "cursor-bot"),
      ];

      const result = evaluatePRState(pr, checks, reviews);

      // Should be ready to merge because irrelevant check failure is ignored
      expect(result.outcome).toBe("CONTINUE_MERGE");
    });

    it("considers all gate checks: quality, dependencies, secrets, postgres, codeql, artifacts, infra", () => {
      const sha = "abc123";
      const pr = createPR("CPY_AUTOREVIEW: ENABLED", sha);
      const checks = [
        createCheck("Quality", "success", sha),
        createCheck("Security / Dependencies", "success", sha),
        createCheck("Security / Secrets", "success", sha),
        createCheck("Local PostgreSQL 18", "success", sha),
        createCheck("CodeQL", "success", sha),
        createCheck("Artifacts", "success", sha),
        createCheck("Infra Policy", "success", sha),
      ];
      const reviews = [
        createReview("APPROVED", sha, "code-review skill verification complete", "cursor-bot"),
      ];

      const result = evaluatePRState(pr, checks, reviews);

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

  it("supervisor script exists and implements Event CRM pattern", () => {
    const fs = require("node:fs");
    const scriptPath = "./scripts/autonomous-supervisor.mjs";

    expect(fs.existsSync(scriptPath)).toBe(true);

    const content = fs.readFileSync(scriptPath, "utf8");
    
    // Event CRM pattern markers
    expect(content).toContain("Event CRM");
    expect(content).toContain("CONTINUE_REMEDIATION");
    expect(content).toContain("CONTINUE_INDEPENDENT_REVIEW");
    expect(content).toContain("CONTINUE_MERGE");
    expect(content).toContain("HUMAN_DECISION_REQUIRED");
    expect(content).toContain("selfDispatch");
    expect(content).toContain("invokeIndependentReview");
    
    // Should NOT have external review waiting
    expect(content).not.toContain("CONTINUE_REVIEW");
    expect(content).not.toContain("requestExternalReview");
  });
});

describe("Supervisor contract compliance (Event CRM pattern)", () => {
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

  it("implements independent review invocation", () => {
    const scriptPath = "./scripts/autonomous-supervisor.mjs";
    const script = require("node:fs").readFileSync(scriptPath, "utf8");

    expect(script).toContain("invokeIndependentReview");
    expect(script).toContain("independent review");
    expect(script).toContain("code-review skill");
  });

  it("implements autonomous merge capability", () => {
    const scriptPath = "./scripts/autonomous-supervisor.mjs";
    const script = require("node:fs").readFileSync(scriptPath, "utf8");

    expect(script).toContain("mergePR");
    expect(script).toContain("exact HEAD");
    expect(script).toContain("gates still green");
  });

  it("does NOT stop merely for external review", () => {
    const scriptPath = "./scripts/autonomous-supervisor.mjs";
    const script = require("node:fs").readFileSync(scriptPath, "utf8");

    // Should NOT have "waiting for external review" terminal state
    expect(script).not.toContain("Waiting for external review");
    expect(script).not.toContain("external review needed (manual process)");
  });

  it("implements control loop steps from Event CRM pattern", () => {
    const scriptPath = "./scripts/autonomous-supervisor.mjs";
    const script = require("node:fs").readFileSync(scriptPath, "utf8");

    // Control loop documentation
    expect(script).toContain("CONTROL LOOP");
    expect(script).toContain("STEP 4");
    expect(script).toContain("STEP 5");
    expect(script).toContain("STEP 7");
    expect(script).toContain("STEP 9");
  });
});
