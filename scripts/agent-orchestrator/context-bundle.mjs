/**
 * Trusted context bundles for Cursor prompts.
 * Built by orchestration steps with GH_TOKEN; never passed into Cursor's environment.
 * Bundles are data-only (no secrets).
 */

import { writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

/**
 * Linear baseline ID extraction (avoids CodeQL ReDoS warning on \d+ with library input).
 * Extracts D-ARCH-NNN, C-ARCH-NNN, NFR-NNN, INV-NNN, CPY-BASE-NNN (with optional .M minor).
 * @param {string} text
 * @returns {string[]}
 */
export function extractBaselineIds(text) {
  const s = String(text ?? "");
  const prefixes = ["D-ARCH-", "D-PLAN-", "D-UI-", "C-ARCH-", "NFR-", "INV-", "CPY-BASE-"];
  const ids = [];
  for (const prefix of prefixes) {
    let idx = 0;
    while (idx < s.length) {
      idx = s.indexOf(prefix, idx);
      if (idx === -1) break;
      if (idx > 0 && /\w/.test(s[idx - 1])) {
        idx += prefix.length;
        continue;
      }
      let end = idx + prefix.length;
      while (end < s.length && s[end] >= "0" && s[end] <= "9") {
        end++;
      }
      if (end === idx + prefix.length) {
        idx += prefix.length;
        continue;
      }
      if (end < s.length && s[end] === ".") {
        let dotEnd = end + 1;
        while (dotEnd < s.length && s[dotEnd] >= "0" && s[dotEnd] <= "9") {
          dotEnd++;
        }
        if (dotEnd > end + 1 && (dotEnd === s.length || !/\w/.test(s[dotEnd]))) {
          ids.push(s.slice(idx, dotEnd));
          idx = dotEnd;
          continue;
        }
      }
      if (end === s.length || !/\w/.test(s[end])) {
        ids.push(s.slice(idx, end));
      }
      idx = end;
    }
  }
  return [...new Set(ids)].sort();
}

/**
 * @param {unknown} value
 */
function scrubSecrets(value) {
  if (typeof value === "string") {
    return value
      .replace(/ghp_[A-Za-z0-9]{20,}/g, "[REDACTED_TOKEN]")
      .replace(/github_pat_[A-Za-z0-9_]{20,}/g, "[REDACTED_TOKEN]")
      .replace(/CURSOR_API_KEY\s*[:=]\s*\S+/gi, "CURSOR_API_KEY=[REDACTED]");
  }
  if (Array.isArray(value)) return value.map(scrubSecrets);
  if (value && typeof value === "object") {
    /** @type {Record<string, unknown>} */
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      const lower = k.toLowerCase();
      if (lower.includes("token") || lower.includes("api_key") || lower.includes("secret")) {
        out[k] = typeof v === "boolean" ? v : Boolean(v);
        continue;
      }
      out[k] = scrubSecrets(v);
    }
    return out;
  }
  return value;
}

/**
 * @param {{
 *   kind: 'implement' | 'remediate' | 'review',
 *   issue: { number: number, title?: string, body?: string, state?: string },
 *   comments?: Array<{ id?: number, author?: string, body?: string, created_at?: string }>,
 *   parentEpic?: { number?: number, title?: string, body?: string } | null,
 *   pr?: { number?: number, title?: string, body?: string, head_sha?: string, base?: string } | null,
 *   diff?: string,
 *   checksSummary?: Array<{ name: string, conclusion?: string | null, status?: string }>,
 *   findings?: unknown,
 * }} input
 */
export function buildContextBundle(input) {
  const issueBody = String(input.issue.body ?? "");
  const commentBodies = (input.comments ?? []).map((c) => String(c.body ?? ""));
  const epicBody = String(input.parentEpic?.body ?? "");
  const prBody = String(input.pr?.body ?? "");
  const baselineIds = extractBaselineIds(
    [issueBody, ...commentBodies, epicBody, prBody].join("\n"),
  );

  const bundle = scrubSecrets({
    kind: input.kind,
    generated_at: new Date().toISOString(),
    issue: {
      number: input.issue.number,
      title: input.issue.title ?? "",
      state: input.issue.state ?? "",
      body: issueBody,
    },
    comments: (input.comments ?? []).map((c) => ({
      id: c.id,
      author: c.author,
      created_at: c.created_at,
      body: c.body,
    })),
    parent_epic: input.parentEpic
      ? {
          number: input.parentEpic.number,
          title: input.parentEpic.title,
          body: input.parentEpic.body,
        }
      : null,
    baseline_ids: baselineIds,
    acceptance_criteria_present: /acceptance criteria/i.test(issueBody),
    pr: input.pr
      ? {
          number: input.pr.number,
          title: input.pr.title,
          body: input.pr.body,
          head_sha: input.pr.head_sha,
          base: input.pr.base ?? "develop",
        }
      : null,
    diff: input.diff ? String(input.diff).slice(0, 400_000) : null,
    checks_summary: input.checksSummary ?? null,
    findings: input.findings ?? null,
    notes:
      "Data-only bundle for Cursor. Do not expect GH_TOKEN or live GitHub API access inside the agent process.",
  });

  return /** @type {Record<string, unknown>} */ (bundle);
}

/**
 * @param {Record<string, unknown>} bundle
 * @param {string} filePath
 */
export function writeContextBundle(bundle, filePath) {
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, `${JSON.stringify(bundle, null, 2)}\n`, "utf8");
  return filePath;
}

/**
 * Flatten bundle fields into prompt template variables.
 * @param {Record<string, unknown>} bundle
 * @param {string} bundlePath
 */
export function bundleToPromptVars(bundle, bundlePath) {
  const issue = /** @type {Record<string, unknown>} */ (bundle.issue ?? {});
  const epic = /** @type {Record<string, unknown> | null} */ (bundle.parent_epic ?? null);
  const pr = /** @type {Record<string, unknown> | null} */ (bundle.pr ?? null);
  const baselineIds = Array.isArray(bundle.baseline_ids)
    ? bundle.baseline_ids.map(String).join(", ")
    : "";
  const comments = Array.isArray(bundle.comments)
    ? bundle.comments
        .map((c) => {
          const row = /** @type {Record<string, unknown>} */ (c);
          return `### Comment ${String(row.id ?? "")} (@${String(row.author ?? "unknown")})\n${String(row.body ?? "")}`;
        })
        .join("\n\n")
    : "";
  const checks = Array.isArray(bundle.checks_summary)
    ? bundle.checks_summary
        .map((c) => {
          const row = /** @type {Record<string, unknown>} */ (c);
          return `- ${String(row.name)}: ${String(row.status ?? "")}/${String(row.conclusion ?? "")}`;
        })
        .join("\n")
    : "";

  return {
    context_bundle_path: bundlePath,
    issue_number: String(issue.number ?? ""),
    issue_title: String(issue.title ?? ""),
    issue_body: String(issue.body ?? ""),
    issue_comments: comments,
    parent_epic_number: epic ? String(epic.number ?? "") : "",
    parent_epic_title: epic ? String(epic.title ?? "") : "",
    parent_epic_body: epic ? String(epic.body ?? "") : "",
    baseline_ids: baselineIds,
    pr_number: pr ? String(pr.number ?? "") : "",
    pr_body: pr ? String(pr.body ?? "") : "",
    pr_diff: String(bundle.diff ?? ""),
    checks_summary: checks,
    acceptance_criteria_present: bundle.acceptance_criteria_present === true ? "true" : "false",
  };
}
