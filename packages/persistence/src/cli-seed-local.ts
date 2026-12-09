import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { assertPostgreSqlMajor18, createPersistenceClient } from "./client.js";
import { assertLocalSeedEnvironment, seedLocalDatabase } from "./local-dev-pilot.js";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "../../..");

function parseEnvFile(text: string): Record<string, string> {
  const env: Record<string, string> = {};
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (trimmed === "" || trimmed.startsWith("#")) {
      continue;
    }
    const separator = trimmed.indexOf("=");
    if (separator <= 0) {
      continue;
    }
    const key = trimmed.slice(0, separator).trim();
    let value = trimmed.slice(separator + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    env[key] = value;
  }
  return env;
}

function mergedEnv(): Record<string, string | undefined> {
  let file: Record<string, string> = {};
  try {
    file = parseEnvFile(readFileSync(join(repoRoot, ".env.local"), "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      throw error;
    }
  }
  return { ...file, ...process.env };
}

function ownerConnectionString(env: Record<string, string | undefined>): string {
  const host = env.POSTGRES_HOST?.trim() || "127.0.0.1";
  const port = env.POSTGRES_PORT?.trim() || "5432";
  const database = env.POSTGRES_DB?.trim() || "controlpyme";
  const user = env.CPY_LOCAL_OWNER_USER?.trim() || "controlpyme";
  const password = env.CPY_LOCAL_OWNER_PASSWORD?.trim();
  if (!password) {
    throw new Error(
      "CPY_LOCAL_OWNER_PASSWORD is required in .env.local (the compose owner password, not the runtime role password)",
    );
  }
  return `postgresql://${encodeURIComponent(user)}:${encodeURIComponent(password)}@${host}:${port}/${database}`;
}

const env = mergedEnv();
assertLocalSeedEnvironment(env);
const runtimePassword = env.POSTGRES_PASSWORD?.trim();
if (!runtimePassword) {
  throw new Error(
    "POSTGRES_PASSWORD is required in .env.local so controlpyme_runtime can log in. It is not written to the repo.",
  );
}

const client = createPersistenceClient({ connectionString: ownerConnectionString(env) });
const roleSql = readFileSync(join(repoRoot, "packages/persistence/runtime-role-setup.sql"), "utf8");

try {
  const version = await assertPostgreSqlMajor18(client);
  await seedLocalDatabase(client, runtimePassword, roleSql);
  console.log(`local_seed_ok postgres=${version} workspace=Trazzo`);
} finally {
  await client.close();
}
