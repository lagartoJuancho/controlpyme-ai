import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    name: "toolchain",
    environment: "node",
    include: ["tests/toolchain/**/*.test.ts", "tests/architecture/**/*.test.ts"],
  },
});
