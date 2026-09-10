import { afterEach, describe, expect, it, vi } from "vitest";

const query = vi.fn();
const end = vi.fn(async () => undefined);
const migrate = vi.fn(async () => undefined);

vi.mock("pg", () => ({
  default: {
    Pool: class {
      query = query;
      end = end;
    },
  },
}));

vi.mock("drizzle-orm/node-postgres", () => ({
  drizzle: () => ({ mocked: true }),
}));

vi.mock("drizzle-orm/node-postgres/migrator", () => ({
  migrate,
}));

describe("persistence client", () => {
  afterEach(() => {
    query.mockReset();
    end.mockReset();
    migrate.mockReset();
  });

  it("asserts PostgreSQL 18 and rejects other majors", async () => {
    const { assertPostgreSqlMajor18, createPersistenceClient } = await import("./client.js");
    const client = createPersistenceClient({
      connectionString: "postgresql://controlpyme:controlpyme@127.0.0.1:54329/controlpyme",
    });

    query.mockResolvedValueOnce({ rows: [{ server_version: "18.1" }] });
    await expect(assertPostgreSqlMajor18(client)).resolves.toBe("18.1");

    query.mockResolvedValueOnce({ rows: [{ server_version: "17.5" }] });
    await expect(assertPostgreSqlMajor18(client)).rejects.toThrow(/Expected PostgreSQL 18/);

    await client.close();
    expect(end).toHaveBeenCalled();
  });

  it("applies migrations and runs explicit SQL", async () => {
    const { applyMigrations, createPersistenceClient, executeExplicitSql } =
      await import("./client.js");
    const client = createPersistenceClient({
      connectionString: "postgresql://controlpyme:controlpyme@127.0.0.1:54329/controlpyme",
    });

    await applyMigrations(client);
    expect(migrate).toHaveBeenCalledOnce();

    query.mockResolvedValueOnce({ rows: [{ note: "harness" }], rowCount: 1 });
    const result = await executeExplicitSql<{ note: string }>(
      client,
      "SELECT note FROM persistence.harness_probe WHERE note = $1",
      ["harness"],
    );
    expect(result.rows[0]?.note).toBe("harness");
    await client.close();
  });
});
