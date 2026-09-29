import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { REVIEW_ARTIFACT_FILE, REVIEW_RESULTS } from "./constants.mjs";
import { redact } from "./redact.mjs";

export function buildReviewPrompt({ issue, repo, branch, headSha, prNumber }) {
  const labels = (issue.labels || []).join(", ") || "(none)";
  return [
    "ControlPyme Delivery v2 independent reviewer.",
    "",
    "You are a separate reviewer context from the implementer.",
    "Do not modify any files.",
    "Do not push, commit, create PRs, merge, or run workflows.",
    "Evaluate the exact SHA only.",
    "",
    `Repository: ${repo}`,
    `Branch: ${branch}`,
    `PR: #${prNumber}`,
    `Exact HEAD SHA: ${headSha}`,
    `Issue: #${issue.number} ${issue.title}`,
    `Labels: ${labels}`,
    "",
    "## Checklist",
    "- Scope matches the issue and does not invent product/financial/architecture decisions.",
    "- Acceptance criteria are covered.",
    "- Cited baseline references are respected.",
    "- Required tests exist and are not weakened.",
    "- quality/requirements-map.yml is updated when normative coverage changed.",
    "- No over-declaration of Done, coverage, or financial semantics.",
    "- economic event != document != money movement is preserved.",
    "",
    "## Required output",
    "Return exactly one final decision line:",
    "REVIEW_RESULT: APPROVE",
    "or REVIEW_RESULT: CHANGES_REQUIRED",
    "or REVIEW_RESULT: HUMAN_REQUIRED",
    "",
    "Then list findings as bullet points.",
    "",
    "## Issue specification",
    "```text",
    String(issue.body || ""),
    "```",
    "",
  ].join("\n");
}

export function parseReviewOutput(text) {
  const value = String(text || "");
  const match = value.match(/REVIEW_RESULT:\s*(APPROVE|CHANGES_REQUIRED|HUMAN_REQUIRED)/i);
  if (!match) {
    return {
      ok: false,
      result: "HUMAN_REQUIRED",
      findings: ["reviewer output missing REVIEW_RESULT"],
    };
  }
  const result = match[1].toUpperCase();
  if (!REVIEW_RESULTS.includes(result)) {
    return {
      ok: false,
      result: "HUMAN_REQUIRED",
      findings: [`unknown review result ${result}`],
    };
  }
  const findings = value
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.startsWith("- ") || line.startsWith("* "))
    .map((line) => line.replace(/^[-*]\s+/, ""))
    .filter(Boolean);
  return { ok: true, result, findings };
}

export function writeReviewArtifact(root, payload) {
  const file = join(root, REVIEW_ARTIFACT_FILE);
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  writeFileSync(file, `${JSON.stringify(payload, null, 2)}\n`, {
    encoding: "utf8",
    mode: 0o600,
  });
  return file;
}

/**
 * Independent review bound to exact SHA. Never mutates the worktree.
 */
export async function runIndependentReview({ state, issue, options, deps }) {
  const sha = state.publishedHeadSha;
  if (!sha) return { ok: false, block: true, reason: "publishedHeadSha missing for review" };
  if (state.reviewResult === "APPROVE" && state.reviewedSha === sha) {
    return { ok: true, result: "APPROVE", reused: true, findings: state.reviewFindings || [] };
  }
  if (state.reviewedSha && state.reviewedSha !== sha) {
    state.reviewResult = null;
    state.reviewFindings = null;
  }

  if (typeof deps.git?.materializeDetachedWorktree !== "function") {
    return { ok: false, block: true, reason: "exact SHA review checkout is unavailable" };
  }
  const tree = await deps.git.materializeDetachedWorktree(sha);
  if (!tree?.ok || tree.sha !== sha || typeof tree.path !== "string") {
    return {
      ok: false,
      block: true,
      reason: tree?.message || "could not materialize the published SHA for review",
    };
  }

  let reviewed;
  let cleanup = { ok: false, message: "review worktree was not removed" };
  try {
    reviewed = await deps.reviewer({
      issue,
      branch: state.branch,
      headSha: sha,
      prNumber: state.prNumber,
      timeoutMs: options.cursorTimeoutMs,
      reviewRoot: tree.path,
      reviewFiles: Array.isArray(tree.files) ? tree.files : [],
    });
  } finally {
    if (typeof deps.git.removeWorktree === "function") {
      cleanup = await deps.git.removeWorktree(tree.path);
    }
  }
  if (!cleanup?.ok) {
    return {
      ok: false,
      block: true,
      reason: cleanup?.message || "review worktree cleanup failed",
    };
  }

  if (!reviewed?.ok && reviewed?.block) {
    return { ok: false, block: true, reason: reviewed.reason || "reviewer blocked" };
  }

  const parsed =
    reviewed?.result && REVIEW_RESULTS.includes(reviewed.result)
      ? {
          ok: true,
          result: reviewed.result,
          findings: Array.isArray(reviewed.findings) ? reviewed.findings : [],
        }
      : parseReviewOutput(reviewed?.output || "");

  state.reviewedSha = sha;
  state.reviewResult = parsed.result;
  state.reviewFindings = parsed.findings.map((item) => redact(item)).slice(0, 50);
  state.timestamps.reviewedAt = deps.now();

  if (typeof deps.writeReviewArtifact === "function") {
    deps.writeReviewArtifact({
      sha,
      result: state.reviewResult,
      findings: state.reviewFindings,
      prNumber: state.prNumber,
      issueNumber: issue.number,
      reviewedAt: state.timestamps.reviewedAt,
    });
  }

  return {
    ok: true,
    result: state.reviewResult,
    findings: state.reviewFindings,
    reused: false,
  };
}
