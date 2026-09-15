import {
  index,
  integer,
  pgSchema,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

/**
 * Access identity persistence foundation (EP-14-004 / #64).
 * Workspace/User/Membership model WITHOUT WorkOS runtime, sessions, ActorContext, or RLS.
 *
 * Baseline: D-ARCH-240/241/242/243/244/272/348/349, C-ARCH-003, C-ARCH-008.
 */

export const accessSchema = pgSchema("access");

/**
 * Membership roles (D-ARCH-244).
 */
export const membershipRoleEnum = accessSchema.enum("membership_role", [
  "ADMIN",
  "OPERATOR",
  "SELLER",
  "OWNER",
]);

/**
 * Membership lifecycle states (D-ARCH-272).
 */
export const membershipStatusEnum = accessSchema.enum("membership_status", [
  "INVITED",
  "ACTIVE",
  "SUSPENDED",
  "DEACTIVATED",
]);

/**
 * Workspace — tenant boundary and WorkOS Organization mapping (D-ARCH-349, C-ARCH-008).
 * One workspace = one Company in MVP; infrastructure is multi-tenant SaaS.
 */
export const workspace = accessSchema.table("workspace", {
  id: uuid("id").primaryKey().notNull(),
  name: text("name").notNull(),
  workosOrganizationId: text("workos_organization_id").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
});

/**
 * User — identity authenticated by WorkOS (D-ARCH-241, D-ARCH-348).
 * Can belong to multiple workspaces via Membership (D-ARCH-242).
 */
export const user = accessSchema.table("user", {
  id: uuid("id").primaryKey().notNull(),
  workosUserId: text("workos_user_id").notNull().unique(),
  email: text("email").notNull(),
  name: text("name"),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
});

/**
 * Membership — User ↔ Workspace relation with role and lifecycle.
 * Carries authorization_version for capability/session invalidation (D-ARCH-247/252/350).
 * PK is (workspace_id, user_id) — tenant-leading composite for natural access pattern.
 */
export const membership = accessSchema.table(
  "membership",
  {
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    role: membershipRoleEnum("role").notNull(),
    status: membershipStatusEnum("status").notNull().default("INVITED"),
    authorizationVersion: integer("authorization_version").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.workspaceId, table.userId] }),
    // Tenant-leading index for workspace-scoped membership queries
    index("membership_workspace_idx").on(table.workspaceId),
    // User-leading index for cross-workspace user membership queries
    index("membership_user_idx").on(table.userId),
  ],
);
