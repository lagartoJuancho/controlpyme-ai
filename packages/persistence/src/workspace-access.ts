export type AccessRole = "ADMIN" | "OPERATOR" | "SELLER" | "OWNER" | "ACCOUNTANT";
export type AccessStatus = "INVITED" | "ACTIVE" | "SUSPENDED" | "DEACTIVATED";

export type AccessUser = {
  id: string;
  workosUserId: string;
  email: string;
  name: string;
};

export type AccessMembership = {
  userId: string;
  workspaceId: string;
  role: AccessRole;
  status: AccessStatus;
  authorizationVersion: number;
};

export type InvitationRole = "ADMIN" | "ACCOUNTANT" | "SELLER";
export type InvitationStatus = "pending" | "accepted" | "revoked";
export type MemberActivity = "ACTIVE" | "SUSPENDED";

export type AccessConflict =
  | "invalid"
  | "exists"
  | "missing"
  | "last_active_admin"
  | "active_seller_without_association"
  | "invalid_transition";

export type WorkspaceMemberView = {
  userId: string;
  email: string;
  name: string;
  role: AccessRole;
  status: AccessStatus;
  authorizationVersion: number;
};

export type WorkspaceInvitationView = {
  id: string;
  email: string;
  displayName: string | null;
  role: InvitationRole;
  workosInvitationId: string;
  status: InvitationStatus;
  invitedByUserId: string | null;
  linkedSellerPartyId: string | null;
  createdAt: Date;
};

export type StoredInvitation = WorkspaceInvitationView & { workspaceId: string };

const INVITE_ROLES = new Set<InvitationRole>(["ADMIN", "ACCOUNTANT", "SELLER"]);

export function normalizeInvitationEmail(email: string): string | null {
  const normalized = email.trim().toLowerCase();
  if (normalized === "" || !normalized.includes("@") || /\s/.test(normalized)) {
    return null;
  }
  return normalized;
}

export function listWorkspaceMembers(
  users: readonly AccessUser[],
  memberships: readonly AccessMembership[],
  workspaceId: string,
): WorkspaceMemberView[] {
  return memberships
    .filter((membership) => membership.workspaceId === workspaceId)
    .flatMap((membership) => {
      const user = users.find((item) => item.id === membership.userId);
      if (user === undefined) {
        return [];
      }
      return [
        {
          userId: user.id,
          email: user.email,
          name: user.name,
          role: membership.role,
          status: membership.status,
          authorizationVersion: membership.authorizationVersion,
        },
      ];
    })
    .sort((left, right) => left.email.localeCompare(right.email));
}

export function listWorkspaceInvitations(
  invitations: readonly StoredInvitation[],
  workspaceId: string,
): WorkspaceInvitationView[] {
  return invitations
    .filter((invitation) => invitation.workspaceId === workspaceId)
    .map((invitation) => ({ ...invitation }))
    .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime());
}

export function createStoredInvitation(
  invitations: StoredInvitation[],
  input: {
    id: string;
    workspaceId: string;
    email: string;
    displayName?: string | null;
    role: string;
    workosInvitationId: string;
    invitedByUserId: string | null;
    linkedSellerPartyId?: string | null;
    now: Date;
  },
):
  | { ok: true; invitation: WorkspaceInvitationView }
  | { ok: false; conflict: "exists" | "invalid" } {
  const email = normalizeInvitationEmail(input.email);
  if (
    email === null ||
    !INVITE_ROLES.has(input.role as InvitationRole) ||
    input.workosInvitationId.trim() === ""
  ) {
    return { ok: false, conflict: "invalid" };
  }
  const duplicate = invitations.some(
    (invitation) =>
      invitation.workspaceId === input.workspaceId &&
      invitation.email === email &&
      invitation.status === "pending",
  );
  if (duplicate) {
    return { ok: false, conflict: "exists" };
  }
  const displayName = input.displayName?.trim() ?? "";
  const invitation: StoredInvitation = {
    id: input.id,
    workspaceId: input.workspaceId,
    email,
    displayName: displayName === "" ? null : displayName,
    role: input.role as InvitationRole,
    workosInvitationId: input.workosInvitationId,
    status: "pending",
    invitedByUserId: input.invitedByUserId,
    linkedSellerPartyId: input.linkedSellerPartyId ?? null,
    createdAt: input.now,
  };
  invitations.push(invitation);
  return { ok: true, invitation };
}

export function revokeStoredInvitation(
  invitations: StoredInvitation[],
  workspaceId: string,
  invitationId: string,
): { ok: true; workosInvitationId: string } | { ok: false; conflict: "missing" } {
  const invitation = invitations.find(
    (item) =>
      item.id === invitationId && item.workspaceId === workspaceId && item.status === "pending",
  );
  if (invitation === undefined) {
    return { ok: false, conflict: "missing" };
  }
  invitation.status = "revoked";
  return { ok: true, workosInvitationId: invitation.workosInvitationId };
}

function otherActiveAdmins(
  memberships: readonly AccessMembership[],
  workspaceId: string,
  userId: string,
): number {
  return memberships.filter(
    (membership) =>
      membership.workspaceId === workspaceId &&
      membership.userId !== userId &&
      membership.role === "ADMIN" &&
      membership.status === "ACTIVE",
  ).length;
}

export function setStoredMemberRole(
  memberships: AccessMembership[],
  input: {
    workspaceId: string;
    userId: string;
    role: AccessRole;
    sellerCount: number;
  },
):
  | { ok: true; authorizationVersion: number }
  | {
      ok: false;
      conflict: "missing" | "last_active_admin" | "active_seller_without_association";
    } {
  const membership = memberships.find(
    (item) => item.workspaceId === input.workspaceId && item.userId === input.userId,
  );
  if (membership === undefined) {
    return { ok: false, conflict: "missing" };
  }
  if (membership.role === input.role) {
    return { ok: true, authorizationVersion: membership.authorizationVersion };
  }
  if (
    membership.role === "ADMIN" &&
    membership.status === "ACTIVE" &&
    input.role !== "ADMIN" &&
    otherActiveAdmins(memberships, input.workspaceId, input.userId) === 0
  ) {
    return { ok: false, conflict: "last_active_admin" };
  }
  if (input.role === "SELLER" && membership.status === "ACTIVE" && input.sellerCount !== 1) {
    return { ok: false, conflict: "active_seller_without_association" };
  }
  membership.role = input.role;
  membership.authorizationVersion += 1;
  return { ok: true, authorizationVersion: membership.authorizationVersion };
}

export function setStoredMemberStatus(
  memberships: AccessMembership[],
  input: { workspaceId: string; userId: string; status: MemberActivity },
):
  | { ok: true; authorizationVersion: number }
  | { ok: false; conflict: "missing" | "invalid_transition" | "last_active_admin" } {
  const membership = memberships.find(
    (item) => item.workspaceId === input.workspaceId && item.userId === input.userId,
  );
  if (membership === undefined) {
    return { ok: false, conflict: "missing" };
  }
  if (membership.status === input.status) {
    return { ok: true, authorizationVersion: membership.authorizationVersion };
  }
  const allowed =
    (membership.status === "ACTIVE" && input.status === "SUSPENDED") ||
    (membership.status === "SUSPENDED" && input.status === "ACTIVE");
  if (!allowed) {
    return { ok: false, conflict: "invalid_transition" };
  }
  if (
    membership.role === "ADMIN" &&
    membership.status === "ACTIVE" &&
    input.status === "SUSPENDED" &&
    otherActiveAdmins(memberships, input.workspaceId, input.userId) === 0
  ) {
    return { ok: false, conflict: "last_active_admin" };
  }
  membership.status = input.status;
  membership.authorizationVersion += 1;
  return { ok: true, authorizationVersion: membership.authorizationVersion };
}

export function acceptStoredInvitation(
  users: AccessUser[],
  memberships: AccessMembership[],
  invitations: StoredInvitation[],
  input: {
    userId: string;
    workosUserId: string;
    email: string;
    name: string;
    workosOrganizationId: string;
    workspaceId: string | null;
  },
): {
  userId: string;
  workspaceId: string;
  role: AccessRole;
  status: AccessStatus;
  authorizationVersion: number;
} | null {
  const email = normalizeInvitationEmail(input.email);
  if (email === null || input.workspaceId === null) {
    return null;
  }
  const invitation = invitations.find(
    (item) =>
      item.workspaceId === input.workspaceId && item.email === email && item.status === "pending",
  );
  if (invitation === undefined) {
    return null;
  }
  let user = users.find((item) => item.workosUserId === input.workosUserId);
  if (user === undefined) {
    user = {
      id: input.userId,
      workosUserId: input.workosUserId,
      email,
      name: input.name.trim(),
    };
    users.push(user);
  }
  let membership = memberships.find(
    (item) => item.workspaceId === input.workspaceId && item.userId === user.id,
  );
  if (membership === undefined) {
    membership = {
      userId: user.id,
      workspaceId: input.workspaceId,
      role: invitation.role,
      status: "ACTIVE",
      authorizationVersion: 1,
    };
    memberships.push(membership);
  }
  invitation.status = "accepted";
  return {
    userId: user.id,
    workspaceId: membership.workspaceId,
    role: membership.role,
    status: membership.status,
    authorizationVersion: membership.authorizationVersion,
  };
}

type Queryable = {
  query(text: string, values?: readonly unknown[]): Promise<{ rows: unknown[] }>;
};

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : "";
}

function rowOf(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

export function createSqlWorkspaceAccess(query: Queryable["query"]) {
  return {
    async listWorkspaceAccess(workspaceId: string) {
      const members = await query(
        `SELECT user_id, email, name, role, status, authorization_version
         FROM access.list_workspace_members($1)`,
        [workspaceId],
      );
      const invitations = await query(
        `SELECT id, email, display_name, role, workos_invitation_id, status,
                invited_by_user_id, linked_seller_party_id, created_at
         FROM access.list_workspace_invitations($1)`,
        [workspaceId],
      );
      return {
        members: members.rows.map((item) => {
          const row = rowOf(item);
          return {
            userId: String(row.user_id),
            email: String(row.email),
            name: row.name === null || row.name === undefined ? "" : String(row.name),
            role: row.role as AccessRole,
            status: row.status as AccessStatus,
            authorizationVersion: Number(row.authorization_version),
          };
        }),
        invitations: invitations.rows.map((item) => invitationFromRow(rowOf(item))),
      };
    },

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
      try {
        await query(`SELECT access.create_workspace_invitation($1, $2, $3, $4, $5, $6, $7, $8)`, [
          input.id,
          input.workspaceId,
          input.email,
          input.displayName ?? null,
          input.role,
          input.workosInvitationId,
          input.invitedByUserId,
          input.linkedSellerPartyId ?? null,
        ]);
      } catch (error) {
        const message = messageOf(error);
        if (message.includes("invitation_exists")) {
          return { ok: false as const, conflict: "exists" as const };
        }
        if (message.includes("invitation_invalid") || message.includes("seller_link_missing")) {
          return { ok: false as const, conflict: "invalid" as const };
        }
        throw error;
      }
      const listed = await this.listWorkspaceAccess(input.workspaceId);
      const invitation = listed.invitations.find((item) => item.id === input.id);
      if (invitation === undefined) {
        throw new Error("invitation was not stored");
      }
      return { ok: true as const, invitation };
    },

    async revokeWorkspaceInvitation(workspaceId: string, invitationId: string) {
      try {
        const result = await query(
          `SELECT access.revoke_workspace_invitation($1, $2) AS workos_invitation_id`,
          [workspaceId, invitationId],
        );
        return {
          ok: true as const,
          workosInvitationId: String(rowOf(result.rows[0]).workos_invitation_id),
        };
      } catch (error) {
        if (messageOf(error).includes("invitation_missing")) {
          return { ok: false as const, conflict: "missing" as const };
        }
        throw error;
      }
    },

    async setWorkspaceMemberRole(workspaceId: string, userId: string, role: AccessRole) {
      return callVersion(
        query,
        `SELECT access.set_workspace_member_role($1, $2, $3) AS authorization_version`,
        [workspaceId, userId, role],
      );
    },

    async setWorkspaceMemberStatus(workspaceId: string, userId: string, status: MemberActivity) {
      return callVersion(
        query,
        `SELECT access.set_workspace_member_status($1, $2, $3) AS authorization_version`,
        [workspaceId, userId, status],
      );
    },

    async acceptPendingInvitation(input: {
      userId: string;
      workosUserId: string;
      email: string;
      name: string;
      workosOrganizationId: string;
    }) {
      const result = await query(
        `SELECT user_id, workspace_id, role, status, authorization_version
         FROM access.accept_workspace_invitation($1, $2, $3, $4, $5)`,
        [input.userId, input.workosUserId, input.email, input.name, input.workosOrganizationId],
      );
      const row = result.rows[0];
      if (row === undefined) {
        return null;
      }
      const record = rowOf(row);
      return {
        userId: String(record.user_id),
        workspaceId: String(record.workspace_id),
        role: record.role as AccessRole,
        status: record.status as AccessStatus,
        authorizationVersion: Number(record.authorization_version),
      };
    },
  };
}

function invitationFromRow(row: Record<string, unknown>): WorkspaceInvitationView {
  return {
    id: String(row.id),
    email: String(row.email),
    displayName:
      row.display_name === null || row.display_name === undefined ? null : String(row.display_name),
    role: row.role as InvitationRole,
    workosInvitationId: String(row.workos_invitation_id),
    status: row.status as InvitationStatus,
    invitedByUserId:
      row.invited_by_user_id === null || row.invited_by_user_id === undefined
        ? null
        : String(row.invited_by_user_id),
    linkedSellerPartyId:
      row.linked_seller_party_id === null || row.linked_seller_party_id === undefined
        ? null
        : String(row.linked_seller_party_id),
    createdAt: row.created_at instanceof Date ? row.created_at : new Date(String(row.created_at)),
  };
}

async function callVersion(query: Queryable["query"], text: string, values: readonly unknown[]) {
  try {
    const result = await query(text, values);
    return {
      ok: true as const,
      authorizationVersion: Number(rowOf(result.rows[0]).authorization_version),
    };
  } catch (error) {
    const message = messageOf(error);
    if (message.includes("last_active_admin")) {
      return { ok: false as const, conflict: "last_active_admin" as const };
    }
    if (message.includes("active_seller_without_association")) {
      return { ok: false as const, conflict: "active_seller_without_association" as const };
    }
    if (message.includes("invalid_transition")) {
      return { ok: false as const, conflict: "invalid_transition" as const };
    }
    if (message.includes("membership_missing")) {
      return { ok: false as const, conflict: "missing" as const };
    }
    if (message.includes("membership_invalid")) {
      return { ok: false as const, conflict: "invalid" as const };
    }
    throw error;
  }
}
