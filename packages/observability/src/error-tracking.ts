/**
 * Technical error-tracking hook. This is not Financial Audit and must not send
 * events unless a later deployable injects a real adapter.
 */
export type ErrorTracker = {
  captureException(error: unknown, context?: Readonly<Record<string, string>>): void;
};

export function createDisabledErrorTracker(): ErrorTracker {
  return {
    captureException() {
      return;
    },
  };
}
