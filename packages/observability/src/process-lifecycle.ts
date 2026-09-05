/**
 * Technical process lifecycle. This is not Financial Audit and is not job/scheduler semantics.
 */
export const processPhases = ["starting", "ready", "stopping", "stopped", "failed"] as const;
export type ProcessPhase = (typeof processPhases)[number];

export type ProcessLifecycle = {
  readonly phase: ProcessPhase;
  readonly ready: boolean;
  markReady(): void;
  beginShutdown(): void;
  markStopped(): void;
  markFailed(): void;
};

export function createProcessLifecycle(): ProcessLifecycle {
  let phase: ProcessPhase = "starting";
  return {
    get phase() {
      return phase;
    },
    get ready() {
      return phase === "ready";
    },
    markReady() {
      if (phase === "starting") {
        phase = "ready";
      }
    },
    beginShutdown() {
      if (phase === "ready" || phase === "starting") {
        phase = "stopping";
      }
    },
    markStopped() {
      if (phase !== "failed") {
        phase = "stopped";
      }
    },
    markFailed() {
      if (phase !== "stopped") {
        phase = "failed";
      }
    },
  };
}
