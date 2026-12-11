import { z } from "zod";
import { appEnvironments, errorTrackingModes, logLevels, telemetryModes } from "./types.js";

export const envInputSchema = z.object({
  APP_ENV: z.enum(appEnvironments),
  SERVICE_NAME: z
    .string()
    .min(1)
    .max(64)
    .regex(/^[a-z0-9][a-z0-9-]*$/),
  LOG_LEVEL: z.enum(logLevels).optional(),
  TELEMETRY_MODE: z.enum(telemetryModes).optional(),
  ERROR_TRACKING_MODE: z.enum(errorTrackingModes).optional(),
  OTEL_EXPORTER_OTLP_ENDPOINT: z.string().url().optional(),
  HTTP_HOST: z.string().min(1).optional(),
  HTTP_PORT: z.string().optional(),
  POSTGRES_HOST: z.string().min(1).optional(),
  POSTGRES_PORT: z.string().optional(),
  POSTGRES_DB: z.string().min(1).optional(),
  POSTGRES_USER: z.string().min(1).optional(),
  POSTGRES_PASSWORD_SECRET_REF: z.string().min(1).optional(),
  WORKOS_CLIENT_ID: z.string().optional(),
  WORKOS_REDIRECT_URI: z.string().optional(),
  WORKOS_API_KEY_SECRET_REF: z.string().optional(),
  CPY_LOCAL_DEV_AUTH: z.enum(["true", "false"]).optional(),
  CPY_AI_EXTRACTION_ENABLED: z.enum(["true", "false"]).optional(),
  CPY_AI_BASE_URL: z.string().optional(),
  CPY_AI_MODEL: z.string().optional(),
  CPY_AI_TIMEOUT_MS: z.string().optional(),
  CPY_EXTRACTION_WORKER_ENABLED: z.enum(["true", "false"]).optional(),
  CPY_TELEGRAM_BOT_ENABLED: z.enum(["true", "false"]).optional(),
  CPY_TELEGRAM_BOT_USERNAME: z.string().optional(),
  CPY_PUBLIC_WEB_URL: z.string().optional(),
});
