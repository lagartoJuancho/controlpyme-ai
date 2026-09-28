const FAILURE_CLASSES = new Set(["infrastructure", "implementation", "timeout"]);

const INFRASTRUCTURE_PATTERNS = [
  /Workspace Trust Required/i,
  /Not logged in/i,
  /spawn(?:Sync)?\s+agent\s+ENOENT|agent:\s+ENOENT/i,
  /INVALID agent\b/i,
];

export function isFailureClass(value) {
  return FAILURE_CLASSES.has(value);
}

export function classifyAgentFailure(failure) {
  if (failure?.timedOut) return "timeout";
  const text = [failure?.summary, failure?.stderr, failure?.stdout].filter(Boolean).join("\n");
  if (INFRASTRUCTURE_PATTERNS.some((pattern) => pattern.test(text))) return "infrastructure";
  return "implementation";
}

export function isInfrastructureCheckpoint(checkpoint) {
  if (!checkpoint || checkpoint.state !== "BLOCKED") return false;
  if (checkpoint.blockedClass === "infrastructure") return true;
  if (checkpoint.blockedClass === "implementation" || checkpoint.blockedClass === "timeout") {
    return false;
  }
  return (
    classifyAgentFailure({
      timedOut: false,
      summary: `${checkpoint.blockedReason || ""}\n${checkpoint.lastFailure?.summary || ""}`,
    }) === "infrastructure"
  );
}
