#!/usr/bin/env bash
# Test bootstrap invariants for agent-review.yml
# Ensures pre-checkout operations are repository-explicit and fail-closed doesn't require trusted/

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
NC='\033[0m' # No Color

pass() {
  echo -e "${GREEN}✓${NC} $1"
}

fail() {
  echo -e "${RED}✗${NC} $1"
  exit 1
}

echo "Testing agent-review.yml bootstrap invariants..."
echo

# Test 1: Verify all gh pr view commands before checkout are repository-explicit
echo "Test 1: Pre-checkout gh commands must be repository-explicit"

WORKFLOW_FILE="$REPO_ROOT/.github/workflows/agent-review.yml"
if [ ! -f "$WORKFLOW_FILE" ]; then
  fail "Workflow file not found: $WORKFLOW_FILE"
fi

# Extract the "Resolve PR number and exact HEAD" step
# This step runs BEFORE any checkout
TARGET_STEP=$(awk '/name: Resolve PR number and exact HEAD/,/name: Checkout trusted/' "$WORKFLOW_FILE")

# Check for gh pr view without --repo flag
if echo "$TARGET_STEP" | grep -E 'gh pr view.*"' | grep -v -- '--repo'; then
  fail "Found gh pr view command without --repo flag in pre-checkout step"
fi

# Verify --repo flag is present
if ! echo "$TARGET_STEP" | grep -q 'gh pr view.*--repo.*"\$GITHUB_REPOSITORY"'; then
  fail "gh pr view in pre-checkout step must use --repo \"\$GITHUB_REPOSITORY\""
fi

pass "Pre-checkout gh pr view uses --repo flag"

# Test 2: Verify finalization step guards empty PR_NUMBER/HEAD_SHA before use
echo
echo "Test 2: Finalization must guard empty bootstrap outputs before dereferencing"

FINAL_STEP=$(grep -A 200 'name: Complete check and explicitly dispatch next stage' "$WORKFLOW_FILE")

# Must check PR_NUMBER and HEAD_SHA are non-empty before first use
if ! echo "$FINAL_STEP" | grep -qE 'if.*-z.*PR_NUMBER'; then
  fail "Finalization step must guard empty PR_NUMBER before dereferencing"
fi

if ! echo "$FINAL_STEP" | grep -qE 'if.*-z.*HEAD_SHA'; then
  fail "Finalization step must guard empty HEAD_SHA before dereferencing"
fi

# The guard must happen BEFORE any gh pr view command
GUARD_LINE=$(echo "$FINAL_STEP" | grep -nE 'if.*-z.*PR_NUMBER' | head -1 | cut -d: -f1)
FIRST_GH_PR_LINE=$(echo "$FINAL_STEP" | grep -n 'gh pr view' | head -1 | cut -d: -f1)

if [ -n "$GUARD_LINE" ] && [ -n "$FIRST_GH_PR_LINE" ] && [ "$GUARD_LINE" -gt "$FIRST_GH_PR_LINE" ]; then
  fail "Empty PR_NUMBER guard must precede first gh pr view call"
fi

pass "Finalization guards empty PR_NUMBER/HEAD_SHA before use"

# Test 3: Verify no working-directory: trusted in always() steps
echo
echo "Test 3: Always-running steps must not require working-directory: trusted"

ALWAYS_STEPS=$(grep -A 50 'if: always()' "$WORKFLOW_FILE" | head -60)
if echo "$ALWAYS_STEPS" | grep -q 'working-directory: trusted'; then
  fail "Step with 'if: always()' must not have 'working-directory: trusted'"
fi

pass "Always-running finalization step has no working-directory: trusted"

# Test 4: Verify cli.mjs never executes without trusted checkout validation
echo
echo "Test 4: Orchestrator cli.mjs must never execute without trusted/ guard"

# Every `node ./scripts/agent-orchestrator/cli.mjs` must be inside a trusted-existence conditional
CLI_MJS_CALLS=$(grep -n 'node ./scripts/agent-orchestrator/cli.mjs' "$WORKFLOW_FILE" || true)

if [ -z "$CLI_MJS_CALLS" ]; then
  fail "Expected to find cli.mjs invocations in workflow"
fi

while IFS= read -r call_line; do
  LINE_NUM=$(echo "$call_line" | cut -d: -f1)
  # Extract context: 60 lines before the cli.mjs call (to capture step header with working-directory)
  CONTEXT=$(sed -n "$((LINE_NUM - 60)),$((LINE_NUM))p" "$WORKFLOW_FILE")
  
  # Must have either:
  # 1. A trusted-directory conditional check (if [ -d ...trusted ] or if [ "$TRUSTED_OK" = "true" ])
  # 2. working-directory: trusted in the step definition
  if ! echo "$CONTEXT" | grep -q 'if \[ -d.*trusted' && \
     ! echo "$CONTEXT" | grep -q 'if \[ "\$TRUSTED_OK"' && \
     ! echo "$CONTEXT" | grep -q 'working-directory: trusted'; then
    fail "cli.mjs at line $LINE_NUM lacks trusted-directory guard or working-directory: trusted"
  fi
done <<< "$CLI_MJS_CALLS"

pass "All cli.mjs invocations are guarded by trusted/ existence check or working-directory"

# Test 5: Verify TRUSTED_OK pattern for fail-closed orchestrator execution
echo
echo "Test 5: Finalization must use TRUSTED_OK flag to gate orchestrator execution"

if ! echo "$FINAL_STEP" | grep -q 'TRUSTED_OK=false'; then
  fail "Finalization must initialize TRUSTED_OK=false for fail-closed default"
fi

if ! echo "$FINAL_STEP" | grep -q 'if \[ -d.*trusted.*cli\.mjs'; then
  fail "Finalization must verify both trusted/ directory and cli.mjs file exist"
fi

if ! echo "$FINAL_STEP" | grep -q 'TRUSTED_OK=true'; then
  fail "Finalization must set TRUSTED_OK=true only when trusted checkout validated"
fi

if ! echo "$FINAL_STEP" | grep -q 'if \[ "\$TRUSTED_OK" = "true" \]'; then
  fail "Finalization must conditionally execute orchestrator code based on TRUSTED_OK"
fi

pass "Finalization uses TRUSTED_OK flag to gate orchestrator execution"

# Test 6: Verify all gh commands are repository-explicit
echo
echo "Test 6: All gh commands must be repository-explicit"

# Check gh pr view commands
GH_PR_VIEW_COUNT=$(grep -c 'gh pr view' "$WORKFLOW_FILE" || true)
GH_PR_VIEW_WITH_REPO=$(grep 'gh pr view' "$WORKFLOW_FILE" | grep -c -- '--repo "\$GITHUB_REPOSITORY"' || true)

if [ "$GH_PR_VIEW_WITH_REPO" -lt "$GH_PR_VIEW_COUNT" ]; then
  fail "Found $GH_PR_VIEW_COUNT gh pr view commands, only $GH_PR_VIEW_WITH_REPO have --repo flag"
fi

# Check gh pr edit commands
GH_PR_EDIT_COUNT=$(grep -c 'gh pr edit' "$WORKFLOW_FILE" || true)
GH_PR_EDIT_WITH_REPO=$(grep 'gh pr edit' "$WORKFLOW_FILE" | grep -c -- '--repo "\$GITHUB_REPOSITORY"' || true)

if [ "$GH_PR_EDIT_WITH_REPO" -lt "$GH_PR_EDIT_COUNT" ]; then
  fail "Found $GH_PR_EDIT_COUNT gh pr edit commands, only $GH_PR_EDIT_WITH_REPO have --repo flag"
fi

# Check gh pr comment commands
GH_PR_COMMENT_COUNT=$(grep -c 'gh pr comment' "$WORKFLOW_FILE" || true)
GH_PR_COMMENT_WITH_REPO=$(grep 'gh pr comment' "$WORKFLOW_FILE" | grep -c -- '--repo "\$GITHUB_REPOSITORY"' || true)

if [ "$GH_PR_COMMENT_WITH_REPO" -lt "$GH_PR_COMMENT_COUNT" ]; then
  fail "Found $GH_PR_COMMENT_COUNT gh pr comment commands, only $GH_PR_COMMENT_WITH_REPO have --repo flag"
fi

# Check gh workflow run commands
GH_WORKFLOW_RUN_COUNT=$(grep -c 'gh workflow run' "$WORKFLOW_FILE" || true)
GH_WORKFLOW_RUN_WITH_REPO=$(grep 'gh workflow run' "$WORKFLOW_FILE" | grep -c -- '--repo "\$GITHUB_REPOSITORY"' || true)

if [ "$GH_WORKFLOW_RUN_WITH_REPO" -lt "$GH_WORKFLOW_RUN_COUNT" ]; then
  fail "Found $GH_WORKFLOW_RUN_COUNT gh workflow run commands, only $GH_WORKFLOW_RUN_WITH_REPO have --repo flag"
fi

pass "Repository-explicit flags verified for all gh commands"

# Test 7: Verify gh pr view command syntax is valid
echo
echo "Test 7: Verify gh pr view command syntax is valid"

# Extract the actual command from the workflow
ACTUAL_COMMAND=$(grep 'gh pr view.*--repo.*headRefOid' "$WORKFLOW_FILE" | head -1 | sed 's/^[[:space:]]*//' | sed 's/LIVE=//')

if [ -z "$ACTUAL_COMMAND" ]; then
  fail "Could not extract gh pr view command from workflow"
fi

# Verify it has all required flags
if ! echo "$ACTUAL_COMMAND" | grep -q -- '--repo "\$GITHUB_REPOSITORY"'; then
  fail "Command missing --repo flag: $ACTUAL_COMMAND"
fi

if ! echo "$ACTUAL_COMMAND" | grep -q -- '--json'; then
  fail "Command missing --json flag: $ACTUAL_COMMAND"
fi

pass "gh pr view command has correct syntax with --repo flag"

# Test 8: Verify synthetic parse-output when TRUSTED_OK=false and parse-output missing
echo
echo "Test 8: Finalization must create synthetic failure when trusted absent and parse-output missing"

# This tests the exact case: target resolved but trusted/ checkout failed
# The finalization step must NOT attempt jq on missing parse-output.json
# Instead it must create a synthetic failure disposition before reading

FINAL_STEP=$(grep -A 200 'name: Complete check and explicitly dispatch next stage' "$WORKFLOW_FILE")

# Must check if parse-output exists before attempting to read it
if ! echo "$FINAL_STEP" | grep -q 'if \[ ! -f /tmp/orch/parse-output.json \]'; then
  fail "Finalization must check if parse-output.json exists before reading"
fi

# When trusted unavailable and parse output missing, must create synthetic failure
if ! echo "$FINAL_STEP" | grep -q 'if \[ "\$TRUSTED_OK" = "false" \]'; then
  fail "Parse-output check must have TRUSTED_OK=false branch for synthetic failure"
fi

if ! echo "$FINAL_STEP" | grep -q 'TRUSTED_CHECKOUT_MISSING.*parse-output absent'; then
  fail "Must log TRUSTED_CHECKOUT_MISSING when creating synthetic failure"
fi

if ! echo "$FINAL_STEP" | grep -q 'disposition:"CHANGES_REQUIRED"'; then
  fail "Must create synthetic CHANGES_REQUIRED disposition when trusted absent"
fi

if ! echo "$FINAL_STEP" | grep -q 'Trusted checkout missing; review cannot proceed'; then
  fail "Synthetic failure must have descriptive summary about missing trusted checkout"
fi

# DISPOSITION read must happen AFTER the parse-output existence/creation logic
DISPOSITION_LINE=$(echo "$FINAL_STEP" | grep -n 'DISPOSITION=\$(jq -r .disposition' | head -1 | cut -d: -f1)
PARSE_CHECK_LINE=$(echo "$FINAL_STEP" | grep -n 'if \[ ! -f /tmp/orch/parse-output.json' | head -1 | cut -d: -f1)

if [ -n "$DISPOSITION_LINE" ] && [ -n "$PARSE_CHECK_LINE" ] && [ "$DISPOSITION_LINE" -lt "$PARSE_CHECK_LINE" ]; then
  fail "DISPOSITION read must come AFTER parse-output existence check and synthetic creation"
fi

pass "Finalization creates synthetic failure when trusted absent and parse-output missing"

# Test 9: Secret-bearing reviewer workspace must be trusted, never PR HEAD
echo
echo "Test 9: Cursor reviewer must trust only the trusted checkout"

CURSOR_REVIEW_STEP=$(awk '/name: Run fresh Independent Review/,/name: Complete check and explicitly dispatch next stage/' "$WORKFLOW_FILE")
PROMPT_FILE="$REPO_ROOT/scripts/agent-orchestrator/prompts/review.md"

if echo "$CURSOR_REVIEW_STEP" | grep -q -- '--workspace "\$PR_HEAD_PATH"'; then
  fail "Secret-bearing Cursor reviewer must never use PR_HEAD_PATH as workspace"
fi

if ! echo "$CURSOR_REVIEW_STEP" | grep -q 'REVIEW_WORKSPACE="\$GITHUB_WORKSPACE/trusted"'; then
  fail "Reviewer must bind REVIEW_WORKSPACE to the trusted checkout"
fi

if ! echo "$CURSOR_REVIEW_STEP" | grep -q 'assertTrustedReviewerWorkspace'; then
  fail "Reviewer must enforce trusted workspace with runtime trust-boundary assertion"
fi

if ! echo "$CURSOR_REVIEW_STEP" | grep -q -- '--trust --workspace "\$REVIEW_WORKSPACE"'; then
  fail "Non-interactive Cursor trust must apply only to REVIEW_WORKSPACE"
fi

if echo "$CURSOR_REVIEW_STEP" | grep -E -- '--trust.*PR_HEAD_PATH|PR_HEAD_PATH.*--trust' >/dev/null; then
  fail "PR HEAD must never receive Cursor --trust"
fi

if grep -q 'inspect the PR HEAD worktree' "$PROMPT_FILE"; then
  fail "Reviewer prompt must not instruct Cursor to inspect untrusted PR worktree"
fi

if ! grep -q 'untrusted, data-only input' "$PROMPT_FILE"; then
  fail "Reviewer prompt must state that PR HEAD is untrusted data-only input"
fi

pass "Cursor reviewer trust is confined to trusted checkout; PR HEAD remains inert data"

echo
echo "==============================================="
echo -e "${GREEN}All bootstrap invariant tests passed!${NC}"
echo "==============================================="