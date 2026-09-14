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
 * Resolve the single issue explicitly linked by a managed PR body.
 * Auto-merge must fail closed when linkage is absent or ambiguous.
 *
 * @param {unknown} body
 * @returns {number}
 */
export function linkedIssueNumberFromPrBody(body) {
  if (typeof body !== "string") {
    throw new Error("LINKED_ISSUE_ERROR: PR body must be a string");
  }

  const matches = [...body.matchAll(/\bCloses[ \t]+#([1-9][0-9]*)\b/gi)];
  if (matches.length !== 1) {
    throw new Error(
      `LINKED_ISSUE_ERROR: expected exactly one 'Closes #N' reference, found ${matches.length}`,
    );
  }

  const issueNumber = Number(matches[0]?.[1]);
  if (!Number.isSafeInteger(issueNumber) || issueNumber <= 0) {
    throw new Error("LINKED_ISSUE_ERROR: invalid linked issue number");
  }
  return issueNumber;
}

/** @param {unknown} value */
function isObjectRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** @param {Record<string, unknown>} value */
function looksLikeReviewObject(value) {
  return "disposition" in value || "head_sha" in value || "headSha" in value;
}

/**
 * Parse a string that must contain one structured review object, either as raw JSON
 * or inside exactly one Markdown code fence. Free-form PASS/FAIL prose is never authority.
 * Uses indexOf/slicing rather than arbitrary-input greedy regexes.
 *
 * @param {string} text
 * @returns {Record<string, unknown>}
 */
function parseStructuredReviewString(text) {
  const trimmed = text.trim();
  if (trimmed.length === 0) {
    throw new Error("REVIEW_PARSE_ERROR: empty structured review payload");
  }

  try {
    const direct = JSON.parse(trimmed);
    if (!isObjectRecord(direct)) {
      throw new Error("REVIEW_PARSE_ERROR: structured review payload must be a JSON object");
    }
    return direct;
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("REVIEW_PARSE_ERROR:")) {
      throw error;
    }
  }

  const openFence = trimmed.indexOf("```");
  if (openFence === -1) {
    throw new Error("REVIEW_PARSE_ERROR: no structured JSON review object");
  }

  const openingLineEnd = trimmed.indexOf("\n", openFence + 3);
  if (openingLineEnd === -1) {
    throw new Error("REVIEW_PARSE_ERROR: unterminated review code fence");
  }

  const language = trimmed
    .slice(openFence + 3, openingLineEnd)
    .trim()
    .toLowerCase();
  if (language !== "" && language !== "json") {
    throw new Error(`REVIEW_PARSE_ERROR: unsupported review code fence language ${language}`);
  }

  const closeFence = trimmed.indexOf("```", openingLineEnd + 1);
  if (closeFence === -1) {
    throw new Error("REVIEW_PARSE_ERROR: unterminated review code fence");
  }
  if (trimmed.indexOf("```", closeFence + 3) !== -1) {
    throw new Error("REVIEW_PARSE_ERROR: ambiguous multiple review code fences");
  }

  const fencedPayload = trimmed.slice(openingLineEnd + 1, closeFence).trim();
  let parsed;
  try {
    parsed = JSON.parse(fencedPayload);
  } catch {
    throw new Error("REVIEW_PARSE_ERROR: fenced review payload is not valid JSON");
  }
  if (!isObjectRecord(parsed)) {
    throw new Error("REVIEW_PARSE_ERROR: fenced review payload must be a JSON object");
  }
  return parsed;
}

/**
 * Normalize the pinned Cursor CLI JSON envelope into one authoritative review object.
 * Direct structured objects remain supported for tests/compatibility. If Cursor wraps
 * the assistant response in `result`, that field must itself be an object or a string
 * containing structured JSON. We never infer a disposition from prose.
 *
 * @param {string} raw
 * @returns {Record<string, unknown>}
 */
function extractReviewObject(raw) {
  let outer;
  try {
    outer = JSON.parse(raw);
  } catch {
    return parseStructuredReviewString(raw);
  }

  if (!isObjectRecord(outer)) {
    throw new Error("REVIEW_PARSE_ERROR: Cursor output must be a JSON object");
  }

  if (looksLikeReviewObject(outer)) {
    return outer;
  }

  const result = outer.result;
  if (isObjectRecord(result)) {
    return result;
  }
  if (typeof result === "string") {
    return parseStructuredReviewString(result);
  }

  throw new Error("REVIEW_PARSE_ERROR: Cursor JSON envelope has no structured review result");
}

/**
 * Parse structured review result from agent JSON output.
 * @param {string} raw
 * @param {string} expectedHeadSha
 */
export function parseReviewResult(raw, expectedHeadSha) {
  const parsed = extractReviewObject(raw);

  const disposition = parsed.disposition;
  const headSha = parsed.head_sha ?? parsed.headSha;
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
      findings: Array.isArray(parsed.findings) ? parsed.findings : [],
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
