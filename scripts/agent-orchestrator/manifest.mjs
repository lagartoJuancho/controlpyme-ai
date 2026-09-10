import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseOrchestrationYaml } from "./yaml-lite.mjs";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "../..");

export const ORCHESTRATION_MANIFEST_PATH = "quality/agent-orchestration.yml";

/**
 * @typedef {{
 *   version: number,
 *   kill_switch_variable: string,
 *   cursor_api_key_secret: string,
 *   max_remediation_attempts: number,
 *   independent_review_check_name: string,
 *   agent_branch_prefix: string,
 *   managed_label: string,
 *   base_branch: string,
 *   cursor_cli: {
 *     version: string,
 *     download_url_template: string,
 *     linux_x64_url: string,
 *     binary_name: string,
 *     implement_args: string[],
 *     review_args: string[],
 *   },
 *   required_status_contexts: string[],
 *   issues: Record<string, { depends_on?: number[], serialization_group?: string }>,
 * }} OrchestrationManifest
 */

/**
 * @param {string} [source]
 * @returns {OrchestrationManifest}
 */
export function loadOrchestrationManifest(source) {
  const text = source ?? readFileSync(join(repoRoot, ORCHESTRATION_MANIFEST_PATH), "utf8");
  const parsed = parseOrchestrationYaml(text);
  return validateManifest(parsed);
}

/**
 * @param {unknown} value
 * @returns {OrchestrationManifest}
 */
export function validateManifest(value) {
  if (!value || typeof value !== "object") {
    throw new Error("orchestration manifest must be an object");
  }
  const m = /** @type {Record<string, any>} */ (value);
  if (m.version !== 1) throw new Error("orchestration manifest version must be 1");
  if (m.max_remediation_attempts !== 3) {
    throw new Error("max_remediation_attempts must be 3 for v1");
  }
  if (!m.cursor_cli?.version || m.cursor_cli.version.includes("latest")) {
    throw new Error("cursor_cli.version must be a pinned non-latest version");
  }
  if (!Array.isArray(m.required_status_contexts) || m.required_status_contexts.length === 0) {
    throw new Error("required_status_contexts must be a non-empty array");
  }
  if (!m.issues || typeof m.issues !== "object") {
    throw new Error("issues map is required");
  }
  for (const [id, cfg] of Object.entries(m.issues)) {
    if (!/^\d+$/.test(id)) throw new Error(`issue key must be numeric string: ${id}`);
    if (cfg && typeof cfg === "object" && cfg.depends_on && !Array.isArray(cfg.depends_on)) {
      throw new Error(`depends_on must be an array for issue ${id}`);
    }
  }
  return /** @type {OrchestrationManifest} */ (m);
}

/**
 * @param {OrchestrationManifest} manifest
 * @param {number|string} issueNumber
 */
export function getIssuePlan(manifest, issueNumber) {
  const key = String(issueNumber);
  const plan = manifest.issues[key];
  if (!plan) {
    return {
      issueNumber: Number(key),
      depends_on: [],
      serialization_group: undefined,
      listed: false,
    };
  }
  return {
    issueNumber: Number(key),
    depends_on: (plan.depends_on ?? []).map(Number),
    serialization_group: plan.serialization_group,
    listed: true,
  };
}

/**
 * @param {OrchestrationManifest} manifest
 * @param {ReadonlySet<number>|number[]} closedIssueNumbers
 * @param {{ openIssueNumbers?: ReadonlySet<number>|number[], activeSerializationGroups?: ReadonlySet<string>|string[] }} [busy]
 */
export function listExecutableIssues(manifest, closedIssueNumbers, busy = {}) {
  const closed = new Set([...closedIssueNumbers].map(Number));
  const openIssues = new Set([...(busy.openIssueNumbers ?? [])].map(Number));
  const activeGroups = new Set([...(busy.activeSerializationGroups ?? [])].map(String));

  /** @type {number[]} */
  const ready = [];
  for (const [id, cfg] of Object.entries(manifest.issues)) {
    const issueNumber = Number(id);
    if (closed.has(issueNumber)) continue;
    if (openIssues.has(issueNumber)) continue;
    const deps = (cfg.depends_on ?? []).map(Number);
    if (!deps.every((dep) => closed.has(dep))) continue;
    const group = cfg.serialization_group;
    if (group && activeGroups.has(group)) continue;
    ready.push(issueNumber);
  }
  return ready.sort((a, b) => a - b);
}

/**
 * True when two issues would conflict on a shared serialization group.
 * @param {OrchestrationManifest} manifest
 * @param {number|string} a
 * @param {number|string} b
 */
export function shareSerializationGroup(manifest, a, b) {
  const ga = getIssuePlan(manifest, a).serialization_group;
  const gb = getIssuePlan(manifest, b).serialization_group;
  return Boolean(ga && gb && ga === gb);
}
