/**
 * One long-poll loop. A network error backs off. Shutdown aborts the current
 * getUpdates so SIGTERM does not wait for the Telegram timeout.
 */
import type { CatalogRead } from "@controlpyme/persistence";
import { handleCallbackQuery, handleInboundMessage } from "./intake.js";
import { createTelegramClient } from "./telegram.js";

export function startTelegramPoller(input: {
  token: string;
  catalog: CatalogRead;
  publicWebUrl: string;
  fetchImpl?: typeof fetch;
}): { stop(): void } {
  const client = createTelegramClient({ token: input.token, fetchImpl: input.fetchImpl });
  const abort = new AbortController();
  let stopped = false;
  let offset = 0;
  const run = async () => {
    let delay = 1000;
    while (!stopped) {
      try {
        const updates = await client.getUpdates(offset, abort.signal);
        delay = 1000;
        for (const update of updates) {
          if (stopped || update.update_id === undefined) {
            return;
          }
          const callback = client.toCallback(update);
          if (callback !== null) {
            await handleCallbackQuery({
              callback,
              catalog: input.catalog,
              adapter: client,
              publicWebUrl: input.publicWebUrl,
            });
          } else {
            const message = client.toInbound(update);
            if (message !== null) {
              await handleInboundMessage({
                message,
                catalog: input.catalog,
                adapter: client,
                publicWebUrl: input.publicWebUrl,
              });
            }
          }
          offset = update.update_id + 1;
        }
      } catch {
        if (stopped) {
          return;
        }
        await sleep(delay, abort.signal);
        delay = Math.min(delay * 2, 30000);
      }
    }
  };
  void run();
  return {
    stop() {
      stopped = true;
      abort.abort();
    },
  };
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        resolve();
      },
      { once: true },
    );
  });
}
