/**
 * TenantDbContext — tenant-safe PostgreSQL transaction wrapper (D-ARCH-411, EP-14-004 / #67).
 *
 * All tenant-scoped database access MUST use this context to ensure:
 * - SET LOCAL app.workspace_id (and optionally app.actor_id) at transaction start
 * - Connection pool safety (SET LOCAL is transaction-scoped; released connections are clean)
 * - Fail-closed workspace validation
 *
 * Baseline: D-ARCH-411, INV-SEC-031/032/033, C-ARCH-003.
 *
 * RLS (#68) reads app.workspace_id from this transaction. This wrapper does not
 * implement ActorContext, WorkOS sessions, or authorization logic (#65, #66).
 *
 * Pre-tenant seam: work that runs before a workspace is known (session lookup by token
 * hash, identity resolution from an IdP id) must not invent a workspaceId and must not
 * import pg/drizzle outside this package (INV-SEC-032). That system-scoped primitive is
 * packages/persistence/src/pre-tenant-access.ts. It does not set a workspace variable
 * and it is not an allowlist exception for packages/access.
 */
import type pg from "pg";
import { assertSessionIsolationReadCommitted, beginReadCommitted } from "./locking/isolation.js";

/**
 * Tenant context required for all tenant-owned database operations.
 * workspace_id is MANDATORY; actor_id is OPTIONAL and set when applicable.
 *
 * Source authority (INV-SEC-033):
 * - ActorContext (from authenticated session) — #66, future
 * - Persisted authorized job/scheduler state
 * - Explicit service-level trusted context (tests, migrations, background jobs)
 *
 * NEVER from:
 * - Unvalidated HTTP request parameters
 * - URL path segments
 * - Query strings
 * - Request headers (except via authenticated ActorContext)
 */
export type TenantContext = {
  /**
   * Workspace ID (tenant boundary; required).
   * UUIDv7 from access.workspace. MUST be validated/authorized before constructing TenantContext.
   */
  readonly workspaceId: string;

  /**
   * Actor ID (optional).
   * UUIDv7 from access.user. When set, identifies the authenticated user performing the operation.
   * Used for audit trails and future RLS policies.
   * Omit only when the operation already has an authorized workspace and no user actor
   * (for example a persisted job). Never omit workspaceId to reach pre-tenant data.
   */
  readonly actorId?: string;
};

/**
 * Options for TenantDbContext execution.
 */
export type TenantDbContextOptions = {
  /**
   * Tenant context (required).
   * MUST be from a trusted, validated, authorized source (INV-SEC-033).
   */
  readonly tenantContext: TenantContext;

  /**
   * Whether the transaction is read-only.
   * When true, allows PostgreSQL query optimization and prevents accidental writes.
   * Default: false (read-write transaction).
   */
  readonly readOnly?: boolean;
};

/**
 * Execute a function within a tenant-safe transaction context.
 *
 * Transaction lifecycle (D-ARCH-411):
 * 1. Acquire connection from pool
 * 2. BEGIN ISOLATION LEVEL READ COMMITTED (D-ARCH-052)
 * 3. SET LOCAL app.workspace_id = <workspace> (PostgreSQL transaction-scoped setting)
 * 4. SET LOCAL app.actor_id = <actor> (when actorId is provided)
 * 5. Execute user function
 * 6. COMMIT on success, ROLLBACK on error
 * 7. Release connection (SET LOCAL settings are automatically cleared by PostgreSQL)
 *
 * Pool safety guarantee (INV-SEC-031):
 * SET LOCAL is transaction-scoped and automatically reset when the transaction ends.
 * Released connections never inherit tenant context from previous operations.
 *
 * @param pool - PostgreSQL connection pool
 * @param options - Tenant context and transaction options
 * @param fn - User function to execute within the tenant transaction
 * @returns Result of the user function
 * @throws Validation errors if context is invalid; query errors from user function
 */
export async function withTenantDbContext<T>(
  pool: pg.Pool,
  options: TenantDbContextOptions,
  fn: (client: pg.PoolClient) => Promise<T>,
): Promise<T> {
  // Validate tenant context (fail closed)
  validateTenantContext(options.tenantContext);

  const client = await pool.connect();
  try {
    // Start transaction with READ COMMITTED isolation
    await beginReadCommitted(client);
    await assertSessionIsolationReadCommitted(client);

    // Set transaction to read-only if requested (PostgreSQL optimization)
    if (options.readOnly === true) {
      await client.query("SET TRANSACTION READ ONLY");
    }

    // Set tenant context (transaction-scoped; cleared on COMMIT/ROLLBACK/connection release)
    await setTenantContextVariables(client, options.tenantContext);

    // Execute user function
    const result = await fn(client);

    // Commit transaction
    await client.query("COMMIT");
    return result;
  } catch (error) {
    // Rollback on any error
    try {
      await client.query("ROLLBACK");
    } catch {
      // Ignore rollback failures; original error is authoritative
    }
    throw error;
  } finally {
    // Release connection to pool
    // SET LOCAL variables are automatically cleared by PostgreSQL
    client.release();
  }
}

/**
 * Set PostgreSQL transaction-scoped configuration variables for tenant context (D-ARCH-411).
 *
 * Uses SET LOCAL to ensure settings are transaction-scoped and never leak to pooled connections.
 * These variables are available to:
 * - RLS policies (current_setting('app.workspace_id')) — #68, future
 * - Application queries (for logging, audit, debugging)
 * - PostgreSQL triggers/functions (future)
 *
 * @param client - Active transaction client (must be inside BEGIN...COMMIT block)
 * @param context - Validated tenant context
 */
async function setTenantContextVariables(
  client: pg.PoolClient,
  context: TenantContext,
): Promise<void> {
  // Set workspace_id (mandatory)
  // Using set_config with is_local=true (third parameter) for transaction-local scope
  // equivalent to SET LOCAL but accepts bind parameters
  await client.query("SELECT set_config('app.workspace_id', $1, true)", [context.workspaceId]);

  // Set actor_id (optional; omit if not provided)
  if (context.actorId !== undefined) {
    await client.query("SELECT set_config('app.actor_id', $1, true)", [context.actorId]);
  }
}

/**
 * Validate tenant context before transaction start (fail closed; INV-SEC-033).
 *
 * Ensures:
 * - workspace_id is present and non-empty
 * - actor_id, if provided, is non-empty
 *
 * Does NOT validate UUIDs against database or perform authorization checks.
 * Authorization MUST happen before TenantContext construction.
 *
 * @param context - Tenant context to validate
 * @throws Error if context is invalid
 */
function validateTenantContext(context: TenantContext): void {
  if (!context.workspaceId || context.workspaceId.trim() === "") {
    throw new Error("TenantContext.workspaceId is required and must be non-empty (INV-SEC-033)");
  }

  if (context.actorId !== undefined && context.actorId.trim() === "") {
    throw new Error("TenantContext.actorId, when provided, must be non-empty (INV-SEC-033)");
  }
}

/**
 * Read current tenant context from PostgreSQL session variables.
 *
 * Useful for:
 * - Debugging and observability
 * - Verifying context in tests
 * - Audit trail enrichment
 *
 * Returns undefined for variables that were not set (e.g., actor_id in system operations).
 * Must be called within an active transaction where SET LOCAL was used.
 *
 * @param client - Active transaction client
 * @returns Current tenant context from session variables
 */
export async function readTenantContext(
  client: pg.PoolClient,
): Promise<{ workspaceId: string | undefined; actorId: string | undefined }> {
  const workspaceResult = await client.query<{ current_setting: string }>(
    "SELECT current_setting('app.workspace_id', true) as current_setting",
  );
  const actorResult = await client.query<{ current_setting: string }>(
    "SELECT current_setting('app.actor_id', true) as current_setting",
  );

  return {
    workspaceId: workspaceResult.rows[0]?.current_setting || undefined,
    actorId: actorResult.rows[0]?.current_setting || undefined,
  };
}
