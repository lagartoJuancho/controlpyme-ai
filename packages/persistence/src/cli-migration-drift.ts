#!/usr/bin/env node
/**
 * Fail-closed migration metadata gate (D-ARCH-333).
 * 1) drizzle-kit check — journal/snapshots consistent
 * 2) drizzle-kit generate on unchanged schema must create no new migration files
 */
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const packageRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const migrationsDir = join(packageRoot, "migrations");
const metaDir = join(migrationsDir, "meta");

function listMigrationArtifacts() {
  const sql = readdirSync(migrationsDir)
    .filter((name) => name.endsWith(".sql"))
    .sort();
  const meta = existsSync(metaDir)
    ? readdirSync(metaDir)
        .filter((name) => name !== "." && name !== "..")
        .sort()
    : [];
  return { sql, meta };
}

function runDrizzleKit(args: string[]) {
  const result = spawnSync("pnpm", ["exec", "drizzle-kit", ...args], {
    cwd: packageRoot,
    encoding: "utf8",
  });
  return result;
}

const before = listMigrationArtifacts();
if (!before.sql.includes("0000_harness_probe.sql")) {
  throw new Error("missing reviewed initial migration 0000_harness_probe.sql");
}
if (!before.meta.includes("_journal.json") || !before.meta.includes("0000_snapshot.json")) {
  throw new Error("missing drizzle migration journal/snapshot metadata");
}

const check = runDrizzleKit(["check", "--config", "drizzle.config.ts"]);
if (check.status !== 0) {
  throw new Error(`drizzle-kit check failed\n${check.stdout}\n${check.stderr}`);
}

const generate = runDrizzleKit([
  "generate",
  "--name",
  "drift_probe_must_not_exist",
  "--config",
  "drizzle.config.ts",
]);
if (generate.status !== 0) {
  throw new Error(`drizzle-kit generate failed\n${generate.stdout}\n${generate.stderr}`);
}
const combined = `${generate.stdout}\n${generate.stderr}`;
if (!/No schema changes, nothing to migrate/i.test(combined)) {
  throw new Error(`expected no-schema-change generate output, received:\n${combined}`);
}

const after = listMigrationArtifacts();
if (JSON.stringify(after) !== JSON.stringify(before)) {
  throw new Error(
    `migration metadata drifted after no-op generate\nbefore=${JSON.stringify(before)}\nafter=${JSON.stringify(after)}`,
  );
}

console.log("persistence_migration_drift_ok");
