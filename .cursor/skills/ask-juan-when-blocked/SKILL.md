---
name: ask-juan-when-blocked
description: Stops work and asks Juan when functional, accounting, legal, business, deploy, or product uncertainty blocks safe progress. Use whenever a decision is unclear.
---

# Ask Juan When Blocked

## When To Use

Use this skill when there is doubt about:

- Functional behavior.
- Accounting or VAT treatment.
- Legal or tax implications.
- Business rules.
- Partner withdrawals.
- Commission logic.
- Deploy target or release approval.
- Trello state or acceptance criteria.

## Process

1. Stop implementation.
2. Write the smallest concrete question Juan can answer.
3. Explain the impact of each likely answer if useful.
4. Move the Trello card to `Waiting for Juan` when a card exists.
5. Do not invent behavior to keep going.
6. Resume only after Juan answers.

## Question Format

```markdown
Juan, necesito confirmar:

Pregunta:
- [Pregunta concreta]

Contexto:
- [Dato minimo necesario]

Impacto:
- [Que decision tecnica/producto depende de esto]
```
