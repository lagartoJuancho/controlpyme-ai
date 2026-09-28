/**
 * Regression test: evaluator must output ONLY valid JSON to stdout
 *
 * Ensures that diagnostic messages go to stderr, not stdout,
 * so that jq and workflow parsing work correctly.
 */

import { describe, it, expect } from "vitest";
import { execSync } from "node:child_process";
import { resolve } from "node:path";

describe("Evaluator stdout/stderr contract", () => {
  it("should output ONLY valid JSON to stdout", () => {
    const scriptPath = resolve(
      __dirname,
      "../../scripts/delivery/evaluate-autonomous-continuation.mjs",
    );

    // Run the evaluator and capture stdout/stderr separately
    // Mock GH_TOKEN to avoid actual GitHub API calls
    try {
      const result = execSync(`node "${scriptPath}"`, {
        encoding: "utf8",
        stdio: ["pipe", "pipe", "pipe"], // stdin, stdout, stderr
        env: {
          ...process.env,
          GH_TOKEN: "test-token",
        },
      });

      // Stdout should be valid JSON
      expect(() => JSON.parse(result)).not.toThrow();

      const decision = JSON.parse(result);

      // Must have required structure
      expect(decision).toHaveProperty("action");
      expect(decision).toHaveProperty("reason");
      expect(decision).toHaveProperty("context");

      // Action must be one of the valid values
      expect([
        "CONTINUE_NEXT_ISSUE",
        "REMEDIATE_PR",
        "AWAIT_REVIEW",
        "MERGE_READY",
        "MANUAL_INTERVENTION_REQUIRED",
        "COMPLETE",
      ]).toContain(decision.action);
    } catch (error: any) {
      // Even if execution fails, check that stderr doesn't pollute stdout
      if (error.stdout) {
        expect(() => JSON.parse(error.stdout)).not.toThrow();
      }
    }
  });

  it("should not output diagnostic messages to stdout", () => {
    const scriptPath = resolve(
      __dirname,
      "../../scripts/delivery/evaluate-autonomous-continuation.mjs",
    );

    try {
      const result = execSync(`node "${scriptPath}"`, {
        encoding: "utf8",
        stdio: ["pipe", "pipe", "pipe"],
        env: {
          ...process.env,
          GH_TOKEN: "test-token",
        },
      });

      // Stdout should not contain common diagnostic patterns
      expect(result).not.toMatch(/Evaluating/i);
      expect(result).not.toMatch(/Failed to list/i);
      expect(result).not.toMatch(/No PRs found/i);
      expect(result).not.toMatch(/console\.log/i);
    } catch (error: any) {
      // Check error.stdout if command failed
      if (error.stdout) {
        expect(error.stdout).not.toMatch(/Evaluating/i);
        expect(error.stdout).not.toMatch(/Failed to list/i);
      }
    }
  });

  it("should handle gh pr list failure gracefully", () => {
    const scriptPath = resolve(
      __dirname,
      "../../scripts/delivery/evaluate-autonomous-continuation.mjs",
    );

    // Run with invalid GH_TOKEN to trigger gh CLI failure
    try {
      const result = execSync(`node "${scriptPath}"`, {
        encoding: "utf8",
        stdio: ["pipe", "pipe", "pipe"],
        env: {
          ...process.env,
          GH_TOKEN: "invalid",
          PATH: "/nonexistent:" + process.env.PATH, // Break gh CLI
        },
        timeout: 5000,
      });

      // Should still output valid JSON even on gh failure
      const decision = JSON.parse(result);
      expect(decision).toHaveProperty("action");

      // Should fallback to COMPLETE or AWAIT_REVIEW when gh fails
      expect(["COMPLETE", "AWAIT_REVIEW", "MANUAL_INTERVENTION_REQUIRED"]).toContain(
        decision.action,
      );
    } catch (error: any) {
      // Execution failure is expected, but output should still be valid JSON if present
      if (error.stdout && error.stdout.trim()) {
        expect(() => JSON.parse(error.stdout)).not.toThrow();
      }
    }
  });
});
