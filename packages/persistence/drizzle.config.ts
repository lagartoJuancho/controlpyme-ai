import { defineConfig } from "drizzle-kit";

/**
 * Drizzle Kit config for reviewed SQL migrations.
 * `drizzle-kit push` is intentionally not wired as a package script (D-ARCH-333).
 */
export default defineConfig({
  schema: "./src/schema/index.ts",
  out: "./migrations",
  dialect: "postgresql",
  strict: true,
  verbose: true,
});
