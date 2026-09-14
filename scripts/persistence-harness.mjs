#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const project = "controlpyme-persistence-harness";
const composeFiles = ["-f", "compose.persistence-harness.yaml"];
const hostPort = "54329";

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
  run("docker", ["compose", "-p", project, ...composeFiles, "up", "-d", "--wait", "postgres"]);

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

  const pgEnv = {
    ...process.env,
    POSTGRES_HOST: "127.0.0.1",
    POSTGRES_PORT: hostPort,
    POSTGRES_DB: "controlpyme",
    POSTGRES_USER: "controlpyme",
    POSTGRES_PASSWORD: "controlpyme",
  };

  run("pnpm", ["--filter", "@controlpyme/persistence", "check"]);

  const integrationEnv = {
    ...pgEnv,
    PERSISTENCE_INTEGRATION: "1",
  };

  // Fresh + upgrade suites reset schemas themselves and must run before
  // shared regression suites. Empty/skipped suites are not accepted as PASS.
  const migrationSuites = run(
    "pnpm",
    [
      "--filter",
      "@controlpyme/persistence",
      "exec",
      "vitest",
      "run",
      "--reporter=default",
      "src/migration-fresh.integration.test.ts",
      "src/migration-upgrade.integration.test.ts",
    ],
    { env: integrationEnv },
  );
  const migrationOutput = `${migrationSuites.stdout}\n${migrationSuites.stderr}`;
  if (!/\b[1-9]\d*\s+passed\b/.test(migrationOutput)) {
    throw new Error(
      `D-ARCH-396: fresh/upgrade migration suites produced no passing tests (empty/skipped is not PASS)\n${migrationOutput}`,
    );
  }

  const probe = run("docker", [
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
    "INSERT INTO persistence.harness_probe(note) VALUES ('harness') RETURNING note;",
  ]);
  if (!probe.stdout.includes("harness")) {
    throw new Error(`expected harness probe insert, got: ${probe.stdout}`);
  }

  const regression = run(
    "pnpm",
    [
      "--filter",
      "@controlpyme/persistence",
      "exec",
      "vitest",
      "run",
      "--reporter=default",
      "src/tenancy.integration.test.ts",
      "src/money.integration.test.ts",
      "src/concurrency.integration.test.ts",
    ],
    { env: integrationEnv },
  );
  const regressionOutput = `${regression.stdout}\n${regression.stderr}`;
  if (!/\b[1-9]\d*\s+passed\b/.test(regressionOutput)) {
    throw new Error(`persistence regression suites produced no passing tests\n${regressionOutput}`);
  }

  console.log("persistence_harness_ok");
} finally {
  spawnSync("docker", ["compose", "-p", project, ...composeFiles, "down", "-v"], {
    cwd: repoRoot,
    encoding: "utf8",
    stdio: "inherit",
  });
}
