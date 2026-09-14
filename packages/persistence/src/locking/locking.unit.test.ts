import { beforeEach, describe, expect, it, vi } from "vitest";
import type pg from "pg";
import {
  applyCanonicalLockOrder,
  canonicalLockOrder,
  DEFAULT_TRANSACTION_ISOLATION,
  isCanonicalLockOrder,
  MixedLockIdTypeError,
  NonCanonicalLockOrderError,
  qualifiedRelation,
  quoteQualifiedRelation,
} from "./index.js";
import { updateWithExpectedRowVersion, type OptimisticUpdateOptions } from "./optimistic.js";
import {
  selectForUpdateByIds,
  isLockTimeoutError,
  MissingLockTargetError,
  NoOpenTransactionError,
  type SelectForUpdateOptions,
} from "./pessimistic.js";
import {
  withTransactionClient,
  rollbackTransaction,
  commitTransaction,
  type Queryable,
} from "./transaction.js";
import { beginReadCommitted, assertSessionIsolationReadCommitted } from "./isolation.js";

function mockQueryResult<T extends pg.QueryResultRow = pg.QueryResultRow>(
  partial: Partial<pg.QueryResult<T>>,
): pg.QueryResult<T> {
  return {
    command: "",
    rowCount: 0,
    oid: 0,
    fields: [],
    rows: [],
    ...partial,
  } as pg.QueryResult<T>;
}

const OPEN_TXN_CHECK = "set_config('lock_timeout'";

function mockOpenTxn(client: Queryable, ...results: pg.QueryResult[]): void {
  const query = client.query as ReturnType<typeof vi.fn>;
  query.mockResolvedValueOnce(mockQueryResult({ rows: [{ set_config: "0" }] }));
  for (const result of results) {
    query.mockResolvedValueOnce(result);
  }
}

describe("canonical lock order (D-ARCH-051)", () => {
  it("sorts string IDs deterministically and deduplicates", () => {
    expect(canonicalLockOrder(["c", "a", "b", "a"])).toEqual(["a", "b", "c"]);
  });

  it("sorts bigint IDs numerically", () => {
    expect(canonicalLockOrder([10n, 2n, 1n])).toEqual([1n, 2n, 10n]);
  });

  it("sorts number IDs numerically", () => {
    expect(canonicalLockOrder([10, 2, 1])).toEqual([1, 2, 10]);
  });

  it("fail closed on mixed typeof so numeric and string forms cannot diverge", () => {
    expect(() => canonicalLockOrder([2n, "10"] as never)).toThrow(MixedLockIdTypeError);
    expect(() => canonicalLockOrder([2, "10"] as never)).toThrow(MixedLockIdTypeError);
    expect(() => canonicalLockOrder([1, 2n] as never)).toThrow(MixedLockIdTypeError);
    try {
      canonicalLockOrder(["2", 10] as never);
    } catch (error) {
      expect(error).toBeInstanceOf(MixedLockIdTypeError);
      const typed = error as MixedLockIdTypeError;
      expect(typed.kind).toBe("mixed_lock_id_types");
      expect(typed.types).toEqual(["number", "string"]);
    }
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
    } as unknown as Queryable;
  });

  it("updates row and returns new version on success", async () => {
    (mockClient.query as any).mockResolvedValue(
      mockQueryResult({
        rowCount: 1,
        rows: [{ id: "test-id", row_version: 2, label: "updated" }],
      }),
    );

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
    (mockClient.query as any).mockResolvedValue(
      mockQueryResult({
        rowCount: 0,
        rows: [],
      }),
    );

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
    (mockClient.query as any).mockResolvedValue(
      mockQueryResult({
        rowCount: 1,
        rows: [{ id: "test-id", row_version: "invalid" }],
      }),
    );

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
    (mockClient.query as any).mockResolvedValue(
      mockQueryResult({
        rowCount: 1,
        rows: [{ custom_id: "test-id", custom_version: 3 }],
      }),
    );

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
    (mockClient.query as any).mockResolvedValue(
      mockQueryResult({
        rowCount: 1,
        rows: [{ id: "test-id", row_version: 2 }],
      }),
    );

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
    (mockClient.query as any).mockResolvedValue(
      mockQueryResult({
        rowCount: 1,
        rows: [{ id: "test-id", row_version: "5" }],
      }),
    );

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
    } as unknown as Queryable;
  });

  it("locks rows with sequential SELECT FOR UPDATE in canonical order", async () => {
    mockOpenTxn(
      mockClient,
      mockQueryResult({ rowCount: 1, rows: [{ id: "a", name: "A" }] }),
      mockQueryResult({ rowCount: 1, rows: [{ id: "b", name: "B" }] }),
    );

    const options: SelectForUpdateOptions = {
      relation: qualifiedRelation("myschema.mytable"),
      ids: ["b", "a"],
    };

    const result = await selectForUpdateByIds(mockClient, options);

    expect(result.rows).toEqual([
      { id: "a", name: "A" },
      { id: "b", name: "B" },
    ]);
    expect(mockClient.query).toHaveBeenNthCalledWith(1, expect.stringContaining(OPEN_TXN_CHECK));
    expect(mockClient.query).toHaveBeenNthCalledWith(2, expect.stringContaining("FOR UPDATE"), [
      "a",
    ]);
    expect(mockClient.query).toHaveBeenNthCalledWith(3, expect.stringContaining("FOR UPDATE"), [
      "b",
    ]);
    expect(mockClient.query).toHaveBeenCalledTimes(3);
  });

  it("throws when ids array is empty", async () => {
    const options: SelectForUpdateOptions = {
      relation: qualifiedRelation("myschema.mytable"),
      ids: [],
    };

    await expect(selectForUpdateByIds(mockClient, options)).rejects.toThrow(
      "ids must not be empty",
    );
    expect(mockClient.query).not.toHaveBeenCalled();
  });

  it("fail closed when client is not in an open transaction block", async () => {
    (mockClient.query as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
      new Error("set_config(..., true) cannot be used outside a transaction block"),
    );

    const options: SelectForUpdateOptions = {
      relation: qualifiedRelation("myschema.mytable"),
      ids: ["a"],
    };

    await expect(selectForUpdateByIds(mockClient, options)).rejects.toBeInstanceOf(
      NoOpenTransactionError,
    );
  });

  it("applies canonical lock order with normalize policy via per-ID queries", async () => {
    mockOpenTxn(
      mockClient,
      mockQueryResult({ rowCount: 1, rows: [{ id: "a" }] }),
      mockQueryResult({ rowCount: 1, rows: [{ id: "m" }] }),
      mockQueryResult({ rowCount: 1, rows: [{ id: "z" }] }),
    );

    const options: SelectForUpdateOptions = {
      relation: qualifiedRelation("myschema.mytable"),
      ids: ["z", "a", "m"],
      orderPolicy: "normalize",
    };

    await selectForUpdateByIds(mockClient, options);

    expect(mockClient.query).toHaveBeenNthCalledWith(2, expect.stringContaining("= $1"), ["a"]);
    expect(mockClient.query).toHaveBeenNthCalledWith(3, expect.stringContaining("= $1"), ["m"]);
    expect(mockClient.query).toHaveBeenNthCalledWith(4, expect.stringContaining("= $1"), ["z"]);
    expect(mockClient.query).toHaveBeenCalledTimes(4);
  });

  it("sets lock timeout when provided", async () => {
    mockOpenTxn(
      mockClient,
      mockQueryResult({}), // SET LOCAL lock_timeout
      mockQueryResult({ rowCount: 1, rows: [{ id: "a" }] }),
    );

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
    mockOpenTxn(mockClient);

    const options: SelectForUpdateOptions = {
      relation: qualifiedRelation("myschema.mytable"),
      ids: ["a"],
      lockTimeout: "invalid",
    };

    await expect(selectForUpdateByIds(mockClient, options)).rejects.toThrow("invalid lockTimeout");
  });

  it("supports custom idColumn", async () => {
    mockOpenTxn(mockClient, mockQueryResult({ rowCount: 1, rows: [{ custom_id: "a" }] }));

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
    mockOpenTxn(mockClient);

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
    mockOpenTxn(
      mockClient,
      mockQueryResult({ rowCount: 1, rows: [{ id: 50 }] }),
      mockQueryResult({ rowCount: 1, rows: [{ id: 100 }] }),
    );

    const options: SelectForUpdateOptions = {
      relation: qualifiedRelation("myschema.mytable"),
      ids: [100n, 50n],
    };

    await selectForUpdateByIds(mockClient, options);

    expect(mockClient.query).toHaveBeenNthCalledWith(2, expect.any(String), ["50"]);
    expect(mockClient.query).toHaveBeenNthCalledWith(3, expect.any(String), ["100"]);
  });

  it("fail closed on mixed number and string IDs", async () => {
    mockOpenTxn(mockClient);

    const options: SelectForUpdateOptions = {
      relation: qualifiedRelation("myschema.mytable"),
      ids: [10, "5", 1],
    };

    await expect(selectForUpdateByIds(mockClient, options)).rejects.toBeInstanceOf(
      MixedLockIdTypeError,
    );
  });

  it("fail closed when a requested ID does not resolve", async () => {
    mockOpenTxn(
      mockClient,
      mockQueryResult({ rowCount: 1, rows: [{ id: "a" }] }),
      mockQueryResult({ rowCount: 0, rows: [] }),
    );

    const options: SelectForUpdateOptions = {
      relation: qualifiedRelation("myschema.mytable"),
      ids: ["a", "missing"],
    };

    try {
      await selectForUpdateByIds(mockClient, options);
      expect.fail("expected MissingLockTargetError");
    } catch (error) {
      expect(error).toBeInstanceOf(MissingLockTargetError);
      const typed = error as MissingLockTargetError;
      expect(typed.kind).toBe("missing_lock_target");
      expect(typed.missingIds).toEqual(["missing"]);
      expect(typed.requestedIds).toEqual(["a", "missing"]);
    }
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
    (mockClient.query as any)
      .mockResolvedValueOnce(mockQueryResult({}))
      .mockResolvedValueOnce(mockQueryResult({ rows: [mockResult] }))
      .mockResolvedValueOnce(mockQueryResult({}));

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
    (mockClient.query as any)
      .mockResolvedValueOnce(mockQueryResult({}))
      .mockResolvedValueOnce(mockQueryResult({ rows: [mockResult] }))
      .mockResolvedValueOnce(mockQueryResult({}));

    const error = new Error("test error");
    const fn = vi.fn().mockRejectedValue(error);

    await expect(withTransactionClient(mockPool, fn)).rejects.toThrow("test error");

    expect(mockClient.query).toHaveBeenCalledWith("ROLLBACK");
    expect(mockClient.release).toHaveBeenCalled();
  });

  it("releases client even if rollback fails", async () => {
    const mockResult = { transaction_isolation: "read committed" };
    (mockClient.query as any)
      .mockResolvedValueOnce(mockQueryResult({}))
      .mockResolvedValueOnce(mockQueryResult({ rows: [mockResult] }))
      .mockRejectedValueOnce(new Error("rollback failed"));

    const error = new Error("original error");
    const fn = vi.fn().mockRejectedValue(error);

    await expect(withTransactionClient(mockPool, fn)).rejects.toThrow("original error");

    expect(mockClient.release).toHaveBeenCalled();
  });

  it("rollbackTransaction executes ROLLBACK", async () => {
    (mockClient.query as any).mockResolvedValue(mockQueryResult({}));

    await rollbackTransaction(mockClient);

    expect(mockClient.query).toHaveBeenCalledWith("ROLLBACK");
  });

  it("commitTransaction executes COMMIT", async () => {
    (mockClient.query as any).mockResolvedValue(mockQueryResult({}));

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
    (mockClient.query as any).mockResolvedValue(mockQueryResult({}));

    await beginReadCommitted(mockClient);

    expect(mockClient.query).toHaveBeenCalledWith("BEGIN ISOLATION LEVEL READ COMMITTED");
  });

  it("assertSessionIsolationReadCommitted passes when isolation is correct", async () => {
    (mockClient.query as any).mockResolvedValue(
      mockQueryResult({
        rows: [{ transaction_isolation: "read committed" }],
      }),
    );

    await expect(assertSessionIsolationReadCommitted(mockClient)).resolves.toBeUndefined();
  });

  it("assertSessionIsolationReadCommitted throws when isolation is wrong", async () => {
    (mockClient.query as any).mockResolvedValue(
      mockQueryResult({
        rows: [{ transaction_isolation: "serializable" }],
      }),
    );

    await expect(assertSessionIsolationReadCommitted(mockClient)).rejects.toThrow(
      "Expected transaction_isolation=read committed",
    );
  });

  it("assertSessionIsolationReadCommitted handles missing result", async () => {
    (mockClient.query as any).mockResolvedValue(
      mockQueryResult({
        rows: [],
      }),
    );

    await expect(assertSessionIsolationReadCommitted(mockClient)).rejects.toThrow(
      "Expected transaction_isolation=read committed",
    );
  });
});
