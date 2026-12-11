import { readFileSync } from "node:fs";
import type { EnvSource, SecretReference } from "@controlpyme/config";
import {
  configEnvWithoutSecretValues,
  createLocalSecretResolver,
  createMountedSecretResolver,
  omitDirectSecretValues,
} from "@controlpyme/config";

export type StartupEnv = {
  readonly configEnv: EnvSource;
  readonly secretSource: EnvSource;
  readonly resolveSecret?: (secret: SecretReference) => Promise<string>;
};

/**
 * `.env.local` is read only when the process is not already staging, production, or test.
 * Process env wins over the file. Secret values stay out of the config parser.
 * Local resolves them from CPY_LOCAL_SECRET_*. Staging and production resolve them
 * from the process env or a mounted file, never from .env.local.
 */
export function resolveStartupEnv(processEnv: EnvSource, fileEnv: EnvSource | null): StartupEnv {
  if (processEnv.APP_ENV === "test") {
    return { configEnv: processEnv, secretSource: processEnv };
  }
  if (processEnv.APP_ENV === "staging" || processEnv.APP_ENV === "production") {
    return {
      configEnv: omitDirectSecretValues(processEnv),
      secretSource: processEnv,
      resolveSecret: createMountedSecretResolver(processEnv, (path) => readFileSync(path, "utf8")),
    };
  }
  const merged: EnvSource = { ...(fileEnv ?? {}), ...processEnv };
  if (merged.APP_ENV !== "local") {
    return { configEnv: processEnv, secretSource: processEnv };
  }
  return {
    configEnv: configEnvWithoutSecretValues(merged),
    secretSource: merged,
    resolveSecret: createLocalSecretResolver(merged),
  };
}

export function parseEnvFile(text: string): Record<string, string> {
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

export function readEnvFile(path: string): EnvSource | null {
  try {
    return parseEnvFile(readFileSync(path, "utf8"));
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT") {
      return null;
    }
    throw error;
  }
}
