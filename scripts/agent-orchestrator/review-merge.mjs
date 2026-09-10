/**
 * Exact-head Independent Review + auto-merge gates.
 */

export const REVIEW_DISPOSITIONS = /** @type {const} */ ([
  "PASS",
  "CHANGES_REQUIRED",
  "DECISION_REQUIRED",
]);

/**
 * @param {unknown} value
 * @returns {value is typeof REVIEW_DISPOSITIONS[number]}
 */
export function isReviewDisposition(value) {
  return REVIEW_DISPOSITIONS.includes(/** @type {any} */ (value));
}

/**
 * Parse structured review result from agent JSON output.
 * @param {string} raw
 * @param {string} expectedHeadSha
 */
export function parseReviewResult(raw, expectedHeadSha) {
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    // Allow a trailing JSON object in mixed agent output.
    const match = raw.match(/\{[\s\S]*"disposition"[\s\S]*\}/);
    if (!match) throw new Error("REVIEW_PARSE_ERROR: no JSON object with disposition");
    parsed = JSON.parse(match[0]);
  }

  const disposition = parsed.disposition ?? parsed.result?.disposition;
  const headSha = parsed.head_sha ?? parsed.headSha ?? parsed.result?.head_sha;
  if (!isReviewDisposition(disposition)) {
    throw new Error(`REVIEW_PARSE_ERROR: invalid disposition ${String(disposition)}`);
  }
  if (typeof headSha !== "string" || headSha.length < 7) {
    throw new Error("REVIEW_PARSE_ERROR: missing head_sha");
  }
  if (headSha !== expectedHeadSha) {
    return {
      disposition: /** @type {const} */ ("CHANGES_REQUIRED"),
      headSha,
      expectedHeadSha,
      stale: true,
      summary: `Review head_sha ${headSha} does not match expected ${expectedHeadSha}`,
      findings: parsed.findings ?? [],
    };
  }
  return {
    disposition,
    headSha,
    expectedHeadSha,
    stale: false,
    summary: String(parsed.summary ?? disposition),
    findings: Array.isArray(parsed.findings) ? parsed.findings : [],
  };
}

/**
 * A PASS recorded for SHA A must not authorize merge of SHA B.
 * @param {{ headSha: string, disposition: string } | null | undefined} review
 * @param {string} currentHeadSha
 */
export function isReviewCurrent(review, currentHeadSha) {
  if (!review) return false;
  return review.disposition === "PASS" && review.headSha === currentHeadSha;
}

/**
 * @param {{
 *   pr: {
 *     state: string,
 *     draft?: boolean,
 *     mergeable?: boolean | null,
 *     headRefName?: string,
 *     headSha: string,
 *     labels?: string[],
 *   },
 *   managedLabel: string,
 *   agentBranchPrefix: string,
 *   requiredContexts: string[],
 *   checkRuns: Array<{ name: string, headSha: string, conclusion: string | null, status: string }>,
 *   independentReview: { headSha: string, disposition: string } | null,
 *   remediationAttempts: number,
 *   maxRemediationAttempts: number,
 *   issueOpen: boolean,
 *   decisionRequired?: boolean,
 *   automationBlocked?: boolean,
 * }} input
 */
export function evaluateMergeGate(input) {
  const {
    pr,
    managedLabel,
    agentBranchPrefix,
    requiredContexts,
    checkRuns,
    independentReview,
    remediationAttempts,
    maxRemediationAttempts,
    issueOpen,
    decisionRequired = false,
    automationBlocked = false,
  } = input;

  if (pr.state !== "OPEN") return deny("PR_NOT_OPEN");
  if (pr.draft) return deny("PR_DRAFT");
  if (pr.mergeable === false) return deny("PR_NOT_MERGEABLE");
  if (!(pr.labels ?? []).includes(managedLabel)) return deny("PR_NOT_MANAGED");
  if (!(pr.headRefName ?? "").startsWith(agentBranchPrefix)) return deny("PR_NOT_AGENT_BRANCH");
  if (!issueOpen) return deny("ISSUE_NOT_OPEN");
  if (decisionRequired) return deny("DECISION_REQUIRED");
  if (automationBlocked) return deny("AUTOMATION_BLOCKED");
  if (remediationAttempts > maxRemediationAttempts) return deny("REMEDIATION_EXHAUSTED");

  if (!isReviewCurrent(independentReview, pr.headSha)) {
    return deny("STALE_OR_MISSING_INDEPENDENT_REVIEW");
  }

  for (const name of requiredContexts) {
    const matches = checkRuns.filter((run) => run.name === name && run.headSha === pr.headSha);
    if (matches.length === 0) return deny(`CHECK_MISSING:${name}`);
    const ok = matches.some(
      (run) =>
        run.status === "completed" &&
        (run.conclusion === "success" || run.conclusion === "neutral"),
    );
    // Independent Review must be success (PASS), not merely neutral.
    if (name === "Independent Review") {
      const pass = matches.some(
        (run) => run.status === "completed" && run.conclusion === "success",
      );
      if (!pass) return deny("INDEPENDENT_REVIEW_NOT_SUCCESS");
      continue;
    }
    if (!ok) return deny(`CHECK_NOT_GREEN:${name}`);
  }

  return { ok: true, reason: "MERGE_GATE_OK", headSha: pr.headSha };
}

/**
 * Detect head drift between gate evaluation and merge action.
 * @param {string} verifiedSha
 * @param {string} liveHeadSha
 */
export function assertNoHeadDrift(verifiedSha, liveHeadSha) {
  if (verifiedSha !== liveHeadSha) {
    throw new Error(`HEAD_DRIFT: verified=${verifiedSha} live=${liveHeadSha}`);
  }
}

/**
 * @param {string} reason
 */
function deny(reason) {
  return { ok: false, reason };
}

/**
 * Map review disposition to GitHub check conclusion.
 * @param {typeof REVIEW_DISPOSITIONS[number]} disposition
 */
export function dispositionToCheckConclusion(disposition) {
  if (disposition === "PASS") return "success";
  if (disposition === "CHANGES_REQUIRED") return "failure";
  return "neutral"; // DECISION_REQUIRED — visible stop, not a green merge signal
}
