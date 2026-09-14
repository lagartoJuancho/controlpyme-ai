/**
 * Migration journal helpers for fresh/upgrade testing (D-ARCH-396 / #40).
 * Parses drizzle-kit journal and enables controlled partial application.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import type { PersistenceClient } from "./client.js";

const packageRoot = join(dirname(fileURLToPath(import.meta.url)), "..");

export type JournalEntry = {
  readonly idx: number;
  readonly version: string;
  readonly when: number;
  readonly tag: string;
  readonly breakpoints: boolean;
};

export type MigrationJournal = {
  readonly version: string;
  readonly dialect: string;
  readonly entries: readonly JournalEntry[];
};

export function readMigrationJournal(): MigrationJournal {
  const journalPath = join(packageRoot, "migrations", "meta", "_journal.json");
  const raw = readFileSync(journalPath, "utf8");
  return JSON.parse(raw) as MigrationJournal;
}

/**
 * Apply migrations up to and including the given tag.
 * For upgrade testing: apply baseline tag, seed data, then apply remaining to HEAD.
 */
export async function applyMigrationsUpToTag(
  client: PersistenceClient,
  targetTag: string,
): Promise<void> {
  const journal = readMigrationJournal();
  const targetEntry = journal.entries.find((e) => e.tag === targetTag);
  if (!targetEntry) {
    throw new Error(`Migration tag ${targetTag} not found in journal`);
  }

  const migrationsToApply = journal.entries.filter((e) => e.idx <= targetEntry.idx);
  if (migrationsToApply.length === 0) {
    return;
  }

  const tempJournal: MigrationJournal = {
    version: journal.version,
    dialect: journal.dialect,
    entries: migrationsToApply,
  };

  const tempDir = join(packageRoot, "migrations", ".temp-migration-subset");
  const fs = await import("node:fs/promises");
  await fs.mkdir(join(tempDir, "meta"), { recursive: true });
  await fs.writeFile(join(tempDir, "meta", "_journal.json"), JSON.stringify(tempJournal, null, 2));

  for (const entry of migrationsToApply) {
    const sourceSql = join(packageRoot, "migrations", `${entry.tag}.sql`);
    const destSql = join(tempDir, `${entry.tag}.sql`);
    await fs.copyFile(sourceSql, destSql);

    const sourceSnapshot = join(
      packageRoot,
      "migrations",
      "meta",
      `${entry.tag.split("_")[0]}_snapshot.json`,
    );
    const destSnapshot = join(tempDir, "meta", `${entry.tag.split("_")[0]}_snapshot.json`);
    try {
      await fs.copyFile(sourceSnapshot, destSnapshot);
    } catch {
      // Snapshot may not exist for all entries
    }
  }

  await migrate(client.db, { migrationsFolder: tempDir });

  await fs.rm(tempDir, { recursive: true, force: true });
}

/**
 * Get the previous migration tag (HEAD-1) for upgrade testing.
 * Returns undefined if there's only one migration.
 */
export function getPreviousMigrationTag(): string | undefined {
  const journal = readMigrationJournal();
  if (journal.entries.length < 2) {
    return undefined;
  }
  return journal.entries[journal.entries.length - 2]!.tag;
}

/**
 * Get all migration tags in order.
 */
export function getAllMigrationTags(): readonly string[] {
  const journal = readMigrationJournal();
  return journal.entries.map((e) => e.tag);
}
