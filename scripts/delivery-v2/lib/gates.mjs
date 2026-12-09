import { EXPENSIVE_GATE_LABELS } from "./constants.mjs";

/**
 * Determine applicable final gates without inventing or launching expensive remote gates.
 * v0.1 fail-closed: if an expensive gate is required but cannot be executed safely → BLOCKED.
 */
export function resolveFinalGates({ issue, persistenceMode }) {
  const labels = issue?.labels || [];
  const required = [];
  const notes = [];

  if (labels.includes("needs:financial-qa")) {
    required.push("needs:financial-qa");
    notes.push("needs:financial-qa requires human acceptance before merge");
  }

  const expensive = labels.filter((label) => EXPENSIVE_GATE_LABELS.includes(label));
  for (const label of expensive) {
    if (label === "needs:financial-qa") continue;
    required.push(label);
  }

  if (persistenceMode === "persistence") {
    required.push("local-persistence-verify");
  } else {
    required.push("local-base-verify");
  }

  return {
    required: [...new Set(required)],
    notes,
  };
}

export function evaluateFinalGates({ state, issue }) {
  const plan = resolveFinalGates({
    issue,
    persistenceMode: state.persistenceMode,
  });
  const satisfied = new Set();
  const localGate =
    state.persistenceMode === "persistence" ? "local-persistence-verify" : "local-base-verify";
  const evidence = state.verification;
  const boundSha = state.publishedHeadSha || null;
  if (
    evidence &&
    evidence.ok === true &&
    evidence.mode === state.persistenceMode &&
    typeof evidence.sha === "string" &&
    boundSha &&
    evidence.sha === boundSha
  ) {
    satisfied.add(localGate);
  }

  if (state.ci?.conclusion === "success" && state.ci?.sha === state.publishedHeadSha) {
    satisfied.add("cheap-ci-exact-sha");
  }
  if (state.reviewResult === "APPROVE" && state.reviewedSha === state.publishedHeadSha) {
    satisfied.add("independent-review-exact-sha");
  }

  const blocking = [];
  for (const gate of plan.required) {
    if (gate === "local-base-verify" || gate === "local-persistence-verify") {
      if (!satisfied.has(gate)) blocking.push(gate);
      continue;
    }
    if (gate === "needs:financial-qa") {
      blocking.push(gate);
      continue;
    }
    // Expensive remote gates: no safe automatic executor in v0.1.
    blocking.push(gate);
  }

  state.gates = {
    required: plan.required,
    satisfied: [...satisfied],
    notes: plan.notes,
  };

  if (blocking.length > 0) {
    return {
      ok: false,
      block: true,
      reason: `final gates not safely satisfiable: ${blocking.join(", ")}`,
      gates: state.gates,
    };
  }

  // Base path requires cheap CI + independent review + local verify only.
  const mustHave = ["cheap-ci-exact-sha", "independent-review-exact-sha"];
  const missing = mustHave.filter((gate) => !satisfied.has(gate));
  if (missing.length > 0) {
    return {
      ok: false,
      block: true,
      reason: `merge gates incomplete: ${missing.join(", ")}`,
      gates: state.gates,
    };
  }

  return { ok: true, gates: state.gates };
}
