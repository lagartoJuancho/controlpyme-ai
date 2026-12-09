const PRIORITY_RANK = { P0: 0, P1: 1, P2: 2, P3: 3 };

export function rejectionReasons(issue, { requireBody = true, requireReady = true } = {}) {
  if (!issue) return ["issue not found"];
  const reasons = [];
  if (issue.state !== "OPEN") reasons.push("issue is not open");
  if ((issue.labels || []).includes("type:epic")) {
    reasons.push("epic is not an implementable unit");
  }
  const needs = (issue.labels || []).filter((label) => label.startsWith("needs:"));
  if (needs.length > 0) reasons.push(`needs labels: ${needs.join(", ")}`);
  const blockedLabels = (issue.labels || []).filter((label) => /blocked/i.test(label));
  if (blockedLabels.length > 0) {
    reasons.push(`blocked labels: ${blockedLabels.join(", ")}`);
  }
  if (issue.dependencyState !== "known") {
    reasons.push("dependencies are not unambiguous");
  } else if ((issue.openBlockers || []).length > 0) {
    reasons.push(`blocked by #${issue.openBlockers.join(", #")}`);
  }
  if (requireReady && issue.projectStatus !== "Ready") {
    reasons.push(
      issue.projectStatus
        ? `project status is ${issue.projectStatus}`
        : "project status is not Ready",
    );
  }
  if (requireBody && !String(issue.body || "").trim()) {
    reasons.push("issue body is empty");
  }
  return reasons;
}

/** Merge-time blockers: needs/*, blockers, open state — not Ready status. */
export function activeDeliveryBlockers(issue) {
  return rejectionReasons(issue, { requireBody: false, requireReady: false });
}

export function selectImplementableIssue(issues, { explicitNumber = null } = {}) {
  if (explicitNumber != null) {
    const issue = issues.find((candidate) => candidate.number === explicitNumber) || null;
    if (!issue) {
      return { ok: false, code: "NOT_FOUND", message: `issue #${explicitNumber} was not found` };
    }
    const reasons = rejectionReasons(issue, { requireBody: true });
    if (reasons.length > 0) {
      return {
        ok: false,
        code: "REJECTED",
        message: `issue #${explicitNumber} is not implementable: ${reasons.join("; ")}`,
        reasons,
        issue,
      };
    }
    return { ok: true, issue };
  }

  const eligible = issues.filter(
    (issue) => rejectionReasons(issue, { requireBody: false }).length === 0,
  );
  if (eligible.length === 0) {
    return { ok: false, code: "NONE", message: "no Ready implementable issue" };
  }
  if (eligible.length === 1) return { ok: true, issue: eligible[0] };

  const missingPriority = eligible.filter((issue) => !Object.hasOwn(PRIORITY_RANK, issue.priority));
  if (missingPriority.length > 0) {
    return {
      ok: false,
      code: "AMBIGUOUS",
      message: "priority is not unambiguous for the Ready issues",
      numbers: eligible.map((issue) => issue.number),
    };
  }

  const best = Math.min(...eligible.map((issue) => PRIORITY_RANK[issue.priority]));
  const top = eligible.filter((issue) => PRIORITY_RANK[issue.priority] === best);
  if (top.length !== 1) {
    return {
      ok: false,
      code: "AMBIGUOUS",
      message: `priority tie at ${top[0].priority}`,
      numbers: top.map((issue) => issue.number),
    };
  }
  return { ok: true, issue: top[0] };
}
