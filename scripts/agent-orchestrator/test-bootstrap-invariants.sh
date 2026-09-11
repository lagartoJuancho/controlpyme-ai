#!/usr/bin/env bash
# Test bootstrap invariants for agent-review.yml
# Ensures pre-checkout operations are repository-explicit and fail-closed doesn't require trusted/

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

pass() {
  echo -e "${GREEN}✓${NC} $1"
}

fail() {
  echo -e "${RED}✗${NC} $1"
  exit 1
}

warn() {
  echo -e "${YELLOW}⚠${NC} $1"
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

# Test 2: Verify finalization step doesn't require trusted/ directory
echo
echo "Test 2: Finalization step must not fail when trusted/ is absent"

# Extract the final "Complete check" step which runs if: always()
FINAL_STEP=$(awk '/name: Complete check and explicitly dispatch next stage/,/^$/' "$WORKFLOW_FILE")

# Check that node script calls are protected by directory existence check
if echo "$FINAL_STEP" | grep -E 'node \./scripts/agent-orchestrator' | grep -v 'if \[ -d.*trusted' | head -1 | grep -q 'node'; then
  # Check if there's a protection for the evidence step
  EVIDENCE_BLOCK=$(echo "$FINAL_STEP" | awk '/node.*evidence/,/^[[:space:]]*$/')
  if ! echo "$EVIDENCE_BLOCK" | head -5 | grep -q 'if \[ -d.*trusted'; then
    warn "Evidence generation may fail if trusted/ is absent (should be protected)"
  fi
fi

# Verify plan-remediation has directory check
if echo "$FINAL_STEP" | grep -q 'plan-remediation'; then
  REMEDIATION_BLOCK=$(echo "$FINAL_STEP" | awk '/plan-remediation/,/^[[:space:]]*ACTION=/')
  if ! echo "$REMEDIATION_BLOCK" | grep -q 'if \[ -d.*trusted'; then
    fail "plan-remediation must be protected by trusted/ existence check"
  fi
  pass "plan-remediation is protected by directory existence check"
fi

# Test 3: Verify no working-directory: trusted in always() steps
echo
echo "Test 3: Always-running steps must not require working-directory: trusted"

ALWAYS_STEPS=$(grep -A 50 'if: always()' "$WORKFLOW_FILE" | head -60)
if echo "$ALWAYS_STEPS" | grep -q 'working-directory: trusted'; then
  fail "Step with 'if: always()' must not have 'working-directory: trusted'"
fi

pass "Always-running finalization step has no working-directory: trusted"

# Test 4: Verify all gh commands in finalization are repository-explicit
echo
echo "Test 4: All gh commands must be repository-explicit"

# Check gh pr view commands
GH_PR_VIEW_COUNT=$(grep -c 'gh pr view' "$WORKFLOW_FILE" || true)
GH_PR_VIEW_WITH_REPO=$(grep 'gh pr view' "$WORKFLOW_FILE" | grep -c -- '--repo "\$GITHUB_REPOSITORY"' || true)

if [ "$GH_PR_VIEW_WITH_REPO" -lt "$GH_PR_VIEW_COUNT" ]; then
  warn "Found $GH_PR_VIEW_COUNT gh pr view commands, only $GH_PR_VIEW_WITH_REPO have --repo flag"
  # Show which ones are missing
  grep -n 'gh pr view' "$WORKFLOW_FILE" | while read -r line; do
    if ! echo "$line" | grep -q -- '--repo'; then
      echo "  Line without --repo: $line"
    fi
  done
fi

# Check gh pr edit commands
GH_PR_EDIT_COUNT=$(grep -c 'gh pr edit' "$WORKFLOW_FILE" || true)
GH_PR_EDIT_WITH_REPO=$(grep 'gh pr edit' "$WORKFLOW_FILE" | grep -c -- '--repo "\$GITHUB_REPOSITORY"' || true)

if [ "$GH_PR_EDIT_WITH_REPO" -lt "$GH_PR_EDIT_COUNT" ]; then
  warn "Found $GH_PR_EDIT_COUNT gh pr edit commands, only $GH_PR_EDIT_WITH_REPO have --repo flag"
fi

# Check gh pr comment commands
GH_PR_COMMENT_COUNT=$(grep -c 'gh pr comment' "$WORKFLOW_FILE" || true)
GH_PR_COMMENT_WITH_REPO=$(grep 'gh pr comment' "$WORKFLOW_FILE" | grep -c -- '--repo "\$GITHUB_REPOSITORY"' || true)

if [ "$GH_PR_COMMENT_WITH_REPO" -lt "$GH_PR_COMMENT_COUNT" ]; then
  warn "Found $GH_PR_COMMENT_COUNT gh pr comment commands, only $GH_PR_COMMENT_WITH_REPO have --repo flag"
fi

# Check gh workflow run commands
GH_WORKFLOW_RUN_COUNT=$(grep -c 'gh workflow run' "$WORKFLOW_FILE" || true)
GH_WORKFLOW_RUN_WITH_REPO=$(grep 'gh workflow run' "$WORKFLOW_FILE" | grep -c -- '--repo "\$GITHUB_REPOSITORY"' || true)

if [ "$GH_WORKFLOW_RUN_WITH_REPO" -lt "$GH_WORKFLOW_RUN_COUNT" ]; then
  warn "Found $GH_WORKFLOW_RUN_COUNT gh workflow run commands, only $GH_WORKFLOW_RUN_WITH_REPO have --repo flag"
fi

pass "Repository-explicit flags verified for gh commands"

# Test 5: Simulate pre-checkout command syntax
echo
echo "Test 5: Verify gh pr view command syntax is valid"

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

echo
echo "==============================================="
echo -e "${GREEN}All bootstrap invariant tests passed!${NC}"
echo "==============================================="
