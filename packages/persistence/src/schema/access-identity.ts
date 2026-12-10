import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  pgSchema,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { tenantWorkspacePolicy, userVisibleInCurrentWorkspacePolicy } from "./rls.js";

/**
 * Access identity persistence foundation (EP-14-004 / #64, RLS #68).
 * Workspace/User/Membership/Session rows are hidden from the runtime role unless
 * `app.workspace_id` matches. Pre-tenant lookups go through fixed SECURITY DEFINER
 * functions, not through a policy that is true when the setting is missing.
 *
 * Baseline: D-ARCH-240/241/242/243/244/248/272/348/349, C-ARCH-003, C-ARCH-008.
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
  "ACCOUNTANT",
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
export const workspace = accessSchema
  .table(
    "workspace",
    {
      id: uuid("id").primaryKey().notNull(),
      name: text("name").notNull(),
      workosOrganizationId: text("workos_organization_id").notNull().unique(),
      createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
        .notNull()
        .defaultNow(),
      updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
        .notNull()
        .defaultNow(),
    },
    () => [tenantWorkspacePolicy("workspace_current_tenant", "id")],
  )
  .enableRLS();

/**
 * User — identity authenticated by WorkOS (D-ARCH-241, D-ARCH-348).
 * Can belong to multiple workspaces via Membership (D-ARCH-242).
 */
export const user = accessSchema
  .table(
    "user",
    {
      id: uuid("id").primaryKey().notNull(),
      workosUserId: text("workos_user_id").notNull().unique(),
      email: text("email").notNull(),
      name: text("name"),
      createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
        .notNull()
        .defaultNow(),
      updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
        .notNull()
        .defaultNow(),
    },
    () => [userVisibleInCurrentWorkspacePolicy()],
  )
  .enableRLS();

/**
 * Membership — User ↔ Workspace relation with role and lifecycle.
 * Carries authorization_version for capability/session invalidation (D-ARCH-247/252/350).
 * PK is (workspace_id, user_id) — tenant-leading composite for natural access pattern.
 */
export const membership = accessSchema
  .table(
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
      createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
        .notNull()
        .defaultNow(),
      updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
        .notNull()
        .defaultNow(),
    },
    (table) => [
      primaryKey({ columns: [table.workspaceId, table.userId] }),
      // Tenant-leading index for workspace-scoped membership queries
      index("membership_workspace_idx").on(table.workspaceId),
      // User-leading index for cross-workspace user membership queries
      index("membership_user_idx").on(table.userId),
      tenantWorkspacePolicy("membership_workspace"),
    ],
  )
  .enableRLS();

/**
 * Session — Opaque server-side ControlPyme sessions (D-ARCH-350, D-ARCH-251).
 * Created after WorkOS authentication. HttpOnly cookie; no JWT in localStorage.
 * Idle timeout: 30 min. Absolute lifetime: 12 h.
 */
export const session = accessSchema
  .table(
    "session",
    {
      id: uuid("id").primaryKey().notNull(),
      tokenHash: text("token_hash").notNull().unique(),
      userId: uuid("user_id")
        .notNull()
        .references(() => user.id, { onDelete: "cascade" }),
      workspaceId: uuid("workspace_id")
        .notNull()
        .references(() => workspace.id, { onDelete: "cascade" }),
      externalSessionId: text("external_session_id"),
      authTime: timestamp("auth_time", { withTimezone: true, mode: "date" }).notNull(),
      authorizationVersion: integer("authorization_version").notNull(),
      createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
        .notNull()
        .defaultNow(),
      lastActivityAt: timestamp("last_activity_at", { withTimezone: true, mode: "date" })
        .notNull()
        .defaultNow(),
      expiresAt: timestamp("expires_at", { withTimezone: true, mode: "date" }).notNull(),
      revokedAt: timestamp("revoked_at", { withTimezone: true, mode: "date" }),
    },
    (table) => [
      // Lookup by token hash for authentication
      index("session_token_hash_idx").on(table.tokenHash),
      // User sessions for invalidation
      index("session_user_idx").on(table.userId),
      // Workspace sessions for tenant-scoped queries
      index("session_workspace_idx").on(table.workspaceId),
      // Expired sessions cleanup
      index("session_expires_at_idx").on(table.expiresAt),
      tenantWorkspacePolicy("session_workspace"),
    ],
  )
  .enableRLS();

/**
 * Email invitation to a workspace. Acceptance is a pre-tenant function because
 * the invited person has no session yet. RLS still hides the table from a
 * pooled session that has no workspace.
 */
export const workspaceInvitation = accessSchema
  .table(
    "workspace_invitation",
    {
      id: uuid("id").primaryKey().notNull(),
      workspaceId: uuid("workspace_id")
        .notNull()
        .references(() => workspace.id, { onDelete: "cascade" }),
      email: text("email").notNull(),
      displayName: text("display_name"),
      role: membershipRoleEnum("role").notNull(),
      workosInvitationId: text("workos_invitation_id").notNull(),
      status: text("status").notNull(),
      invitedByUserId: uuid("invited_by_user_id").references(() => user.id, {
        onDelete: "set null",
      }),
      linkedSellerPartyId: uuid("linked_seller_party_id"),
      createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
        .notNull()
        .defaultNow(),
      updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
        .notNull()
        .defaultNow(),
    },
    (table) => [
      uniqueIndex("workspace_invitation_pending_email")
        .on(table.workspaceId, table.email)
        .where(sql`${table.status} = 'pending'`),
      check(
        "workspace_invitation_status",
        sql`${table.status} IN ('pending', 'accepted', 'revoked')`,
      ),
      tenantWorkspacePolicy("workspace_invitation_workspace"),
    ],
  )
  .enableRLS();
