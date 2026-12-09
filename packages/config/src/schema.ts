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
});
