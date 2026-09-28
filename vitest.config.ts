import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    name: "toolchain",
    environment: "node",
    hookTimeout: 60_000,
    testTimeout: 60_000,
    include: [
      "tests/toolchain/**/*.test.ts",
      "tests/architecture/**/*.test.ts",
      "tests/config/**/*.test.ts",
      "tests/observability/**/*.test.ts",
      "tests/environment/**/*.test.ts",
      "tests/coverage/**/*.test.ts",
      "tests/security/**/*.test.ts",
      "tests/artifacts/**/*.test.ts",
      "tests/infra/**/*.test.ts",
      "tests/persistence/**/*.test.ts",
      "tests/agent-orchestrator/**/*.test.ts",
      "tests/contracts/**/*.test.ts",
      "tests/design-system/**/*.test.ts",
      "tests/delivery-v2/**/*.test.ts",
    ],
    exclude: ["tests/coverage/fixtures/**"],
  },
});
