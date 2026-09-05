import { attachShutdownSignals } from "./signals.js";
import { startScheduler } from "./runtime.js";

const runtime = await startScheduler(process.env);

attachShutdownSignals(
  async () => {
    await runtime.shutdown();
    process.exit(0);
  },
  {
    on(event, listener) {
      process.on(event, listener);
    },
  },
);
