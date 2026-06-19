---
name: trello-sync
description: Keeps Trello cards updated with task status, blockers, PRs, deploy URLs, validation notes, and Waiting for Juan transitions. Use when reading, updating, or reporting on Trello tasks.
---

# Trello Sync

## Instructions

1. Read the active Trello card before starting development.
2. Confirm scope and acceptance criteria.
3. Update the card after meaningful progress.
4. Move blocked tasks to `Waiting for Juan`.
5. After merge and deploy, comment with summary, validation, URLs, and final state.

## Comment Template

```markdown
Resumen:
- [Cambio principal]

Validacion:
- [Tests, checks o QA manual]

Links:
- PR: [url o N/A]
- Backend: [url o N/A]
- Frontend: [url o N/A]
- Worker: [url o N/A]

Estado:
- [Estado actual]
```

## Blocking Comment Template

```markdown
Bloqueado para Juan:
- Pregunta: [pregunta concreta]
- Impacto: [que no se puede decidir o implementar]
- Estado: Waiting for Juan
```
