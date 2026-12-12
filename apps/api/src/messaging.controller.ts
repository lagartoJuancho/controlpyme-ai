import {
  BadRequestException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  Inject,
  Post,
  UseGuards,
} from "@nestjs/common";
import type { ActorContext, MembershipRole } from "@controlpyme/access";
import { DocumentIntakeError, type CatalogRead } from "@controlpyme/persistence";
import { z } from "zod";
import { Actor } from "./actor.decorator.js";
import { CapabilityGuard, RequireCapability } from "./authorization.guard.js";
import { CATALOG } from "./catalog.controller.js";
import { CsrfGuard } from "./csrf.guard.js";
import { RequireRole, RoleGuard } from "./role.guard.js";
import { SessionGuard } from "./session.guard.js";

export const TELEGRAM_BOT = Symbol("TELEGRAM_BOT");

export type TelegramBotAvailability = {
  readonly configured: boolean;
  readonly botUsername: string | null;
  readonly publicWebUrl: string;
};

const UPLOAD_ROLES = [
  "ADMIN",
  "OPERATOR",
  "OWNER",
  "SELLER",
  "ACCOUNTANT",
] as const satisfies readonly MembershipRole[];
const GUARDS = [SessionGuard, CapabilityGuard, RoleGuard, CsrfGuard] as const;
const READ = [SessionGuard, CapabilityGuard, RoleGuard] as const;

const statusSchema = z.object({
  configured: z.boolean(),
  botUsername: z.string().nullable(),
  linked: z.boolean(),
  externalUsername: z.string().nullable(),
  linkedAt: z.string().nullable(),
});
const codeSchema = z.object({
  code: z.string(),
  expiresAt: z.string(),
  botUsername: z.string().nullable(),
});

@Controller("messaging/telegram")
export class MessagingController {
  constructor(
    @Inject(CATALOG) private readonly catalog: CatalogRead,
    @Inject(TELEGRAM_BOT) private readonly telegram: TelegramBotAvailability,
  ) {}

  @Get("status")
  @UseGuards(...READ)
  @RequireCapability("session.use")
  @RequireRole(...UPLOAD_ROLES)
  async status(@Actor() actor: ActorContext) {
    try {
      const link = await this.catalog.readTelegramLinkStatus(actor.workspaceId, actor.userId);
      return statusSchema.parse({
        configured: this.telegram.configured,
        botUsername: this.telegram.botUsername,
        ...link,
      });
    } catch (error) {
      throw this.failure(error);
    }
  }

  @Post("link-code")
  @HttpCode(200)
  @UseGuards(...GUARDS)
  @RequireCapability("session.use")
  @RequireRole(...UPLOAD_ROLES)
  async linkCode(@Actor() actor: ActorContext) {
    try {
      const issued = await this.catalog.issueTelegramLinkCode(actor.workspaceId, actor.userId);
      return codeSchema.parse({ ...issued, botUsername: this.telegram.botUsername });
    } catch (error) {
      throw this.failure(error);
    }
  }

  @Delete("link")
  @HttpCode(200)
  @UseGuards(...GUARDS)
  @RequireCapability("session.use")
  @RequireRole(...UPLOAD_ROLES)
  async unlink(@Actor() actor: ActorContext) {
    try {
      await this.catalog.revokeTelegramLink(actor.workspaceId, actor.userId);
      return { unlinked: true };
    } catch (error) {
      throw this.failure(error);
    }
  }

  private failure(error: unknown): Error {
    if (error instanceof DocumentIntakeError) {
      return new ForbiddenException({ error: "No tenés permiso para esa operación." });
    }
    if (error instanceof z.ZodError) {
      return new BadRequestException({ error: "Revisá los datos." });
    }
    return error instanceof Error ? error : new Error("messaging failed");
  }
}
