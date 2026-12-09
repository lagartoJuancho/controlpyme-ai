#!/usr/bin/env node
/**
 * Access integration test harness for @controlpyme/access session tests.
 * Runs real PostgreSQL 18, applies migrations, runs gated integration suite.
 * Issue #65.
 */
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const project = "controlpyme-access-integration";
const composeFiles = ["-f", "compose.persistence-harness.yaml"];
const hostPort = "54329"; // Use same port as persistence harness

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: repoRoot,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    ...options,
  });
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(" ")}\n${result.stdout}\n${result.stderr}`);
  }
  return result;
}

try {
  // Start PostgreSQL 18
  run("docker", ["compose", "-p", project, ...composeFiles, "up", "-d", "--wait", "postgres"]);

  // Verify PostgreSQL 18
  const version = run("docker", [
    "compose",
    "-p",
    project,
    ...composeFiles,
    "exec",
    "-T",
    "postgres",
    "psql",
    "-U",
    "controlpyme",
    "-d",
    "controlpyme",
    "-tAc",
    "SHOW server_version;",
  ]);
  const raw = version.stdout.trim();
  console.log(`PostgreSQL server_version=${raw}`);
  if (!raw.startsWith("18.")) {
    throw new Error(`Expected PostgreSQL 18.x, received ${raw}`);
  }

  // Canonical connection env for persistence CLI and integration tests
  const connectionUrl = `postgresql://controlpyme:controlpyme@127.0.0.1:${hostPort}/controlpyme`;
  const pgEnv = {
    ...process.env,
    // Primary connection string (used by cli-migrate.ts via resolveHarnessConnectionString)
    DATABASE_URL: connectionUrl,
    // Individual components for any fallback paths
    POSTGRES_HOST: "127.0.0.1",
    POSTGRES_PORT: hostPort,
    POSTGRES_DB: "controlpyme",
    POSTGRES_USER: "controlpyme",
    POSTGRES_PASSWORD: "controlpyme",
    // Test-specific marker
    CI_INTEGRATION_TESTS: "true",
  };

  // Clean schemas
  run("docker", [
    "compose",
    "-p",
    project,
    ...composeFiles,
    "exec",
    "-T",
    "postgres",
    "psql",
    "-U",
    "controlpyme",
    "-d",
    "controlpyme",
    "-v",
    "ON_ERROR_STOP=1",
    "-c",
    "DROP SCHEMA IF EXISTS access CASCADE; DROP SCHEMA IF EXISTS persistence CASCADE; DROP SCHEMA IF EXISTS system CASCADE; DROP SCHEMA IF EXISTS audit CASCADE; DROP SCHEMA IF EXISTS organization CASCADE; DROP SCHEMA IF EXISTS parties CASCADE; DROP SCHEMA IF EXISTS treasury CASCADE; DROP SCHEMA IF EXISTS sales CASCADE; DROP SCHEMA IF EXISTS expenses CASCADE; DROP SCHEMA IF EXISTS reconciliation CASCADE; DROP SCHEMA IF EXISTS drizzle CASCADE;",
  ]);

  // Apply migrations (including session migration 0005)
  run("pnpm", ["--filter", "@controlpyme/persistence", "migrate"], { env: pgEnv });

  console.log("Migrations applied (including 0005_session.sql)");

  // Verify session table exists
  const sessionTable = run("docker", [
    "compose",
    "-p",
    project,
    ...composeFiles,
    "exec",
    "-T",
    "postgres",
    "psql",
    "-U",
    "controlpyme",
    "-d",
    "controlpyme",
    "-v",
    "ON_ERROR_STOP=1",
    "-tAc",
    "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'access' AND table_name = 'session';",
  ]);
  if (!sessionTable.stdout.trim().includes("1")) {
    throw new Error("Session table not found after migration");
  }

  console.log("Session table verified");

  // Run @controlpyme/access integration tests (gated by CI_INTEGRATION_TESTS)
  run(
    "pnpm",
    [
      "--filter",
      "@controlpyme/access",
      "exec",
      "vitest",
      "run",
      "--no-file-parallelism",
      "src/session-service.integration.test.ts",
      "src/identity-resolution.integration.test.ts",
    ],
    {
      env: pgEnv,
      stdio: "inherit",
    },
  );

  console.log("access_integration_harness_ok");
} finally {
  spawnSync("docker", ["compose", "-p", project, ...composeFiles, "down", "-v"], {
    cwd: repoRoot,
    encoding: "utf8",
    stdio: "inherit",
  });
}
