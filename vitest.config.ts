import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    name: "toolchain",
    environment: "node",
    include: [
      "tests/toolchain/**/*.test.ts",
      "tests/architecture/**/*.test.ts",
      "tests/config/**/*.test.ts",
      "tests/observability/**/*.test.ts",
      "tests/environment/**/*.test.ts",
    ],
  },
});
