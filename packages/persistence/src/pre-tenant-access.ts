/**
 * System-scoped persistence for access that runs before a workspace is known
 * (EP-14-004 / #65, INV-SEC-032).
 *
 * Session lookup by token hash and WorkOS identity resolution cannot use
 * withTenantDbContext: there is no workspace to set yet. Those queries live
 * here, inside packages/persistence, and never set a workspace session variable.
 * Under RLS (#68) they call fixed SECURITY DEFINER functions. The functions
 * name one token, one external id, or one membership. They are not a way to
 * read another workspace's rows, and this module never sets app.workspace_id.
 * packages/access consumes this port and does not import pg or drizzle-orm.
 *
 * The password passed to createPreTenantAccess is already resolved by the caller.
 * This module does not read POSTGRES_PASSWORD, DATABASE_URL, or WORKOS_API_KEY.
 * createHarnessPreTenantAccess is test-only and uses the harness connection.
 */
import { randomUUID } from "node:crypto";
import pg from "pg";
import { resolveHarnessConnectionString } from "./connection.js";
import {
  acceptStoredInvitation,
  createSqlWorkspaceAccess,
  createStoredInvitation,
  listWorkspaceInvitations,
  listWorkspaceMembers,
  revokeStoredInvitation,
  setStoredMemberRole,
  setStoredMemberStatus,
  type AccessRole,
  type InvitationRole,
  type MemberActivity,
  type StoredInvitation,
} from "./workspace-access.js";

export type PreTenantMembershipRole = "ADMIN" | "OPERATOR" | "SELLER" | "OWNER" | "ACCOUNTANT";
export type PreTenantMembershipStatus = "INVITED" | "ACTIVE" | "SUSPENDED" | "DEACTIVATED";

export type PreTenantMembership = {
  userId: string;
  workspaceId: string;
  role: PreTenantMembershipRole;
  status: PreTenantMembershipStatus;
  authorizationVersion: number;
};

export type PreTenantSession = {
  id: string;
  tokenHash: string;
  userId: string;
  workspaceId: string;
  externalSessionId: string | null;
  authTime: Date;
  authorizationVersion: number;
  createdAt: Date;
  lastActivityAt: Date;
  expiresAt: Date;
  revokedAt: Date | null;
};

export type PreTenantUser = {
  id: string;
  workosUserId: string;
  email: string;
  name: string;
};

export type PreTenantWorkspace = {
  id: string;
  name: string;
  workosOrganizationId: string;
};

export interface PreTenantAccess {
  findMembership(userId: string, workspaceId: string): Promise<PreTenantMembership | null>;
  insertSession(session: PreTenantSession): Promise<void>;
  findSessionByTokenHash(tokenHash: string): Promise<PreTenantSession | null>;
  touchSession(sessionId: string, lastActivityAt: Date): Promise<void>;
  revokeSession(sessionId: string, revokedAt: Date): Promise<void>;
  revokeSessionsForUser(userId: string, revokedAt: Date): Promise<void>;
  deleteExpiredSessions(now: Date): Promise<number>;
  findUsersByWorkosUserId(workosUserId: string): Promise<PreTenantUser[]>;
  findWorkspacesByWorkosOrganizationId(workosOrganizationId: string): Promise<PreTenantWorkspace[]>;
  findWorkspaceById(workspaceId: string): Promise<PreTenantWorkspace | null>;
  listWorkspaceAccess(workspaceId: string): ReturnType<SqlWorkspaceAccess["listWorkspaceAccess"]>;
  createWorkspaceInvitation(input: {
    id: string;
    workspaceId: string;
    email: string;
    displayName?: string | null;
    role: InvitationRole;
    workosInvitationId: string;
    invitedByUserId: string | null;
    linkedSellerPartyId?: string | null;
  }): ReturnType<SqlWorkspaceAccess["createWorkspaceInvitation"]>;
  revokeWorkspaceInvitation(
    workspaceId: string,
    invitationId: string,
  ): ReturnType<SqlWorkspaceAccess["revokeWorkspaceInvitation"]>;
  setWorkspaceMemberRole(
    workspaceId: string,
    userId: string,
    role: AccessRole,
  ): ReturnType<SqlWorkspaceAccess["setWorkspaceMemberRole"]>;
  setWorkspaceMemberStatus(
    workspaceId: string,
    userId: string,
    status: MemberActivity,
  ): ReturnType<SqlWorkspaceAccess["setWorkspaceMemberStatus"]>;
  acceptPendingInvitation(input: {
    userId: string;
    workosUserId: string;
    email: string;
    name: string;
    workosOrganizationId: string;
  }): ReturnType<SqlWorkspaceAccess["acceptPendingInvitation"]>;
}

type SqlWorkspaceAccess = ReturnType<typeof createSqlWorkspaceAccess>;

export interface PreTenantFixtures {
  reset(): Promise<void>;
  insertWorkspace(workspace: PreTenantWorkspace): Promise<void>;
  insertUser(user: PreTenantUser): Promise<void>;
  insertMembership(membership: PreTenantMembership): Promise<void>;
  updateMembership(membership: PreTenantMembership): Promise<void>;
}

export type PreTenantHandle = PreTenantAccess &
  PreTenantFixtures & {
    close(): Promise<void>;
  };

export type SqlQueryable = {
  query(text: string, values?: unknown[]): Promise<{ rows: unknown[]; rowCount?: number | null }>;
  end(): Promise<void>;
};

const USER_TABLE = 'access."user"';
const ROLES = new Set<PreTenantMembershipRole>(["ADMIN", "OPERATOR", "SELLER", "OWNER"]);
const STATUSES = new Set<PreTenantMembershipStatus>([
  "INVITED",
  "ACTIVE",
  "SUSPENDED",
  "DEACTIVATED",
]);

function asRole(value: unknown): PreTenantMembershipRole {
  if (typeof value === "string" && ROLES.has(value as PreTenantMembershipRole)) {
    return value as PreTenantMembershipRole;
  }
  throw new Error("Invalid membership role from pre-tenant query");
}

function asStatus(value: unknown): PreTenantMembershipStatus {
  if (typeof value === "string" && STATUSES.has(value as PreTenantMembershipStatus)) {
    return value as PreTenantMembershipStatus;
  }
  throw new Error("Invalid membership status from pre-tenant query");
}

function asDate(value: unknown): Date {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value;
  }
  if (typeof value === "string" || typeof value === "number") {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) {
      return date;
    }
  }
  throw new Error("Invalid timestamp from pre-tenant query");
}

function asInteger(value: unknown): number {
  const number =
    typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  if (!Number.isInteger(number)) {
    throw new Error("Invalid integer from pre-tenant query");
  }
  return number;
}

function asText(value: unknown): string {
  if (typeof value !== "string" || value.length === 0) {
    throw new Error("Invalid text from pre-tenant query");
  }
  return value;
}

function asOptionalText(value: unknown): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value !== "string") {
    throw new Error("Invalid text from pre-tenant query");
  }
  return value;
}

function membershipFromRow(row: Record<string, unknown>): PreTenantMembership {
  return {
    userId: asText(row.user_id),
    workspaceId: asText(row.workspace_id),
    role: asRole(row.role),
    status: asStatus(row.status),
    authorizationVersion: asInteger(row.authorization_version),
  };
}

function sessionFromRow(row: Record<string, unknown>): PreTenantSession {
  return {
    id: asText(row.id),
    tokenHash: asText(row.token_hash),
    userId: asText(row.user_id),
    workspaceId: asText(row.workspace_id),
    externalSessionId: asOptionalText(row.external_session_id),
    authTime: asDate(row.auth_time),
    authorizationVersion: asInteger(row.authorization_version),
    createdAt: asDate(row.created_at),
    lastActivityAt: asDate(row.last_activity_at),
    expiresAt: asDate(row.expires_at),
    revokedAt: row.revoked_at == null ? null : asDate(row.revoked_at),
  };
}

function userFromRow(row: Record<string, unknown>): PreTenantUser {
  if (row.name !== null && row.name !== undefined && typeof row.name !== "string") {
    throw new Error("Invalid text from pre-tenant query");
  }
  return {
    id: asText(row.id),
    workosUserId: asText(row.workos_user_id),
    email: asText(row.email),
    name: typeof row.name === "string" ? row.name : "",
  };
}

function workspaceFromRow(row: Record<string, unknown>): PreTenantWorkspace {
  return {
    id: asText(row.id),
    name: asText(row.name),
    workosOrganizationId: asText(row.workos_organization_id),
  };
}

function row(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Invalid row from pre-tenant query");
  }
  return value as Record<string, unknown>;
}

export function createSqlPreTenantAccess(db: SqlQueryable): PreTenantHandle {
  let closed = false;

  async function query(
    text: string,
    values?: unknown[],
  ): Promise<{
    rows: unknown[];
    rowCount: number | null;
  }> {
    const result = await db.query(text, values);
    return { rows: result.rows, rowCount: result.rowCount ?? null };
  }

  return {
    async findMembership(userId, workspaceId) {
      const result = await query(
        `SELECT workspace_id, user_id, role, status, authorization_version
         FROM access.lookup_membership($1, $2)`,
        [userId, workspaceId],
      );
      const first = result.rows[0];
      return first === undefined ? null : membershipFromRow(row(first));
    },

    async insertSession(session) {
      await query(`SELECT access.insert_session($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`, [
        session.id,
        session.tokenHash,
        session.userId,
        session.workspaceId,
        session.externalSessionId,
        session.authTime,
        session.authorizationVersion,
        session.createdAt,
        session.lastActivityAt,
        session.expiresAt,
        session.revokedAt,
      ]);
    },

    async findSessionByTokenHash(tokenHash) {
      const result = await query(
        `SELECT id, token_hash, user_id, workspace_id, external_session_id,
                auth_time, authorization_version, created_at, last_activity_at, expires_at, revoked_at
         FROM access.lookup_session_by_token_hash($1)`,
        [tokenHash],
      );
      const first = result.rows[0];
      return first === undefined ? null : sessionFromRow(row(first));
    },

    async touchSession(sessionId, lastActivityAt) {
      await query(`SELECT access.touch_session($1, $2)`, [sessionId, lastActivityAt]);
    },

    async revokeSession(sessionId, revokedAt) {
      await query(`SELECT access.revoke_session($1, $2)`, [sessionId, revokedAt]);
    },

    async revokeSessionsForUser(userId, revokedAt) {
      await query(`SELECT access.revoke_sessions_for_user($1, $2)`, [userId, revokedAt]);
    },

    async deleteExpiredSessions(now) {
      const result = await query(`SELECT access.delete_expired_sessions($1) AS deleted`, [now]);
      const first = result.rows[0];
      return first === undefined ? 0 : asInteger(row(first).deleted);
    },

    async findUsersByWorkosUserId(workosUserId) {
      const result = await query(
        `SELECT id, workos_user_id, email, name
         FROM access.lookup_user_by_workos_user_id($1)`,
        [workosUserId],
      );
      return result.rows.map((item) => userFromRow(row(item)));
    },

    async findWorkspacesByWorkosOrganizationId(workosOrganizationId) {
      const result = await query(
        `SELECT id, name, workos_organization_id
         FROM access.lookup_workspace_by_workos_organization_id($1)`,
        [workosOrganizationId],
      );
      return result.rows.map((item) => workspaceFromRow(row(item)));
    },

    async findWorkspaceById(workspaceId) {
      const result = await query(
        `SELECT id, name, workos_organization_id
         FROM access.lookup_workspace_by_id($1)`,
        [workspaceId],
      );
      const first = result.rows[0];
      return first === undefined ? null : workspaceFromRow(row(first));
    },

    async reset() {
      await query("DELETE FROM access.workspace_invitation");
      await query("DELETE FROM access.session");
      await query("DELETE FROM access.membership");
      await query(`DELETE FROM ${USER_TABLE}`);
      await query("DELETE FROM access.workspace");
    },

    async insertWorkspace(workspace) {
      await query(
        `INSERT INTO access.workspace (id, name, workos_organization_id) VALUES ($1, $2, $3)`,
        [workspace.id, workspace.name, workspace.workosOrganizationId],
      );
    },

    async insertUser(user) {
      await query(
        `INSERT INTO ${USER_TABLE} (id, workos_user_id, email, name) VALUES ($1, $2, $3, $4)`,
        [user.id, user.workosUserId, user.email, user.name],
      );
    },

    async insertMembership(membership) {
      await query(
        `INSERT INTO access.membership (workspace_id, user_id, role, status, authorization_version)
         VALUES ($1, $2, $3, $4, $5)`,
        [
          membership.workspaceId,
          membership.userId,
          membership.role,
          membership.status,
          membership.authorizationVersion,
        ],
      );
    },

    async updateMembership(membership) {
      await query(
        `UPDATE access.membership
         SET role = $3, status = $4, authorization_version = $5, updated_at = now()
         WHERE workspace_id = $1 AND user_id = $2`,
        [
          membership.workspaceId,
          membership.userId,
          membership.role,
          membership.status,
          membership.authorizationVersion,
        ],
      );
    },

    async close() {
      if (closed) {
        return;
      }
      closed = true;
      await db.end();
    },

    ...createSqlWorkspaceAccess(query),
  };
}

export type PreTenantConnection = {
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
};

export function createPreTenantAccess(connection: PreTenantConnection): PreTenantHandle {
  const pool = new pg.Pool({
    host: connection.host,
    port: connection.port,
    database: connection.database,
    user: connection.user,
    password: connection.password,
    max: 10,
  });
  return createSqlPreTenantAccess(pool);
}

export function createHarnessPreTenantAccess(
  env: NodeJS.ProcessEnv = process.env,
): PreTenantHandle {
  const pool = new pg.Pool({ connectionString: resolveHarnessConnectionString(env) });
  return createSqlPreTenantAccess(pool);
}

function copySession(session: PreTenantSession): PreTenantSession {
  return {
    ...session,
    authTime: new Date(session.authTime),
    createdAt: new Date(session.createdAt),
    lastActivityAt: new Date(session.lastActivityAt),
    expiresAt: new Date(session.expiresAt),
    revokedAt: session.revokedAt === null ? null : new Date(session.revokedAt),
  };
}

function membershipKey(workspaceId: string, userId: string): string {
  return `${workspaceId}\0${userId}`;
}

export class InMemoryPreTenantAccess implements PreTenantHandle {
  private readonly users: PreTenantUser[] = [];
  private readonly workspaces: PreTenantWorkspace[] = [];
  private readonly memberships = new Map<string, PreTenantMembership>();
  private readonly sessionsById = new Map<string, PreTenantSession>();
  private readonly sessionsByHash = new Map<string, string>();
  private readonly invitations: StoredInvitation[] = [];
  private readonly sellerLinks = new Set<string>();
  private readonly sellerByUser = new Map<string, string>();
  private closed = false;

  listSessions(): PreTenantSession[] {
    return [...this.sessionsById.values()].map(copySession);
  }

  async findMembership(userId: string, workspaceId: string): Promise<PreTenantMembership | null> {
    const membership = this.memberships.get(membershipKey(workspaceId, userId));
    return membership === undefined ? null : { ...membership };
  }

  async insertSession(session: PreTenantSession): Promise<void> {
    if (this.sessionsByHash.has(session.tokenHash) || this.sessionsById.has(session.id)) {
      throw new Error("Session already exists");
    }
    const stored = copySession(session);
    this.sessionsById.set(session.id, stored);
    this.sessionsByHash.set(session.tokenHash, session.id);
  }

  async findSessionByTokenHash(tokenHash: string): Promise<PreTenantSession | null> {
    const id = this.sessionsByHash.get(tokenHash);
    if (id === undefined) {
      return null;
    }
    const session = this.sessionsById.get(id);
    return session === undefined ? null : copySession(session);
  }

  async touchSession(sessionId: string, lastActivityAt: Date): Promise<void> {
    const session = this.sessionsById.get(sessionId);
    if (session === undefined) {
      return;
    }
    session.lastActivityAt = new Date(lastActivityAt);
  }

  async revokeSession(sessionId: string, revokedAt: Date): Promise<void> {
    const session = this.sessionsById.get(sessionId);
    if (session === undefined || session.revokedAt !== null) {
      return;
    }
    session.revokedAt = new Date(revokedAt);
  }

  async revokeSessionsForUser(userId: string, revokedAt: Date): Promise<void> {
    for (const session of this.sessionsById.values()) {
      if (session.userId === userId && session.revokedAt === null) {
        session.revokedAt = new Date(revokedAt);
      }
    }
  }

  async deleteExpiredSessions(now: Date): Promise<number> {
    let removed = 0;
    for (const session of [...this.sessionsById.values()]) {
      if (session.expiresAt.getTime() <= now.getTime()) {
        this.sessionsById.delete(session.id);
        this.sessionsByHash.delete(session.tokenHash);
        removed += 1;
      }
    }
    return removed;
  }

  async findUsersByWorkosUserId(workosUserId: string): Promise<PreTenantUser[]> {
    return this.users
      .filter((user) => user.workosUserId === workosUserId)
      .slice(0, 2)
      .map((user) => ({ ...user }));
  }

  async findWorkspacesByWorkosOrganizationId(
    workosOrganizationId: string,
  ): Promise<PreTenantWorkspace[]> {
    return this.workspaces
      .filter((workspace) => workspace.workosOrganizationId === workosOrganizationId)
      .slice(0, 2)
      .map((workspace) => ({ ...workspace }));
  }

  async findWorkspaceById(workspaceId: string): Promise<PreTenantWorkspace | null> {
    const workspace = this.workspaces.find((item) => item.id === workspaceId);
    return workspace === undefined ? null : { ...workspace };
  }

  async reset(): Promise<void> {
    this.users.length = 0;
    this.workspaces.length = 0;
    this.memberships.clear();
    this.sessionsById.clear();
    this.sessionsByHash.clear();
    this.invitations.length = 0;
    this.sellerLinks.clear();
    this.sellerByUser.clear();
  }

  sellerPartyFor(workspaceId: string, userId: string): string | null {
    return this.sellerByUser.get(`${workspaceId}\0${userId}`) ?? null;
  }

  linkSeller(workspaceId: string, userId: string): void {
    this.sellerLinks.add(`${workspaceId}\0${userId}`);
  }

  async listWorkspaceAccess(workspaceId: string) {
    return {
      members: listWorkspaceMembers(this.users, [...this.memberships.values()], workspaceId),
      invitations: listWorkspaceInvitations(this.invitations, workspaceId),
    };
  }

  async createWorkspaceInvitation(input: {
    id: string;
    workspaceId: string;
    email: string;
    displayName?: string | null;
    role: InvitationRole;
    workosInvitationId: string;
    invitedByUserId: string | null;
    linkedSellerPartyId?: string | null;
  }) {
    return createStoredInvitation(this.invitations, { ...input, now: new Date() });
  }

  async revokeWorkspaceInvitation(workspaceId: string, invitationId: string) {
    return revokeStoredInvitation(this.invitations, workspaceId, invitationId);
  }

  async setWorkspaceMemberRole(workspaceId: string, userId: string, role: AccessRole) {
    return setStoredMemberRole([...this.memberships.values()], {
      workspaceId,
      userId,
      role,
      sellerCount: this.sellerLinks.has(`${workspaceId}\0${userId}`) ? 1 : 0,
    });
  }

  async setWorkspaceMemberStatus(workspaceId: string, userId: string, status: MemberActivity) {
    return setStoredMemberStatus([...this.memberships.values()], { workspaceId, userId, status });
  }

  async acceptPendingInvitation(input: {
    userId: string;
    workosUserId: string;
    email: string;
    name: string;
    workosOrganizationId: string;
  }) {
    const workspace = this.workspaces.find(
      (item) => item.workosOrganizationId === input.workosOrganizationId,
    );
    const memberships = [...this.memberships.values()];
    const accepted = acceptStoredInvitation(this.users, memberships, this.invitations, {
      ...input,
      workspaceId: workspace?.id ?? null,
    });
    for (const membership of memberships) {
      this.memberships.set(membershipKey(membership.workspaceId, membership.userId), membership);
    }
    if (accepted?.role === "SELLER" && accepted.status === "ACTIVE" && workspace !== undefined) {
      const invitation = this.invitations.find(
        (item) =>
          item.workspaceId === workspace.id && item.email === input.email.trim().toLowerCase(),
      );
      const sellerPartyId = invitation?.linkedSellerPartyId ?? randomUUID();
      this.linkSeller(workspace.id, accepted.userId);
      this.sellerByUser.set(`${workspace.id}\0${accepted.userId}`, sellerPartyId);
    }
    return accepted;
  }

  async insertWorkspace(workspace: PreTenantWorkspace): Promise<void> {
    this.workspaces.push({ ...workspace });
  }

  async insertUser(user: PreTenantUser): Promise<void> {
    this.users.push({ ...user });
  }

  async insertMembership(membership: PreTenantMembership): Promise<void> {
    this.memberships.set(membershipKey(membership.workspaceId, membership.userId), {
      ...membership,
    });
  }

  async updateMembership(membership: PreTenantMembership): Promise<void> {
    const key = membershipKey(membership.workspaceId, membership.userId);
    if (!this.memberships.has(key)) {
      throw new Error("Membership not found");
    }
    this.memberships.set(key, { ...membership });
  }

  async close(): Promise<void> {
    this.closed = true;
  }

  wasClosed(): boolean {
    return this.closed;
  }
}

export function createInMemoryPreTenantAccess(): InMemoryPreTenantAccess {
  return new InMemoryPreTenantAccess();
}
