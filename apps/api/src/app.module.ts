import { join } from "node:path";
import { Module, type DynamicModule } from "@nestjs/common";
import type { RuntimeConfig, SecretReference } from "@controlpyme/config";
import type { ObservabilityRuntime } from "@controlpyme/observability";
import {
  createWorkOSClient,
  FakeWorkOSClient,
  IdentityResolutionService,
  SessionService,
  WorkOSConfigurationError,
  type IWorkOSClient,
} from "@controlpyme/access";
import {
  createInMemoryPreTenantAccess,
  createPreTenantAccess,
  LocalDiskBlobStore,
  openCatalogRead,
  type CatalogRead,
  type PreTenantHandle,
} from "@controlpyme/persistence";
import {
  AuthController,
  AUTH_COOKIE_POLICY,
  IDENTITY_RESOLVER,
  WORKOS_CLIENT,
} from "./auth.controller.js";
import { CapabilityGuard, RequestWorkspaceGuard } from "./authorization.guard.js";
import { createEmptyCatalog } from "./catalog-memory.js";
import { CatalogSellerGateway } from "./catalog-seller.js";
import { CATALOG, CatalogController } from "./catalog.controller.js";
import { DashboardController } from "./dashboard.controller.js";
import { DocumentsController } from "./documents.controller.js";
import { MessagingController, TELEGRAM_BOT } from "./messaging.controller.js";
import { ExpensesController } from "./expenses.controller.js";
import { ChecksController } from "./checks.controller.js";
import { CommissionsController } from "./commissions.controller.js";
import { TreasuryController } from "./treasury.controller.js";
import { SalesController } from "./sales.controller.js";
import { AccessController } from "./access.controller.js";
import { HealthController } from "./health.controller.js";
import { PRE_TENANT } from "./tokens.js";
import { CsrfGuard } from "./csrf.guard.js";
import { RoleGuard } from "./role.guard.js";
import { SessionGuard } from "./session.guard.js";
import { OBSERVABILITY_RUNTIME, RUNTIME_CONFIG, WORKSPACE_LOOKUP } from "./tokens.js";

export class ApiConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ApiConfigurationError";
  }
}

export type SecretResolver = (secret: SecretReference) => Promise<string>;

function localDevWorkosClient(): IWorkOSClient {
  const refused = (): never => {
    throw new WorkOSConfigurationError("WorkOS is disabled while CPY_LOCAL_DEV_AUTH=true");
  };
  return {
    getAuthorizationUrl: refused,
    verifyAuthCode: async () => refused(),
    sendInvitation: async () => refused(),
    revokeInvitation: async () => refused(),
  };
}

export type ApiAppOptions = {
  resolveSecret?: SecretResolver;
  preTenant?: PreTenantHandle;
  workosClient?: IWorkOSClient;
  catalog?: CatalogRead;
  /** Present only when the process should poll received documents. */
  extractionWorker?: { apiKey?: string };
  /** Raw key from the original env or a mounted file. Never logged. */
  extractionApiKey?: string;
  /** Present when a token exists. poll starts long polling. The token is not logged. */
  telegramBot?: { token: string; poll: boolean };
  /** Raw token from the original env or a mounted file. Never logged. */
  telegramBotToken?: string;
};

async function resolveSecretValue(
  secret: SecretReference,
  resolveSecret: SecretResolver | undefined,
  unresolvedMessage: string,
): Promise<string> {
  if (!resolveSecret) {
    throw new ApiConfigurationError(unresolvedMessage);
  }
  let value = "";
  try {
    value = await resolveSecret(secret);
  } catch {
    throw new ApiConfigurationError(unresolvedMessage);
  }
  if (value.trim().length === 0) {
    throw new ApiConfigurationError(unresolvedMessage);
  }
  return value;
}

export async function resolveWorkosClient(
  config: RuntimeConfig,
  options: ApiAppOptions = {},
): Promise<IWorkOSClient> {
  if (options.workosClient) {
    return options.workosClient;
  }
  if (config.localDevAuth) {
    if (config.environment !== "local") {
      throw new WorkOSConfigurationError(
        "CPY_LOCAL_DEV_AUTH=true is refused outside APP_ENV=local",
      );
    }
    return localDevWorkosClient();
  }
  if (!config.workos) {
    if (config.environment === "test") {
      return new FakeWorkOSClient();
    }
    throw new WorkOSConfigurationError(
      "WorkOS configuration is required outside test (WORKOS_CLIENT_ID, WORKOS_REDIRECT_URI, WORKOS_API_KEY_SECRET_REF)",
    );
  }
  const apiKey = await resolveSecretValue(
    config.workos.apiKey,
    options.resolveSecret,
    "WorkOS API key secret reference cannot be resolved",
  ).catch((error: unknown) => {
    if (error instanceof ApiConfigurationError) {
      throw new WorkOSConfigurationError(error.message);
    }
    throw new WorkOSConfigurationError("WorkOS API key secret reference cannot be resolved");
  });
  return createWorkOSClient({
    environment: config.environment,
    workos: {
      apiKey,
      clientId: config.workos.clientId,
      redirectUri: config.workos.redirectUri,
    },
  });
}

export async function resolveCatalog(
  config: RuntimeConfig,
  options: ApiAppOptions = {},
): Promise<CatalogRead> {
  if (options.catalog) {
    return options.catalog;
  }
  if (!config.postgres) {
    if (config.environment === "test" || options.preTenant !== undefined) {
      return createEmptyCatalog();
    }
    throw new ApiConfigurationError("PostgreSQL configuration is required outside test");
  }
  const password = await resolveSecretValue(
    config.postgres.password,
    options.resolveSecret,
    "PostgreSQL password secret reference cannot be resolved",
  );
  const user = encodeURIComponent(config.postgres.user);
  const secret = encodeURIComponent(password);
  const database = encodeURIComponent(config.postgres.database);
  return openCatalogRead(
    `postgresql://${user}:${secret}@${config.postgres.host}:${config.postgres.port}/${database}`,
    new LocalDiskBlobStore(documentBlobDirectory()),
  );
}

export function documentBlobDirectory(
  env: NodeJS.ProcessEnv = process.env,
  cwd = process.cwd(),
): string {
  const configured = env.CPY_DOCUMENT_BLOB_DIR?.trim();
  if (configured) {
    return configured;
  }
  return join(cwd, "data", "document-blobs");
}

export async function resolvePreTenant(
  config: RuntimeConfig,
  options: ApiAppOptions = {},
): Promise<PreTenantHandle> {
  if (options.preTenant) {
    return options.preTenant;
  }
  if (!config.postgres) {
    if (config.environment === "test") {
      return createInMemoryPreTenantAccess();
    }
    throw new ApiConfigurationError("PostgreSQL configuration is required outside test");
  }
  const password = await resolveSecretValue(
    config.postgres.password,
    options.resolveSecret,
    "PostgreSQL password secret reference cannot be resolved",
  );
  return createPreTenantAccess({
    host: config.postgres.host,
    port: config.postgres.port,
    database: config.postgres.database,
    user: config.postgres.user,
    password,
  });
}

@Module({})
export class AppModule {
  static async register(
    config: RuntimeConfig,
    observability: ObservabilityRuntime,
    options: ApiAppOptions = {},
  ): Promise<DynamicModule> {
    const workosClient = await resolveWorkosClient(config, options);
    const preTenant = await resolvePreTenant(config, options);
    const catalog = await resolveCatalog(config, options);
    const sellers = new CatalogSellerGateway(catalog);
    const sessionService = new SessionService(preTenant, sellers, () => new Date(), sellers);
    const identity = new IdentityResolutionService(preTenant);
    return {
      module: AppModule,
      controllers: [
        HealthController,
        AuthController,
        CatalogController,
        DashboardController,
        SalesController,
        ExpensesController,
        TreasuryController,
        CommissionsController,
        ChecksController,
        DocumentsController,
        MessagingController,
        AccessController,
      ],
      providers: [
        { provide: RUNTIME_CONFIG, useValue: config },
        { provide: OBSERVABILITY_RUNTIME, useValue: observability },
        { provide: PRE_TENANT, useValue: preTenant },
        { provide: WORKSPACE_LOOKUP, useValue: preTenant },
        { provide: CATALOG, useValue: catalog },
        {
          provide: TELEGRAM_BOT,
          useValue: {
            configured: options.telegramBot !== undefined,
            botUsername: config.telegram.botUsername,
            publicWebUrl: config.telegram.publicWebUrl,
          },
        },
        { provide: WORKOS_CLIENT, useValue: workosClient },
        { provide: IdentityResolutionService, useValue: identity },
        { provide: IDENTITY_RESOLVER, useValue: identity },
        { provide: SessionService, useValue: sessionService },
        {
          provide: AUTH_COOKIE_POLICY,
          useValue: {
            secure: config.environment === "staging" || config.environment === "production",
          },
        },
        SessionGuard,
        RequestWorkspaceGuard,
        CapabilityGuard,
        RoleGuard,
        CsrfGuard,
      ],
    };
  }
}
