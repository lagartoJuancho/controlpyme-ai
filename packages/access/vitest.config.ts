import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: false,
    environment: "node",
    include: [
      "src/**/*.test.ts",
      // Integration tests gated by CI_INTEGRATION_TESTS env var
      ...(process.env.CI_INTEGRATION_TESTS === "true" ? ["src/**/*.integration.test.ts"] : []),
    ],
    exclude: [
      // Exclude integration tests from ordinary test runs
      ...(process.env.CI_INTEGRATION_TESTS !== "true" ? ["src/**/*.integration.test.ts"] : []),
    ],
  },
});
