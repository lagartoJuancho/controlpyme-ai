/**
 * Remediation attempt accounting (fail-closed at max).
 */

export const AUTOMATION_BLOCKED = "AUTOMATION_BLOCKED";
export const EVIDENCE_MARKER_PREFIX = "<!-- cpy-agent:evidence";

/**
 * @param {number} currentAttempts
 * @param {number} maxAttempts
 */
export function nextRemediationAttempt(currentAttempts, maxAttempts) {
  const next = currentAttempts + 1;
  if (currentAttempts >= maxAttempts) {
    return {
      ok: false,
      status: AUTOMATION_BLOCKED,
      attempts: currentAttempts,
      reason: `Remediation exhausted at ${currentAttempts}/${maxAttempts}`,
    };
  }
  return {
    ok: true,
    status: "REMEDIATE",
    attempts: next,
    reason: `Remediation attempt ${next}/${maxAttempts}`,
  };
}

/**
 * @param {'PASS' | 'CHANGES_REQUIRED' | 'DECISION_REQUIRED'} disposition
 * @param {number} currentAttempts
 * @param {number} maxAttempts
 */
export function planAfterReview(disposition, currentAttempts, maxAttempts) {
  if (disposition === "PASS") {
    return { action: "MERGE_ELIGIBLE", attempts: currentAttempts, status: null };
  }
  if (disposition === "DECISION_REQUIRED") {
    return {
      action: "STOP",
      attempts: currentAttempts,
      status: "DECISION_REQUIRED",
      reason: "Material decision required; no auto-remediation or merge",
    };
  }
  const rem = nextRemediationAttempt(currentAttempts, maxAttempts);
  if (!rem.ok) {
    return {
      action: "STOP",
      attempts: rem.attempts,
      status: AUTOMATION_BLOCKED,
      reason: rem.reason,
    };
  }
  return {
    action: "REMEDIATE",
    attempts: rem.attempts,
    status: null,
    reason: rem.reason,
  };
}

/**
 * Idempotent evidence comment body (stable marker for upsert).
 * @param {Record<string, unknown>} evidence
 */
export function renderEvidenceComment(evidence) {
  const marker = `${EVIDENCE_MARKER_PREFIX}:${String(evidence.kind ?? "update")} -->`;
  const lines = [
    marker,
    "## Agent orchestration evidence",
    "",
    "```json",
    JSON.stringify(sanitizeEvidence(evidence), null, 2),
    "```",
    "",
    "_Secret values are never included. `cursorApiKeyPresent` is boolean-only._",
  ];
  return lines.join("\n");
}

/**
 * @param {Record<string, unknown>} evidence
 */
export function sanitizeEvidence(evidence) {
  const out = { ...evidence };
  for (const key of Object.keys(out)) {
    const lower = key.toLowerCase();
    if (lower.includes("api_key") || lower.includes("secret") || lower.includes("token")) {
      if (typeof out[key] === "boolean") continue;
      out[key] = typeof out[key] === "string" && out[key].length > 0 ? true : false;
    }
  }
  if ("CURSOR_API_KEY" in out) out.CURSOR_API_KEY = Boolean(out.CURSOR_API_KEY);
  return out;
}

/**
 * @param {string} body
 * @param {string} kind
 */
export function isEvidenceComment(body, kind) {
  return body.includes(`${EVIDENCE_MARKER_PREFIX}:${kind} -->`);
}

/**
 * Read remediation attempts from PR labels `automation:remediation-N`.
 * @param {string[]} labels
 */
export function remediationAttemptsFromLabels(labels) {
  let max = 0;
  for (const label of labels) {
    const match = label.match(/^automation:remediation-(\d+)$/);
    if (match) max = Math.max(max, Number(match[1]));
  }
  return max;
}

/**
 * @param {number} attempts
 */
export function remediationLabel(attempts) {
  return `automation:remediation-${attempts}`;
}
