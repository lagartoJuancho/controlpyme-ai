export const EXPECTED_REPO = "lagartoJuancho/controlpyme-ai";
export const EXPECTED_PACKAGE = "controlpyme-ai";
export const EXPECTED_PROJECT_NUMBER = 3;
export const BASE_REF = "origin/develop";
export const CANONICAL_BRANCH = "develop";
export const CHECKPOINT_DIR = ".delivery-v2";
export const CHECKPOINT_FILE = ".delivery-v2/checkpoint.json";
export const PROMPT_FILE = ".delivery-v2/last-prompt.md";
export const REVIEW_ARTIFACT_FILE = ".delivery-v2/last-review.json";
export const DEFAULT_MAX_REMEDIATIONS = 3;
export const DEFAULT_MAX_PUSHES = 3;
export const DEFAULT_CURSOR_TIMEOUT_MS = 30 * 60 * 1000;
export const DEFAULT_MAX_IMPLEMENTATION_ATTEMPTS = 2;
export const DEFAULT_POLL_INTERVAL_MS = 30_000;
export const DEFAULT_CI_TIMEOUT_MS = 60 * 60 * 1000;
export const MAX_INFLIGHT_RESTARTS = 3;
export const CHECKPOINT_VERSION = 2;

export const STATES = Object.freeze([
  "IDLE",
  "IMPLEMENTING",
  "LOCAL_VERIFY",
  "LOCAL_READY",
  "PUBLISHING",
  "WAIT_CI",
  "REVIEW",
  "FINAL_GATES",
  "MERGING",
  "DONE",
  "NEXT_READY",
  "BLOCKED",
]);

export const REVIEW_RESULTS = Object.freeze(["APPROVE", "CHANGES_REQUIRED", "HUMAN_REQUIRED"]);

export const CI_CONCLUSIONS = Object.freeze([
  "pending",
  "success",
  "failure",
  "infrastructure",
  "unknown",
]);

export const PERSISTENCE_LABELS = Object.freeze([
  "risk:financial-integrity",
  "risk:tenant-isolation",
  "risk:migration",
  "risk:concurrency",
  "risk:data-loss",
  "gate:rls",
  "gate:concurrency",
]);

export const EXPENSIVE_GATE_LABELS = Object.freeze([
  "gate:rls",
  "gate:concurrency",
  "risk:financial-integrity",
  "risk:tenant-isolation",
  "risk:migration",
  "risk:concurrency",
  "risk:data-loss",
  "needs:financial-qa",
]);

export const REJECTED_PUBLISH_PATH_PATTERNS = Object.freeze([
  /^\.delivery-v2\//,
  /^\.env(\.|$)/,
  /(^|\/)\.DS_Store$/,
  /\.tmp$/i,
  /\.temp$/i,
  /(^|\/)probe[-_.]/i,
  /(^|\/)tmp\//i,
  /^node_modules\//,
  /^\.git\//,
]);
