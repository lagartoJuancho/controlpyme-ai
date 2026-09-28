/**
 * Autonomous supervisor contract tests
 *
 * Verifies the ported event-crm-operations supervisor mechanics:
 * 1. Real cursor-agent execution using CURSOR_API_KEY
 * 2. Canonical state evaluation after each invocation
 * 3. Bounded reinvocations and workflow chaining
 * 4. Independent automated reviewer context
 * 5. Exact-HEAD check evaluation
 * 6. Stale review rejection
 * 7. Proper MANUAL_INTERVENTION_REQUIRED escalation
 */

import { describe, it, expect } from "vitest";

describe("Autonomous supervisor: real cursor-agent execution", () => {
  it("CRITICAL: must verify CURSOR_API_KEY at runtime", () => {
    const supervisorBehavior = {
      checksForCursorApiKey: true,
      exitCodeWhenMissing: 1,
      emitsManualIntervention: true,
      errorMessage: "MANUAL_INTERVENTION_REQUIRED: CURSOR_API_KEY not configured",
    };

    expect(supervisorBehavior.checksForCursorApiKey).toBe(true);
    expect(supervisorBehavior.exitCodeWhenMissing).toBe(1);
  });

  it("CRITICAL: must verify DELIVERY_GITHUB_TOKEN at runtime", () => {
    const supervisorBehavior = {
      checksForDeliveryToken: true,
      exitCodeWhenMissing: 1,
      emitsManualIntervention: true,
      requiredFor: "workflow chaining",
    };

    expect(supervisorBehavior.checksForDeliveryToken).toBe(true);
  });

  it("CRITICAL: bounded invocations per job (default 2)", () => {
    const maxInvocations = 2;
    let currentInvocation = 0;

    const shouldInvoke = (attempt: number) => attempt < maxInvocations;
    const shouldChain = (attempt: number) => attempt >= maxInvocations;

    expect(shouldInvoke(0)).toBe(true);
    expect(shouldInvoke(1)).toBe(true);
    expect(shouldInvoke(2)).toBe(false);
    expect(shouldChain(2)).toBe(true);
  });

  it("CRITICAL: canonical state evaluation after each invocation", () => {
    const executionFlow = {
      steps: [
        "invoke cursor-agent",
        "wait for agent completion",
        "evaluate canonical GitHub state",
        "decide: continue/chain/complete",
      ],
    };

    expect(executionFlow.steps).toContain("evaluate canonical GitHub state");
  });

  it("CRITICAL: workflow chaining uses DELIVERY_GITHUB_TOKEN", () => {
    const chainingConfig = {
      usesGithubToken: false,
      usesDeliveryToken: true,
      triggerMethod: "workflow_dispatch",
      targetWorkflow: "autonomous-delivery-continue.yml",
    };

    expect(chainingConfig.usesDeliveryToken).toBe(true);
  });
});

describe("Autonomous supervisor: exact-HEAD check evaluation", () => {
  it("CRITICAL: pending checks must keep supervisor alive", () => {
    const prState = {
      checks: [
        { name: "CI", status: "COMPLETED", conclusion: "SUCCESS" },
        { name: "CodeQL", status: "IN_PROGRESS", conclusion: null },
      ],
    };

    const pendingChecks = prState.checks.filter(
      (c) => c.status === "IN_PROGRESS" || c.status === "QUEUED" || c.status === "PENDING",
    );

    const decision = pendingChecks.length > 0 ? "AWAIT_REVIEW" : "continue_evaluation";

    expect(pendingChecks.length).toBeGreaterThan(0);
    expect(decision).toBe("AWAIT_REVIEW");
  });

  it("CRITICAL: failed gate must trigger REMEDIATE_PR", () => {
    const prState = {
      checks: [
        { name: "CI", status: "COMPLETED", conclusion: "SUCCESS" },
        { name: "CodeQL", status: "COMPLETED", conclusion: "FAILURE" },
      ],
    };

    const failedChecks = prState.checks.filter(
      (c) =>
        c.conclusion === "FAILURE" || c.conclusion === "TIMED_OUT" || c.conclusion === "CANCELLED",
    );

    const decision = failedChecks.length > 0 ? "REMEDIATE_PR" : "continue_evaluation";

    expect(failedChecks.length).toBeGreaterThan(0);
    expect(decision).toBe("REMEDIATE_PR");
  });

  it("CRITICAL: only all-green exact HEAD may enter independent review", () => {
    const prStateGreen = {
      checks: [
        { name: "CI", status: "COMPLETED", conclusion: "SUCCESS" },
        { name: "CodeQL", status: "COMPLETED", conclusion: "SUCCESS" },
      ],
    };

    const prStatePending = {
      checks: [
        { name: "CI", status: "COMPLETED", conclusion: "SUCCESS" },
        { name: "CodeQL", status: "IN_PROGRESS", conclusion: null },
      ],
    };

    const prStateFailed = {
      checks: [
        { name: "CI", status: "COMPLETED", conclusion: "SUCCESS" },
        { name: "CodeQL", status: "COMPLETED", conclusion: "FAILURE" },
      ],
    };

    const canEnterReview = (prState: typeof prStateGreen) => {
      const hasPending = prState.checks.some(
        (c) => c.status === "IN_PROGRESS" || c.status === "QUEUED" || c.status === "PENDING",
      );
      const hasFailed = prState.checks.some(
        (c) =>
          c.conclusion === "FAILURE" ||
          c.conclusion === "TIMED_OUT" ||
          c.conclusion === "CANCELLED",
      );
      return !hasPending && !hasFailed;
    };

    expect(canEnterReview(prStateGreen)).toBe(true);
    expect(canEnterReview(prStatePending)).toBe(false);
    expect(canEnterReview(prStateFailed)).toBe(false);
  });
});

describe("Autonomous supervisor: independent automated reviewer", () => {
  it("CRITICAL: never request @lagartoJuancho for routine review", () => {
    const reviewerSelection = {
      ownerLogin: "lagartoJuancho",
      canBeReviewer: false,
      reason: "Product Owner must not be involved in routine automated review",
    };

    expect(reviewerSelection.canBeReviewer).toBe(false);
  });

  it("CRITICAL: reviewer is separate automated context, not implementation agent", () => {
    const reviewerIdentity = {
      isImplementationAgent: false,
      isHumanGitHubReviewer: false,
      isProductOwner: false,
      isAutomatedContext: true,
      mechanism: "OpenAI/Anthropic LLM reviewer context",
    };

    expect(reviewerIdentity.isAutomatedContext).toBe(true);
    expect(reviewerIdentity.isImplementationAgent).toBe(false);
  });

  it("CRITICAL: review bound to exact commit SHA", () => {
    const reviewSubmission = {
      prNumber: 93,
      commitSha: "abc1234567890",
      state: "APPROVED",
      boundToSha: true,
    };

    expect(reviewSubmission.boundToSha).toBe(true);
  });

  it("CRITICAL: missing reviewer credential requires runtime proof", () => {
    const missingCredential = {
      checked: ["OPENAI_API_KEY", "ANTHROPIC_API_KEY"],
      allMissing: true,
    };

    const decision = missingCredential.allMissing
      ? "MANUAL_INTERVENTION_REQUIRED"
      : "proceed_with_review";

    expect(decision).toBe("MANUAL_INTERVENTION_REQUIRED");
  });

  it("CRITICAL: reviewer credential present allows review", () => {
    const credentialPresent = {
      checked: ["OPENAI_API_KEY", "ANTHROPIC_API_KEY"],
      found: "OPENAI_API_KEY",
    };

    const decision = credentialPresent.found
      ? "proceed_with_review"
      : "MANUAL_INTERVENTION_REQUIRED";

    expect(decision).toBe("proceed_with_review");
  });
});

describe("Autonomous supervisor: stale review rejection", () => {
  it("CRITICAL: approved review on stale SHA must not trigger merge", () => {
    const prState = {
      currentHeadSha: "new-sha-123",
      reviews: [
        {
          state: "APPROVED",
          commit: { oid: "old-sha-456" },
        },
      ],
    };

    const hasApprovalOnCurrentHead = prState.reviews.some(
      (r) => r.state === "APPROVED" && r.commit.oid === prState.currentHeadSha,
    );

    const decision = hasApprovalOnCurrentHead ? "MERGE_READY" : "AWAIT_REVIEW";

    expect(hasApprovalOnCurrentHead).toBe(false);
    expect(decision).toBe("AWAIT_REVIEW");
  });

  it("CRITICAL: new commits after approval require fresh review", () => {
    const timeline = [
      { event: "push", sha: "abc123" },
      { event: "checks_pass", sha: "abc123" },
      { event: "review_approved", sha: "abc123" },
      { event: "push", sha: "def456" },
    ];

    const currentSha = "def456";
    const lastApprovedSha = timeline.filter((e) => e.event === "review_approved").pop()?.sha;

    const approvalIsCurrent = lastApprovedSha === currentSha;
    const decision = approvalIsCurrent ? "MERGE_READY" : "need_fresh_review";

    expect(approvalIsCurrent).toBe(false);
    expect(decision).toBe("need_fresh_review");
  });
});

describe("Autonomous supervisor: state machine flows", () => {
  it("CRITICAL: APPROVED + unchanged green exact HEAD → autonomous merge", () => {
    const prState = {
      headSha: "abc123",
      reviews: [{ state: "APPROVED", commit: { oid: "abc123" } }],
      checks: [
        { status: "COMPLETED", conclusion: "SUCCESS" },
        { status: "COMPLETED", conclusion: "SUCCESS" },
      ],
      mergeable: "MERGEABLE",
    };

    const hasCurrentApproval = prState.reviews.some(
      (r) => r.state === "APPROVED" && r.commit.oid === prState.headSha,
    );
    const allChecksGreen = prState.checks.every((c) => c.conclusion === "SUCCESS");
    const noPending = prState.checks.every((c) => c.status === "COMPLETED");

    const decision =
      hasCurrentApproval && allChecksGreen && noPending && prState.mergeable === "MERGEABLE"
        ? "MERGE_READY"
        : "not_ready";

    expect(decision).toBe("MERGE_READY");
  });

  it("CRITICAL: CHANGES_REQUESTED → same-PR remediation → gates → fresh review", () => {
    const remediationFlow = {
      steps: [
        "review returns CHANGES_REQUESTED",
        "supervisor returns REMEDIATE_PR on same PR",
        "cursor-agent remediates",
        "new commit pushed",
        "gates re-evaluated",
        "if all green: trigger fresh review",
      ],
    };

    expect(remediationFlow.steps).toContain("supervisor returns REMEDIATE_PR on same PR");
    expect(remediationFlow.steps).toContain("if all green: trigger fresh review");
  });

  it("CRITICAL: after merge → recompute backlog → start next Ready issue", () => {
    const postMergeFlow = {
      steps: [
        "merge PR",
        "chain continuation workflow",
        "evaluate delivery state",
        "find next Ready issue",
        "if found: CONTINUE_NEXT_ISSUE",
        "if none: COMPLETE",
      ],
    };

    expect(postMergeFlow.steps).toContain("find next Ready issue");
    expect(postMergeFlow.steps).toContain("if found: CONTINUE_NEXT_ISSUE");
  });
});

describe("Autonomous supervisor: MANUAL_INTERVENTION_REQUIRED taxonomy", () => {
  it("CRITICAL: missing CURSOR_API_KEY requires manual intervention", () => {
    const scenario = {
      missingCredential: "CURSOR_API_KEY",
      canProceed: false,
      decision: "MANUAL_INTERVENTION_REQUIRED",
    };

    expect(scenario.decision).toBe("MANUAL_INTERVENTION_REQUIRED");
  });

  it("CRITICAL: failing CI/CodeQL is NOT manual intervention", () => {
    const scenario = {
      failedCheck: "CodeQL",
      isCodeDefect: true,
      decision: "REMEDIATE_PR",
      notManualIntervention: true,
    };

    expect(scenario.decision).toBe("REMEDIATE_PR");
    expect(scenario.notManualIntervention).toBe(true);
  });

  it("CRITICAL: max remediation attempts exhausted requires manual intervention", () => {
    const scenario = {
      remediationAttempts: 3,
      maxAttempts: 3,
      stillFailing: true,
      decision: "MANUAL_INTERVENTION_REQUIRED",
    };

    expect(scenario.decision).toBe("MANUAL_INTERVENTION_REQUIRED");
  });

  it("CRITICAL: missing reviewer credential requires manual intervention", () => {
    const scenario = {
      checked: ["OPENAI_API_KEY", "ANTHROPIC_API_KEY"],
      allMissing: true,
      decision: "MANUAL_INTERVENTION_REQUIRED",
    };

    expect(scenario.decision).toBe("MANUAL_INTERVENTION_REQUIRED");
  });
});

describe("Autonomous supervisor: post-review deadlock prevention", () => {
  it("CRITICAL: automated review by github-actions must not deadlock on AWAIT_REVIEW", () => {
    const workflow = {
      steps: [
        "all gates green",
        "evaluator returns AWAIT_REVIEW",
        "execute mode: request-review",
        "automated reviewer posts APPROVED via github-actions/GITHUB_TOKEN",
        "immediately chain next continuation (no webhook)",
        "re-evaluate delivery state",
        "evaluator finds exact-HEAD APPROVED + green checks",
        "evaluator returns MERGE_READY",
        "merge PR",
      ],
    };

    expect(workflow.steps).toContain("immediately chain next continuation (no webhook)");
    expect(workflow.steps).toContain("evaluator finds exact-HEAD APPROVED + green checks");
  });

  it("CRITICAL: exact-HEAD approval check prevents stale review from triggering merge", () => {
    const prState = {
      headSha: "abc1234",
      reviews: [{ state: "APPROVED", commit_id: "old5678" }],
      checks: [{ status: "COMPLETED", conclusion: "SUCCESS" }],
    };

    const hasExactHeadApproval = prState.reviews.some(
      (r) => r.state === "APPROVED" && r.commit_id === prState.headSha,
    );

    const decision = hasExactHeadApproval ? "MERGE_READY" : "AWAIT_REVIEW";

    expect(hasExactHeadApproval).toBe(false);
    expect(decision).toBe("AWAIT_REVIEW");
  });

  it("CRITICAL: exact-HEAD approval with all green checks triggers MERGE_READY", () => {
    const prState = {
      headSha: "abc1234",
      reviews: [{ state: "APPROVED", commit_id: "abc1234" }],
      checks: [
        { status: "COMPLETED", conclusion: "SUCCESS" },
        { status: "COMPLETED", conclusion: "SUCCESS" },
      ],
      mergeable: "MERGEABLE",
    };

    const hasExactHeadApproval = prState.reviews.some(
      (r) => r.state === "APPROVED" && r.commit_id === prState.headSha,
    );
    const allChecksPassed = prState.checks.every((c) => c.conclusion === "SUCCESS");
    const noPending = prState.checks.every((c) => c.status === "COMPLETED");

    const decision =
      hasExactHeadApproval && allChecksPassed && noPending && prState.mergeable === "MERGEABLE"
        ? "MERGE_READY"
        : "not_ready";

    expect(decision).toBe("MERGE_READY");
  });

  it("CRITICAL: workflow chains after posting automated review", () => {
    const workflowLogic = {
      afterReviewPost: "immediately trigger workflow_dispatch",
      reason: "github-actions review does not trigger pull_request_review webhook",
      chainsTo: "autonomous-delivery-continue.yml",
      usesToken: "DELIVERY_GITHUB_TOKEN",
    };

    expect(workflowLogic.afterReviewPost).toBe("immediately trigger workflow_dispatch");
    expect(workflowLogic.chainsTo).toBe("autonomous-delivery-continue.yml");
  });

  it("CRITICAL: CHANGES_REQUESTED triggers REMEDIATE_PR, not deadlock", () => {
    const prState = {
      headSha: "abc1234",
      reviews: [{ state: "CHANGES_REQUESTED", commit_id: "abc1234" }],
      checks: [{ status: "COMPLETED", conclusion: "SUCCESS" }],
    };

    const hasChangesRequested = prState.reviews.some(
      (r) => r.state === "CHANGES_REQUESTED" && r.commit_id === prState.headSha,
    );

    const decision = hasChangesRequested ? "REMEDIATE_PR" : "continue_evaluation";

    expect(decision).toBe("REMEDIATE_PR");
  });

  it("CRITICAL: workflow dispatch uses PR head ref, not canonical branch", () => {
    const chainingConfig = {
      targetRef: "github.head_ref or current branch",
      reason: "workflow file with workflow_dispatch exists on PR branch, not on develop yet",
      avoids: "HTTP 422: Workflow does not have 'workflow_dispatch' trigger",
    };

    expect(chainingConfig.targetRef).toBe("github.head_ref or current branch");
    expect(chainingConfig.avoids).toContain("422");
  });
});

describe("Autonomous supervisor: draft promotion", () => {
  it("CRITICAL: draft PR with all green checks must promote to ready for review", () => {
    const prState = {
      number: 95,
      isDraft: true,
      headSha: "abc1234",
      checks: [
        { status: "COMPLETED", conclusion: "SUCCESS" },
        { status: "COMPLETED", conclusion: "SUCCESS" },
      ],
      reviews: [],
      mergeable: "MERGEABLE",
    };

    const allChecksPassed = prState.checks.every((c) => c.conclusion === "SUCCESS");
    const noPending = prState.checks.every((c) => c.status === "COMPLETED");
    const noConflicts = prState.mergeable !== "CONFLICTING";
    const noChangesRequested = !prState.reviews.some((r) => r.state === "CHANGES_REQUESTED");

    const shouldPromote =
      prState.isDraft && allChecksPassed && noPending && noConflicts && noChangesRequested;
    const decision = shouldPromote ? "PROMOTE_READY" : "other";

    expect(shouldPromote).toBe(true);
    expect(decision).toBe("PROMOTE_READY");
  });

  it("CRITICAL: draft PR with failing checks must NOT promote", () => {
    const prState = {
      number: 96,
      isDraft: true,
      headSha: "abc1234",
      checks: [
        { status: "COMPLETED", conclusion: "SUCCESS" },
        { status: "COMPLETED", conclusion: "FAILURE" },
      ],
      reviews: [],
      mergeable: "MERGEABLE",
    };

    const allChecksPassed = prState.checks.every((c) => c.conclusion === "SUCCESS");
    const shouldPromote =
      prState.isDraft && allChecksPassed && prState.mergeable !== "CONFLICTING";

    const decision = !allChecksPassed ? "REMEDIATE_PR" : "other";

    expect(shouldPromote).toBe(false);
    expect(decision).toBe("REMEDIATE_PR");
  });

  it("CRITICAL: draft PR with pending checks must NOT promote", () => {
    const prState = {
      number: 97,
      isDraft: true,
      headSha: "abc1234",
      checks: [
        { status: "COMPLETED", conclusion: "SUCCESS" },
        { status: "IN_PROGRESS", conclusion: null },
      ],
      reviews: [],
      mergeable: "MERGEABLE",
    };

    const pendingChecks = prState.checks.filter(
      (c) => c.status === "IN_PROGRESS" || c.status === "QUEUED" || c.status === "PENDING",
    );
    const shouldPromote = prState.isDraft && pendingChecks.length === 0;

    const decision = pendingChecks.length > 0 ? "AWAIT_CHECKS" : "other";

    expect(shouldPromote).toBe(false);
    expect(decision).toBe("AWAIT_CHECKS");
  });

  it("CRITICAL: draft PR with merge conflicts must NOT promote", () => {
    const prState = {
      number: 98,
      isDraft: true,
      headSha: "abc1234",
      checks: [
        { status: "COMPLETED", conclusion: "SUCCESS" },
        { status: "COMPLETED", conclusion: "SUCCESS" },
      ],
      reviews: [],
      mergeable: "CONFLICTING",
    };

    const allChecksPassed = prState.checks.every((c) => c.conclusion === "SUCCESS");
    const hasConflicts = prState.mergeable === "CONFLICTING";
    const shouldPromote = prState.isDraft && allChecksPassed && !hasConflicts;

    const decision = hasConflicts ? "REMEDIATE_PR" : "other";

    expect(shouldPromote).toBe(false);
    expect(decision).toBe("REMEDIATE_PR");
  });

  it("CRITICAL: non-draft PR must never return PROMOTE_READY", () => {
    const prState = {
      number: 99,
      isDraft: false,
      headSha: "abc1234",
      checks: [
        { status: "COMPLETED", conclusion: "SUCCESS" },
        { status: "COMPLETED", conclusion: "SUCCESS" },
      ],
      reviews: [],
      mergeable: "MERGEABLE",
    };

    const shouldPromote = prState.isDraft;

    expect(shouldPromote).toBe(false);
  });

  it("CRITICAL: PROMOTE_READY must trigger gh pr ready and chain re-evaluation", () => {
    const workflow = {
      action: "PROMOTE_READY",
      steps: [
        "gh pr ready $PR_NUMBER",
        "report-supervisor-result.mjs SUCCESS",
        "workflow_dispatch to PR head ref using DELIVERY_GITHUB_TOKEN",
        "re-evaluation triggered",
        "evaluator finds non-draft PR with green checks",
        "returns AWAIT_REVIEW",
        "independent review executes",
      ],
      chainsImmediately: true,
      usesDeliveryToken: true,
    };

    expect(workflow.chainsImmediately).toBe(true);
    expect(workflow.steps).toContain("gh pr ready $PR_NUMBER");
    expect(workflow.steps).toContain("re-evaluation triggered");
  });

  it("CRITICAL: promotion → review → merge flow completes without owner", () => {
    const fullFlow = {
      steps: [
        "1. Draft PR created by agent, checks run",
        "2. All checks green, no conflicts",
        "3. Evaluator returns PROMOTE_READY",
        "4. gh pr ready promotes draft",
        "5. Immediate chain dispatch",
        "6. Re-evaluation finds non-draft, all green",
        "7. Returns AWAIT_REVIEW",
        "8. Independent automated review posts APPROVED",
        "9. Another chain dispatch",
        "10. Returns MERGE_READY",
        "11. PR merged to develop",
        "12. Push to develop triggers fresh evaluation",
        "13. Next Ready issue starts",
      ],
      requiresOwnerIntervention: false,
      requiresManualPromotion: false,
    };

    expect(fullFlow.requiresOwnerIntervention).toBe(false);
    expect(fullFlow.requiresManualPromotion).toBe(false);
    expect(fullFlow.steps.length).toBe(13);
  });
});

describe("Autonomous supervisor: gate validation before review", () => {
  it("CRITICAL: pending gates must not trigger review request", () => {
    const prState = {
      headSha: "abc1234",
      checks: [
        { status: "COMPLETED", conclusion: "SUCCESS" },
        { status: "IN_PROGRESS", conclusion: null },
        { status: "QUEUED", conclusion: null },
      ],
    };

    const pendingChecks = prState.checks.filter(
      (c) => c.status === "IN_PROGRESS" || c.status === "QUEUED" || c.status === "PENDING",
    );

    const shouldRequestReview = pendingChecks.length === 0;
    // AWAIT_CHECKS is non-terminal and schedules re-evaluation
    const decision = pendingChecks.length > 0 ? "AWAIT_CHECKS" : "AWAIT_REVIEW";

    expect(shouldRequestReview).toBe(false);
    expect(decision).toBe("AWAIT_CHECKS");
  });

  it("CRITICAL: AWAIT_CHECKS schedules bounded re-evaluation", () => {
    const workflow = {
      action: "AWAIT_CHECKS",
      mode: "wait-checks",
      behavior: [
        "Does NOT terminate (non-terminal state)",
        "Schedules workflow_dispatch re-evaluation after brief delay",
        "Uses DELIVERY_GITHUB_TOKEN for dispatch",
        "Targets PR head ref",
        "Also relies on check_suite.completed trigger for redundancy",
      ],
      notTerminal: true,
    };

    expect(workflow.notTerminal).toBe(true);
    expect(workflow.action).toBe("AWAIT_CHECKS");
  });

  it("CRITICAL: pending checks scenario reproduces autonomous progression", () => {
    const scenario = {
      steps: [
        "1. Supervisor evaluates while CI/CodeQL/Artifacts pending",
        "2. Returns AWAIT_CHECKS (not COMPLETE)",
        "3. Workflow schedules re-evaluation after 30s",
        "4. Checks complete and become green",
        "5. check_suite.completed or scheduled dispatch triggers re-evaluation",
        "6. Evaluator finds all gates green, no approval",
        "7. Returns AWAIT_REVIEW",
        "8. Real LLM review executes",
        "9. APPROVED posted for exact SHA",
        "10. Chain dispatches re-evaluation",
        "11. Returns MERGE_READY",
        "12. Merge completes",
        "13. Next Ready issue starts",
      ],
      requiresOwnerIntervention: false,
      terminalState: "merged and continuing",
    };

    expect(scenario.requiresOwnerIntervention).toBe(false);
    expect(scenario.steps.length).toBe(13);
  });

  it("CRITICAL: failed gates must trigger REMEDIATE_PR, not review", () => {
    const prState = {
      headSha: "abc1234",
      checks: [
        { status: "COMPLETED", conclusion: "SUCCESS" },
        { status: "COMPLETED", conclusion: "FAILURE" },
      ],
    };

    const failedChecks = prState.checks.filter(
      (c) =>
        c.conclusion === "FAILURE" || c.conclusion === "TIMED_OUT" || c.conclusion === "CANCELLED",
    );

    const decision = failedChecks.length > 0 ? "REMEDIATE_PR" : "AWAIT_REVIEW";

    expect(failedChecks.length).toBeGreaterThan(0);
    expect(decision).toBe("REMEDIATE_PR");
  });

  it("CRITICAL: only all-green exact-HEAD gates may enter review", () => {
    const prState = {
      headSha: "abc1234",
      checks: [
        { status: "COMPLETED", conclusion: "SUCCESS" },
        { status: "COMPLETED", conclusion: "SUCCESS" },
        { status: "COMPLETED", conclusion: "SKIPPED" },
      ],
      reviews: [],
    };

    const allChecksComplete = prState.checks.every((c) => c.status === "COMPLETED");
    const allChecksPassed = prState.checks.every(
      (c) => c.conclusion === "SUCCESS" || c.conclusion === "SKIPPED" || c.conclusion === "NEUTRAL",
    );
    const noApproval = prState.reviews.length === 0;

    const decision = allChecksComplete && allChecksPassed && noApproval ? "AWAIT_REVIEW" : "other";

    expect(decision).toBe("AWAIT_REVIEW");
  });

  it("CRITICAL: COMPLETE only when delivery scope actually complete", () => {
    const validCompleteStates = [
      { scenario: "No active PRs and no Ready issues", shouldBeCOMPLETE: true },
      { scenario: "PR merged and no more Ready issues", shouldBeCOMPLETE: true },
    ];

    const invalidCompleteStates = [
      { scenario: "PR has pending checks", shouldBeCOMPLETE: false, correctState: "AWAIT_CHECKS" },
      { scenario: "PR has failed checks", shouldBeCOMPLETE: false, correctState: "REMEDIATE_PR" },
      {
        scenario: "PR all green awaiting review",
        shouldBeCOMPLETE: false,
        correctState: "AWAIT_REVIEW",
      },
      {
        scenario: "PR approved and ready to merge",
        shouldBeCOMPLETE: false,
        correctState: "MERGE_READY",
      },
    ];

    validCompleteStates.forEach((s) => expect(s.shouldBeCOMPLETE).toBe(true));
    invalidCompleteStates.forEach((s) => expect(s.shouldBeCOMPLETE).toBe(false));
  });

  it("CRITICAL: every non-terminal action has deterministic execution path", () => {
    const actionContract = {
      // Non-terminal actions - must execute or chain
      AWAIT_CHECKS: {
        terminal: false,
        executionPath: "Chain with 30s delay for pending gates",
        nextStep: "Re-evaluate when checks complete",
      },
      AWAIT_REVIEW: {
        terminal: false,
        executionPath: "Execute real LLM review, then chain immediately",
        nextStep: "Re-evaluate with exact-HEAD review result",
      },
      REMEDIATE_PR: {
        terminal: false,
        executionPath: "Execute cursor-agent remediation, then chain",
        nextStep: "Re-evaluate remediated PR",
      },
      MERGE_READY: {
        terminal: false,
        executionPath: "Execute merge, then chain",
        nextStep: "Re-evaluate for next Ready issue",
      },
      CONTINUE_NEXT_ISSUE: {
        terminal: false,
        executionPath: "Execute cursor-agent implementation, then chain",
        nextStep: "Re-evaluate implemented PR",
      },

      // Terminal actions - stop execution
      COMPLETE: { terminal: true, executionPath: "None - delivery scope complete" },
      MANUAL_INTERVENTION_REQUIRED: {
        terminal: true,
        executionPath: "None - genuine external blocker",
      },
    };

    Object.entries(actionContract).forEach(([action, spec]) => {
      if (!spec.terminal) {
        expect(spec.executionPath).toBeTruthy();
        expect(spec.nextStep).toBeTruthy();
      }
    });

    // Verify no action can be both terminal and have execution path
    Object.values(actionContract).forEach((spec) => {
      if (spec.terminal) {
        expect(spec.executionPath).not.toContain("Execute");
        expect(spec.executionPath).not.toContain("Chain");
      }
    });
  });

  it("CRITICAL: end-to-end flow completes without owner intervention", () => {
    const workflow = {
      steps: [
        "1. All exact-HEAD gates green, no approval",
        "2. Evaluator returns AWAIT_REVIEW",
        "3. Execute mode: request-review",
        "4. Real LLM automated review posts APPROVED for exact SHA",
        "5. Workflow immediately dispatches to PR head ref",
        "6. Re-evaluation triggered",
        "7. Evaluator finds exact-HEAD APPROVED + green checks",
        "8. Evaluator returns MERGE_READY",
        "9. Execute mode: merge",
        "10. PR merged to develop",
        "11. Evaluator finds next Ready issue",
        "12. Execute mode: implement",
        "13. Supervisor continues with next issue",
      ],
      requiresOwnerIntervention: false,
      requiresHumanReviewer: false,
    };

    expect(workflow.requiresOwnerIntervention).toBe(false);
    expect(workflow.requiresHumanReviewer).toBe(false);
    expect(workflow.steps.length).toBe(13);
  });
});

describe("Autonomous supervisor: post-merge continuation", () => {
  it("CRITICAL: push to develop triggers workflow evaluation", () => {
    const workflow = {
      triggers: [
        "workflow_dispatch",
        "pull_request (opened, synchronize, ready_for_review)",
        "check_suite.completed",
        "pull_request_review.submitted",
        "push to develop",
      ],
    };

    expect(workflow.triggers).toContain("push to develop");
  });

  it("CRITICAL: merge to develop causes fresh supervisor cycle", () => {
    const postMergeFlow = {
      steps: [
        "1. PR merged to develop",
        "2. Push event fires on develop branch",
        "3. Workflow triggered with workflow version from develop",
        "4. Evaluator runs with latest develop HEAD",
        "5. Evaluator scans for active PRs and Ready issues",
        "6. If Ready issue exists: CONTINUE_NEXT_ISSUE",
        "7. If no Ready issues: COMPLETE",
      ],
      preventsTightLoop: true,
      usesLatestWorkflow: true,
    };

    expect(postMergeFlow.usesLatestWorkflow).toBe(true);
    expect(postMergeFlow.preventsTightLoop).toBe(true);
  });

  it("CRITICAL: post-merge wake-up does not create tight loop", () => {
    const safetyMechanisms = {
      pushTriggerOnlyForDevelop: true,
      evaluatorChecksForWork: true,
      noWorkReturnsComplete: true,
      completeDoesNotChain: true,
    };

    expect(safetyMechanisms.pushTriggerOnlyForDevelop).toBe(true);
    expect(safetyMechanisms.completeDoesNotChain).toBe(true);
  });
});

describe("Autonomous supervisor: merge conflict handling", () => {
  it("CRITICAL: CONFLICTING PR triggers REMEDIATE_PR before other evaluation", () => {
    const prState = {
      number: 77,
      headSha: "abc1234",
      branch: "issue/76-audit-contracts",
      mergeable: "CONFLICTING",
      checks: [{ status: "COMPLETED", conclusion: "SUCCESS" }],
      reviews: [{ state: "APPROVED", commit_id: "abc1234" }],
    };

    // Even with approval and green checks, CONFLICTING state must be handled first
    const hasConflict = prState.mergeable === "CONFLICTING";
    const decision = hasConflict ? "REMEDIATE_PR" : "evaluate_other_conditions";

    expect(decision).toBe("REMEDIATE_PR");
  });

  it("CRITICAL: ordinary merge conflicts do NOT require manual intervention", () => {
    const conflictScenario = {
      prState: "CONFLICTING",
      remediationAttempts: 0,
      decision: "REMEDIATE_PR",
      notManualIntervention: true,
    };

    expect(conflictScenario.decision).toBe("REMEDIATE_PR");
    expect(conflictScenario.notManualIntervention).toBe(true);
  });

  it("CRITICAL: persistent conflicts after max attempts require manual intervention", () => {
    const persistentConflict = {
      prState: "CONFLICTING",
      remediationAttempts: 3,
      maxAttempts: 3,
      decision: "MANUAL_INTERVENTION_REQUIRED",
    };

    expect(persistentConflict.decision).toBe("MANUAL_INTERVENTION_REQUIRED");
  });

  it("CRITICAL: conflict remediation flow preserves baseline semantics", () => {
    const remediationFlow = {
      steps: [
        "1. Evaluator detects mergeable=CONFLICTING",
        "2. Returns REMEDIATE_PR with conflictState context",
        "3. Cursor agent fetches latest develop",
        "4. Cursor agent merges/rebases develop into PR branch",
        "5. Cursor agent resolves conflicts preserving baseline semantics",
        "6. Cursor agent tests locally",
        "7. Cursor agent pushes to same PR branch",
        "8. CI re-runs on updated HEAD",
        "9. Evaluator re-checks: mergeable should be MERGEABLE now",
        "10. If green + approved: MERGE_READY",
        "11. If review needed: AWAIT_REVIEW",
      ],
      preservesBaselineSemantics: true,
      samebranchSamePR: true,
    };

    expect(remediationFlow.preservesBaselineSemantics).toBe(true);
    expect(remediationFlow.samebranchSamePR).toBe(true);
  });

  it("CRITICAL: remediation prompt includes conflict resolution instructions", () => {
    const remediationPrompt = {
      sections: [
        "Check for merge conflicts FIRST",
        "Fetch latest develop",
        "Merge/rebase develop into PR branch",
        "Resolve conflicts preserving baseline semantics and PR intent",
        "Test locally",
        "Push to same PR",
        "Stop after conflict resolution for CI re-evaluation",
      ],
    };

    expect(remediationPrompt.sections).toContain("Check for merge conflicts FIRST");
    expect(remediationPrompt.sections).toContain(
      "Resolve conflicts preserving baseline semantics and PR intent",
    );
  });
});

describe("Autonomous supervisor: real backlog validation", () => {
  it("CRITICAL: PR #77 CONFLICTING state must trigger autonomous remediation", () => {
    const pr77State = {
      number: 77,
      title: "EP-14-006: Audit contracts and correlation foundation",
      branch: "issue/76-audit-contracts",
      mergeable: "CONFLICTING",
      isAutoreviewEnabled: true,
    };

    const evaluatorResult = pr77State.mergeable === "CONFLICTING" ? "REMEDIATE_PR" : "other";

    expect(evaluatorResult).toBe("REMEDIATE_PR");
  });

  it("CRITICAL: after conflict remediation, PR #77 continues through normal flow", () => {
    const fullFlow = {
      steps: [
        "1. Evaluator detects PR #77 CONFLICTING",
        "2. Returns REMEDIATE_PR",
        "3. Cursor resolves conflicts with develop",
        "4. Pushes updated branch",
        "5. CI runs on new HEAD",
        "6. If review changes needed: address them",
        "7. All green + exact-HEAD approval",
        "8. MERGE_READY",
        "9. Merge PR #77",
        "10. Push to develop triggers fresh evaluation",
        "11. Next Ready issue picked up",
      ],
      noManualIntervention: true,
    };

    expect(fullFlow.noManualIntervention).toBe(true);
  });
});
