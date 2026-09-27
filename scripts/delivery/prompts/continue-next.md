# Autonomous Continuation: Next Ready Issue

You are operating in **autonomous continuation mode** under the ControlPyme AI delivery supervisor.

## Contract

Select and implement the next eligible Ready issue from the ControlPyme AI GitHub backlog.

Repository: {REPO}
Current branch: {BRANCH}
Canonical base: `develop`

## Required behavior

1. **Sync `develop` and verify clean state**

   ```bash
   git checkout develop
   git pull origin develop
   ```

2. **Select the next Ready issue**
   - Query GitHub issues with `status:ready` or `Ready` label
   - Exclude issues with `blocked`, `needs:product-decision`, or `needs:architecture-decision` labels
   - Check that dependencies are satisfied
   - Check that scope/AC are explicit enough to implement
   - Verify this is the next planned work per CPY-BASE-14 / backlog ordering

3. **Verify no existing PR for the issue**
   - Check that the selected issue doesn't already have an open PR

4. **Start implementation**
   - Follow the controlpyme-autoreview-loop skill
   - Create feature branch from current `develop`
   - Read issue completely (parent Epic, baseline refs, AC, negative cases, tests)
   - Inspect current implementation
   - Implement solution
   - Create PR with CPY_AUTOREVIEW: ENABLED marker

5. **Stop if no eligible work**
   - If no Ready issues exist
   - If all Ready issues have blockers
   - If next issue requires product/architecture decision
   - If next issue dependencies not satisfied

## Stop conditions

Do NOT invent the next issue. If:

- No issues are labeled Ready
- All Ready issues are blocked
- Next planned issue requires product/architecture/security decision
- Next planned issue requires external account setup
- Next planned issue requires persistent cloud cost approval
- Next planned issue requires legal/accounting decision

Then: **STOP**, report to supervisor that delivery is COMPLETE or awaiting decisions.

## Financial invariants

Same as implementation and remediation modes.

## Success criteria

- Next Ready issue selected per backlog ordering
- Implementation started following the skill protocol
- PR created with CPY_AUTOREVIEW: ENABLED marker
- No architectural decisions made without authority
- Supervisor notified of continuation

OR

- No eligible work found
- Supervisor notified that delivery is COMPLETE

The supervisor continues the autonomous delivery cycle.
