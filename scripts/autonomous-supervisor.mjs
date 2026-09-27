#!/usr/bin/env node
/**
 * Autonomous continuation supervisor for ControlPyme AI delivery.
 * 
 * Ported from Event CRM & Operations autonomous delivery pattern.
 * Provides truly autonomous delivery without human/chat relay.
 *
 * Control loop:
 * 1. Select Ready issue with satisfied dependencies
 * 2. Implementation agent works on ONE PR
 * 3. Observe required gates (CI, PG18, CodeQL, Artifacts, Infra) on exact HEAD
 * 4. If gates fail -> invoke remediation -> back to 3
 * 5. If gates green -> invoke INDEPENDENT REVIEW on exact HEAD
 * 6. If review finds defects -> invoke remediation -> back to 3
 * 7. If review approves AND gates still green -> MERGE
 * 8. Recompute backlog/dependencies from develop
 * 9. If another issue eligible -> start it -> back to 2
 * 10. If budget exhausted but work remains -> self-dispatch
 * 11. Stop ONLY for: real completion, genuine human decision needed, automation failure
 *
 * Terminal states:
 * - COMPLETED: No eligible work remains
 * - HUMAN_DECISION_REQUIRED: Product/architecture/security/cost decision needed
 * - AUTOMATION_FAILURE: Supervisor or tooling error
 *
 * Continuation states:
 * - CONTINUE_REMEDIATION: Invoke implementation agent on failed/blocked PR
 * - CONTINUE_INDEPENDENT_REVIEW: Invoke fresh review agent on green exact HEAD
 * - CONTINUE_MERGE: Merge after independent approval + green gates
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
  CONTINUE_INDEPENDENT_REVIEW: "CONTINUE_INDEPENDENT_REVIEW",
  CONTINUE_MERGE: "CONTINUE_MERGE",
  CONTINUE_NEXT_ISSUE: "CONTINUE_NEXT_ISSUE",
  CONTINUE_SELF_DISPATCH: "CONTINUE_SELF_DISPATCH",
  WAIT_FOR_CHECKS: "WAIT_FOR_CHECKS",
};

/**
 * Check if a PR has an active independent review in progress
 */
function hasActiveIndependentReview(pr) {
  const body = pr.body || "";
  const comments = []; // Would need to fetch comments in real implementation
  
  // Check for review marker in PR body or recent comments
  // Pattern: "AUTONOMOUS INDEPENDENT REVIEW: IN PROGRESS" or similar
  return body.includes("INDEPENDENT REVIEW: IN PROGRESS") ||
         body.includes("@Cursor Review this PR independently");
}

/**
 * Check if independent review has approved this exact HEAD
 */
async function hasIndependentReviewApproval(pr) {
  // Get reviews
  const { data: reviews } = await octokit.pulls.listReviews({
    owner,
    repo,
    pull_number: pr.number,
  });

  // Look for approval from independent review agent (not the implementation agent)
  // In Event CRM pattern, review agent leaves approval with specific marker
  const independentApproval = reviews.find((r) => {
    const isApproval = r.state === "APPROVED";
    const isForExactHead = r.commit_id === pr.head.sha;
    const isIndependentReview = r.body && (
      r.body.includes("INDEPENDENT REVIEW") ||
      r.body.includes("code-review skill") ||
      r.user?.login.includes("cursor") // Cursor review agent
    );
    return isApproval && isForExactHead && isIndependentReview;
  });

  return !!independentApproval;
}

/**
 * Evaluate a single CPY_AUTOREVIEW PR
 * Returns the next action to take based on canonical GitHub state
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

  // Check for human decision markers (terminal state)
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
          : "Automation stalled after retries",
    };
  }

  // Get PR checks for exact HEAD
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

  // Verify exact HEAD (checks must be for current HEAD, not stale)
  const latestCheckSha = relevantChecks[0]?.head_sha;
  const isExactHead = !relevantChecks.length || latestCheckSha === pr.head.sha;

  // CONTROL LOOP STEP 4: If any routine gate fails -> remediation
  if (anyCheckFailed && isExactHead) {
    return {
      pr,
      outcome: Outcome.CONTINUE_REMEDIATION,
      reason: "CI gates failed on exact HEAD",
      taskNumber,
      failedChecks: relevantChecks
        .filter((c) => c.conclusion === "failure")
        .map((c) => c.name),
    };
  }

  // WAIT: Checks in progress or stale HEAD -> wait for checks to complete
  if (checksInProgress || !isExactHead) {
    return {
      pr,
      outcome: Outcome.WAIT_FOR_CHECKS,
      reason: checksInProgress 
        ? "Checks in progress, waiting for completion" 
        : "Stale HEAD, waiting for fresh check run",
    };
  }

  // CONTROL LOOP STEP 5: All gates green on exact HEAD -> check for independent review
  if (allChecksPassed && isExactHead) {
    const hasReviewApproval = await hasIndependentReviewApproval(pr);
    
    if (hasReviewApproval) {
      // CONTROL LOOP STEP 7: Independent review approved + gates still green -> MERGE
      return {
        pr,
        outcome: Outcome.CONTINUE_MERGE,
        reason: "Independent review approved and all gates green on exact HEAD",
        taskNumber,
      };
    }

    // CONTROL LOOP STEP 5: Gates green but no independent review yet -> invoke review
    return {
      pr,
      outcome: Outcome.CONTINUE_INDEPENDENT_REVIEW,
      reason: "All gates green on exact HEAD, invoking independent review",
      taskNumber,
    };
  }

  // No action needed (edge case - should not reach here in normal flow)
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
 * Invoke Cursor implementation agent for remediation
 * CONTROL LOOP STEP 4 or STEP 6: Failed gates or review found defects
 */
async function invokeImplementationRemediation(pr, reason, failedChecks) {
  console.log(`\n[INVOKE] Implementation remediation for PR #${pr.number}`);
  console.log(`  Reason: ${reason}`);
  if (failedChecks) {
    console.log(`  Failed checks: ${failedChecks.join(", ")}`);
  }

  if (DRY_RUN) {
    console.log("  [DRY RUN] Would invoke implementation agent");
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

  // Comment on PR to invoke implementation agent
  const comment = `@Cursor Fix the issues in this PR following the controlpyme-autoreview-loop skill.

**Remediation required**: ${reason}${checkLogs}

This is an autonomous delivery continuation. Implement fixes, push new HEAD, and let CI/review cycle complete.`;

  try {
    await octokit.issues.createComment({
      owner,
      repo,
      issue_number: pr.number,
      body: comment,
    });
    console.log("  ✓ Posted remediation request");
  } catch (error) {
    console.error("  ✗ Failed to post comment:", error.message);
    throw error;
  }
}

/**
 * Invoke independent review agent on green exact HEAD
 * CONTROL LOOP STEP 5: All gates green -> fresh independent review
 */
async function invokeIndependentReview(pr, taskNumber) {
  console.log(`\n[INVOKE] Independent review for PR #${pr.number} at ${pr.head.sha.substring(0, 7)}`);
  console.log(`  Task: #${taskNumber}`);
  console.log(`  Exact HEAD must be reviewed and approved before merge`);

  if (DRY_RUN) {
    console.log("  [DRY RUN] Would invoke independent review agent");
    return;
  }

  // Mark review in progress
  const comment = `@Cursor Perform independent code review of this PR at exact HEAD ${pr.head.sha.substring(0, 7)}.

Use the code-review skill to review against:
- Issue #${taskNumber} requirements and acceptance criteria
- CPY-BASE-01..14 baseline contracts
- Implementation quality, tests, security, and correctness

**Important**: This is an independent review invocation. You must NOT modify code or merge. Only review and approve/request-changes based on the exact current HEAD.

If you approve, use GitHub's approval review. If you find defects, request changes with specific findings.`;

  try {
    await octokit.issues.createComment({
      owner,
      repo,
      issue_number: pr.number,
      body: comment,
    });
    console.log("  ✓ Posted independent review request");
  } catch (error) {
    console.error("  ✗ Failed to post comment:", error.message);
    throw error;
  }
}

/**
 * Merge approved PR after independent review + green gates verification
 * CONTROL LOOP STEP 7: Independent approval + gates still green -> MERGE
 */
async function mergePR(pr) {
  console.log(`\n[MERGE] Preparing to merge PR #${pr.number}`);
  console.log(`  HEAD: ${pr.head.sha.substring(0, 7)}`);

  // Re-verify gates are still green for exact HEAD before merge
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

  const allStillGreen = relevantChecks.every(
    (check) => check.conclusion === "success" && check.head_sha === pr.head.sha,
  );

  if (!allStillGreen) {
    console.log("  ✗ Gates no longer green for this HEAD, aborting merge");
    return false;
  }

  console.log("  ✓ Gates verified green for exact HEAD");

  if (DRY_RUN) {
    console.log("  [DRY RUN] Would merge PR");
    return true;
  }

  try {
    await octokit.pulls.merge({
      owner,
      repo,
      pull_number: pr.number,
      merge_method: "squash",
      sha: pr.head.sha, // Ensure exact HEAD protection
    });
    console.log("  ✓ PR merged successfully");
    return true;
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
 * Main autonomous supervisor loop
 * Implements Event CRM & Operations autonomous delivery pattern
 */
async function run() {
  console.log("=== Autonomous Delivery Supervisor ===");
  console.log(`Repository: ${GITHUB_REPOSITORY}`);
  console.log(`Max invocations: ${MAX_INVOCATIONS_PER_RUN}`);
  console.log(`Dry run: ${DRY_RUN}`);
  console.log(`Pattern: Event CRM autonomous delivery (independent review + merge)`);
  console.log();

  let invocations = 0;

  while (invocations < MAX_INVOCATIONS_PER_RUN) {
    invocations++;
    console.log(`\n--- Iteration ${invocations}/${MAX_INVOCATIONS_PER_RUN} ---`);

    // CONTROL LOOP STEP 8: Recompute canonical state from develop
    const { data: prs } = await octokit.pulls.list({
      owner,
      repo,
      state: "open",
      base: "develop",
      sort: "created",
      direction: "asc",
    });

    console.log(`Found ${prs.length} open PRs targeting develop`);

    // Evaluate all CPY_AUTOREVIEW PRs
    const evaluations = [];
    for (const pr of prs) {
      const evaluation = await evaluatePR(pr);
      if (evaluation) {
        evaluations.push(evaluation);
        console.log(
          `  PR #${pr.number}: ${evaluation.outcome || "WAIT"} - ${evaluation.reason}`,
        );
      }
    }

    // Classify PRs by outcome
    const humanDecisionPRs = evaluations.filter(
      (e) => e.outcome === Outcome.HUMAN_DECISION_REQUIRED,
    );
    const remediationPRs = evaluations.filter(
      (e) => e.outcome === Outcome.CONTINUE_REMEDIATION,
    );
    const reviewPRs = evaluations.filter(
      (e) => e.outcome === Outcome.CONTINUE_INDEPENDENT_REVIEW,
    );
    const mergePRs = evaluations.filter(
      (e) => e.outcome === Outcome.CONTINUE_MERGE,
    );
    const waitingPRs = evaluations.filter(
      (e) => e.outcome === Outcome.WAIT_FOR_CHECKS,
    );

    // TERMINAL STATE: Human decision required
    if (humanDecisionPRs.length > 0) {
      const pr = humanDecisionPRs[0];
      console.log(`\n[TERMINAL] Human decision required for PR #${pr.pr.number}`);
      console.log(`  Reason: ${pr.reason}`);
      console.log(`  State machine stops here until human resolves decision`);
      process.exit(0);
    }

    // CONTROL LOOP STEP 4: Failed gates -> remediation
    if (remediationPRs.length > 0) {
      const pr = remediationPRs[0];
      await invokeImplementationRemediation(pr.pr, pr.reason, pr.failedChecks);
      console.log("  → Waiting for implementation agent to push fixes");
      continue; // Next iteration will re-evaluate
    }

    // CONTROL LOOP STEP 7: Independent approval + green gates -> MERGE
    if (mergePRs.length > 0) {
      const pr = mergePRs[0];
      const merged = await mergePR(pr.pr);
      
      if (!merged) {
        console.log("  → Merge aborted, will re-evaluate");
        continue;
      }

      // CONTROL LOOP STEP 9: After merge, find next Ready issue
      console.log("\n[CONTINUE] PR merged, checking for next Ready issue");
      const nextIssue = await findNextReadyIssue();
      
      if (nextIssue) {
        await startNextIssue(nextIssue);
        continue; // Next iteration will handle new PR
      }

      console.log("  → No more Ready issues after merge");
      // Fall through to check if other PRs need work
    }

    // CONTROL LOOP STEP 5: Green gates -> invoke independent review
    if (reviewPRs.length > 0) {
      const pr = reviewPRs[0];
      await invokeIndependentReview(pr.pr, pr.taskNumber);
      console.log("  → Waiting for independent review agent to complete");
      continue; // Next iteration will check review result
    }

    // WAIT STATE: PRs have checks in progress
    if (waitingPRs.length > 0) {
      console.log(`\n[WAIT] ${waitingPRs.length} PR(s) waiting for checks to complete`);
      console.log("  → No action taken, will re-evaluate on next trigger");
      process.exit(0);
    }

    // CONTROL LOOP STEP 1: No active PRs, check for next Ready issue
    console.log("\n[EVALUATE] No active PRs need action, checking backlog");
    const nextIssue = await findNextReadyIssue();
    
    if (nextIssue) {
      await startNextIssue(nextIssue);
      continue; // Next iteration will handle new PR
    }

    // TERMINAL STATE: No work found
    console.log("\n[TERMINAL] COMPLETED - No eligible work found");
    console.log("  No CPY_AUTOREVIEW PRs need action");
    console.log("  No Ready issues in backlog");
    console.log("  Autonomous delivery cycle complete");
    process.exit(0);
  }

  // CONTROL LOOP STEP 10: Budget exhausted, check if more work exists
  console.log(`\n[BUDGET] Invocation budget exhausted (${MAX_INVOCATIONS_PER_RUN})`);
  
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
    console.log("  → Eligible work remains, dispatching continuation");
    await selfDispatch();
  } else {
    console.log("  → No remaining work");
  }

  console.log("\n[TERMINAL] Budget exhausted, continuation delegated");
  process.exit(0);
}

// Run supervisor
run().catch((error) => {
  console.error("\n[TERMINAL] AUTOMATION_FAILURE:", error.message);
  console.error(error.stack);
  process.exit(1);
});
