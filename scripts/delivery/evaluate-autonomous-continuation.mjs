#!/usr/bin/env node
/**
 * Autonomous delivery continuation evaluator
 *
 * Inspects canonical GitHub/repository state after agent execution and determines:
 * - CONTINUE_NEXT_ISSUE: agent completed successfully, next eligible issue available
 * - REMEDIATE_PR: CI failed or review requested changes on current PR
 * - AWAIT_REVIEW: PR is ready and awaiting exact-HEAD approval
 * - MERGE_READY: PR has exact-HEAD approval and passes all checks
 * - MANUAL_INTERVENTION_REQUIRED: genuine blocker requiring human decision
 * - COMPLETE: no eligible work remains
 */

import { execSync } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

const CANONICAL_BRANCH = "develop";
const MAX_REMEDIATION_ATTEMPTS = 3;

/**
 * @typedef {Object} ContinuationDecision
 * @property {'CONTINUE_NEXT_ISSUE' | 'REMEDIATE_PR' | 'AWAIT_CHECKS' | 'AWAIT_REVIEW' | 'PROMOTE_READY' | 'MERGE_READY' | 'MANUAL_INTERVENTION_REQUIRED' | 'COMPLETE'} action
 * @property {string} reason
 * @property {Object} context
 */

async function main() {
  console.error("Evaluating autonomous delivery state...");

  const state = await inspectCanonicalState();
  const decision = evaluateNextAction(state);

  // Output ONLY valid JSON to stdout (scripts/workflows parse this)
  console.log(JSON.stringify(decision, null, 2));
  process.exit(0);
}

async function inspectCanonicalState() {
  const state = {
    currentBranch: execCommand("git branch --show-current").trim(),
    isOnCanonical: false,
    activePRs: [],
    readyIssues: [],
    timestamp: new Date().toISOString(),
  };

  state.isOnCanonical = state.currentBranch === CANONICAL_BRANCH;

  // Find active CPY_AUTOREVIEW PRs
  try {
    // Query PRs without statusCheckRollup (requires extra permissions)
    const prsJson = execCommand(
      `gh pr list --json number,title,headRefName,state,isDraft,reviews,mergeable --limit 50`,
    );

    if (!prsJson || prsJson.trim() === "") {
      console.error("Warning: gh pr list returned empty response");
      // Empty response is acceptable (no PRs exist), but log it
    } else {
      const allPRs = JSON.parse(prsJson);

      for (const pr of allPRs) {
        const prBody = execCommand(`gh pr view ${pr.number} --json body --jq '.body'`);
        if (prBody.includes("CPY_AUTOREVIEW: ENABLED")) {
          // Fetch exact-HEAD checks using REST API (permission-compatible)
          let checks = [];
          let headSha = "";
          try {
            // Get PR head SHA for exact-HEAD check query
            headSha = execCommand(`gh pr view ${pr.number} --json headRefOid --jq '.headRefOid'`);

            if (!headSha || headSha.trim() === "") {
              throw new Error("Could not determine PR head SHA");
            }

            // Use REST API to get check runs for exact HEAD (no GraphQL permissions required)
            const checksOutput = execCommand(
              `gh api repos/${getRepoFullName()}/commits/${headSha}/check-runs --jq '.check_runs'`,
            );

            if (checksOutput && checksOutput.trim() !== "") {
              const parsedChecks = JSON.parse(checksOutput);
              // Filter out supervisor's own check runs (not gates to validate)
              const supervisorChecks = [
                "Evaluate Delivery State",
                "Execute Autonomous Action",
                "Chain Next Continuation",
              ];
              const filteredChecks = parsedChecks.filter((c) => !supervisorChecks.includes(c.name));
              // Map REST API format (status: queued/in_progress/completed, conclusion: success/failure/etc)
              checks = filteredChecks.map((c) => ({
                name: c.name,
                status: c.status.toUpperCase(),
                conclusion: c.conclusion ? c.conclusion.toUpperCase() : null,
              }));
            }
          } catch (error) {
            // FAIL CLOSED: Cannot evaluate without exact-HEAD check data
            console.error(`FATAL: Could not fetch checks for PR #${pr.number}:`, error.message);
            console.error("Cannot evaluate delivery state without exact-HEAD check data");
            process.exit(1);
          }

          // Fetch reviews with commit SHA info
          let detailedReviews = [];
          try {
            const reviewsJson = execCommand(
              `gh api repos/${getRepoFullName()}/pulls/${pr.number}/reviews --jq '.'`,
            );
            if (reviewsJson && reviewsJson.trim() !== "") {
              const allReviews = JSON.parse(reviewsJson);
              detailedReviews = allReviews.map((r) => ({
                state: r.state,
                commit_id: r.commit_id,
                submitted_at: r.submitted_at,
                user: r.user ? r.user.login : null,
              }));
            }
          } catch (error) {
            console.error(
              `Warning: Could not fetch detailed reviews for PR #${pr.number}:`,
              error.message,
            );
            detailedReviews = pr.reviews || [];
          }

          state.activePRs.push({
            number: pr.number,
            title: pr.title,
            branch: pr.headRefName,
            headSha: headSha,
            state: pr.state,
            isDraft: pr.isDraft,
            reviews: detailedReviews,
            checks: checks,
            mergeable: pr.mergeable,
            url: `https://github.com/${getRepoFullName()}/pull/${pr.number}`,
          });
        }
      }
    }
  } catch (error) {
    // FAIL CLOSED: GitHub state query failure must NOT be converted to success
    console.error("FATAL: Failed to list PRs:", error.message);
    console.error("Cannot evaluate delivery state without GitHub API access");
    process.exit(1);
  }

  // Find Ready issues from GitHub
  try {
    const issuesJson = execCommand(
      `gh issue list --state open --json number,title,labels,assignees --limit 100`,
    );

    if (!issuesJson || issuesJson.trim() === "") {
      console.error("Warning: gh issue list returned empty response");
    } else {
      const allIssues = JSON.parse(issuesJson);

      for (const issue of allIssues) {
        const labels = issue.labels.map((l) => l.name);
        const isReady = labels.includes("status:ready") || labels.includes("Ready");
        const isBlocked = labels.some((l) => l.includes("blocked") || l.includes("needs:"));

        if (isReady && !isBlocked) {
          // Check if there's already a PR for this issue
          const hasPR = state.activePRs.some(
            (pr) => pr.title.includes(`#${issue.number}`) || pr.title.includes(issue.title),
          );

          if (!hasPR) {
            state.readyIssues.push({
              number: issue.number,
              title: issue.title,
              labels,
              url: `https://github.com/${getRepoFullName()}/issues/${issue.number}`,
            });
          }
        }
      }
    }
  } catch (error) {
    // FAIL CLOSED: GitHub state query failure must NOT be converted to success
    console.error("FATAL: Failed to list issues:", error.message);
    console.error("Cannot evaluate delivery state without GitHub API access");
    process.exit(1);
  }

  return state;
}

function evaluateNextAction(state) {
  // Priority 1: Handle active PRs
  for (const pr of state.activePRs) {
    // Check if PR has merge conflicts (must be resolved before any other evaluation)
    if (pr.mergeable === "CONFLICTING") {
      const attempts = countRemediationAttempts(pr.number);
      if (attempts >= MAX_REMEDIATION_ATTEMPTS) {
        return {
          action: "MANUAL_INTERVENTION_REQUIRED",
          reason: `PR #${pr.number} has persistent merge conflicts after ${attempts} remediation attempts`,
          context: {
            pr: pr.number,
            conflictState: "CONFLICTING",
            attempts,
          },
        };
      }

      return {
        action: "REMEDIATE_PR",
        reason: `PR #${pr.number} has merge conflicts with ${CANONICAL_BRANCH}`,
        context: {
          pr: pr.number,
          branch: pr.branch,
          conflictState: "CONFLICTING",
          attempts,
        },
      };
    }

    // Check if PR has failing checks
    const failingChecks = pr.checks.filter(
      (c) =>
        c.conclusion === "FAILURE" || c.conclusion === "TIMED_OUT" || c.conclusion === "CANCELLED",
    );
    const pendingChecks = pr.checks.filter(
      (c) => c.status === "IN_PROGRESS" || c.status === "QUEUED" || c.status === "PENDING",
    );

    if (failingChecks.length > 0) {
      // Check remediation attempt count
      const attempts = countRemediationAttempts(pr.number);
      if (attempts >= MAX_REMEDIATION_ATTEMPTS) {
        return {
          action: "MANUAL_INTERVENTION_REQUIRED",
          reason: `PR #${pr.number} has failing checks after ${attempts} remediation attempts`,
          context: {
            pr: pr.number,
            failingChecks: failingChecks.map((c) => c.name),
            attempts,
          },
        };
      }

      return {
        action: "REMEDIATE_PR",
        reason: `PR #${pr.number} has failing checks, remediation needed`,
        context: {
          pr: pr.number,
          branch: pr.branch,
          failingChecks: failingChecks.map((c) => c.name),
          attempts,
        },
      };
    }

    // Check for review changes requested
    const changesRequested = pr.reviews.some((r) => r.state === "CHANGES_REQUESTED");
    if (changesRequested) {
      const attempts = countRemediationAttempts(pr.number);
      if (attempts >= MAX_REMEDIATION_ATTEMPTS) {
        return {
          action: "MANUAL_INTERVENTION_REQUIRED",
          reason: `PR #${pr.number} has requested changes after ${attempts} remediation attempts`,
          context: {
            pr: pr.number,
            attempts,
          },
        };
      }

      return {
        action: "REMEDIATE_PR",
        reason: `PR #${pr.number} has requested changes from review`,
        context: {
          pr: pr.number,
          branch: pr.branch,
          attempts,
        },
      };
    }

    // Classify check status
    const allChecksPassed =
      pr.checks.length > 0 &&
      pr.checks.every(
        (c) =>
          c.conclusion === "SUCCESS" || c.conclusion === "SKIPPED" || c.conclusion === "NEUTRAL",
      );

    // If checks are pending, schedule re-evaluation (non-terminal state)
    // NEVER return COMPLETE for "waiting" - COMPLETE means delivery scope is done
    if (pendingChecks.length > 0) {
      return {
        action: "AWAIT_CHECKS",
        reason: `PR #${pr.number} has ${pendingChecks.length} checks still running - will re-evaluate when complete`,
        context: {
          pr: pr.number,
          branch: pr.branch,
          pendingChecks: pendingChecks.map((c) => c.name),
        },
      };
    }

    // Draft promotion: implementation-complete CPY_AUTOREVIEW drafts become ready for review
    if (pr.isDraft) {
      // If implementation is complete (all checks green, no pending, no conflicts, no changes requested)
      // then promote to ready for review
      if (
        allChecksPassed &&
        pendingChecks.length === 0 &&
        pr.mergeable !== "CONFLICTING" &&
        !changesRequested
      ) {
        return {
          action: "PROMOTE_READY",
          reason: `PR #${pr.number} is an implementation-complete CPY_AUTOREVIEW draft - promoting to ready for review`,
          context: {
            pr: pr.number,
            branch: pr.branch,
            url: pr.url,
            headSha: pr.headSha,
          },
        };
      }

      // Draft with incomplete work should continue implementation
      // (This will trigger REMEDIATE_PR if there are actual issues, or AWAIT_CHECKS if checks are pending)
      // For now, if we reach here with a draft, it means implementation may still be in progress
      // Do not promote incomplete drafts
      console.log(
        `PR #${pr.number} is draft but not ready for promotion - continuing implementation`,
      );
    }

    // Check if PR has exact-HEAD approval (reject stale reviews)
    const exactHeadApproval = pr.reviews.some(
      (r) => r.state === "APPROVED" && r.commit_id === pr.headSha,
    );

    if (
      exactHeadApproval &&
      allChecksPassed &&
      pendingChecks.length === 0 &&
      pr.mergeable !== "CONFLICTING"
    ) {
      return {
        action: "MERGE_READY",
        reason: `PR #${pr.number} has exact-HEAD approval (SHA: ${pr.headSha.substring(0, 7)}) and all checks passed`,
        context: {
          pr: pr.number,
          branch: pr.branch,
          url: pr.url,
        },
      };
    }

    // All checks complete - now we can request review if needed
    if (!exactHeadApproval) {
      // Only request review if all required checks are green
      if (!allChecksPassed) {
        // Checks failed but we already handled that above - this shouldn't happen
        console.error(`Warning: PR #${pr.number} reached review check with non-green checks`);
      }

      const hasStaleApproval = pr.reviews.some(
        (r) => r.state === "APPROVED" && r.commit_id !== pr.headSha,
      );
      const reason = hasStaleApproval
        ? `PR #${pr.number} has stale approval - new commits require fresh review (current HEAD: ${pr.headSha.substring(0, 7)})`
        : `PR #${pr.number} is awaiting review approval`;

      return {
        action: "AWAIT_REVIEW",
        reason,
        context: {
          pr: pr.number,
          url: pr.url,
        },
      };
    }
  }

  // Priority 2: Start next ready issue
  if (state.readyIssues.length > 0) {
    const nextIssue = state.readyIssues[0]; // Take first ready issue
    return {
      action: "CONTINUE_NEXT_ISSUE",
      reason: `Next ready issue #${nextIssue.number} available for implementation`,
      context: {
        issue: nextIssue.number,
        title: nextIssue.title,
        url: nextIssue.url,
      },
    };
  }

  // No work remaining
  return {
    action: "COMPLETE",
    reason: "No active PRs or ready issues found",
    context: {
      activePRs: state.activePRs.length,
      readyIssues: state.readyIssues.length,
    },
  };
}

function countRemediationAttempts(prNumber) {
  try {
    // Count commits on the PR branch that mention "remediate" or "fix"
    const commits = execCommand(
      `gh pr view ${prNumber} --json commits --jq '.commits[].messageHeadline'
    `,
    );
    const remediationCommits = commits
      .split("\n")
      .filter(
        (msg) =>
          msg.toLowerCase().includes("remediate") ||
          msg.toLowerCase().includes("fix ci") ||
          msg.toLowerCase().includes("fix review") ||
          msg.toLowerCase().includes("address review"),
      );
    return remediationCommits.length;
  } catch {
    return 0;
  }
}

function getRepoFullName() {
  try {
    const remote = execCommand("git remote get-url origin").trim();
    const match = remote.match(/github\.com[:/](.+?)(?:\.git)?$/);
    return match ? match[1] : "lagartoJuancho/controlpyme-ai";
  } catch {
    return "lagartoJuancho/controlpyme-ai";
  }
}

function execCommand(cmd) {
  try {
    return execSync(cmd, { encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] }).trim();
  } catch (error) {
    const stderr = error.stderr ? error.stderr.toString() : "";
    const stdout = error.stdout ? error.stdout.toString() : "";
    throw new Error(
      `Command failed: ${cmd}\nExit code: ${error.status}\nStderr: ${stderr}\nStdout: ${stdout}`,
    );
  }
}

main().catch((error) => {
  console.error("Evaluation failed:", error);
  process.exit(1);
});
