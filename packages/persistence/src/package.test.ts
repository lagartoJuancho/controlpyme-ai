import { describe, expect, it } from "vitest";
import { migrationsFolder, persistencePackage, resolveHarnessConnectionString } from "./index.js";

describe("persistence package contract", () => {
  it("declares drizzle + pg on PostgreSQL 18", () => {
    expect(persistencePackage.orm).toBe("drizzle-orm");
    expect(persistencePackage.driver).toBe("pg");
    expect(persistencePackage.postgresMajor).toBe(18);
  });

  it("resolves a local harness connection string without inventing cloud secrets", () => {
    expect(
      resolveHarnessConnectionString({
        POSTGRES_HOST: "127.0.0.1",
        POSTGRES_PORT: "5432",
        POSTGRES_DB: "controlpyme",
        POSTGRES_USER: "controlpyme",
        POSTGRES_PASSWORD: "controlpyme",
      }),
    ).toBe("postgresql://controlpyme:controlpyme@127.0.0.1:5432/controlpyme");
  });

  it("points migrations at the reviewed SQL folder", () => {
    expect(migrationsFolder()).toMatch(/migrations$/);
  });
});
