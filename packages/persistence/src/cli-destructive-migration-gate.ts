#!/usr/bin/env node
/**
 * Fail-closed destructive migration gate (D-ARCH-396).
 * Ordinary CI cannot accept DROP/TRUNCATE/type-rewrite migrations without
 * an elevated-review registry entry. drizzle-kit push is never a substitute.
 */
import { assertDestructiveMigrationsReviewed } from "./destructive-migration-policy.js";

assertDestructiveMigrationsReviewed();
console.log("persistence_destructive_migration_gate_ok");
