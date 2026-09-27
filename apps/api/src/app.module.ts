import { Module, type DynamicModule } from "@nestjs/common";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import type { RuntimeConfig } from "@controlpyme/config";
import type { ObservabilityRuntime } from "@controlpyme/observability";
import {
  SessionService,
  FakeWorkOSClient,
  ProductionWorkOSClient,
  IdentityResolutionService,
  FailClosedSellerValidator,
} from "@controlpyme/access";
import { HealthController } from "./health.controller.js";
import { AuthController, WORKOS_CLIENT, IDENTITY_RESOLVER } from "./auth.controller.js";
import { SessionGuard } from "./session.guard.js";
import { OBSERVABILITY_RUNTIME, RUNTIME_CONFIG } from "./tokens.js";

@Module({})
export class AppModule {
  static register(config: RuntimeConfig, observability: ObservabilityRuntime): DynamicModule {
    // Database connection for SessionService and IdentityResolutionService
    // For #65: use TEST_DATABASE_URL (SecretReference retrieval not implemented)
    const dbUrl = process.env.TEST_DATABASE_URL || "postgresql://test:test@localhost:5432/test";

    const pool = new pg.Pool({ connectionString: dbUrl });
    const db = drizzle(pool);

    return {
      module: AppModule,
      controllers: [HealthController, AuthController],
      providers: [
        { provide: RUNTIME_CONFIG, useValue: config },
        { provide: OBSERVABILITY_RUNTIME, useValue: observability },
        {
          provide: IdentityResolutionService,
          useFactory: () => new IdentityResolutionService(db),
        },
        {
          provide: IDENTITY_RESOLVER,
          useFactory: (service: IdentityResolutionService) => service,
          inject: [IdentityResolutionService],
        },
        {
          provide: SessionService,
          useFactory: () => {
            // Inject fail-closed seller validator (security review finding 3)
            const sellerValidator = new FailClosedSellerValidator();
            return new SessionService(db, sellerValidator);
          },
        },
        {
          provide: WORKOS_CLIENT,
          useFactory: () => {
            // Use production client if WorkOS config is available (security review finding 4)
            const apiKey = process.env.WORKOS_API_KEY;
            const clientId = process.env.WORKOS_CLIENT_ID;
            const redirectUri = process.env.WORKOS_REDIRECT_URI;

            if (apiKey && clientId && redirectUri) {
              return new ProductionWorkOSClient({ apiKey, clientId, redirectUri });
            }

            // Fallback to fake client for tests/dev (no live credentials required)
            return new FakeWorkOSClient();
          },
        },
        SessionGuard,
      ],
    };
  }
}
