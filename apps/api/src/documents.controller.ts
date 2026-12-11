/**
 * Manual document intake. The workspace and the actor come from ActorContext.
 * An admin, operator, owner or seller uploads a receipt. A seller only lists
 * and downloads receipts that seller uploaded. An admin or operator reviews
 * the queue: link, discard, or create a movement with the existing command
 * and then link the receipt. A draft sale stays pending because a proposal
 * is not a sale.
 */

import { randomUUID } from "node:crypto";
import {
  BadRequestException,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpException,
  Inject,
  InternalServerErrorException,
  NotFoundException,
  Param,
  Post,
  Req,
  Res,
  UnprocessableEntityException,
  UseGuards,
} from "@nestjs/common";
import type { ActorContext, MembershipRole } from "@controlpyme/access";
import {
  CollectionError,
  CommandInputError,
  DocumentIntakeError,
  DocumentNotFoundError,
  ExpenseError,
  IdempotencyConflictError,
  MAX_DOCUMENT_BYTES,
  PaymentError,
  SaleError,
  SaleProposalError,
  type CatalogRead,
  type DocumentSubjectType,
} from "@controlpyme/persistence";
import type { MultipartFile } from "@fastify/multipart";
import type { FastifyReply, FastifyRequest } from "fastify";
import { ZodError, z, type ZodType } from "zod";
import { Actor } from "./actor.decorator.js";
import { CapabilityGuard, RequireCapability } from "./authorization.guard.js";
import { CATALOG } from "./catalog.controller.js";
import { CsrfGuard } from "./csrf.guard.js";
import { RequireRole, RoleGuard } from "./role.guard.js";
import {
  createMovementBodySchema,
  discardReviewResponseSchema,
  linkReviewBodySchema,
  linkReviewResponseSchema,
  listedDocumentsSchema,
  movementResponseSchema,
  pendingReviewsSchema,
  receiveDocumentResponseSchema,
  reprocessResponseSchema,
  uploadFieldsSchema,
} from "./documents.schema.js";
import { SessionGuard } from "./session.guard.js";

const READ_GUARDS = [SessionGuard, CapabilityGuard, RoleGuard] as const;
const WRITE_GUARDS = [SessionGuard, CapabilityGuard, RoleGuard, CsrfGuard] as const;
const UPLOAD_ROLES = [
  "ADMIN",
  "OPERATOR",
  "OWNER",
  "SELLER",
] as const satisfies readonly MembershipRole[];
const DOCUMENT_READ_ROLES = [
  ...UPLOAD_ROLES,
  "ACCOUNTANT",
] as const satisfies readonly MembershipRole[];
const REVIEW_ROLES = ["ADMIN", "OPERATOR"] as const satisfies readonly MembershipRole[];
const REVIEW_READ_ROLES = [
  ...REVIEW_ROLES,
  "ACCOUNTANT",
] as const satisfies readonly MembershipRole[];
const UNREADABLE = { error: "No pudimos leer los comprobantes." };
const INVALID = { error: "Revisá los datos." };
const TOO_LARGE = { error: "El archivo supera el tamaño permitido." };
const CONFLICT = { error: "Esa clave ya se usó con otros datos." };
const DUPLICATE = { error: "Ya hay un registro con esos datos." };
const UNPROCESSABLE = { error: "No se pudo guardar." };
const FAILED = { error: "No pudimos guardar la operación." };
const MISSING = { error: "No encontramos el comprobante." };
const ADMIN_ONLY = { error: "Solo un admin puede crear esa operación." };

type MultipartRequest = FastifyRequest & {
  file: () => Promise<MultipartFile | undefined>;
};

type MovementBody = z.infer<typeof createMovementBodySchema>;

@Controller("documents")
export class DocumentsController {
  constructor(@Inject(CATALOG) private readonly catalog: CatalogRead) {}

  @Get()
  @UseGuards(...READ_GUARDS)
  @RequireCapability("session.use")
  @RequireRole(...DOCUMENT_READ_ROLES)
  async documents(@Actor() actor: ActorContext) {
    return this.read(
      () => this.catalog.listDocuments(actor.workspaceId, ownActor(actor)),
      listedDocumentsSchema,
    );
  }

  @Get(":documentId/file")
  @UseGuards(...READ_GUARDS)
  @RequireCapability("session.use")
  @RequireRole(...DOCUMENT_READ_ROLES)
  async file(
    @Actor() actor: ActorContext,
    @Param("documentId") documentId: string,
    @Res() reply: FastifyReply,
  ) {
    const id = z.uuid().safeParse(documentId);
    if (!id.success) {
      throw new BadRequestException(INVALID);
    }
    try {
      const stored = await this.catalog.readDocumentFile(
        actor.workspaceId,
        id.data,
        ownActor(actor),
      );
      return reply
        .header("content-type", stored.mediaType)
        .header("x-content-type-options", "nosniff")
        .header("cache-control", "private, no-store")
        .header("content-disposition", contentDisposition(stored.originalFilename))
        .send(Buffer.from(stored.bytes));
    } catch (error) {
      throw this.readError(error);
    }
  }

  @Post()
  @HttpCode(200)
  @UseGuards(...WRITE_GUARDS)
  @RequireCapability("session.use")
  @RequireRole(...UPLOAD_ROLES)
  async upload(@Actor() actor: ActorContext, @Req() request: FastifyRequest) {
    const file = await readUpload(request);
    const fields = uploadFieldsSchema.safeParse(file.fields);
    if (!fields.success) {
      throw new BadRequestException(INVALID);
    }
    const input = fields.data;
    return this.command(async () => {
      const saved = await this.catalog.receiveDocument({
        workspaceId: actor.workspaceId,
        actorId: actor.userId,
        idempotencyKey: idempotencyKey(request),
        commandId: randomUUID(),
        correlationId: randomUUID(),
        documentId: input.documentId,
        blobId: input.blobId,
        originalFilename: file.filename,
        declaredMediaType: file.mediaType,
        classification: input.classification,
        bytes: file.bytes,
        ...(input.subjectType === undefined || input.subjectId === undefined
          ? {}
          : { subject: { type: input.subjectType, id: input.subjectId } }),
      });
      return { replayed: saved.replayed, commandId: saved.commandId, document: saved.result };
    }, receiveDocumentResponseSchema);
  }

  @Post(":documentId/reprocess")
  @HttpCode(200)
  @UseGuards(...WRITE_GUARDS)
  @RequireCapability("session.use")
  @RequireRole(...REVIEW_ROLES)
  async reprocess(
    @Actor() actor: ActorContext,
    @Param("documentId") documentId: string,
    @Req() request: FastifyRequest,
  ) {
    const id = uuidParam(documentId);
    return this.command(async () => {
      const saved = await this.catalog.reprocessDocument({
        workspaceId: actor.workspaceId,
        actorId: actor.userId,
        idempotencyKey: idempotencyKey(request),
        commandId: randomUUID(),
        correlationId: randomUUID(),
        documentId: id,
      });
      return { replayed: saved.replayed, commandId: saved.commandId, document: saved.result };
    }, reprocessResponseSchema);
  }

  @Get("reviews")
  @UseGuards(...READ_GUARDS)
  @RequireCapability("session.use")
  @RequireRole(...REVIEW_READ_ROLES)
  async reviews(@Actor() actor: ActorContext) {
    return this.read(
      () => this.catalog.listPendingDocumentReviews(actor.workspaceId),
      pendingReviewsSchema,
    );
  }

  @Post("reviews/:reviewItemId/link")
  @HttpCode(200)
  @UseGuards(...WRITE_GUARDS)
  @RequireCapability("session.use")
  @RequireRole(...REVIEW_ROLES)
  async link(
    @Actor() actor: ActorContext,
    @Param("reviewItemId") reviewItemId: string,
    @Req() request: FastifyRequest,
  ) {
    const reviewId = uuidParam(reviewItemId);
    const body = linkReviewBodySchema.safeParse(request.body);
    if (!body.success) {
      throw new BadRequestException(INVALID);
    }
    return this.command(async () => {
      const saved = await this.catalog.linkDocumentReview({
        workspaceId: actor.workspaceId,
        actorId: actor.userId,
        idempotencyKey: idempotencyKey(request),
        commandId: randomUUID(),
        correlationId: randomUUID(),
        reviewItemId: reviewId,
        linkId: body.data.linkId,
        subject: { type: body.data.subjectType, id: body.data.subjectId },
      });
      return { replayed: saved.replayed, commandId: saved.commandId, review: saved.result };
    }, linkReviewResponseSchema);
  }

  @Post("reviews/:reviewItemId/discard")
  @HttpCode(200)
  @UseGuards(...WRITE_GUARDS)
  @RequireCapability("session.use")
  @RequireRole(...REVIEW_ROLES)
  async discard(
    @Actor() actor: ActorContext,
    @Param("reviewItemId") reviewItemId: string,
    @Req() request: FastifyRequest,
  ) {
    const reviewId = uuidParam(reviewItemId);
    return this.command(async () => {
      const saved = await this.catalog.discardDocumentReview({
        workspaceId: actor.workspaceId,
        actorId: actor.userId,
        idempotencyKey: idempotencyKey(request),
        commandId: randomUUID(),
        correlationId: randomUUID(),
        reviewItemId: reviewId,
      });
      return { replayed: saved.replayed, commandId: saved.commandId, review: saved.result };
    }, discardReviewResponseSchema);
  }

  @Post("reviews/:reviewItemId/movements")
  @HttpCode(200)
  @UseGuards(...WRITE_GUARDS)
  @RequireCapability("session.use")
  @RequireRole(...REVIEW_ROLES)
  async movement(
    @Actor() actor: ActorContext,
    @Param("reviewItemId") reviewItemId: string,
    @Req() request: FastifyRequest,
  ) {
    const reviewId = uuidParam(reviewItemId);
    const body = createMovementBodySchema.safeParse(request.body);
    if (!body.success) {
      throw new BadRequestException(INVALID);
    }
    const input = body.data;
    if (input.kind !== "expense" && input.kind !== "payment" && actor.role !== "ADMIN") {
      throw new ForbiddenException(ADMIN_ONLY);
    }
    const key = idempotencyKey(request);
    return this.command(async () => {
      const created = await this.createMovement(actor, key, input);
      if (created.subjectType === null || !("linkId" in input)) {
        return {
          replayed: created.replayed,
          linked: false,
          kind: input.kind,
          subjectId: created.subjectId,
          reviewItemId: reviewId,
        };
      }
      const linked = await this.catalog.linkDocumentReview({
        workspaceId: actor.workspaceId,
        actorId: actor.userId,
        idempotencyKey: key,
        commandId: randomUUID(),
        correlationId: randomUUID(),
        reviewItemId: reviewId,
        linkId: input.linkId,
        subject: { type: created.subjectType, id: created.subjectId },
      });
      return {
        replayed: created.replayed,
        linked: true,
        kind: input.kind,
        subjectId: linked.result.subject.id,
        reviewItemId: reviewId,
      };
    }, movementResponseSchema);
  }

  private async createMovement(
    actor: ActorContext,
    key: string,
    input: MovementBody,
  ): Promise<{
    replayed: boolean;
    subjectId: string;
    subjectType: DocumentSubjectType | null;
  }> {
    const identity = {
      workspaceId: actor.workspaceId,
      actorId: actor.userId,
      idempotencyKey: key,
      commandId: randomUUID(),
      correlationId: randomUUID(),
    };
    if (input.kind === "sale_proposal") {
      const saved = await this.catalog.submitSaleProposal({ ...identity, ...input.proposal });
      return { replayed: saved.replayed, subjectId: saved.result.proposalId, subjectType: null };
    }
    if (input.kind === "sale") {
      const saved = await this.catalog.confirmSale({ ...identity, ...input.sale });
      return { replayed: saved.replayed, subjectId: saved.result.saleId, subjectType: "sale" };
    }
    if (input.kind === "expense") {
      const saved = await this.catalog.confirmExpense({ ...identity, ...input.expense });
      return {
        replayed: saved.replayed,
        subjectId: saved.result.expenseId,
        subjectType: "expense",
      };
    }
    if (input.kind === "collection") {
      const saved = await this.catalog.recordCollection({ ...identity, ...input.collection });
      return {
        replayed: saved.replayed,
        subjectId: saved.result.collectionId,
        subjectType: "collection",
      };
    }
    const saved = await this.catalog.recordPayment({ ...identity, ...input.payment });
    return { replayed: saved.replayed, subjectId: saved.result.paymentId, subjectType: "payment" };
  }

  private async read<T>(load: () => Promise<T>, schema: ZodType<T>): Promise<T> {
    try {
      return schema.parse(await load());
    } catch (error) {
      throw this.readError(error);
    }
  }

  private readError(error: unknown): HttpException {
    if (error instanceof HttpException) {
      return error;
    }
    if (error instanceof DocumentNotFoundError) {
      return new NotFoundException(MISSING);
    }
    return new InternalServerErrorException(UNREADABLE);
  }

  private async command<T>(load: () => Promise<T>, schema: ZodType<T>): Promise<T> {
    try {
      return schema.parse(await load());
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      if (error instanceof CommandInputError || error instanceof ZodError) {
        throw new BadRequestException(INVALID);
      }
      if (error instanceof IdempotencyConflictError) {
        throw new ConflictException(CONFLICT);
      }
      if (error instanceof DocumentNotFoundError) {
        throw new NotFoundException(MISSING);
      }
      if (
        error instanceof DocumentIntakeError ||
        error instanceof SaleError ||
        error instanceof SaleProposalError ||
        error instanceof ExpenseError ||
        error instanceof PaymentError ||
        error instanceof CollectionError
      ) {
        throw new UnprocessableEntityException(UNPROCESSABLE);
      }
      if (postgresCode(error) === "23505") {
        throw new ConflictException(DUPLICATE);
      }
      throw new InternalServerErrorException(FAILED);
    }
  }
}

function ownActor(actor: ActorContext): string | null {
  return actor.role === "SELLER" ? actor.userId : null;
}

function uuidParam(value: string): string {
  const parsed = z.uuid().safeParse(value);
  if (!parsed.success) {
    throw new BadRequestException(INVALID);
  }
  return parsed.data;
}

async function readUpload(request: FastifyRequest): Promise<{
  filename: string;
  mediaType: string;
  bytes: Uint8Array;
  fields: Record<string, string>;
}> {
  let file: MultipartFile | undefined;
  try {
    file = await (request as MultipartRequest).file();
  } catch (error) {
    if (isTooLarge(error)) {
      throw new HttpException(TOO_LARGE, 413);
    }
    throw new BadRequestException(INVALID);
  }
  if (file === undefined) {
    throw new BadRequestException(INVALID);
  }
  let bytes: Buffer;
  try {
    bytes = await file.toBuffer();
  } catch (error) {
    if (isTooLarge(error)) {
      throw new HttpException(TOO_LARGE, 413);
    }
    throw new BadRequestException(INVALID);
  }
  if (bytes.byteLength > MAX_DOCUMENT_BYTES) {
    throw new HttpException(TOO_LARGE, 413);
  }
  const filename = file.filename.trim();
  if (
    filename === "" ||
    filename.length > 200 ||
    filename.includes("/") ||
    filename.includes("\\") ||
    bytes.byteLength === 0
  ) {
    throw new BadRequestException(INVALID);
  }
  return {
    filename,
    mediaType: file.mimetype,
    bytes: new Uint8Array(bytes),
    fields: textFields(file),
  };
}

function textFields(file: MultipartFile): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const [name, entry] of Object.entries(file.fields)) {
    const value = Array.isArray(entry) ? entry[0] : entry;
    if (value !== undefined && value.type === "field" && typeof value.value === "string") {
      fields[name] = value.value;
    }
  }
  return fields;
}

function contentDisposition(filename: string): string {
  const ascii = filename.replace(/[^\x20-\x7E]/g, "_").replace(/["\\]/g, "_");
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}

function idempotencyKey(request: FastifyRequest): string {
  const value = request.headers["idempotency-key"];
  const key = Array.isArray(value) ? value[0] : value;
  if (typeof key !== "string" || key.trim() === "" || key.length > 256) {
    throw new BadRequestException({ error: "La clave de idempotencia no es válida." });
  }
  return key.trim();
}

function isTooLarge(error: unknown): boolean {
  return (
    error !== null &&
    typeof error === "object" &&
    "code" in error &&
    error.code === "FST_REQ_FILE_TOO_LARGE"
  );
}

function postgresCode(error: unknown): string | undefined {
  if (error !== null && typeof error === "object" && "code" in error) {
    const code = error.code;
    return typeof code === "string" ? code : undefined;
  }
  return undefined;
}
