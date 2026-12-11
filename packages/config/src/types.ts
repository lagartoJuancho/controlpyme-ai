export const appEnvironments = ["local", "test", "staging", "production"] as const;
export type AppEnvironment = (typeof appEnvironments)[number];

export const logLevels = ["debug", "info", "warn", "error"] as const;
export type LogLevel = (typeof logLevels)[number];

export const telemetryModes = ["disabled", "in-memory", "otlp-hook"] as const;
export type TelemetryMode = (typeof telemetryModes)[number];

export const errorTrackingModes = ["disabled", "sentry-hook"] as const;
export type ErrorTrackingMode = (typeof errorTrackingModes)[number];

export type EnvSource = Readonly<Record<string, string | undefined>>;

export type PostgresRuntimeConfig = {
  readonly host: string;
  readonly port: number;
  readonly database: string;
  readonly user: string;
  readonly password: import("./secret-reference.js").SecretReference;
};

export type WorkOSRuntimeConfig = {
  readonly clientId: string;
  readonly redirectUri: string;
  readonly apiKey: import("./secret-reference.js").SecretReference;
};

export type HttpRuntimeConfig = {
  readonly host: string;
  readonly port: number;
};

export type AiExtractionRuntimeConfig = {
  readonly enabled: boolean;
  readonly baseUrl: string;
  readonly model: string;
  readonly timeoutMs: number;
};

export type TelegramRuntimeConfig = {
  readonly enabled: boolean;
  readonly botUsername: string | null;
  readonly publicWebUrl: string;
};

export type RuntimeConfig = {
  readonly environment: AppEnvironment;
  readonly serviceName: string;
  readonly logLevel: LogLevel;
  readonly telemetry: {
    readonly mode: TelemetryMode;
    readonly otlpEndpoint?: string;
  };
  readonly errorTracking: {
    readonly mode: ErrorTrackingMode;
  };
  readonly http: HttpRuntimeConfig;
  readonly postgres?: PostgresRuntimeConfig;
  readonly workos?: WorkOSRuntimeConfig;
  /**
   * Browser login as a seeded local user. True only when APP_ENV=local and
   * CPY_LOCAL_DEV_AUTH=true. Any other environment rejects that flag.
   */
  readonly localDevAuth: boolean;
  readonly aiExtraction: AiExtractionRuntimeConfig;
  readonly telegram: TelegramRuntimeConfig;
  readonly financial: import("./financial-config.js").FinancialRuntimeConfig;
};

export class ConfigValidationError extends Error {
  readonly issues: readonly string[];

  constructor(issues: readonly string[]) {
    super(`Invalid runtime config: ${issues.join("; ")}`);
    this.name = "ConfigValidationError";
    this.issues = issues;
  }
}
