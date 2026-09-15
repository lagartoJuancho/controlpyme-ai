/**
 * Destructive migration policy gate (D-ARCH-396 / #40).
 * Fails closed unless elevated review/documentation exists.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { getAllMigrationTags } from "./migration-journal.js";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

export type DestructiveOperation =
  | "DROP TABLE"
  | "DROP COLUMN"
  | "ALTER COLUMN TYPE"
  | "DROP CONSTRAINT"
  | "DROP INDEX"
  | "TRUNCATE";

export type ElevatedReview = {
  readonly migration: string;
  readonly operation: DestructiveOperation;
  readonly reviewer: string;
  readonly justification: string;
  readonly approved_at: string;
};

export type DestructiveMigrationViolation = {
  readonly migration: string;
  readonly operation: DestructiveOperation;
  readonly line: number;
  readonly sql: string;
};

const DESTRUCTIVE_PATTERNS: ReadonlyArray<{
  operation: DestructiveOperation;
  pattern: RegExp;
}> = [
  { operation: "DROP TABLE", pattern: /\bDROP\s+TABLE\b/i },
  { operation: "DROP COLUMN", pattern: /\bDROP\s+COLUMN\b/i },
  { operation: "ALTER COLUMN TYPE", pattern: /\bALTER\s+COLUMN\s+\w+\s+TYPE\b/i },
  { operation: "DROP CONSTRAINT", pattern: /\bDROP\s+CONSTRAINT\b/i },
  { operation: "DROP INDEX", pattern: /\bDROP\s+INDEX\b/i },
  { operation: "TRUNCATE", pattern: /\bTRUNCATE\b/i },
];

export function scanMigrationForDestructiveOperations(
  migrationTag: string,
  sql: string,
): readonly DestructiveMigrationViolation[] {
  const violations: DestructiveMigrationViolation[] = [];
  const lines = sql.split("\n");

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const trimmed = line.trim();

    if (trimmed.startsWith("--")) {
      continue;
    }

    for (const { operation, pattern } of DESTRUCTIVE_PATTERNS) {
      if (pattern.test(trimmed)) {
        violations.push({
          migration: migrationTag,
          operation,
          line: i + 1,
          sql: trimmed.substring(0, 80),
        });
      }
    }
  }

  return violations;
}

export function readElevatedReviews(): readonly ElevatedReview[] {
  const reviewsPath = join(repoRoot, "quality", "migration-elevated-reviews.yml");
  try {
    const content = readFileSync(reviewsPath, "utf8");
    const lines = content.split("\n");
    const reviews: ElevatedReview[] = [];
    let current: {
      migration?: string;
      operation?: DestructiveOperation;
      reviewer?: string;
      justification?: string;
      approved_at?: string;
    } | null = null;

    for (const line of lines) {
      const trimmed = line.trim();
      if (trimmed.startsWith("- migration:")) {
        if (
          current &&
          current.migration &&
          current.operation &&
          current.reviewer &&
          current.justification &&
          current.approved_at
        ) {
          reviews.push(current as ElevatedReview);
        }
        current = { migration: trimmed.split(":")[1]!.trim() };
      } else if (current) {
        if (trimmed.startsWith("operation:")) {
          current.operation = trimmed.split(":")[1]!.trim() as DestructiveOperation;
        } else if (trimmed.startsWith("reviewer:")) {
          current.reviewer = trimmed.split(":")[1]!.trim();
        } else if (trimmed.startsWith("justification:")) {
          current.justification = trimmed.substring(trimmed.indexOf(":") + 1).trim();
        } else if (trimmed.startsWith("approved_at:")) {
          current.approved_at = trimmed.split(":")[1]!.trim();
        }
      }
    }

    if (
      current &&
      current.migration &&
      current.operation &&
      current.reviewer &&
      current.justification &&
      current.approved_at
    ) {
      reviews.push(current as ElevatedReview);
    }

    return reviews;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return [];
    }
    throw error;
  }
}

export function checkDestructiveMigrations(): {
  readonly violations: readonly DestructiveMigrationViolation[];
  readonly unapprovedViolations: readonly DestructiveMigrationViolation[];
} {
  const migrationsDir = join(dirname(fileURLToPath(import.meta.url)), "..", "migrations");
  const tags = getAllMigrationTags();
  const approvedReviews = readElevatedReviews();

  const allViolations: DestructiveMigrationViolation[] = [];
  const unapproved: DestructiveMigrationViolation[] = [];

  for (const tag of tags) {
    const sqlPath = join(migrationsDir, `${tag}.sql`);
    let sql: string;
    try {
      sql = readFileSync(sqlPath, "utf8");
    } catch {
      continue;
    }

    const violations = scanMigrationForDestructiveOperations(tag, sql);
    allViolations.push(...violations);

    for (const violation of violations) {
      const approved = approvedReviews.some(
        (review) =>
          review.migration === violation.migration && review.operation === violation.operation,
      );
      if (!approved) {
        unapproved.push(violation);
      }
    }
  }

  return {
    violations: allViolations,
    unapprovedViolations: unapproved,
  };
}
