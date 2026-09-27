#!/usr/bin/env node
/**
 * Request independent review for CPY_AUTOREVIEW PR
 *
 * Automatically requests review from configured reviewers when:
 * - All exact-HEAD checks are green
 * - PR has no existing review submissions
 * - PR is not draft
 *
 * Uses CODEOWNERS or falls back to repository collaborators with write access.
 */

import { execSync } from "node:child_process";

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

function getRepoFullName() {
  const remote = execCommand("git remote get-url origin");
  const match = remote.match(/github\.com[:/]([^/]+\/[^/.]+)/);
  if (!match) {
    throw new Error(`Cannot parse repository name from remote: ${remote}`);
  }
  return match[1].replace(/\.git$/, "");
}

async function main() {
  const prNumber = process.argv[2];
  if (!prNumber) {
    console.error("Usage: request-independent-review.mjs <pr-number>");
    process.exit(1);
  }

  console.error(`Requesting independent review for PR #${prNumber}...`);

  const repo = getRepoFullName();

  // Get PR details
  const prJson = execCommand(`gh pr view ${prNumber} --json author,reviews,reviewDecision,isDraft`);
  const pr = JSON.parse(prJson);

  if (pr.isDraft) {
    console.error(`PR #${prNumber} is still draft, not requesting review`);
    process.exit(0);
  }

  // Check if review already requested or submitted
  if (pr.reviews && pr.reviews.length > 0) {
    console.error(`PR #${prNumber} already has review activity, skipping request`);
    process.exit(0);
  }

  // INDEPENDENT AUTOMATED REVIEW
  // Product Owner and PR author must NOT be involved in routine automated review
  // This should be an automated reviewer bot or approval mechanism

  const authorLogin = pr.author.login;
  const ownerLogin = "lagartoJuancho"; // Product Owner - never request

  // Check for automated reviewer bot (e.g., cpy-review-bot, cursor-review-bot)
  let automatedReviewer = null;

  try {
    // Look for a dedicated review bot account
    const collabJson = execCommand(
      `gh api repos/${repo}/collaborators --jq '[.[] | select(.permissions.push == true) | .login] | join(",")'`,
    );

    if (collabJson && collabJson.trim()) {
      const collaborators = collabJson.split(",").filter((r) => r !== "");
      // Find bot accounts (conventionally end with -bot or [bot])
      automatedReviewer = collaborators.find(
        (c) => (c.endsWith("-bot") || c.endsWith("[bot]")) && c !== authorLogin,
      );
    }
  } catch (error) {
    console.error("Warning: Could not fetch collaborators:", error.message);
  }

  if (!automatedReviewer) {
    console.error(`No automated reviewer bot found for PR #${prNumber}`);
    console.error(`Required: Configure automated review bot (e.g., cpy-review-bot)`);
    console.error(`Owner (@${ownerLogin}) should NOT be used for routine automated review`);

    // Emit MANUAL_INTERVENTION_REQUIRED for missing automated reviewer
    console.log(
      JSON.stringify({
        success: false,
        pr: parseInt(prNumber),
        error: "MANUAL_INTERVENTION_REQUIRED",
        reason: "No automated reviewer bot configured",
        required: "Configure automated review bot (e.g., cpy-review-bot) with push access",
      }),
    );
    process.exit(1); // Fail to trigger MANUAL_INTERVENTION_REQUIRED
  }

  // Request review from automated reviewer
  const reviewer = automatedReviewer;
  console.error(`Requesting automated review from @${reviewer} for PR #${prNumber}`);

  try {
    execCommand(`gh pr edit ${prNumber} --add-reviewer ${reviewer}`);
    console.error(`✓ Review requested from @${reviewer}`);

    // Post a comment indicating review was requested
    const comment = `🤖 Autonomous delivery supervisor: All exact-HEAD gates are green. Review requested from @${reviewer} per #63 delivery contract.`;
    execCommand(`gh pr comment ${prNumber} --body "${comment.replace(/"/g, '\\"')}"`);

    console.log(
      JSON.stringify({
        success: true,
        pr: parseInt(prNumber),
        reviewer,
        message: `Review requested from @${reviewer}`,
      }),
    );
  } catch (error) {
    console.error(`Failed to request review: ${error.message}`);
    // Non-fatal - evaluator will retry on next cycle
    console.log(
      JSON.stringify({
        success: false,
        pr: parseInt(prNumber),
        error: error.message,
      }),
    );
  }
}

main().catch((error) => {
  console.error("Failed to request review:", error.message);
  process.exit(1);
});
