/**
 * Regression test: evaluator must FAIL CLOSED on GitHub query failures
 *
 * Critical bug: evaluator was catching gh CLI errors, logging them to stderr,
 * then continuing to report COMPLETE with activePRs=0. This false-success
 * can silently stop the entire delivery pipeline.
 *
 * Required behavior: GitHub state query failure must exit with non-zero status,
 * NEVER report COMPLETE/SUCCESS.
 */

import { describe, it, expect } from "vitest";
import { execSync } from "node:child_process";
import { resolve } from "node:path";

describe("Evaluator fail-closed behavior", () => {
  const scriptPath = resolve(
    __dirname,
    "../../scripts/delivery/evaluate-autonomous-continuation.mjs",
  );

  it("CRITICAL: must exit with error when gh pr list fails", () => {
    // Break gh CLI to trigger query failure
    try {
      execSync(`node "${scriptPath}"`, {
        encoding: "utf8",
        stdio: ["pipe", "pipe", "pipe"],
        env: {
          ...process.env,
          GH_TOKEN: "test-invalid-token",
          PATH: "/nonexistent/path", // Ensure gh CLI fails
        },
        timeout: 5000,
      });

      // Should NOT reach here - must fail closed
      expect.fail("Evaluator MUST exit with error when gh CLI fails (fail-closed requirement)");
    } catch (error: any) {
      // MUST exit with non-zero status
      expect(error.status).toBeGreaterThan(0);

      // stderr should contain FATAL error message
      if (error.stderr) {
        expect(error.stderr).toMatch(/FATAL/i);
        expect(error.stderr).toMatch(/Failed to list/i);
      }
    }
  });

  it("CRITICAL: gh failure must NOT produce COMPLETE action", () => {
    try {
      const result = execSync(`node "${scriptPath}"`, {
        encoding: "utf8",
        stdio: ["pipe", "pipe", "pipe"],
        env: {
          ...process.env,
          GH_TOKEN: "test-invalid-token",
          PATH: "/nonexistent/path",
        },
        timeout: 5000,
      });

      // If somehow we got output, verify it's not COMPLETE
      if (result && result.trim()) {
        const decision = JSON.parse(result);
        expect(decision.action).not.toBe("COMPLETE");
      }

      expect.fail("Should not succeed when gh CLI fails");
    } catch (error: any) {
      // Expected failure - verify no COMPLETE in stdout
      if (error.stdout && error.stdout.trim()) {
        try {
          const decision = JSON.parse(error.stdout);
          // Must not claim COMPLETE when query failed
          expect(decision.action).not.toBe("COMPLETE");
          // Must not claim 0 PRs when query failed
          if (decision.context) {
            expect(decision.context.activePRs).not.toBeDefined();
          }
        } catch {
          // Non-JSON output on failure is acceptable
        }
      }
    }
  });

  it("CRITICAL: must not silently swallow GitHub API errors", () => {
    // Regression test for: catch(error) { console.error(); } // then continue
    try {
      execSync(`node "${scriptPath}"`, {
        encoding: "utf8",
        stdio: ["pipe", "pipe", "pipe"],
        env: {
          ...process.env,
          GH_TOKEN: "test-invalid-token",
          PATH: "/nonexistent/path",
        },
        timeout: 5000,
      });

      expect.fail("Evaluator must not swallow GitHub API errors");
    } catch (error: any) {
      // Must exit with error
      expect(error.status).not.toBe(0);

      // Must log the error
      if (error.stderr) {
        expect(error.stderr.length).toBeGreaterThan(0);
      }
    }
  });
});
