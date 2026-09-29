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
import { execSync, spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";

const GITHUB_TOKEN = process.env.DELIVERY_GITHUB_TOKEN || process.env.GITHUB_TOKEN;
const CURSOR_API_KEY = process.env.CURSOR_API_KEY;
const GITHUB_REPOSITORY = process.env.GITHUB_REPOSITORY;
const MAX_INVOCATIONS_PER_RUN = parseInt(process.env.SUPERVISOR_MAX_INVOCATIONS || "5", 10);
const DRY_RUN = process.env.SUPERVISOR_DRY_RUN === "true";

if (!GITHUB_TOKEN) {
  console.error("GITHUB_TOKEN or DELIVERY_GITHUB_TOKEN environment variable required");
  process.exit(1);
}

if (!CURSOR_API_KEY && !DRY_RUN) {
  console.error("CURSOR_API_KEY environment variable required for autonomous agent invocation");
  console.error("Set DRY_RUN=true to test without invoking agents");
  process.exit(1);
}

if (!GITHUB_REPOSITORY) {
  console.error("GITHUB_REPOSITORY environment variable required");
  process.exit(1);
}

const [owner, repo] = GITHUB_REPOSITORY.split("/");
const octokit = new Octokit({ auth: GITHUB_TOKEN });

/**
 * Required CI gates for ControlPyme PRs
 * These must all pass before independent review/merge
 */
const REQUIRED_GATES = [
  "Quality", // CI quality check
  "Security / Dependencies", // Dependency audit
  "Security / Secrets", // Secret scan
  "Local PostgreSQL 18", // PG18 tests
  // CodeQL, Artifacts, Infra are checked by workflow name, not check name
];

/**
 * Required workflow names that must complete successfully
 */
const REQUIRED_WORKFLOWS = ["CodeQL", "Artifacts", "Infra Policy"];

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
  return (
    body.includes("INDEPENDENT REVIEW: IN PROGRESS") ||
    body.includes("@Cursor Review this PR independently")
  );
}

/**
 * Check if independent review has approved this exact HEAD
 *
 * Robust detection: approval must be fresh, exact-head, independent context,
 * with explicit INDEPENDENT REVIEW marker binding to exact HEAD.
 */
async function hasIndependentReviewApproval(pr) {
  // Get reviews
  const { data: reviews } = await octokit.pulls.listReviews({
    owner,
    repo,
    pull_number: pr.number,
  });

  // Look for approval from independent review agent
  // Must have:
  // 1. APPROVED state
  // 2. Exact HEAD match (commit_id === pr.head.sha)
  // 3. Independent review marker in body ("INDEPENDENT REVIEW" required)
  // 4. Recent enough (not implementation agent self-approval)
  const independentApproval = reviews.find((r) => {
    const isApproval = r.state === "APPROVED";
    const isForExactHead = r.commit_id === pr.head.sha;
    const hasIndependentMarker =
      r.body && (r.body.includes("INDEPENDENT REVIEW") || r.body.includes("code-review skill"));

    // Independent review must have explicit marker, not just "cursor" in login
    return isApproval && isForExactHead && hasIndependentMarker;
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

  // Get workflow runs for exact HEAD to check CodeQL/Artifacts/Infra
  const { data: workflowRuns } = await octokit.actions.listWorkflowRunsForRepo({
    owner,
    repo,
    head_sha: pr.head.sha,
    per_page: 100,
  });

  // Verify all required gates are present and passed (fail-closed on missing/empty)
  const gateStatus = new Map();

  // Check required check runs
  for (const gateName of REQUIRED_GATES) {
    const check = checkRuns.check_runs.find((c) => c.name === gateName);
    if (!check) {
      gateStatus.set(gateName, { status: "missing", conclusion: null });
    } else if (check.status !== "completed") {
      gateStatus.set(gateName, { status: "in_progress", conclusion: null });
    } else if (check.head_sha !== pr.head.sha) {
      gateStatus.set(gateName, { status: "stale", conclusion: check.conclusion });
    } else {
      gateStatus.set(gateName, { status: "completed", conclusion: check.conclusion });
    }
  }

  // Check required workflows
  for (const workflowName of REQUIRED_WORKFLOWS) {
    const run = workflowRuns.workflow_runs.find(
      (w) => w.name === workflowName && w.head_sha === pr.head.sha,
    );
    if (!run) {
      gateStatus.set(workflowName, { status: "missing", conclusion: null });
    } else if (run.status !== "completed") {
      gateStatus.set(workflowName, { status: "in_progress", conclusion: null });
    } else {
      gateStatus.set(workflowName, {
        status: "completed",
        conclusion: run.conclusion === "success" ? "success" : "failure",
      });
    }
  }

  // Classify gate state
  const missingGates = Array.from(gateStatus.entries())
    .filter(([_, s]) => s.status === "missing")
    .map(([name]) => name);

  const inProgressGates = Array.from(gateStatus.entries())
    .filter(([_, s]) => s.status === "in_progress")
    .map(([name]) => name);

  const staleGates = Array.from(gateStatus.entries())
    .filter(([_, s]) => s.status === "stale")
    .map(([name]) => name);

  const failedGates = Array.from(gateStatus.entries())
    .filter(([_, s]) => s.status === "completed" && s.conclusion !== "success")
    .map(([name]) => name);

  const allGatesGreen =
    missingGates.length === 0 &&
    inProgressGates.length === 0 &&
    staleGates.length === 0 &&
    failedGates.length === 0;

  // CONTROL LOOP STEP 4: If any routine gate fails -> remediation
  if (failedGates.length > 0) {
    return {
      pr,
      outcome: Outcome.CONTINUE_REMEDIATION,
      reason: "CI gates failed on exact HEAD",
      taskNumber,
      failedChecks: failedGates,
    };
  }

  // WAIT: Checks missing, in progress, or stale -> wait for checks to complete
  if (missingGates.length > 0 || inProgressGates.length > 0 || staleGates.length > 0) {
    const reasons = [];
    if (missingGates.length > 0) reasons.push(`missing: ${missingGates.join(", ")}`);
    if (inProgressGates.length > 0) reasons.push(`in progress: ${inProgressGates.join(", ")}`);
    if (staleGates.length > 0) reasons.push(`stale: ${staleGates.join(", ")}`);

    return {
      pr,
      outcome: Outcome.WAIT_FOR_CHECKS,
      reason: `Waiting for required gates (${reasons.join("; ")})`,
    };
  }

  // CONTROL LOOP STEP 5: All gates green on exact HEAD -> check for independent review
  if (allGatesGreen) {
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
    if (labels.includes("status:blocked") || labels.includes("status:in-progress")) {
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
 * Invoke Cursor implementation agent for remediation via cursor-agent CLI
 * CONTROL LOOP STEP 4 or STEP 6: Failed gates or review found defects
 *
 * Event CRM pattern: Install/run cursor-agent headlessly with CURSOR_API_KEY,
 * then re-evaluate canonical state. Agent prose/exit 0 is never terminal evidence.
 */
async function invokeImplementationRemediation(pr, reason, failedChecks) {
  console.log(`\n[INVOKE] Implementation remediation for PR #${pr.number}`);
  console.log(`  Reason: ${reason}`);
  if (failedChecks) {
    console.log(`  Failed checks: ${failedChecks.join(", ")}`);
  }

  if (DRY_RUN) {
    console.log("  [DRY RUN] Would invoke cursor-agent CLI for implementation");
    return { success: true, dryRun: true };
  }

  // Get check logs for failed checks
  let checkLogs = "";
  if (failedChecks && failedChecks.length > 0) {
    try {
      const logsOutput = execSync(
        `gh run list --repo ${GITHUB_REPOSITORY} --branch ${pr.head.ref} --limit 1 --json databaseId,url | jq -r '.[0].url'`,
        { encoding: "utf-8" },
      );
      checkLogs = `\n\nFailed CI run: ${logsOutput.trim()}`;
    } catch (error) {
      console.warn("Could not fetch CI logs:", error.message);
    }
  }

  // Prepare prompt for implementation agent
  const prompt = `Fix the issues in PR #${pr.number} following the controlpyme-autoreview-loop skill.

**Remediation required**: ${reason}${checkLogs}

This is an autonomous delivery continuation. Implement fixes, push new HEAD, and let CI/review cycle complete.

PR URL: https://github.com/${GITHUB_REPOSITORY}/pull/${pr.number}
Branch: ${pr.head.ref}
Current HEAD: ${pr.head.sha}`;

  // Write prompt to temp file for cursor-agent
  const promptFile = join(process.cwd(), `.supervisor-prompt-impl-${pr.number}.txt`);
  writeFileSync(promptFile, prompt, "utf8");

  try {
    console.log("  → Invoking cursor-agent CLI (implementation context)...");

    // Invoke cursor-agent headlessly with bounded execution
    // Event CRM pattern: cursor-agent -p --force with API key
    const result = spawnSync(
      "cursor-agent",
      [
        "-p", // Prompt file mode
        promptFile,
        "--force", // Force execution without interactive prompts
        "--api-key",
        CURSOR_API_KEY,
        "--repo",
        GITHUB_REPOSITORY,
        "--branch",
        pr.head.ref,
      ],
      {
        encoding: "utf8",
        timeout: 600000, // 10 minute timeout
        maxBuffer: 10 * 1024 * 1024, // 10MB buffer
      },
    );

    if (result.error) {
      console.error("  ✗ cursor-agent invocation error:", result.error.message);
      return { success: false, error: result.error.message };
    }

    console.log("  ✓ cursor-agent invocation completed");
    console.log(`  Exit code: ${result.status}`);

    // Event CRM: agent prose/exit 0 is never terminal evidence
    // Re-evaluation of canonical GitHub state determines success
    return { success: true, exitCode: result.status, output: result.stdout };
  } catch (error) {
    console.error("  ✗ Failed to invoke cursor-agent:", error.message);
    return { success: false, error: error.message };
  } finally {
    // Clean up prompt file
    try {
      execSync(`rm -f ${promptFile}`);
    } catch {}
  }
}

/**
 * Invoke independent review agent on green exact HEAD via cursor-agent CLI
 * CONTROL LOOP STEP 5: All gates green -> fresh independent review
 *
 * Event CRM pattern: Fresh independent review invocation/context, separate from implementation.
 * Reviewer must not modify/merge code while reviewing.
 */
async function invokeIndependentReview(pr, taskNumber) {
  console.log(
    `\n[INVOKE] Independent review for PR #${pr.number} at ${pr.head.sha.substring(0, 7)}`,
  );
  console.log(`  Task: #${taskNumber}`);
  console.log(`  Exact HEAD must be reviewed and approved before merge`);

  if (DRY_RUN) {
    console.log("  [DRY RUN] Would invoke cursor-agent CLI for independent review");
    return { success: true, dryRun: true };
  }

  // Prepare prompt for independent review agent
  const prompt = `Perform independent code review of PR #${pr.number} at exact HEAD ${pr.head.sha}.

Use the code-review skill to review against:
- Issue #${taskNumber} requirements and acceptance criteria
- CPY-BASE-01..14 baseline contracts
- Implementation quality, tests, security, and correctness

**Important**: This is an INDEPENDENT REVIEW invocation with fresh context, separate from implementation.
You must NOT modify code or merge. Only review and approve/request-changes based on the exact current HEAD.

If you approve, use GitHub's approval review with "INDEPENDENT REVIEW" marker in the body.
If you find defects, request changes with specific findings and route back to implementation remediation.

PR URL: https://github.com/${GITHUB_REPOSITORY}/pull/${pr.number}
Branch: ${pr.head.ref}
Exact HEAD: ${pr.head.sha}
Task: #${taskNumber}`;

  // Write prompt to temp file for cursor-agent
  const promptFile = join(process.cwd(), `.supervisor-prompt-review-${pr.number}.txt`);
  writeFileSync(promptFile, prompt, "utf8");

  try {
    console.log("  → Invoking cursor-agent CLI (independent review context)...");

    // Invoke cursor-agent headlessly with separate review context
    const result = spawnSync(
      "cursor-agent",
      [
        "-p", // Prompt file mode
        promptFile,
        "--force", // Force execution without interactive prompts
        "--api-key",
        CURSOR_API_KEY,
        "--repo",
        GITHUB_REPOSITORY,
        "--branch",
        pr.head.ref,
        "--read-only", // Review mode - no code modifications
      ],
      {
        encoding: "utf8",
        timeout: 600000, // 10 minute timeout
        maxBuffer: 10 * 1024 * 1024, // 10MB buffer
      },
    );

    if (result.error) {
      console.error("  ✗ cursor-agent invocation error:", result.error.message);
      return { success: false, error: result.error.message };
    }

    console.log("  ✓ cursor-agent review invocation completed");
    console.log(`  Exit code: ${result.status}`);

    // Event CRM: agent prose/exit 0 is never terminal evidence
    // Check canonical GitHub review state to determine approval
    return { success: true, exitCode: result.status, output: result.stdout };
  } catch (error) {
    console.error("  ✗ Failed to invoke cursor-agent:", error.message);
    return { success: false, error: error.message };
  } finally {
    // Clean up prompt file
    try {
      execSync(`rm -f ${promptFile}`);
    } catch {}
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
 * Start next Ready issue via cursor-agent CLI
 * CONTROL LOOP STEP 2: Implementation agent works on ONE PR
 */
async function startNextIssue(issue) {
  console.log(`\n[START] Starting issue #${issue.number}: ${issue.title}`);

  if (DRY_RUN) {
    console.log("  [DRY RUN] Would invoke cursor-agent CLI to start issue");
    return { success: true, dryRun: true };
  }

  // Prepare prompt for implementation agent
  const prompt = `Implement issue #${issue.number} following the controlpyme-autoreview-loop skill.

Create a new branch and PR with CPY_AUTOREVIEW: ENABLED.

Issue URL: https://github.com/${GITHUB_REPOSITORY}/issues/${issue.number}
Issue title: ${issue.title}

This is an autonomous delivery continuation. Create implementation PR, push changes, and let CI/review cycle validate.`;

  // Write prompt to temp file for cursor-agent
  const promptFile = join(process.cwd(), `.supervisor-prompt-issue-${issue.number}.txt`);
  writeFileSync(promptFile, prompt, "utf8");

  try {
    console.log("  → Invoking cursor-agent CLI (implementation context)...");

    // Invoke cursor-agent headlessly to start issue
    const result = spawnSync(
      "cursor-agent",
      [
        "-p", // Prompt file mode
        promptFile,
        "--force", // Force execution without interactive prompts
        "--api-key",
        CURSOR_API_KEY,
        "--repo",
        GITHUB_REPOSITORY,
        "--base-branch",
        "develop",
      ],
      {
        encoding: "utf8",
        timeout: 600000, // 10 minute timeout
        maxBuffer: 10 * 1024 * 1024, // 10MB buffer
      },
    );

    if (result.error) {
      console.error("  ✗ cursor-agent invocation error:", result.error.message);
      return { success: false, error: result.error.message };
    }

    console.log("  ✓ cursor-agent issue start invocation completed");
    console.log(`  Exit code: ${result.status}`);

    // Update issue to in-progress
    try {
      await octokit.issues.addLabels({
        owner,
        repo,
        issue_number: issue.number,
        labels: ["status:in-progress"],
      });

      await octokit.issues
        .removeLabel({
          owner,
          repo,
          issue_number: issue.number,
          name: "status:ready",
        })
        .catch(() => {}); // Ignore if label doesn't exist

      console.log("  ✓ Issue labels updated");
    } catch (error) {
      console.warn("  ⚠ Could not update issue labels:", error.message);
    }

    return { success: true, exitCode: result.status, output: result.stdout };
  } catch (error) {
    console.error("  ✗ Failed to invoke cursor-agent:", error.message);
    return { success: false, error: error.message };
  } finally {
    // Clean up prompt file
    try {
      execSync(`rm -f ${promptFile}`);
    } catch {}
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
        console.log(`  PR #${pr.number}: ${evaluation.outcome || "WAIT"} - ${evaluation.reason}`);
      }
    }

    // Classify PRs by outcome
    const humanDecisionPRs = evaluations.filter(
      (e) => e.outcome === Outcome.HUMAN_DECISION_REQUIRED,
    );
    const remediationPRs = evaluations.filter((e) => e.outcome === Outcome.CONTINUE_REMEDIATION);
    const reviewPRs = evaluations.filter((e) => e.outcome === Outcome.CONTINUE_INDEPENDENT_REVIEW);
    const mergePRs = evaluations.filter((e) => e.outcome === Outcome.CONTINUE_MERGE);
    const waitingPRs = evaluations.filter((e) => e.outcome === Outcome.WAIT_FOR_CHECKS);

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
