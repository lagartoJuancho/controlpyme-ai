/**
 * Reviewed migration journal helpers (D-ARCH-333 / D-ARCH-396).
 * Upgrade baseline is the journal entry immediately before HEAD (HEAD-1).
 */
import { createHash } from "node:crypto";
import { cpSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import type { PersistenceClient } from "./client.js";
import { migrationsFolder } from "./client.js";

export type MigrationJournalEntry = {
  readonly idx: number;
  readonly version: string;
  readonly when: number;
  readonly tag: string;
  readonly breakpoints: boolean;
};

export type MigrationJournal = {
  readonly version: string;
  readonly dialect: string;
  readonly entries: readonly MigrationJournalEntry[];
};

/** Tables expected at HEAD after all reviewed fixture migrations. */
export const HEAD_PERSISTENCE_TABLES = [
  "persistence.concurrency_probe",
  "persistence.harness_probe",
  "persistence.money_rate_probe",
  "persistence.tenancy_child",
  "persistence.tenancy_parent",
] as const;

export const HEAD_TENANT_INDEXES = [
  "tenancy_child_workspace_id_id_pk",
  "tenancy_child_workspace_parent_idx",
  "tenancy_parent_workspace_id_id_pk",
  "tenancy_parent_workspace_idx",
] as const;

/**
 * Pinned previous-schema fixture for the upgrade suite.
 * Includes harness + tenant-safe keys + Money/rate probes so upgrade can prove
 * data preservation and constraint/precision continuity through later migrations.
 */
export const UPGRADE_BASELINE_TAG = "0002_money_rate_probe";

export function readMigrationJournal(folder: string = migrationsFolder()): MigrationJournal {
  const journalPath = join(folder, "meta/_journal.json");
  const journal = JSON.parse(readFileSync(journalPath, "utf8")) as MigrationJournal;
  if (!Array.isArray(journal.entries) || journal.entries.length < 1) {
    throw new Error("migration journal must contain at least one reviewed entry");
  }
  return journal;
}

export function listMigrationTags(folder: string = migrationsFolder()): readonly string[] {
  return readMigrationJournal(folder).entries.map((entry) => entry.tag);
}

/**
 * Resolve the pinned upgrade baseline tag. Fail closed when the fixture is
 * missing or when HEAD has not advanced past it.
 */
export function resolveUpgradeBaselineTag(folder: string = migrationsFolder()): string {
  const tags = listMigrationTags(folder);
  if (!tags.includes(UPGRADE_BASELINE_TAG)) {
    throw new Error(
      `D-ARCH-396: upgrade baseline fixture ${UPGRADE_BASELINE_TAG} missing from migration journal`,
    );
  }
  if (tags[tags.length - 1] === UPGRADE_BASELINE_TAG) {
    throw new Error(
      `D-ARCH-396: upgrade suite requires at least one reviewed migration after ${UPGRADE_BASELINE_TAG}`,
    );
  }
  return UPGRADE_BASELINE_TAG;
}

export function resolveHeadMigrationTag(folder: string = migrationsFolder()): string {
  const tags = listMigrationTags(folder);
  return tags[tags.length - 1]!;
}

export function migrationSqlHash(tag: string, folder: string = migrationsFolder()): string {
  const sql = readFileSync(join(folder, `${tag}.sql`));
  return createHash("sha256").update(sql).digest("hex");
}

/**
 * Wipe persistence + drizzle schemas so fresh/upgrade suites start from empty authority.
 */
export async function resetPersistenceSchemas(client: PersistenceClient): Promise<void> {
  await client.pool.query(`DROP SCHEMA IF EXISTS persistence CASCADE`);
  await client.pool.query(`DROP SCHEMA IF EXISTS drizzle CASCADE`);
}

/**
 * Apply migrations from empty / current state through `throughTag` inclusive
 * by materializing a truncated journal folder (same SQL hashes as the reviewed chain).
 */
export async function applyMigrationsThrough(
  client: PersistenceClient,
  throughTag: string,
  folder: string = migrationsFolder(),
): Promise<void> {
  const journal = readMigrationJournal(folder);
  const throughIdx = journal.entries.findIndex((entry) => entry.tag === throughTag);
  if (throughIdx < 0) {
    throw new Error(`unknown migration tag for upgrade baseline: ${throughTag}`);
  }

  const subset = journal.entries.slice(0, throughIdx + 1);
  const tempRoot = mkdtempSync(join(tmpdir(), "cpy-mig-through-"));
  try {
    mkdirSync(join(tempRoot, "meta"), { recursive: true });
    for (const entry of subset) {
      cpSync(join(folder, `${entry.tag}.sql`), join(tempRoot, `${entry.tag}.sql`));
    }
    writeFileSync(
      join(tempRoot, "meta/_journal.json"),
      `${JSON.stringify({ ...journal, entries: subset }, null, 2)}\n`,
    );
    await migrate(client.db, { migrationsFolder: tempRoot });
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
}

export async function assertAppliedMigrationCount(
  client: PersistenceClient,
  expected: number,
): Promise<void> {
  const result = await client.pool.query<{ count: string }>(
    `SELECT count(*)::text AS count FROM drizzle.__drizzle_migrations`,
  );
  const count = Number(result.rows[0]?.count ?? "0");
  if (count !== expected) {
    throw new Error(`expected ${expected} applied migrations, found ${count}`);
  }
}

export async function assertHeadSchemaObjects(client: PersistenceClient): Promise<void> {
  const tables = await client.pool.query<{ rel: string }>(
    `SELECT n.nspname || '.' || c.relname AS rel
     FROM pg_class c
     JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'persistence' AND c.relkind = 'r'
     ORDER BY 1`,
  );
  const tableNames = tables.rows.map((row) => row.rel);
  for (const expected of HEAD_PERSISTENCE_TABLES) {
    if (!tableNames.includes(expected)) {
      throw new Error(`HEAD schema missing table ${expected}; found=${tableNames.join(",")}`);
    }
  }

  const indexes = await client.pool.query<{ indexname: string }>(
    `SELECT indexname
     FROM pg_indexes
     WHERE schemaname = 'persistence'
       AND tablename IN ('tenancy_parent', 'tenancy_child')
     ORDER BY indexname`,
  );
  const indexNames = indexes.rows.map((row) => row.indexname);
  for (const expected of HEAD_TENANT_INDEXES) {
    if (!indexNames.includes(expected)) {
      throw new Error(`HEAD schema missing index ${expected}; found=${indexNames.join(",")}`);
    }
  }

  const fk = await client.pool.query<{ conname: string }>(
    `SELECT conname
     FROM pg_constraint
     WHERE conname = 'tenancy_child_parent_workspace_fk'`,
  );
  if (fk.rows.length !== 1) {
    throw new Error("HEAD schema missing tenancy_child_parent_workspace_fk");
  }
}
