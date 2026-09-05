import { startApi } from "./server.js";

const runtime = await startApi(process.env);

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
