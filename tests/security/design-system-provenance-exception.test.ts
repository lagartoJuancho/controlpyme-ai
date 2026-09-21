import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "../..");

/** Approved immutable provenance SHA for the CodeQL path exception (issue #83). */
const APPROVED_PROVENANCE_SHA256 =
  "ac9308a94f1899042899549a59392a47d74afb43de907c2beed12b91e238ba54";

const PROVENANCE_RELATIVE = "design-system/provenance/ControlPyme AI - Design System v1.5.html";

const CODEQL_CONFIG_RELATIVE = ".github/codeql/codeql-config.yml";
const CODEQL_WORKFLOW_RELATIVE = ".github/workflows/codeql.yml";

const MUST_REMAIN_SCANNED = [
  "design-system/src",
  "scripts/design-system",
  "tests/design-system",
] as const;

function parsePathsIgnore(configText: string): string[] {
  const lines = configText.split(/\r?\n/);
  const ignored: string[] = [];
  let inPathsIgnore = false;
  for (const raw of lines) {
    const line = raw.replace(/#.*$/, "");
    if (/^\s*$/.test(line)) {
      continue;
    }
    if (/^paths-ignore\s*:/.test(line)) {
      inPathsIgnore = true;
      continue;
    }
    if (inPathsIgnore) {
      if (/^\S/.test(line)) {
        break;
      }
      const match = /^\s*-\s*(.+)\s*$/.exec(line);
      if (!match) {
        throw new Error(`unexpected paths-ignore entry: ${raw}`);
      }
      let value = match[1].trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      ignored.push(value);
      continue;
    }
  }
  return ignored;
}

function isBroadDesignSystemIgnore(pattern: string): boolean {
  const normalized = pattern.replace(/\\/g, "/");
  if (normalized === PROVENANCE_RELATIVE) {
    return false;
  }
  return (
    normalized === "design-system/**" ||
    normalized === "design-system/*" ||
    normalized === "design-system/" ||
    normalized === "design-system" ||
    normalized.startsWith("design-system/**") ||
    /^design-system\/\*\*?$/.test(normalized) ||
    normalized === "**/*.html" ||
    normalized === "*.html"
  );
}

function pathCoveredByIgnore(target: string, pattern: string): boolean {
  const t = target.replace(/\\/g, "/");
  const p = pattern.replace(/\\/g, "/");
  if (p === t) {
    return true;
  }
  if (p.endsWith("/**")) {
    const prefix = p.slice(0, -3);
    return t === prefix || t.startsWith(`${prefix}/`);
  }
  if (p.endsWith("/*")) {
    const prefix = p.slice(0, -2);
    if (!t.startsWith(`${prefix}/`)) {
      return false;
    }
    return !t.slice(prefix.length + 1).includes("/");
  }
  if (p.includes("*")) {
    // Reject accidental globs that would cover repo-owned DS paths.
    const escaped = p
      .replace(/[.+^${}()|[\]\\]/g, "\\$&")
      .replace(/\*\*/g, ".*")
      .replace(/\*/g, "[^/]*");
    return new RegExp(`^${escaped}$`).test(t);
  }
  return false;
}

describe("Design System v1.5 provenance CodeQL exception", () => {
  it("keeps the approved provenance bytes and exact-path CodeQL ignore", () => {
    const provenancePath = join(repoRoot, PROVENANCE_RELATIVE);
    expect(existsSync(provenancePath), `missing ${PROVENANCE_RELATIVE}`).toBe(true);

    const actualSha = createHash("sha256").update(readFileSync(provenancePath)).digest("hex");
    expect(actualSha).toBe(APPROVED_PROVENANCE_SHA256);

    const configPath = join(repoRoot, CODEQL_CONFIG_RELATIVE);
    expect(existsSync(configPath), `missing ${CODEQL_CONFIG_RELATIVE}`).toBe(true);
    const configText = readFileSync(configPath, "utf8");
    const ignored = parsePathsIgnore(configText);

    expect(ignored).toEqual([PROVENANCE_RELATIVE]);
    expect(ignored.some(isBroadDesignSystemIgnore)).toBe(false);

    for (const scanned of MUST_REMAIN_SCANNED) {
      for (const pattern of ignored) {
        expect(
          pathCoveredByIgnore(scanned, pattern),
          `${scanned} must remain outside CodeQL ignore (pattern=${pattern})`,
        ).toBe(false);
        expect(
          pathCoveredByIgnore(`${scanned}/example.js`, pattern),
          `${scanned}/example.js must remain outside CodeQL ignore (pattern=${pattern})`,
        ).toBe(false);
      }
    }

    const workflow = readFileSync(join(repoRoot, CODEQL_WORKFLOW_RELATIVE), "utf8");
    expect(workflow).toMatch(/config-file:\s*\.\/\.github\/codeql\/codeql-config\.yml/);
  });
});
