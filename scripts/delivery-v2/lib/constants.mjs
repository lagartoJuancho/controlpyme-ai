export const EXPECTED_REPO = "lagartoJuancho/controlpyme-ai";
export const EXPECTED_PACKAGE = "controlpyme-ai";
export const EXPECTED_PROJECT_NUMBER = 3;
export const BASE_REF = "origin/develop";
export const CANONICAL_BRANCH = "develop";
export const CHECKPOINT_DIR = ".delivery-v2";
export const CHECKPOINT_FILE = ".delivery-v2/checkpoint.json";
export const PROMPT_FILE = ".delivery-v2/last-prompt.md";
export const DEFAULT_MAX_REMEDIATIONS = 3;
export const DEFAULT_CURSOR_TIMEOUT_MS = 30 * 60 * 1000;
export const DEFAULT_MAX_IMPLEMENTATION_ATTEMPTS = 2;
export const MAX_INFLIGHT_RESTARTS = 3;
export const STATES = Object.freeze([
  "IDLE",
  "IMPLEMENTING",
  "LOCAL_VERIFY",
  "BLOCKED",
  "LOCAL_READY",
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
