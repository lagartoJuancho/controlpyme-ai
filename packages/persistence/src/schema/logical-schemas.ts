/**
 * Executable logical schema map (D-ARCH-037 / D-ARCH-414).
 * Product module schemas are declared here for ownership conventions.
 * Technical fixtures in this package live under `persistence` until product tables land.
 *
 * RLS on foundation tables is D-ARCH-248 (#68). TenantDbContext remains the
 * application wrapper (D-ARCH-411); this map does not open a database connection.
 */

/** Final product logical schemas — ownership by module; empty until vertical slices. */
export const LOGICAL_SCHEMAS = [
  "organization",
  "access",
  "parties",
  "sales",
  "expenses",
  "treasury",
  "documents",
  "reconciliation",
  "commissions",
  "tax",
  "ai",
  "imports",
  "audit",
  "system",
  "channels",
  "projections",
] as const;

export type LogicalSchemaName = (typeof LOGICAL_SCHEMAS)[number];

/** Platform/technical schemas owned by persistence foundation (not product authority). */
export const PLATFORM_SCHEMAS = ["persistence"] as const;

export type PlatformSchemaName = (typeof PLATFORM_SCHEMAS)[number];

export function isLogicalSchemaName(value: string): value is LogicalSchemaName {
  return (LOGICAL_SCHEMAS as readonly string[]).includes(value);
}

export function isPlatformSchemaName(value: string): value is PlatformSchemaName {
  return (PLATFORM_SCHEMAS as readonly string[]).includes(value);
}

/**
 * Ownership convention for tenant-owned rows (D-ARCH-038 / D-ARCH-039):
 * - every tenant-owned table lives in a logical module schema (or a temporary
 *   technical schema while proving primitives);
 * - every tenant-owned row carries NOT NULL `workspace_id`;
 * - PK is composite `(workspace_id, id)` (or equivalent);
 * - FKs to tenant-owned parents include `workspace_id` so PostgreSQL rejects
 *   cross-workspace relations;
 * - access indexes lead with `workspace_id` when the expected access path is tenant-scoped.
 */
export const TENANT_OWNED_OWNERSHIP = {
  workspaceColumn: "workspace_id",
  materialIdColumn: "id",
  primaryKey: ["workspace_id", "id"],
  idIsNotAuthorization: true,
  tenantDbContext: "deferred-to-EP-14-004",
  rls: "forced-workspace-policy",
} as const;
