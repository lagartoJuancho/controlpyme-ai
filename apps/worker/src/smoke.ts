import { startWorker } from "./runtime.js";

const runtime = await startWorker(process.env);
if (!runtime.lifecycle.ready) {
  process.exit(1);
}
await runtime.shutdown();
if (runtime.lifecycle.phase !== "stopped") {
  process.exit(1);
}
