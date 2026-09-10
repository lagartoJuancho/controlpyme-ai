/**
 * Explicit workflow_dispatch chaining helpers.
 * GITHUB_TOKEN does not reliably continue chains via pull_request/check_run/closed events.
 */

export const DISPATCH_CHAIN = Object.freeze({
  afterImplement: "agent-review.yml",
  afterReviewPass: "agent-merge.yml",
  afterReviewChangesRequired: "agent-implement.yml",
  afterMerge: "agent-continue.yml",
  afterContinue: "agent-implement.yml",
});

/**
 * @param {'after-implement' | 'after-review-pass' | 'after-review-changes' | 'after-merge' | 'after-continue'} stage
 * @param {Record<string, string>} fields
 */
export function buildWorkflowDispatch(stage, fields) {
  switch (stage) {
    case "after-implement":
      return {
        workflow: DISPATCH_CHAIN.afterImplement,
        fields: {
          pr_number: String(fields.pr_number),
          head_sha: String(fields.head_sha),
        },
      };
    case "after-review-pass":
      return {
        workflow: DISPATCH_CHAIN.afterReviewPass,
        fields: { pr_number: String(fields.pr_number) },
      };
    case "after-review-changes":
      return {
        workflow: DISPATCH_CHAIN.afterReviewChangesRequired,
        fields: {
          issue_number: String(fields.issue_number),
          mode: "remediate",
          pr_number: String(fields.pr_number),
          findings_json: fields.findings_json ?? "[]",
        },
      };
    case "after-merge":
      return {
        workflow: DISPATCH_CHAIN.afterMerge,
        fields: { reason: fields.reason ?? "post-merge" },
      };
    case "after-continue":
      return {
        workflow: DISPATCH_CHAIN.afterContinue,
        fields: {
          issue_number: String(fields.issue_number),
          mode: fields.mode ?? "implement",
        },
      };
    default:
      throw new Error(`Unknown dispatch stage: ${String(stage)}`);
  }
}

/**
 * After implement/remediate push, always dispatch review with exact HEAD.
 * @param {{ pr_number: string|number, head_sha: string }} input
 */
export function dispatchAfterImplement(input) {
  return buildWorkflowDispatch("after-implement", {
    pr_number: String(input.pr_number),
    head_sha: String(input.head_sha),
  });
}

/**
 * @param {{ disposition: string, pr_number: string|number, issue_number?: string|number, findings_json?: string }} input
 */
export function dispatchAfterReview(input) {
  if (input.disposition === "PASS") {
    return buildWorkflowDispatch("after-review-pass", { pr_number: String(input.pr_number) });
  }
  if (input.disposition === "CHANGES_REQUIRED") {
    return buildWorkflowDispatch("after-review-changes", {
      issue_number: String(input.issue_number ?? ""),
      pr_number: String(input.pr_number),
      findings_json: input.findings_json ?? "[]",
    });
  }
  return null; // DECISION_REQUIRED / STOP — no auto chain
}

export function dispatchAfterMerge() {
  return buildWorkflowDispatch("after-merge", { reason: "post-merge" });
}
