import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { readAiExtractionApiKey, readTelegramBotToken } from "@controlpyme/config";
import { readEnvFile, resolveStartupEnv } from "./local-env.js";
import { startApi } from "./server.js";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const startup = resolveStartupEnv(process.env, readEnvFile(join(repoRoot, ".env.local")));
const readSecretFile = (path: string) => readFileSync(path, "utf8");
const extractionApiKey = readAiExtractionApiKey(startup.secretSource, readSecretFile);
const telegramBotToken = readTelegramBotToken(startup.secretSource, readSecretFile);
const runtime = await startApi(startup.configEnv, {
  ...(startup.resolveSecret === undefined ? {} : { resolveSecret: startup.resolveSecret }),
  ...(extractionApiKey === undefined ? {} : { extractionApiKey }),
  ...(telegramBotToken === undefined ? {} : { telegramBotToken }),
});

const shutdown = async () => {
  await runtime.shutdown();
  process.exit(0);
};

process.on("SIGINT", () => {
  void shutdown();
});
process.on("SIGTERM", () => {
  void shutdown();
});
