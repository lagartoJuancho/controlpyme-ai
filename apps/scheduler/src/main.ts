import { attachShutdownSignals } from "./signals.js";
import { startScheduler } from "./runtime.js";

const runtime = await startScheduler(process.env);

// Nest ApplicationContext alone does not keep the Node event loop alive.
const stayAlive = setInterval(() => {}, 1 << 30);

attachShutdownSignals(
  async () => {
    clearInterval(stayAlive);
    try {
      await runtime.shutdown();
    } finally {
      process.exit(0);
    }
  },
  {
    on(event, listener) {
      process.on(event, listener);
    },
  },
);

process.stdout.write("ready\n");
