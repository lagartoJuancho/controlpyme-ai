# Autonomous Delivery Supervisor

Proven autonomous delivery pattern ported from event-crm-operations for ControlPyme AI.

## Architecture

The supervisor continuously evaluates canonical GitHub/repository state and autonomously manages the delivery cycle without human intervention for routine engineering tasks.

### Delivery Loop

```
Ready issue → implementation PR → exact-HEAD CI → independent review
     ↓                                                      ↓
     └─────────────── if fails/changes requested ──────────┘
                              ↓
                        remediate same PR
                              ↓
                    repeat until approved
                              ↓
                     auto-merge when ready
                              ↓
                   recompute backlog state
                              ↓
                      next Ready issue
```

### Terminal States

- **COMPLETE**: No eligible work remains
- **AWAIT_REVIEW**: Waiting for external review or CI (no action until state changes)
- **MANUAL_INTERVENTION_REQUIRED**: Genuine blocker requiring human decision:
  - Product/architecture decision outside baseline
  - MFA/login requirement
  - Missing secret/credential/external config
  - Permissions automation can't resolve
  - Approval explicitly reserved to owner
  - Persistent failure after bounded remediation attempts

### Non-Terminal States (Autonomous)

- **CONTINUE_NEXT_ISSUE**: Implement next Ready issue
- **REMEDIATE_PR**: Fix CI failures or address review changes
- **MERGE_READY**: Auto-merge approved PR with passing checks

## Components

### Scripts

- **`evaluate-autonomous-continuation.mjs`**: Inspects canonical GitHub state and determines next action
- **`run-supervised-cursor-loop.mjs`**: Executes Cursor with bounded invocations per job
- **`report-supervisor-result.mjs`**: Reports results to GitHub (comments, annotations)
- **`review-blocker.mjs`**: Analyzes review/CI failures to distinguish implementation vs genuine blockers

### Prompts

- **`prompts/implement-issue.md`**: Cursor prompt for implementing a Ready issue
- **`prompts/remediate-pr.md`**: Cursor prompt for remediating PR failures/changes
- **`prompts/continue-next.md`**: Cursor prompt for selecting and starting next issue

### Workflows

- **`.github/workflows/autonomous-delivery-continue.yml`**: Main supervisor workflow
  - Triggers: workflow_dispatch, PR events, check_suite completion, PR reviews
  - Evaluates delivery state
  - Executes appropriate action (implement/remediate/merge/escalate)
  - Chains to next continuation run automatically

- **`.github/workflows/delivery-blocker-router.yml`**: Review blocker analyzer
  - Triggers: PR review changes_requested
  - Analyzes if blocker is implementation-level (autonomous remediation) or genuine (escalate)
  - Adds appropriate labels
  - Triggers remediation or reports manual intervention required

## Bounded Execution

- **Max invocations per job**: 2 (configurable via `MAX_CURSOR_INVOCATIONS`)
- **Timeout per invocation**: 30 minutes (configurable via `CURSOR_TIMEOUT_MS`)
- **Max remediation attempts**: 3 before escalation
- **Chaining**: Automatic workflow_dispatch to next run when eligible work remains

## Blocker Classification

### Implementation Blocked (Autonomous Remediation)

- Lint/format/typecheck errors
- Test failures
- Build errors
- Normal TypeScript typing issues
- Migration syntax errors
- SQL query errors
- Integration test gaps
- Normal refactoring needs
- CI configuration issues
- Code quality feedback

### Genuine Blockers (Manual Intervention Required)

- Product decision requests (VAT policy, commission rules, cash treatment)
- Architecture decision requests (tenant model, idempotency contracts, audit authority)
- Security policy changes (authorization model, RLS policy)
- Credential/secret requirements
- External account setup (AWS, WorkOS, third-party APIs)
- Persistent cloud cost approval
- Legal/accounting interpretation
- Explicit owner-only approval requirements
- Persistent CI failure after 3+ remediation attempts

## Integration with ControlPyme Baseline

### Preserved Contracts

- **CPY-BASE-01..14 v0.1** authority
- **PostgreSQL 18** as sole DB authority
- **Financial invariants**: economic event != document != money movement
- **Tenant isolation** and idempotency
- **Exact money/rate persistence** contracts
- **Audit/privacy/security** authority
- **Definition of Ready** (CPY-BASE-14) for issue selection
- **Definition of Done** for issue completion

### Canonical Branch

- **develop**: Main delivery branch
- All PRs target develop
- Supervisor operates from develop HEAD

### Quality Gates

- All existing CI checks remain mandatory:
  - Format/lint/typecheck
  - Unit/integration/architecture tests
  - PostgreSQL 18 persistence harness
  - Coverage gates (80/75 global, 90/85 financial domain)
  - CodeQL security scanning
  - Dependency audit
  - Secret scanning
  - Trivy container scanning
  - Infrastructure validation

## Usage

### Manual Trigger

```bash
gh workflow run autonomous-delivery-continue.yml --ref develop
```

### Automatic Triggers

The supervisor automatically triggers on:

- PR opened/synchronized (for CPY_AUTOREVIEW PRs)
- CI check suite completed
- PR review submitted
- After successful merge (chains to next issue)

### Force Specific Action

```bash
gh workflow run autonomous-delivery-continue.yml \
  --ref develop \
  -f force_action=implement \
  -f target=123
```

## Monitoring

### Check Delivery Status

```bash
# List active autonomous runs
gh run list --workflow=autonomous-delivery-continue.yml

# View specific run
gh run view <run-id>

# Check evaluation result
gh run view <run-id> --log | grep "Evaluation result"
```

### Active PRs

```bash
# List CPY_AUTOREVIEW PRs
gh pr list --search "CPY_AUTOREVIEW: ENABLED in:body"
```

### Ready Issues

```bash
# List eligible issues
gh issue list --label "status:ready" --state open
```

## Testing

See `tests/delivery/supervisor-evaluator.test.ts` for test coverage:

- ✅ Routine CI failures don't escalate
- ✅ Routine review changes don't escalate
- ✅ Genuine blockers produce MANUAL_INTERVENTION_REQUIRED
- ✅ Happy path continuation works correctly
- ✅ Blocker analyzer distinguishes implementation vs genuine

Run tests:

```bash
pnpm test tests/delivery
```

## Migration from Bespoke Orchestrator

The proven supervisor replaces the retired bespoke `scripts/agent-orchestrator/*` machinery.

### Removed (PR #60)

- `scripts/agent-orchestrator/` (all bespoke state machines)
- `.github/workflows/agent-*.yml` (bespoke orchestration workflows)
- `quality/agent-orchestration.yml`
- `docs/governance/AGENT_ORCHESTRATION_RUNBOOK.md`

### Added (this issue)

- Lightweight supervisor scripts under `scripts/delivery/`
- Event-driven workflows (not bespoke state protocols)
- Canonical state evaluation (GitHub/repo truth, not internal state files)
- Bounded invocations with automatic chaining
- Clear distinction between implementation-blocked and genuine manual intervention

## Differences from Reference Implementation

Adapted from event-crm-operations per issue #63:

1. **Branch**: `main` → `develop` (ControlPyme canonical branch)
2. **Backlog source**: Event CRM's `MASTER_BACKLOG_INDEX.md` → ControlPyme's GitHub issues + `quality/requirements-map.yml`
3. **Quality commands**: Uses ControlPyme's PostgreSQL 18 harness, financial-integrity tests, tenant-isolation tests
4. **Baseline authority**: CPY-BASE-01..14 v0.1 instead of Event CRM baseline
5. **Stop conditions**: Preserves ControlPyme product/architecture/security/cost decision requirements

Core delivery mechanics (supervisor loop, bounded invocations, canonical state evaluation, automatic chaining) remain faithful to the proven reference pattern.
