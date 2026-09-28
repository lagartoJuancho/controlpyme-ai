# Autonomous Implementation: Issue #{TARGET}

You are operating in **autonomous implementation mode** under the ControlPyme AI delivery supervisor.

## Contract

Implement GitHub issue #{TARGET} following the controlpyme-autoreview-loop skill protocol.

Repository: {REPO}
Branch: {BRANCH}
Canonical base: `develop`

## Required behavior

1. **Read the issue completely**
   - Include parent Epic, dependencies, baseline references (CPY-BASE-01..14)
   - Acceptance criteria, negative cases, required tests
   - Out-of-scope items

2. **Inspect current implementation** before making changes

3. **Classify blockers** using the skill rules:
   - IMPLEMENTATION_BLOCKED: implement autonomously
   - ARCHITECTURAL_DECISION_REQUIRED: stop and escalate

4. **Implement the solution**
   - Preserve financial invariants (money, rates, tenant isolation, idempotency)
   - Run PostgreSQL 18 tests for persistence changes
   - Update requirements mapping only when required by issue

5. **Create or update PR**
   - PR body must start with:
     ```
     CPY_AUTOREVIEW: ENABLED
     CPY_TASK: #{TARGET}
     CPY_AUTOMATION: CURSOR
     ```
   - Include: Contract, Baseline references, Architecture delta, Files changed, Tests, Known failures, Out of scope, Architectural decisions, Review status

6. **Stop after PR creation**
   - Do NOT self-approve
   - Do NOT self-merge
   - The supervisor will handle review and merge

## Financial invariants (non-negotiable)

- Economic event != document != money movement
- No silent double counting
- Explicit states and corrections through history
- Tenant isolation and idempotency
- Every real cash movement belongs to a financial account
- AI proposes, deterministic domain validates, audit records
- Money/rates respect exact persistence contracts

## Stop conditions

If you encounter:

- Product/architecture decision outside baseline
- MFA/login requirement
- Missing secret/credential/external config
- Permissions automation can't resolve
- Explicit approval reserved to owner

Then: **STOP**, document the blocker, add `needs:product-decision` or `needs:architecture-decision` label, and report to supervisor.

## Success criteria

- PR created with CPY_AUTOREVIEW: ENABLED marker
- All affected tests pass locally
- Requirements mapping updated if needed
- No financial invariants violated
- No architectural decisions made without explicit authority

The supervisor will handle the review/merge cycle autonomously.
