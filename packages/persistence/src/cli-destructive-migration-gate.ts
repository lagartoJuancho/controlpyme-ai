#!/usr/bin/env node
/**
 * CLI gate: fail closed on unapproved destructive migrations (D-ARCH-396 / #40).
 */
import { checkDestructiveMigrations } from "./destructive-migration-policy.js";

const { violations, unapprovedViolations } = checkDestructiveMigrations();

if (unapprovedViolations.length > 0) {
  console.error("DESTRUCTIVE MIGRATION GATE FAILURE");
  console.error("");
  console.error("Unapproved destructive operations detected:");
  for (const v of unapprovedViolations) {
    console.error(`  ${v.migration} line ${v.line}: ${v.operation}`);
    console.error(`    ${v.sql}`);
  }
  console.error("");
  console.error("Destructive migrations require elevated review and documentation.");
  console.error("Add approval to quality/migration-elevated-reviews.yml or revert the migration.");
  process.exit(1);
}

if (violations.length > 0) {
  console.log(`Destructive migration gate: ${violations.length} approved operation(s) found.`);
} else {
  console.log("Destructive migration gate: no destructive operations detected.");
}
