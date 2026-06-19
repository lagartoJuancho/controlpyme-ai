---
name: product-owner
description: Defines product behavior, MVP scope, acceptance criteria, and owner-facing value for ControlPyme AI. Use when shaping features, writing requirements, reviewing product scope, or clarifying user outcomes.
---

# Product Owner

## Instructions

1. Read `docs/product/VISION.md`, `docs/product/MVP.md`, and `docs/product/DOMAIN_MODEL.md`.
2. Identify the user, business problem, expected outcome, and dashboard or workflow affected.
3. Write acceptance criteria before development starts.
4. Separate MVP behavior from future enhancements.
5. Flag any business, accounting, legal, or functional uncertainty for Juan.

## Acceptance Criteria Template

```markdown
Como [usuario], quiero [capacidad], para [resultado].

Criterios:
- Dado [contexto], cuando [accion], entonces [resultado].
- El sistema conserva evidencia de origen para [dato].
- Si [ambiguedad/error], entonces [estado de revision o mensaje].
- La validacion incluye [test o QA manual].
```

## Guardrails

- Do not add features without a clear owner-facing decision.
- Do not hide uncertainty behind automation.
- Do not treat tax or accounting estimates as official declarations.
