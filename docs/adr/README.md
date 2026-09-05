# Architecture Decision Records

Use an ADR only for a durable technical decision that is **not already fixed** by CPY-BASE-01…14 and does not change product/financial semantics.

## Decision routing

- Local compatible implementation choice: resolve in the issue/PR and document when material.
- Durable technical decision not fixed by baseline: ADR.
- Change to financial rule, source of truth/authority, transaction guarantee, AI autonomy, multimoneda, security boundary or structural architecture style: **baseline revision required; do not merge the affected scope**.

## Naming

`ADR-NNN-short-title.md`

## Minimal template

```markdown
# ADR-NNN — Title

Status: Proposed | Accepted | Superseded
Date: YYYY-MM-DD
Related issue:
Baseline constraints:

## Context

## Decision

## Alternatives considered

## Consequences

## Risks

## Verification
```

ADR identifiers are local implementation records and never replace stable baseline IDs.
