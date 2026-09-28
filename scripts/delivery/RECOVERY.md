# Supervisor Recovery Architecture

## Problem

When a PR modifies the autonomous delivery supervisor code (evaluator, workflow, prompts), there's a risk that the changes introduce defects that cause the supervisor to fail. Without a recovery mechanism, a broken supervisor on a PR branch would be unable to remediate itself, creating a permanent fail-dead condition.

## Solution

A **fail-safe recovery workflow** that runs from `develop` (known-good baseline) and can detect and remediate failed supervisor runs on PR branches.

## Architecture

### Components

1. **Primary Supervisor** (`autonomous-delivery-continue.yml`)
   - Runs on PR branches
   - May contain experimental/broken code
   - Now includes error handling for evaluator failures
   - Reports `DELIVERY_AUTOMATION_FAILURE` when evaluator fails

2. **Recovery Workflow** (`supervisor-recovery.yml`)
   - Runs from `develop` (known-good)
   - Triggered hourly via cron schedule
   - Can also be triggered manually via workflow_dispatch
   - Scans for CPY_AUTOREVIEW PRs with failed supervisor runs
   - Uses develop's evaluator to evaluate failed PRs
   - Triggers remediation using develop's workflow

### Recovery Flow

```
┌─────────────────────────────────────────────────┐
│ PR Branch: cursor/fix-something                 │
│ Contains: Modified evaluator with syntax error  │
└─────────────────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────┐
│ autonomous-delivery-continue.yml (PR version)   │
│ Evaluator fails with exit code 1                │
│ Returns: DELIVERY_AUTOMATION_FAILURE            │
│ Workflow: FAILS                                 │
└─────────────────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────┐
│ Hourly cron trigger                             │
│ supervisor-recovery.yml runs from develop       │
└─────────────────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────┐
│ Detect Failures Job                             │
│ - Scans all open CPY_AUTOREVIEW PRs             │
│ - Checks latest workflow run for each PR        │
│ - Identifies conclusion: failure                │
│ - Outputs: list of failed PR numbers            │
└─────────────────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────┐
│ Recover Job (matrix strategy, max-parallel: 1)  │
│ For each failed PR:                             │
│ 1. Checkout develop (known-good)                │
│ 2. Run develop's evaluator against PR state     │
│ 3. If REMEDIATE_PR: trigger workflow from       │
│    develop targeting the failed PR              │
│ 4. If MANUAL_INTERVENTION: escalate to owner    │
└─────────────────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────┐
│ autonomous-delivery-continue.yml (develop ver)  │
│ - Runs develop's known-good workflow            │
│ - Executes remediation on PR branch             │
│ - Cursor fixes the broken code                  │
│ - New commit pushed                             │
└─────────────────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────┐
│ Gates rerun on new commit                       │
│ - If fixed: normal autonomous flow resumes      │
│ - If still broken: bounded retry (max 3)        │
│ - If exhausted: MANUAL_INTERVENTION_REQUIRED    │
└─────────────────────────────────────────────────┘
```

## Key Design Principles

### 1. Fail-Safe Isolation

The recovery workflow runs from `develop`, ensuring it uses known-good code even when the PR branch is broken.

```yaml
- name: Checkout develop (known-good)
  uses: actions/checkout@v4
  with:
    ref: develop
```

### 2. Automation Failure Classification

Distinguishes between:
- **DELIVERY_AUTOMATION_FAILURE**: Broken supervisor code (recoverable)
- **MANUAL_INTERVENTION_REQUIRED**: Genuine product/architecture blocker (escalate)
- **Infrastructure constraint**: GitHub Actions quota exhaustion (wait for restore)

### 3. Bounded Recovery

- Max 3 remediation attempts per issue
- After exhaustion: escalate to human owner
- Prevents infinite recovery loops

### 4. Visibility

Recovery workflow comments on PRs to provide:
- Detection of failure
- Recovery action taken
- Reason and context
- Links to workflow runs

### 5. Serial Processing

Multiple failed PRs are recovered one at a time (`max-parallel: 1`) to:
- Avoid race conditions
- Prevent resource contention
- Ensure orderly recovery

## Error Handling in Primary Supervisor

The primary supervisor workflow now includes fail-safe error handling:

```yaml
- name: Evaluate autonomous continuation
  continue-on-error: true
  run: |
    set +e
    node scripts/delivery/evaluate-autonomous-continuation.mjs > evaluation.json 2>evaluator-error.log
    EVAL_EXIT_CODE=$?
    
    if [ $EVAL_EXIT_CODE -ne 0 ]; then
      echo '{"action":"DELIVERY_AUTOMATION_FAILURE",...}' > evaluation.json
    fi
    
    if [ "$ACTION" = "DELIVERY_AUTOMATION_FAILURE" ]; then
      exit 1  # Mark step as failed so recovery can detect it
    fi
```

This ensures:
1. Evaluator failures are caught, not silent
2. Failure is reported as `DELIVERY_AUTOMATION_FAILURE`
3. Workflow fails explicitly (enables recovery detection)
4. PR is commented with automation failure notice

## GitHub Actions Quota Exhaustion

**Special case**: When GitHub Actions quota is exhausted:

```
Error: The job was not started because an Actions budget is preventing further use
```

This is an **infrastructure constraint**, not a code issue:
- No code changes can fix it
- Recovery workflow also cannot run (quota affects all workflows)
- Requires owner action: increase quota or wait for monthly reset
- After quota restore: hourly recovery workflow will automatically resume

## Manual Recovery Trigger

The recovery workflow can be manually triggered for a specific PR:

```bash
gh workflow run supervisor-recovery.yml \
  --ref develop \
  -f pr_number=95
```

Or scan all PRs:

```bash
gh workflow run supervisor-recovery.yml --ref develop
```

## Testing

Regression coverage in `tests/delivery/supervisor-recovery.test.ts`:

- Broken evaluator on PR → recovery from develop
- DELIVERY_AUTOMATION_FAILURE is recoverable
- Recovery uses known-good evaluator
- Bounded retry and escalation
- Quota exhaustion handling
- End-to-end recovery flow

## Acceptance Criteria

✅ Candidate PR breaks evaluator/workflow  
✅ Canonical known-good recovery detects failure  
✅ Cursor remediates same PR using known-good supervisor  
✅ Gates rerun  
✅ Normal loop resumes  
✅ Quota exhaustion recognized as infrastructure constraint  
✅ Bounded recovery with escalation after max attempts  
✅ PR comments provide visibility

## Future Enhancements

- Detect quota exhaustion explicitly and delay recovery scan
- Metrics/alerting for recovery trigger frequency
- Recovery history tracking per PR
- Auto-disable recovery after N consecutive failures across all PRs
