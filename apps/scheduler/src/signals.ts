export type ProcessSignal = "SIGINT" | "SIGTERM";

export type SignalHost = {
  on(event: ProcessSignal, listener: () => void): unknown;
};

export function attachShutdownSignals(
  shutdown: () => Promise<void>,
  host: SignalHost,
): () => Promise<void> {
  let inFlight: Promise<void> | undefined;
  const handler = () => {
    if (inFlight === undefined) {
      inFlight = shutdown();
    }
  };
  host.on("SIGINT", handler);
  host.on("SIGTERM", handler);
  return async () => {
    handler();
    await inFlight;
  };
}
