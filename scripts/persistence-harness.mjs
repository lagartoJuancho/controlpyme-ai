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

  run(
    "pnpm",
    [
      "--filter",
      "@controlpyme/persistence",
      "exec",
      "vitest",
      "run",
      "src/migration-fresh.integration.test.ts",
    ],
    {
      env: {
        ...pgEnv,
        PERSISTENCE_INTEGRATION: "1",
      },
    },
  );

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
    "DROP SCHEMA IF EXISTS access CASCADE; DROP SCHEMA IF EXISTS persistence CASCADE; DROP SCHEMA IF EXISTS system CASCADE; DROP SCHEMA IF EXISTS audit CASCADE; DROP SCHEMA IF EXISTS organization CASCADE; DROP SCHEMA IF EXISTS parties CASCADE; DROP SCHEMA IF EXISTS treasury CASCADE; DROP SCHEMA IF EXISTS sales CASCADE; DROP SCHEMA IF EXISTS expenses CASCADE; DROP SCHEMA IF EXISTS documents CASCADE; DROP SCHEMA IF EXISTS reconciliation CASCADE; DROP SCHEMA IF EXISTS commissions CASCADE; DROP SCHEMA IF EXISTS drizzle CASCADE;",
  ]);

  run(
    "pnpm",
    [
      "--filter",
      "@controlpyme/persistence",
      "exec",
      "vitest",
      "run",
      "src/migration-upgrade.integration.test.ts",
    ],
    {
      env: {
        ...pgEnv,
        PERSISTENCE_INTEGRATION: "1",
      },
    },
  );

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
    "DROP SCHEMA IF EXISTS access CASCADE; DROP SCHEMA IF EXISTS persistence CASCADE; DROP SCHEMA IF EXISTS system CASCADE; DROP SCHEMA IF EXISTS audit CASCADE; DROP SCHEMA IF EXISTS organization CASCADE; DROP SCHEMA IF EXISTS parties CASCADE; DROP SCHEMA IF EXISTS treasury CASCADE; DROP SCHEMA IF EXISTS sales CASCADE; DROP SCHEMA IF EXISTS expenses CASCADE; DROP SCHEMA IF EXISTS documents CASCADE; DROP SCHEMA IF EXISTS reconciliation CASCADE; DROP SCHEMA IF EXISTS commissions CASCADE; DROP SCHEMA IF EXISTS drizzle CASCADE;",
  ]);

  run("pnpm", ["--filter", "@controlpyme/persistence", "migrate"], { env: pgEnv });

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
    "-f",
    "/repo/packages/persistence/runtime-role-setup.sql",
  ]);

  const roleAttrs = run("docker", [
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
    "SELECT rolsuper, rolcreatedb, rolcreaterole, rolbypassrls FROM pg_roles WHERE rolname = 'controlpyme_runtime';",
  ]);
  const attrs = roleAttrs.stdout
    .trim()
    .split("|")
    .map((s) => s.trim());
  if (attrs[0] !== "f" || attrs[1] !== "f" || attrs[2] !== "f" || attrs[3] !== "f") {
    throw new Error(
      `controlpyme_runtime must be NOSUPERUSER, NOCREATEDB, NOCREATEROLE, NOBYPASSRLS; got: ${roleAttrs.stdout}`,
    );
  }

  const ownership = run("docker", [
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
    "SELECT COUNT(*) FROM pg_tables WHERE schemaname IN ('access', 'persistence') AND tableowner = 'controlpyme_runtime';",
  ]);
  const ownedCount = parseInt(ownership.stdout.trim(), 10);
  if (ownedCount !== 0) {
    throw new Error(
      `controlpyme_runtime must NOT own any tenant tables; found ${ownedCount} owned tables`,
    );
  }

  const passwordState = run("docker", [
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
    "SELECT rolpassword IS NULL FROM pg_authid WHERE rolname = 'controlpyme_runtime';",
  ]);
  if (passwordState.stdout.trim() !== "t") {
    throw new Error(
      `controlpyme_runtime must keep PASSWORD NULL so the credential stays a SecretReference outside this repo; got: ${passwordState.stdout}`,
    );
  }

  // 127.0.0.1 is trust in the official image. Use the container address so pg_hba
  // selects scram-sha-256 and a missing password cannot authenticate.
  const runtimeHost = run("docker", [
    "compose",
    "-p",
    project,
    ...composeFiles,
    "exec",
    "-T",
    "postgres",
    "hostname",
    "-i",
  ])
    .stdout.trim()
    .split(/\s+/)[0];
  if (!runtimeHost || runtimeHost === "127.0.0.1") {
    throw new Error(
      `refusing to probe runtime password auth via loopback trust; hostname -i returned: ${runtimeHost}`,
    );
  }

  const passwordLogin = spawnSync(
    "docker",
    [
      "compose",
      "-p",
      project,
      ...composeFiles,
      "exec",
      "-T",
      "-e",
      "PGPASSWORD=",
      "postgres",
      "psql",
      "-w",
      `host=${runtimeHost} port=5432 dbname=controlpyme user=controlpyme_runtime`,
      "-c",
      "SELECT 1",
    ],
    {
      cwd: repoRoot,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  const passwordLoginOutput = `${passwordLogin.stdout ?? ""}\n${passwordLogin.stderr ?? ""}`;
  if (passwordLogin.status === 0) {
    throw new Error(
      `controlpyme_runtime password authentication must fail closed while PASSWORD NULL; got: ${passwordLoginOutput}`,
    );
  }
  if (
    !/password authentication failed|no password supplied|fe_sendauth/i.test(passwordLoginOutput)
  ) {
    throw new Error(
      `expected TCP password authentication failure for controlpyme_runtime; got: ${passwordLoginOutput}`,
    );
  }

  console.log("runtime_role_attributes_verified");

  run(
    "pnpm",
    [
      "--filter",
      "@controlpyme/persistence",
      "exec",
      "vitest",
      "run",
      // Shared harness database: file-level parallelism lets one suite's beforeEach
      // delete rows another suite just inserted (access.user / access.workspace FKs).
      "--no-file-parallelism",
      "src/tenancy.integration.test.ts",
      "src/money.integration.test.ts",
      "src/concurrency.integration.test.ts",
      "src/access-identity.integration.test.ts",
      "src/membership-mutations.integration.test.ts",
      "src/tenant-db-context.integration.test.ts",
      "src/pre-tenant-access.integration.test.ts",
      "src/rls-isolation.integration.test.ts",
      "src/command-runtime.integration.test.ts",
      "src/master-data.integration.test.ts",
      "src/confirmed-sale.integration.test.ts",
      "src/sale-proposal.integration.test.ts",
      "src/collection.integration.test.ts",
      "src/received-check.integration.test.ts",
      "src/commission.integration.test.ts",
      "src/expense-payment.integration.test.ts",
      "src/treasury-position.integration.test.ts",
      "src/dashboard.integration.test.ts",
      "src/catalog.integration.test.ts",
      "src/local-dev-pilot.integration.test.ts",
    ],
    {
      env: {
        ...pgEnv,
        PERSISTENCE_INTEGRATION: "1",
      },
    },
  );

  run(
    "pnpm",
    [
      "--filter",
      "@controlpyme/api",
      "exec",
      "vitest",
      "run",
      "src/local-dev-auth.integration.test.ts",
    ],
    {
      env: {
        ...pgEnv,
        PERSISTENCE_INTEGRATION: "1",
      },
    },
  );

  console.log("persistence_harness_ok");
} finally {
  spawnSync("docker", ["compose", "-p", project, ...composeFiles, "down", "-v"], {
    cwd: repoRoot,
    encoding: "utf8",
    stdio: "inherit",
  });
}
