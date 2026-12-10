import { describe, expect, it } from "vitest";
import { createSecretReference } from "@controlpyme/config";
import { parseEnvFile, resolveStartupEnv } from "./local-env.js";

describe("local startup env", () => {
  it("parses a local file without keeping comments", () => {
    expect(
      parseEnvFile(`
# comment
POSTGRES_PASSWORD="replace-me"
WORKOS_API_KEY='local-dev-unused'
EMPTY
`),
    ).toEqual({
      POSTGRES_PASSWORD: "replace-me",
      WORKOS_API_KEY: "local-dev-unused",
    });
  });

  it("keeps secret literals out of the config env and resolves them only for local", async () => {
    const startup = resolveStartupEnv(
      { APP_ENV: "local", SERVICE_NAME: "cpy-api" },
      {
        POSTGRES_PASSWORD: "replace-me",
        POSTGRES_PASSWORD_SECRET_REF: "local/dev-postgres-password",
        "CPY_LOCAL_SECRET_local__dev-other": "other",
      },
    );
    expect(startup.configEnv.POSTGRES_PASSWORD).toBeUndefined();
    expect(startup.configEnv.APP_ENV).toBe("local");
    await expect(
      startup.resolveSecret?.(createSecretReference("local/dev-postgres-password")),
    ).resolves.toBe("replace-me");
    await expect(startup.resolveSecret?.(createSecretReference("local/dev-other"))).resolves.toBe(
      "other",
    );
  });

  it("ignores .env.local when the process is already staging, production, or test", async () => {
    const testStartup = resolveStartupEnv(
      { APP_ENV: "test", SERVICE_NAME: "cpy-api", POSTGRES_PASSWORD: "should-stay-rejected" },
      { APP_ENV: "local", POSTGRES_PASSWORD: "from-file", CPY_LOCAL_DEV_AUTH: "true" },
    );
    expect(testStartup.resolveSecret).toBeUndefined();
    expect(testStartup.configEnv).toMatchObject({
      APP_ENV: "test",
      POSTGRES_PASSWORD: "should-stay-rejected",
    });

    for (const APP_ENV of ["staging", "production"] as const) {
      const startup = resolveStartupEnv(
        {
          APP_ENV,
          SERVICE_NAME: "cpy-api",
          POSTGRES_PASSWORD: "from-process",
          POSTGRES_PASSWORD_SECRET_REF: "production/postgres-password",
        },
        { APP_ENV: "local", POSTGRES_PASSWORD: "from-file", CPY_LOCAL_DEV_AUTH: "true" },
      );
      expect(startup.configEnv.POSTGRES_PASSWORD).toBeUndefined();
      expect(startup.configEnv.CPY_LOCAL_DEV_AUTH).toBeUndefined();
      expect(startup.configEnv.APP_ENV).toBe(APP_ENV);
      await expect(
        startup.resolveSecret?.(createSecretReference("production/postgres-password")),
      ).resolves.toBe("from-process");
    }
  });

  it("does not install the resolver when the merged environment is not local", () => {
    const startup = resolveStartupEnv({}, { APP_ENV: "staging", POSTGRES_PASSWORD: "from-file" });
    expect(startup.resolveSecret).toBeUndefined();
    expect(startup.configEnv.POSTGRES_PASSWORD).toBeUndefined();
  });
});
