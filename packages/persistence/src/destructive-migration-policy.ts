/**
 * Destructive migration elevated-review policy (D-ARCH-396).
 * Fail closed: destructive SQL cannot pass as an ordinary reviewed migration
 * without an explicit elevated-review registry entry.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { migrationsFolder } from "./client.js";
import { listMigrationTags } from "./migration-journal.js";

const packageRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = join(packageRoot, "..", "..");

export const DESTRUCTIVE_POLICY_DOC = "quality/migration-destructive-policy.md";
export const ELEVATED_REVIEWS_REGISTRY = "quality/migration-elevated-reviews.yml";

/** SQL shapes that require elevated review before ordinary merge. */
export const DESTRUCTIVE_SQL_PATTERNS: readonly {
  readonly id: string;
  readonly pattern: RegExp;
}[] = [
  { id: "drop-table", pattern: /\bDROP\s+TABLE\b/i },
  { id: "drop-column", pattern: /\bDROP\s+COLUMN\b/i },
  { id: "drop-schema", pattern: /\bDROP\s+SCHEMA\b/i },
  { id: "drop-type", pattern: /\bDROP\s+TYPE\b/i },
  { id: "truncate", pattern: /\bTRUNCATE\b/i },
  { id: "alter-column-type", pattern: /\bALTER\s+COLUMN\b[\s\S]*?\bTYPE\b/i },
  { id: "delete-from", pattern: /\bDELETE\s+FROM\b/i },
];

export type ElevatedReviewEntry = {
  readonly tag: string;
  readonly issue: string;
  readonly rationale: string;
};

export type DestructiveFinding = {
  readonly tag: string;
  readonly patternId: string;
  readonly reviewed: boolean;
};

export function detectDestructivePatterns(sql: string): readonly string[] {
  const hits: string[] = [];
  for (const entry of DESTRUCTIVE_SQL_PATTERNS) {
    if (entry.pattern.test(sql)) {
      hits.push(entry.id);
    }
  }
  return hits;
}

/**
 * Minimal YAML list parser for the elevated-reviews registry.
 * Format (documented in quality/migration-destructive-policy.md):
 *
 * ```yaml
 * reviews:
 *   - tag: 0004_example
 *     issue: "#123"
 *     rationale: "why elevated review approved this destructive change"
 * ```
 */
export function parseElevatedReviewsYaml(raw: string): readonly ElevatedReviewEntry[] {
  const reviews: ElevatedReviewEntry[] = [];
  const lines = raw.split(/\r?\n/);
  let current: { tag?: string; issue?: string; rationale?: string } | undefined;

  const flush = () => {
    if (current === undefined) {
      return;
    }
    if (!current.tag || !current.issue || !current.rationale) {
      throw new Error(
        `incomplete elevated review entry near tag=${String(current.tag)} (need tag, issue, rationale)`,
      );
    }
    reviews.push({
      tag: current.tag,
      issue: current.issue,
      rationale: current.rationale,
    });
    current = undefined;
  };

  for (const line of lines) {
    if (/^\s*#/.test(line) || line.trim() === "" || /^\s*reviews:\s*$/.test(line)) {
      continue;
    }
    const tagMatch = line.match(/^\s*-\s*tag:\s*(.+)\s*$/);
    if (tagMatch) {
      flush();
      current = { tag: tagMatch[1]!.trim().replace(/^["']|["']$/g, "") };
      continue;
    }
    const issueMatch = line.match(/^\s*issue:\s*(.+)\s*$/);
    if (issueMatch && current) {
      current.issue = issueMatch[1]!.trim().replace(/^["']|["']$/g, "");
      continue;
    }
    const rationaleMatch = line.match(/^\s*rationale:\s*(.+)\s*$/);
    if (rationaleMatch && current) {
      current.rationale = rationaleMatch[1]!.trim().replace(/^["']|["']$/g, "");
      continue;
    }
  }
  flush();
  return reviews;
}

export function loadElevatedReviews(
  registryPath: string = join(repoRoot, ELEVATED_REVIEWS_REGISTRY),
): readonly ElevatedReviewEntry[] {
  if (!existsSync(registryPath)) {
    throw new Error(`missing elevated-review registry ${ELEVATED_REVIEWS_REGISTRY}`);
  }
  return parseElevatedReviewsYaml(readFileSync(registryPath, "utf8"));
}

export function scanDestructiveMigrations(options?: {
  readonly migrationsDir?: string;
  readonly registryPath?: string;
}): {
  readonly findings: readonly DestructiveFinding[];
  readonly blocking: readonly DestructiveFinding[];
} {
  const migrationsDir = options?.migrationsDir ?? migrationsFolder();
  const reviews = loadElevatedReviews(options?.registryPath);
  const reviewedTags = new Set(reviews.map((entry) => entry.tag));

  const sqlFiles = readdirSync(migrationsDir)
    .filter((name) => name.endsWith(".sql"))
    .sort();
  const journalTags = new Set(listMigrationTags(migrationsDir));

  const findings: DestructiveFinding[] = [];
  for (const file of sqlFiles) {
    const tag = file.replace(/\.sql$/, "");
    if (!journalTags.has(tag)) {
      throw new Error(`migration SQL ${file} is not listed in meta/_journal.json`);
    }
    const sql = readFileSync(join(migrationsDir, file), "utf8");
    for (const patternId of detectDestructivePatterns(sql)) {
      findings.push({
        tag,
        patternId,
        reviewed: reviewedTags.has(tag),
      });
    }
  }

  const blocking = findings.filter((finding) => !finding.reviewed);
  return { findings, blocking };
}

export function assertDestructiveMigrationsReviewed(options?: {
  readonly migrationsDir?: string;
  readonly registryPath?: string;
  readonly policyDocPath?: string;
}): void {
  const policyDocPath = options?.policyDocPath ?? join(repoRoot, DESTRUCTIVE_POLICY_DOC);
  if (!existsSync(policyDocPath)) {
    throw new Error(`missing destructive migration policy ${DESTRUCTIVE_POLICY_DOC}`);
  }

  const { blocking } = scanDestructiveMigrations(options);
  if (blocking.length > 0) {
    const detail = blocking.map((finding) => `${finding.tag} [${finding.patternId}]`).join(", ");
    throw new Error(
      `D-ARCH-396: destructive migration(s) lack elevated review in ${ELEVATED_REVIEWS_REGISTRY}: ${detail}`,
    );
  }
}
