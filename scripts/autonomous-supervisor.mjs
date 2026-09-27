#!/usr/bin/env node
/**
 * Autonomous continuation supervisor for ControlPyme AI delivery.
 *
 * Evaluates canonical PR and backlog state after async events (Cursor completion, CI changes)
 * and continues delivery without human relay.
 *
 * Terminal states:
 * - COMPLETED: No eligible work remains
 * - HUMAN_DECISION_REQUIRED: Product/architecture/security decision needed
 * - AUTOMATION_FAILURE: Supervisor or tooling error
 *
 * Continuation states:
 * - CONTINUE_REMEDIATION: Invoke Cursor on failed PR
 * - CONTINUE_REVIEW: External review needed on green PR
 * - CONTINUE_MERGE: Merge approved PR
 * - CONTINUE_NEXT_ISSUE: Start next Ready issue
 * - CONTINUE_SELF_DISPATCH: Eligible work remains, budget exhausted
 */

import { Octokit } from "@octokit/rest";
import { execSync } from "node:child_process";

const GITHUB_TOKEN = process.env.GITHUB_TOKEN;
const GITHUB_REPOSITORY = process.env.GITHUB_REPOSITORY;
const MAX_INVOCATIONS_PER_RUN = parseInt(
  process.env.SUPERVISOR_MAX_INVOCATIONS || "5",
  10,
);
const DRY_RUN = process.env.SUPERVISOR_DRY_RUN === "true";

if (!GITHUB_TOKEN) {
  console.error("GITHUB_TOKEN environment variable required");
  process.exit(1);
}

if (!GITHUB_REPOSITORY) {
  console.error("GITHUB_REPOSITORY environment variable required");
  process.exit(1);
}

const [owner, repo] = GITHUB_REPOSITORY.split("/");
const octokit = new Octokit({ auth: GITHUB_TOKEN });

/**
 * Supervisor state machine outcomes
 */
const Outcome = {
  COMPLETED: "COMPLETED",
  HUMAN_DECISION_REQUIRED: "HUMAN_DECISION_REQUIRED",
  AUTOMATION_FAILURE: "AUTOMATION_FAILURE",
  CONTINUE_REMEDIATION: "CONTINUE_REMEDIATION",
  CONTINUE_REVIEW: "CONTINUE_REVIEW",
  CONTINUE_MERGE: "CONTINUE_MERGE",
  CONTINUE_NEXT_ISSUE: "CONTINUE_NEXT_ISSUE",
  CONTINUE_SELF_DISPATCH: "CONTINUE_SELF_DISPATCH",
};

/**
 * Evaluate a single CPY_AUTOREVIEW PR
 */
async function evaluatePR(pr) {
  const body = pr.body || "";
  
  // Check if this is a CPY_AUTOREVIEW PR
  if (!body.includes("CPY_AUTOREVIEW: ENABLED")) {
    return null;
  }

  // Extract task number
  const taskMatch = body.match(/CPY_TASK:\s*#(\d+)/);
  const taskNumber = taskMatch ? parseInt(taskMatch[1], 10) : null;

  // Check if review is in progress
  const reviewStatusMatch = body.match(/## Review status\s+(.+?)(?:\n|$)/i);
  const reviewStatus = reviewStatusMatch ? reviewStatusMatch[1].trim() : null;

  // Check for human decision markers
  const needsProductDecision = body.includes("needs:product-decision");
  const needsArchitectureDecision = body.includes("needs:architecture-decision");
  const automationStalled = body.includes("AUTOMATION STALLED — HUMAN REVIEW REQUIRED");

  if (needsProductDecision || needsArchitectureDecision || automationStalled) {
    return {
      pr,
      outcome: Outcome.HUMAN_DECISION_REQUIRED,
      reason: needsProductDecision
        ? "Product decision required"
        : needsArchitectureDecision
          ? "Architecture decision required"
          : "Automation stalled",
    };
  }

  // Get PR checks
  const { data: checkRuns } = await octokit.checks.listForRef({
    owner,
    repo,
    ref: pr.head.sha,
  });

  const relevantChecks = checkRuns.check_runs.filter((check) => {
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

  // Check if HEAD matches the latest check run
  const latestCheckSha = relevantChecks[0]?.head_sha;
  const isExactHead = latestCheckSha === pr.head.sha;

  // Get PR reviews
  const { data: reviews } = await octokit.pulls.listReviews({
    owner,
    repo,
    pull_number: pr.number,
  });

  const latestReview = reviews
    .filter((r) => r.state !== "COMMENTED")
    .sort((a, b) => new Date(b.submitted_at) - new Date(a.submitted_at))[0];

  const reviewApproved = latestReview?.state === "APPROVED";
  const changesRequested = latestReview?.state === "CHANGES_REQUESTED";

  // Decision logic
  if (changesRequested) {
    return {
      pr,
      outcome: Outcome.CONTINUE_REMEDIATION,
      reason: "Review requested changes",
      taskNumber,
    };
  }

  if (anyCheckFailed) {
    return {
      pr,
      outcome: Outcome.CONTINUE_REMEDIATION,
      reason: "CI checks failed",
      taskNumber,
      failedChecks: relevantChecks
        .filter((c) => c.conclusion === "failure")
        .map((c) => c.name),
    };
  }

  if (checksInProgress || !isExactHead) {
    return {
      pr,
      outcome: null, // Wait for checks to complete
      reason: checksInProgress ? "Checks in progress" : "Stale HEAD",
    };
  }

  if (allChecksPassed && isExactHead) {
    if (!reviewApproved) {
      return {
        pr,
        outcome: Outcome.CONTINUE_REVIEW,
        reason: "Green PR needs external review",
        taskNumber,
      };
    }

    return {
      pr,
      outcome: Outcome.CONTINUE_MERGE,
      reason: "Approved and green, ready to merge",
      taskNumber,
    };
  }

  return {
    pr,
    outcome: null,
    reason: "No action needed",
  };
}

/**
 * Find next Ready issue from backlog
 */
async function findNextReadyIssue() {
  const { data: issues } = await octokit.issues.listForRepo({
    owner,
    repo,
    state: "open",
    labels: "status:ready",
    sort: "created",
    direction: "asc",
  });

  // Filter for implementable issues (not blocked, not in progress)
  const eligibleIssues = [];
  
  for (const issue of issues) {
    // Skip if not an issue
    if (issue.pull_request) continue;

    const labels = issue.labels.map((l) => (typeof l === "string" ? l : l.name));

    // Skip if blocked or in progress
    if (
      labels.includes("status:blocked") ||
      labels.includes("status:in-progress")
    ) {
      continue;
    }

    // Check if there's already a PR for this issue
    const { data: prs } = await octokit.pulls.list({
      owner,
      repo,
      state: "open",
      base: "develop",
    });

    const hasPR = prs.some((pr) => {
      const body = pr.body || "";
      return body.includes(`CPY_TASK: #${issue.number}`);
    });

    if (!hasPR) {
      eligibleIssues.push(issue);
    }
  }

  return eligibleIssues[0] || null;
}

/**
 * Invoke Cursor Cloud Agent for remediation
 */
async function invokeCursorRemediation(pr, reason, failedChecks) {
  console.log(`\n[INVOKE] Cursor remediation for PR #${pr.number}`);
  console.log(`  Reason: ${reason}`);
  if (failedChecks) {
    console.log(`  Failed checks: ${failedChecks.join(", ")}`);
  }

  if (DRY_RUN) {
    console.log("  [DRY RUN] Would invoke Cursor");
    return;
  }

  // Get check logs for failed checks
  let checkLogs = "";
  if (failedChecks && failedChecks.length > 0) {
    try {
      const logsOutput = execSync(
        `gh run list --repo ${GITHUB_REPOSITORY} --branch ${pr.head.ref} --limit 1 --json databaseId,conclusion,url | jq -r '.[0].url'`,
        { encoding: "utf-8" },
      );
      checkLogs = `\n\nFailed CI run: ${logsOutput.trim()}`;
    } catch (error) {
      console.warn("Could not fetch CI logs:", error.message);
    }
  }

  // Comment on PR with remediation request
  const comment = `@Cursor Review this PR and fix the issues.

${reason}${checkLogs}

Follow the controlpyme-autoreview-loop skill for remediation.`;

  try {
    await octokit.issues.createComment({
      owner,
      repo,
      issue_number: pr.number,
      body: comment,
    });
    console.log("  ✓ Posted remediation comment");
  } catch (error) {
    console.error("  ✗ Failed to post comment:", error.message);
    throw error;
  }
}

/**
 * Request external review
 */
async function requestExternalReview(pr) {
  console.log(`\n[REVIEW] Request external review for PR #${pr.number}`);

  if (DRY_RUN) {
    console.log("  [DRY RUN] Would request review");
    return;
  }

  // In a real implementation, this would request review from human reviewers
  // or trigger a review workflow. For now, we just log it.
  console.log("  ℹ External review needed (manual process)");
}

/**
 * Merge approved PR
 */
async function mergePR(pr) {
  console.log(`\n[MERGE] Merging PR #${pr.number}`);

  if (DRY_RUN) {
    console.log("  [DRY RUN] Would merge PR");
    return;
  }

  try {
    await octokit.pulls.merge({
      owner,
      repo,
      pull_number: pr.number,
      merge_method: "squash",
    });
    console.log("  ✓ PR merged");
  } catch (error) {
    console.error("  ✗ Failed to merge:", error.message);
    throw error;
  }
}

/**
 * Start next Ready issue
 */
async function startNextIssue(issue) {
  console.log(`\n[START] Starting issue #${issue.number}: ${issue.title}`);

  if (DRY_RUN) {
    console.log("  [DRY RUN] Would start issue");
    return;
  }

  // Invoke Cursor on the issue
  const comment = `@Cursor Implement this issue following the controlpyme-autoreview-loop skill.

Create a new branch and PR with CPY_AUTOREVIEW: ENABLED.`;

  try {
    await octokit.issues.createComment({
      owner,
      repo,
      issue_number: issue.number,
      body: comment,
    });

    // Update issue to in-progress
    await octokit.issues.addLabels({
      owner,
      repo,
      issue_number: issue.number,
      labels: ["status:in-progress"],
    });

    await octokit.issues.removeLabel({
      owner,
      repo,
      issue_number: issue.number,
      name: "status:ready",
    });

    console.log("  ✓ Issue started");
  } catch (error) {
    console.error("  ✗ Failed to start issue:", error.message);
    throw error;
  }
}

/**
 * Self-dispatch another supervisor run
 */
async function selfDispatch() {
  console.log("\n[CONTINUE] Eligible work remains, dispatching next run");

  if (DRY_RUN) {
    console.log("  [DRY RUN] Would dispatch workflow");
    return;
  }

  try {
    await octokit.actions.createWorkflowDispatch({
      owner,
      repo,
      workflow_id: "autonomous-supervisor.yml",
      ref: "develop",
    });
    console.log("  ✓ Workflow dispatched");
  } catch (error) {
    console.error("  ✗ Failed to dispatch:", error.message);
    throw error;
  }
}

/**
 * Main supervisor loop
 */
async function run() {
  console.log("=== Autonomous Supervisor ===");
  console.log(`Repository: ${GITHUB_REPOSITORY}`);
  console.log(`Max invocations: ${MAX_INVOCATIONS_PER_RUN}`);
  console.log(`Dry run: ${DRY_RUN}\n`);

  let invocations = 0;

  while (invocations < MAX_INVOCATIONS_PER_RUN) {
    invocations++;
    console.log(`\n--- Iteration ${invocations}/${MAX_INVOCATIONS_PER_RUN} ---`);

    // Get all open PRs targeting develop
    const { data: prs } = await octokit.pulls.list({
      owner,
      repo,
      state: "open",
      base: "develop",
      sort: "created",
      direction: "asc",
    });

    console.log(`Found ${prs.length} open PRs`);

    // Evaluate all CPY_AUTOREVIEW PRs
    const evaluations = [];
    for (const pr of prs) {
      const evaluation = await evaluatePR(pr);
      if (evaluation) {
        evaluations.push(evaluation);
        console.log(
          `  PR #${pr.number}: ${evaluation.outcome || "NO_ACTION"} - ${evaluation.reason}`,
        );
      }
    }

    // Find PRs that need action
    const remediationPRs = evaluations.filter(
      (e) => e.outcome === Outcome.CONTINUE_REMEDIATION,
    );
    const reviewPRs = evaluations.filter(
      (e) => e.outcome === Outcome.CONTINUE_REVIEW,
    );
    const mergePRs = evaluations.filter(
      (e) => e.outcome === Outcome.CONTINUE_MERGE,
    );
    const humanDecisionPRs = evaluations.filter(
      (e) => e.outcome === Outcome.HUMAN_DECISION_REQUIRED,
    );

    // Handle human decision required (terminal state)
    if (humanDecisionPRs.length > 0) {
      const pr = humanDecisionPRs[0];
      console.log(`\n[TERMINAL] Human decision required for PR #${pr.pr.number}`);
      console.log(`  Reason: ${pr.reason}`);
      process.exit(0);
    }

    // Handle remediation first (highest priority)
    if (remediationPRs.length > 0) {
      const pr = remediationPRs[0];
      await invokeCursorRemediation(pr.pr, pr.reason, pr.failedChecks);
      continue; // Next iteration will check if remediation is complete
    }

    // Handle merge (green + approved)
    if (mergePRs.length > 0) {
      const pr = mergePRs[0];
      await mergePR(pr.pr);
      // After merge, check for next issue
      const nextIssue = await findNextReadyIssue();
      if (nextIssue) {
        await startNextIssue(nextIssue);
        continue;
      }
    }

    // Handle review requests
    if (reviewPRs.length > 0) {
      const pr = reviewPRs[0];
      await requestExternalReview(pr.pr);
      // This is a waiting state, so we're done for now
      console.log("\n[TERMINAL] Waiting for external review");
      process.exit(0);
    }

    // No active PRs need action, check for next Ready issue
    const nextIssue = await findNextReadyIssue();
    if (nextIssue) {
      await startNextIssue(nextIssue);
      continue;
    }

    // No work found
    console.log("\n[TERMINAL] No eligible work found - COMPLETED");
    process.exit(0);
  }

  // Budget exhausted, check if more work exists
  const { data: prs } = await octokit.pulls.list({
    owner,
    repo,
    state: "open",
    base: "develop",
  });

  const hasActivePRs = prs.some((pr) => {
    const body = pr.body || "";
    return body.includes("CPY_AUTOREVIEW: ENABLED");
  });

  const nextIssue = await findNextReadyIssue();

  if (hasActivePRs || nextIssue) {
    await selfDispatch();
  }

  console.log("\n[TERMINAL] Budget exhausted, work delegated");
  process.exit(0);
}

// Run supervisor
run().catch((error) => {
  console.error("\n[TERMINAL] AUTOMATION_FAILURE:", error.message);
  console.error(error.stack);
  process.exit(1);
});
