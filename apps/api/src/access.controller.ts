/**
 * Workspace membership and email invitations.
 * Only an active ADMIN can list, invite, revoke, or change members.
 * A workspace always keeps at least one active ADMIN.
 */

import { randomUUID } from "node:crypto";
import {
  BadRequestException,
  ConflictException,
  Controller,
  Get,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
  Req,
  ServiceUnavailableException,
  UseGuards,
} from "@nestjs/common";
import type { IWorkOSClient } from "@controlpyme/access";
import type { RuntimeConfig } from "@controlpyme/config";
import type { PreTenantAccess } from "@controlpyme/persistence";
import type { FastifyRequest } from "fastify";
import { z } from "zod";
import { Actor } from "./actor.decorator.js";
import type { ActorContext } from "@controlpyme/access";
import { CapabilityGuard, RequireCapability } from "./authorization.guard.js";
import { RequireRole, RoleGuard } from "./role.guard.js";
import { WORKOS_CLIENT } from "./auth.controller.js";
import { CsrfGuard } from "./csrf.guard.js";
import { SessionGuard } from "./session.guard.js";
import { PRE_TENANT, RUNTIME_CONFIG } from "./tokens.js";

const WRITE_GUARDS = [SessionGuard, CapabilityGuard, RoleGuard, CsrfGuard] as const;
const READ_GUARDS = [SessionGuard, CapabilityGuard, RoleGuard] as const;
const INVALID = { error: "Revisá el email y el rol." };
const CONFLICT = { error: "No se pudo actualizar el acceso." };
const MISSING = { error: "No encontramos esa invitación o ese usuario." };
const UNAVAILABLE = { error: "No se pudo enviar la invitación." };

const invitationSchema = z.object({
  email: z.string().trim().email().max(320),
  role: z.enum(["ADMIN", "ACCOUNTANT", "SELLER"]),
  displayName: z.string().trim().max(120).optional(),
  sellerPartyId: z.uuid().optional(),
});

const roleSchema = z.object({
  role: z.enum(["ADMIN", "OPERATOR", "SELLER", "OWNER", "ACCOUNTANT"]),
});

const statusSchema = z.object({
  status: z.enum(["ACTIVE", "SUSPENDED"]),
});

@Controller("access")
export class AccessController {
  constructor(
    @Inject(PRE_TENANT) private readonly access: PreTenantAccess,
    @Inject(WORKOS_CLIENT) private readonly workos: IWorkOSClient,
    @Inject(RUNTIME_CONFIG) private readonly config: RuntimeConfig,
  ) {}

  @Get("users")
  @UseGuards(...READ_GUARDS)
  @RequireCapability("access.membership.read")
  @RequireRole("ADMIN")
  async users(@Actor() actor: ActorContext) {
    const listed = await this.access.listWorkspaceAccess(actor.workspaceId);
    return {
      members: listed.members.map((member) => ({
        ...member,
        authorizationVersion: member.authorizationVersion,
      })),
      invitations: listed.invitations.filter((invitation) => invitation.status === "pending"),
    };
  }

  @Post("invitations")
  @HttpCode(200)
  @UseGuards(...WRITE_GUARDS)
  @RequireCapability("access.membership.mutate")
  @RequireRole("ADMIN")
  async invite(@Actor() actor: ActorContext, @Req() request: FastifyRequest) {
    const body = invitationSchema.safeParse(request.body);
    if (!body.success) {
      throw new BadRequestException(INVALID);
    }
    const workspace = await this.access.findWorkspaceById(actor.workspaceId);
    if (workspace === null) {
      throw new NotFoundException(MISSING);
    }
    if (body.data.sellerPartyId !== undefined && body.data.role !== "SELLER") {
      throw new BadRequestException(INVALID);
    }
    const email = body.data.email.toLowerCase();
    const current = await this.access.listWorkspaceAccess(actor.workspaceId);
    if (
      current.invitations.some(
        (invitation) => invitation.status === "pending" && invitation.email === email,
      )
    ) {
      throw new ConflictException(CONFLICT);
    }
    const remote =
      this.config.environment === "staging" || this.config.environment === "production";
    const invitationId = randomUUID();
    let workosInvitationId = `local-${invitationId}`;
    if (remote) {
      try {
        const sent = await this.workos.sendInvitation({
          email,
          organizationId: workspace.workosOrganizationId,
        });
        workosInvitationId = sent.id;
      } catch {
        throw new ServiceUnavailableException(UNAVAILABLE);
      }
    }
    const created = await this.access.createWorkspaceInvitation({
      id: invitationId,
      workspaceId: actor.workspaceId,
      email,
      displayName: body.data.displayName ?? null,
      role: body.data.role,
      workosInvitationId,
      invitedByUserId: actor.userId,
      linkedSellerPartyId: body.data.sellerPartyId ?? null,
    });
    if (!created.ok) {
      if (remote) {
        await this.workos.revokeInvitation(workosInvitationId).catch(() => undefined);
      }
      if (created.conflict === "invalid") {
        throw new BadRequestException(INVALID);
      }
      throw new ConflictException(CONFLICT);
    }
    return { invitation: created.invitation };
  }

  @Post("invitations/:id/revoke")
  @HttpCode(200)
  @UseGuards(...WRITE_GUARDS)
  @RequireCapability("access.membership.mutate")
  @RequireRole("ADMIN")
  async revoke(@Actor() actor: ActorContext, @Param("id") id: string) {
    const current = await this.access.listWorkspaceAccess(actor.workspaceId);
    const invitation = current.invitations.find(
      (item) => item.id === id && item.status === "pending",
    );
    if (invitation === undefined) {
      throw new NotFoundException(MISSING);
    }
    if (!invitation.workosInvitationId.startsWith("local-")) {
      try {
        await this.workos.revokeInvitation(invitation.workosInvitationId);
      } catch (error) {
        const message = error instanceof Error ? error.message.toLowerCase() : "";
        if (!message.includes("revoked") && !message.includes("not found")) {
          throw new ServiceUnavailableException(UNAVAILABLE);
        }
      }
    }
    const revoked = await this.access.revokeWorkspaceInvitation(actor.workspaceId, id);
    if (!revoked.ok) {
      throw new NotFoundException(MISSING);
    }
    return { revoked: true };
  }

  @Patch("users/:id/role")
  @UseGuards(...WRITE_GUARDS)
  @RequireCapability("access.membership.mutate")
  @RequireRole("ADMIN")
  async role(
    @Actor() actor: ActorContext,
    @Param("id") id: string,
    @Req() request: FastifyRequest,
  ) {
    const body = roleSchema.safeParse(request.body);
    if (!body.success) {
      throw new BadRequestException(INVALID);
    }
    const changed = await this.access.setWorkspaceMemberRole(actor.workspaceId, id, body.data.role);
    return this.memberResult(changed);
  }

  @Patch("users/:id/status")
  @UseGuards(...WRITE_GUARDS)
  @RequireCapability("access.membership.mutate")
  @RequireRole("ADMIN")
  async status(
    @Actor() actor: ActorContext,
    @Param("id") id: string,
    @Req() request: FastifyRequest,
  ) {
    const body = statusSchema.safeParse(request.body);
    if (!body.success) {
      throw new BadRequestException(INVALID);
    }
    const changed = await this.access.setWorkspaceMemberStatus(
      actor.workspaceId,
      id,
      body.data.status,
    );
    return this.memberResult(changed);
  }

  private memberResult(
    changed: { ok: true; authorizationVersion: number } | { ok: false; conflict: string },
  ) {
    if (!changed.ok) {
      if (changed.conflict === "missing") {
        throw new NotFoundException(MISSING);
      }
      if (changed.conflict === "invalid" || changed.conflict === "invalid_transition") {
        throw new BadRequestException(INVALID);
      }
      throw new ConflictException(CONFLICT);
    }
    return { authorizationVersion: changed.authorizationVersion };
  }
}
