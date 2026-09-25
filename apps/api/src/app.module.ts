import { Module, type DynamicModule } from "@nestjs/common";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import type { RuntimeConfig } from "@controlpyme/config";
import type { ObservabilityRuntime } from "@controlpyme/observability";
import { SessionService, FakeWorkOSClient } from "@controlpyme/access";
import { HealthController } from "./health.controller.js";
import { AuthController, WORKOS_CLIENT } from "./auth.controller.js";
import { SessionGuard } from "./session.guard.js";
import { OBSERVABILITY_RUNTIME, RUNTIME_CONFIG } from "./tokens.js";

@Module({})
export class AppModule {
  static register(config: RuntimeConfig, observability: ObservabilityRuntime): DynamicModule {
    // Database connection for SessionService
    // For #65: use TEST_DATABASE_URL if postgres config not available
    const dbUrl =
      config.postgres
        ? `postgresql://${config.postgres.user}:${config.postgres.password.value}@${config.postgres.host}:${config.postgres.port}/${config.postgres.database}`
        : process.env.TEST_DATABASE_URL || "postgresql://test:test@localhost:5432/test";

    const pool = new pg.Pool({ connectionString: dbUrl });
    const db = drizzle(pool);

    return {
      module: AppModule,
      controllers: [HealthController, AuthController],
      providers: [
        { provide: RUNTIME_CONFIG, useValue: config },
        { provide: OBSERVABILITY_RUNTIME, useValue: observability },
        {
          provide: SessionService,
          useFactory: () => new SessionService(db),
        },
        {
          provide: WORKOS_CLIENT,
          useFactory: () => {
            // For #65: use fake client (no live credentials)
            // Real implementation would use WorkOS SDK with config.workos.apiKey
            return new FakeWorkOSClient();
          },
        },
        SessionGuard,
      ],
    };
  }
}
