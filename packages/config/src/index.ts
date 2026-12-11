/**
 * Public entrypoint for @controlpyme/config.
 * Ownership: platform. Runtime Zod validation for local/test/staging/production.
 * Parse/load is explicit; importing this module does not read process.env.
 */
export const configPackage = {
  name: "@controlpyme/config",
  ownership: "platform",
  runtime: "zod",
} as const;

export { financialRuntimeConfig, type FinancialRuntimeConfig } from "./financial-config.js";
export {
  configEnvWithoutSecretValues,
  createLocalSecretResolver,
  createMountedSecretResolver,
  loadRuntimeConfig,
  omitDirectSecretValues,
  parseRuntimeConfig,
  readAiExtractionApiKey,
  readTelegramBotToken,
  type SecretFileReader,
} from "./parse.js";
export {
  createSecretReference,
  isSecretReference,
  type SecretReference,
} from "./secret-reference.js";
export {
  appEnvironments,
  ConfigValidationError,
  errorTrackingModes,
  logLevels,
  telemetryModes,
  type AiExtractionRuntimeConfig,
  type TelegramRuntimeConfig,
  type AppEnvironment,
  type EnvSource,
  type ErrorTrackingMode,
  type HttpRuntimeConfig,
  type LogLevel,
  type PostgresRuntimeConfig,
  type RuntimeConfig,
  type WorkOSRuntimeConfig,
  type TelemetryMode,
} from "./types.js";
