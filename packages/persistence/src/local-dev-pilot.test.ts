import { describe, expect, it } from "vitest";
import {
  applyLocalDevPilot,
  assertLocalSeedEnvironment,
  LOCAL_DEV_RUNTIME_PASSWORD_SQL,
  localDevPilot,
  localDevPilotSteps,
  prepareRuntimeRoleSql,
} from "./local-dev-pilot.js";

describe("local dev pilot seed", () => {
  it("refuses to run outside APP_ENV=local", () => {
    expect(() => assertLocalSeedEnvironment({ APP_ENV: "local" })).not.toThrow();
    for (const APP_ENV of ["test", "staging", "production", undefined]) {
      expect(() => assertLocalSeedEnvironment({ APP_ENV })).toThrow(
        /refused outside APP_ENV=local/,
      );
    }
  });

  it("upserts Trazzo, the two users, and the cash accounts without embedding a password", () => {
    const steps = localDevPilotSteps();
    const sql = steps.map((step) => step.text).join("\n");
    expect(sql).toContain("Trazzo");
    expect(sql).toContain("ON CONFLICT");
    expect(sql).toContain("parties.seller");
    expect(sql).toContain("treasury.financial_account");
    const values = steps.flatMap((step) => step.values);
    expect(values).toContain("Banco Nación");
    expect(values).toContain("Caja efectivo");
    expect(sql).not.toContain("PASSWORD");
    expect(JSON.stringify(steps)).not.toContain("replace-me");
    expect(steps.some((step) => step.values.includes(localDevPilot.adminWorkosUserId))).toBe(true);
    expect(steps.some((step) => step.values.includes(localDevPilot.sellerWorkosUserId))).toBe(true);
  });

  it("binds the runtime password as a parameter", async () => {
    const seen: Array<{ text: string; values?: readonly unknown[] }> = [];
    await applyLocalDevPilot(
      {
        query: async (text, values) => {
          seen.push({ text, values });
        },
      },
      "replace-me",
    );
    const passwordStep = seen.at(-1);
    expect(passwordStep?.text).toBe(LOCAL_DEV_RUNTIME_PASSWORD_SQL);
    expect(passwordStep?.values).toEqual(["replace-me"]);
    expect(passwordStep?.text).not.toContain("replace-me");
    expect(seen.length).toBe(localDevPilotSteps().length + 1);
  });

  it("refuses an empty runtime password and a strange database name", async () => {
    await expect(applyLocalDevPilot({ query: async () => undefined }, "  ")).rejects.toThrow(
      /runtime password is required/,
    );
    expect(
      prepareRuntimeRoleSql("GRANT CONNECT ON DATABASE controlpyme TO role;", "controlpyme"),
    ).toBe("GRANT CONNECT ON DATABASE controlpyme TO role;");
    expect(() => prepareRuntimeRoleSql("DATABASE controlpyme", "controlpyme;drop")).toThrow(
      /database name/,
    );
  });
});
