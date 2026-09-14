import { beforeEach, describe, expect, it, vi } from "vitest";
import type pg from "pg";
import {
  applyCanonicalLockOrder,
  canonicalLockOrder,
  DEFAULT_TRANSACTION_ISOLATION,
  isCanonicalLockOrder,
  NonCanonicalLockOrderError,
  qualifiedRelation,
  quoteQualifiedRelation,
} from "./index.js";
import { updateWithExpectedRowVersion, type OptimisticUpdateOptions } from "./optimistic.js";
import {
  selectForUpdateByIds,
  isLockTimeoutError,
  type SelectForUpdateOptions,
} from "./pessimistic.js";
import {
  withTransactionClient,
  rollbackTransaction,
  commitTransaction,
  type Queryable,
} from "./transaction.js";
import { beginReadCommitted, assertSessionIsolationReadCommitted } from "./isolation.js";

describe("canonical lock order (D-ARCH-051)", () => {
  it("sorts string IDs deterministically and deduplicates", () => {
    expect(canonicalLockOrder(["c", "a", "b", "a"])).toEqual(["a", "b", "c"]);
  });

  it("sorts bigint IDs numerically", () => {
    expect(canonicalLockOrder([10n, 2n, 1n])).toEqual([1n, 2n, 10n]);
  });

  it("normalize policy reorders reverse caller input", () => {
    expect(applyCanonicalLockOrder(["z", "m", "a"], "normalize")).toEqual(["a", "m", "z"]);
  });

  it("reject policy throws when caller passes reverse order", () => {
    expect(() => applyCanonicalLockOrder(["z", "a"], "reject")).toThrow(NonCanonicalLockOrderError);
    try {
      applyCanonicalLockOrder(["z", "a"], "reject");
    } catch (error) {
      expect(error).toBeInstanceOf(NonCanonicalLockOrderError);
      const typed = error as NonCanonicalLockOrderError;
      expect(typed.kind).toBe("non_canonical_lock_order");
      expect(typed.received).toEqual(["z", "a"]);
      expect(typed.expected).toEqual(["a", "z"]);
    }
  });

  it("detects already-canonical sequences", () => {
    expect(isCanonicalLockOrder(["a", "b"])).toBe(true);
    expect(isCanonicalLockOrder(["b", "a"])).toBe(false);
    expect(isCanonicalLockOrder(["a", "a"])).toBe(false);
  });
});

describe("isolation contract (D-ARCH-052)", () => {
  it("declares READ COMMITTED as the only default isolation", () => {
    expect(DEFAULT_TRANSACTION_ISOLATION).toBe("READ COMMITTED");
  });
});

describe("qualified relation guard", () => {
  it("accepts schema.table and rejects injection-like input", () => {
    expect(qualifiedRelation("persistence.concurrency_probe")).toBe(
      "persistence.concurrency_probe",
    );
    expect(() => qualifiedRelation("persistence.concurrency_probe; drop table x")).toThrow(
      /lowercase SQL identifiers/i,
    );
    expect(() => qualifiedRelation("ConcurrencyProbe")).toThrow(/lowercase SQL identifiers/i);
  });

  it("quotes qualified relation correctly", () => {
    const relation = qualifiedRelation("myschema.mytable");
    expect(quoteQualifiedRelation(relation)).toBe('"myschema"."mytable"');
  });
});

describe("optimistic locking (D-ARCH-049)", () => {
  let mockClient: Queryable;

  beforeEach(() => {
    mockClient = {
      query: vi.fn(),
    };
  });

  it("updates row and returns new version on success", async () => {
    const mockResult = {
      rowCount: 1,
      rows: [{ id: "test-id", row_version: 2, label: "updated" }],
    };
    vi.mocked(mockClient.query).mockResolvedValue(mockResult as pg.QueryResult);

    const options: OptimisticUpdateOptions = {
      relation: qualifiedRelation("myschema.mytable"),
      id: "test-id",
      expectedVersion: 1,
      assignmentsSql: '"label" = $3',
      assignmentParams: ["updated"],
    };

    const result = await updateWithExpectedRowVersion(mockClient, options);

    expect(result.kind).toBe("updated");
    if (result.kind === "updated") {
      expect(result.newVersion).toBe(2);
      expect(result.row).toEqual({ id: "test-id", row_version: 2, label: "updated" });
    }
  });

  it("returns conflict when row version does not match", async () => {
    const mockResult = {
      rowCount: 0,
      rows: [],
    };
    vi.mocked(mockClient.query).mockResolvedValue(mockResult as pg.QueryResult);

    const options: OptimisticUpdateOptions = {
      relation: qualifiedRelation("myschema.mytable"),
      id: "test-id",
      expectedVersion: 1,
      assignmentsSql: '"label" = $3',
      assignmentParams: ["updated"],
    };

    const result = await updateWithExpectedRowVersion(mockClient, options);

    expect(result.kind).toBe("optimistic_lock_conflict");
    if (result.kind === "optimistic_lock_conflict") {
      expect(result.expectedVersion).toBe(1);
    }
  });

  it("throws when expectedVersion is invalid", async () => {
    const options: OptimisticUpdateOptions = {
      relation: qualifiedRelation("myschema.mytable"),
      id: "test-id",
      expectedVersion: 0,
      assignmentsSql: '"label" = $3',
    };

    await expect(updateWithExpectedRowVersion(mockClient, options)).rejects.toThrow(
      "expectedVersion must be an integer >= 1",
    );
  });

  it("throws when expectedVersion is not an integer", async () => {
    const options: OptimisticUpdateOptions = {
      relation: qualifiedRelation("myschema.mytable"),
      id: "test-id",
      expectedVersion: 1.5,
      assignmentsSql: '"label" = $3',
    };

    await expect(updateWithExpectedRowVersion(mockClient, options)).rejects.toThrow(
      "expectedVersion must be an integer >= 1",
    );
  });

  it("throws when returned version is invalid", async () => {
    const mockResult = {
      rowCount: 1,
      rows: [{ id: "test-id", row_version: "invalid" }],
    };
    vi.mocked(mockClient.query).mockResolvedValue(mockResult as pg.QueryResult);

    const options: OptimisticUpdateOptions = {
      relation: qualifiedRelation("myschema.mytable"),
      id: "test-id",
      expectedVersion: 1,
      assignmentsSql: '"label" = $3',
    };

    await expect(updateWithExpectedRowVersion(mockClient, options)).rejects.toThrow(
      "invalid returned row_version",
    );
  });

  it("supports custom idColumn and versionColumn", async () => {
    const mockResult = {
      rowCount: 1,
      rows: [{ custom_id: "test-id", custom_version: 3 }],
    };
    vi.mocked(mockClient.query).mockResolvedValue(mockResult as pg.QueryResult);

    const options: OptimisticUpdateOptions = {
      relation: qualifiedRelation("myschema.mytable"),
      id: "test-id",
      expectedVersion: 2,
      assignmentsSql: '"label" = $3',
      assignmentParams: ["updated"],
      idColumn: "custom_id",
      versionColumn: "custom_version",
    };

    const result = await updateWithExpectedRowVersion(mockClient, options);

    expect(result.kind).toBe("updated");
    if (result.kind === "updated") {
      expect(result.newVersion).toBe(3);
    }
  });

  it("throws when idColumn is invalid", async () => {
    const options: OptimisticUpdateOptions = {
      relation: qualifiedRelation("myschema.mytable"),
      id: "test-id",
      expectedVersion: 1,
      assignmentsSql: '"label" = $3',
      idColumn: "Invalid-ID",
    };

    await expect(updateWithExpectedRowVersion(mockClient, options)).rejects.toThrow(
      "idColumn must be a lowercase SQL identifier",
    );
  });

  it("throws when versionColumn is invalid", async () => {
    const options: OptimisticUpdateOptions = {
      relation: qualifiedRelation("myschema.mytable"),
      id: "test-id",
      expectedVersion: 1,
      assignmentsSql: '"label" = $3',
      versionColumn: "INVALID_VERSION",
    };

    await expect(updateWithExpectedRowVersion(mockClient, options)).rejects.toThrow(
      "versionColumn must be a lowercase SQL identifier",
    );
  });

  it("works without assignmentParams", async () => {
    const mockResult = {
      rowCount: 1,
      rows: [{ id: "test-id", row_version: 2 }],
    };
    vi.mocked(mockClient.query).mockResolvedValue(mockResult as pg.QueryResult);

    const options: OptimisticUpdateOptions = {
      relation: qualifiedRelation("myschema.mytable"),
      id: "test-id",
      expectedVersion: 1,
      assignmentsSql: '"label" = DEFAULT',
    };

    const result = await updateWithExpectedRowVersion(mockClient, options);

    expect(result.kind).toBe("updated");
  });

  it("handles string version in returned row", async () => {
    const mockResult = {
      rowCount: 1,
      rows: [{ id: "test-id", row_version: "5" }],
    };
    vi.mocked(mockClient.query).mockResolvedValue(mockResult as pg.QueryResult);

    const options: OptimisticUpdateOptions = {
      relation: qualifiedRelation("myschema.mytable"),
      id: "test-id",
      expectedVersion: 4,
      assignmentsSql: '"label" = $3',
      assignmentParams: ["test"],
    };

    const result = await updateWithExpectedRowVersion(mockClient, options);

    expect(result.kind).toBe("updated");
    if (result.kind === "updated") {
      expect(result.newVersion).toBe(5);
    }
  });
});

describe("pessimistic locking (D-ARCH-050)", () => {
  let mockClient: Queryable;

  beforeEach(() => {
    mockClient = {
      query: vi.fn(),
    };
  });

  it("locks rows with SELECT FOR UPDATE", async () => {
    const mockResult = {
      rowCount: 2,
      rows: [
        { id: "a", name: "A" },
        { id: "b", name: "B" },
      ],
    };
    vi.mocked(mockClient.query).mockResolvedValue(mockResult as pg.QueryResult);

    const options: SelectForUpdateOptions = {
      relation: qualifiedRelation("myschema.mytable"),
      ids: ["b", "a"],
    };

    const result = await selectForUpdateByIds(mockClient, options);

    expect(result.rows).toHaveLength(2);
    expect(mockClient.query).toHaveBeenCalledWith(expect.stringContaining("FOR UPDATE"), [
      "a",
      "b",
    ]);
  });

  it("throws when ids array is empty", async () => {
    const options: SelectForUpdateOptions = {
      relation: qualifiedRelation("myschema.mytable"),
      ids: [],
    };

    await expect(selectForUpdateByIds(mockClient, options)).rejects.toThrow(
      "ids must not be empty",
    );
  });

  it("applies canonical lock order with normalize policy", async () => {
    const mockResult = { rowCount: 0, rows: [] };
    vi.mocked(mockClient.query).mockResolvedValue(mockResult as pg.QueryResult);

    const options: SelectForUpdateOptions = {
      relation: qualifiedRelation("myschema.mytable"),
      ids: ["z", "a", "m"],
      orderPolicy: "normalize",
    };

    await selectForUpdateByIds(mockClient, options);

    expect(mockClient.query).toHaveBeenCalledWith(expect.any(String), ["a", "m", "z"]);
  });

  it("sets lock timeout when provided", async () => {
    const mockResult = { rowCount: 0, rows: [] };
    vi.mocked(mockClient.query).mockResolvedValue(mockResult as pg.QueryResult);

    const options: SelectForUpdateOptions = {
      relation: qualifiedRelation("myschema.mytable"),
      ids: ["a"],
      lockTimeout: "250ms",
    };

    await selectForUpdateByIds(mockClient, options);

    expect(mockClient.query).toHaveBeenCalledWith("SET LOCAL lock_timeout = '250ms'");
    expect(mockClient.query).toHaveBeenCalledWith(
      expect.stringContaining("FOR UPDATE"),
      expect.any(Array),
    );
  });

  it("throws when lock timeout format is invalid", async () => {
    const options: SelectForUpdateOptions = {
      relation: qualifiedRelation("myschema.mytable"),
      ids: ["a"],
      lockTimeout: "invalid",
    };

    await expect(selectForUpdateByIds(mockClient, options)).rejects.toThrow("invalid lockTimeout");
  });

  it("supports custom idColumn", async () => {
    const mockResult = { rowCount: 0, rows: [] };
    vi.mocked(mockClient.query).mockResolvedValue(mockResult as pg.QueryResult);

    const options: SelectForUpdateOptions = {
      relation: qualifiedRelation("myschema.mytable"),
      ids: ["a"],
      idColumn: "custom_id",
    };

    await selectForUpdateByIds(mockClient, options);

    expect(mockClient.query).toHaveBeenCalledWith(
      expect.stringContaining('"custom_id"'),
      expect.any(Array),
    );
  });

  it("throws when idColumn is invalid", async () => {
    const options: SelectForUpdateOptions = {
      relation: qualifiedRelation("myschema.mytable"),
      ids: ["a"],
      idColumn: "Invalid-Column",
    };

    await expect(selectForUpdateByIds(mockClient, options)).rejects.toThrow(
      "idColumn must be a lowercase SQL identifier",
    );
  });

  it("handles bigint IDs correctly", async () => {
    const mockResult = { rowCount: 0, rows: [] };
    vi.mocked(mockClient.query).mockResolvedValue(mockResult as pg.QueryResult);

    const options: SelectForUpdateOptions = {
      relation: qualifiedRelation("myschema.mytable"),
      ids: [100n, 50n],
    };

    await selectForUpdateByIds(mockClient, options);

    expect(mockClient.query).toHaveBeenCalledWith(expect.any(String), ["50", "100"]);
  });

  it("handles mixed number and string IDs", async () => {
    const mockResult = { rowCount: 0, rows: [] };
    vi.mocked(mockClient.query).mockResolvedValue(mockResult as pg.QueryResult);

    const options: SelectForUpdateOptions = {
      relation: qualifiedRelation("myschema.mytable"),
      ids: [10, "5", 1],
    };

    await selectForUpdateByIds(mockClient, options);

    expect(mockClient.query).toHaveBeenCalledWith(expect.any(String), [1, 10, "5"]);
  });
});

describe("lock timeout error detection", () => {
  it("returns true for PostgreSQL lock timeout (55P03)", () => {
    const error = { code: "55P03", message: "Lock timeout" };
    expect(isLockTimeoutError(error)).toBe(true);
  });

  it("returns false for other PostgreSQL errors", () => {
    const error = { code: "23505", message: "Duplicate key" };
    expect(isLockTimeoutError(error)).toBe(false);
  });

  it("returns false for null", () => {
    expect(isLockTimeoutError(null)).toBe(false);
  });

  it("returns false for non-object values", () => {
    expect(isLockTimeoutError("error")).toBe(false);
    expect(isLockTimeoutError(123)).toBe(false);
    expect(isLockTimeoutError(undefined)).toBe(false);
  });

  it("returns false for object without code property", () => {
    const error = { message: "Some error" };
    expect(isLockTimeoutError(error)).toBe(false);
  });

  it("handles numeric code property", () => {
    const error = { code: 55 };
    expect(isLockTimeoutError(error)).toBe(false);
  });
});

describe("transaction helpers (D-ARCH-052)", () => {
  let mockPool: pg.Pool;
  let mockClient: pg.PoolClient;

  beforeEach(() => {
    mockClient = {
      query: vi.fn(),
      release: vi.fn(),
    } as unknown as pg.PoolClient;

    mockPool = {
      connect: vi.fn().mockResolvedValue(mockClient),
    } as unknown as pg.Pool;
  });

  it("executes function within transaction and commits", async () => {
    const mockResult = { transaction_isolation: "read committed" };
    vi.mocked(mockClient.query)
      .mockResolvedValueOnce(undefined as unknown as pg.QueryResult)
      .mockResolvedValueOnce({
        rows: [mockResult],
      } as pg.QueryResult)
      .mockResolvedValueOnce(undefined as unknown as pg.QueryResult);

    const fn = vi.fn().mockResolvedValue("result");
    const result = await withTransactionClient(mockPool, fn);

    expect(result).toBe("result");
    expect(mockClient.query).toHaveBeenCalledWith("BEGIN ISOLATION LEVEL READ COMMITTED");
    expect(mockClient.query).toHaveBeenCalledWith("SHOW transaction_isolation");
    expect(mockClient.query).toHaveBeenCalledWith("COMMIT");
    expect(mockClient.release).toHaveBeenCalled();
  });

  it("rolls back on error and rethrows", async () => {
    const mockResult = { transaction_isolation: "read committed" };
    vi.mocked(mockClient.query)
      .mockResolvedValueOnce(undefined as unknown as pg.QueryResult)
      .mockResolvedValueOnce({
        rows: [mockResult],
      } as pg.QueryResult)
      .mockResolvedValueOnce(undefined as unknown as pg.QueryResult);

    const error = new Error("test error");
    const fn = vi.fn().mockRejectedValue(error);

    await expect(withTransactionClient(mockPool, fn)).rejects.toThrow("test error");

    expect(mockClient.query).toHaveBeenCalledWith("ROLLBACK");
    expect(mockClient.release).toHaveBeenCalled();
  });

  it("releases client even if rollback fails", async () => {
    const mockResult = { transaction_isolation: "read committed" };
    vi.mocked(mockClient.query)
      .mockResolvedValueOnce(undefined as unknown as pg.QueryResult)
      .mockResolvedValueOnce({
        rows: [mockResult],
      } as pg.QueryResult)
      .mockRejectedValueOnce(new Error("rollback failed"));

    const error = new Error("original error");
    const fn = vi.fn().mockRejectedValue(error);

    await expect(withTransactionClient(mockPool, fn)).rejects.toThrow("original error");

    expect(mockClient.release).toHaveBeenCalled();
  });

  it("rollbackTransaction executes ROLLBACK", async () => {
    vi.mocked(mockClient.query).mockResolvedValue(undefined as unknown as pg.QueryResult);

    await rollbackTransaction(mockClient);

    expect(mockClient.query).toHaveBeenCalledWith("ROLLBACK");
  });

  it("commitTransaction executes COMMIT", async () => {
    vi.mocked(mockClient.query).mockResolvedValue(undefined as unknown as pg.QueryResult);

    await commitTransaction(mockClient);

    expect(mockClient.query).toHaveBeenCalledWith("COMMIT");
  });
});

describe("isolation level validation (D-ARCH-052)", () => {
  let mockClient: pg.PoolClient;

  beforeEach(() => {
    mockClient = {
      query: vi.fn(),
    } as unknown as pg.PoolClient;
  });

  it("beginReadCommitted starts transaction with READ COMMITTED", async () => {
    vi.mocked(mockClient.query).mockResolvedValue(undefined as unknown as pg.QueryResult);

    await beginReadCommitted(mockClient);

    expect(mockClient.query).toHaveBeenCalledWith("BEGIN ISOLATION LEVEL READ COMMITTED");
  });

  it("assertSessionIsolationReadCommitted passes when isolation is correct", async () => {
    const mockResult = {
      rows: [{ transaction_isolation: "read committed" }],
    };
    vi.mocked(mockClient.query).mockResolvedValue(mockResult as pg.QueryResult);

    await expect(assertSessionIsolationReadCommitted(mockClient)).resolves.toBeUndefined();
  });

  it("assertSessionIsolationReadCommitted throws when isolation is wrong", async () => {
    const mockResult = {
      rows: [{ transaction_isolation: "serializable" }],
    };
    vi.mocked(mockClient.query).mockResolvedValue(mockResult as pg.QueryResult);

    await expect(assertSessionIsolationReadCommitted(mockClient)).rejects.toThrow(
      "Expected transaction_isolation=read committed",
    );
  });

  it("assertSessionIsolationReadCommitted handles missing result", async () => {
    const mockResult = {
      rows: [],
    };
    vi.mocked(mockClient.query).mockResolvedValue(mockResult as pg.QueryResult);

    await expect(assertSessionIsolationReadCommitted(mockClient)).rejects.toThrow(
      "Expected transaction_isolation=read committed",
    );
  });
});
