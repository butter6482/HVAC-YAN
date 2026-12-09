# TASKS — INNOVA AIR CONDITION
# Actualizado: 2026-12-09 (modo paralelo Claude + Codex)

## DONE ✅

| ID     | TITLE                             | OWNER  | BRANCH                  | RESULT                           |
|--------|-----------------------------------|--------|-------------------------|----------------------------------|
| UI-001 | AgendaPage glassmorphism redesign | Claude | feat/claude-ui-redesign | Blue day, 3:2 layout, CTA orange |
| UI-002 | DashboardPage visual improvement  | Claude | feat/claude-ui-redesign | Glass cards, colored borders     |
| PUSH-001 | pushService RLS fix (client)    | Claude | feat/claude-ui-redesign | getSession() + guard p256dh      |
| AI-001 | Fix AI infinite loading (CORS+abort) | Claude | feat/claude-ui-redesign | DEPLOYED v5 · commit 097d4b7  |

---

## IN PROGRESS 🔄

| ID     | TITLE                             | OWNER  | BRANCH                  | FILES                            |
|--------|-----------------------------------|--------|-------------------------|----------------------------------|
| UI-003 | Navigation/Sidebar visual         | Claude | feat/claude-ui-redesign | Navigation.tsx, index.css        |

---

## TODO 📋

| ID     | TITLE                              | OWNER  | PRIORITY | DEPS     |
|--------|------------------------------------|--------|----------|----------|
| AI-002 | Tool calling validation (12 tools) | Codex  | HIGH     | AI-001   |
| AI-003 | OpenRouter fallback validation     | Codex  | MED      | AI-001   |
| PUSH-002 | Push trigger migration (DB)     | Codex  | MED      | -        |
| GCAL-001 | Google Calendar e2e validation  | Codex  | MED      | -        |
| UI-004 | ClientsPage glassmorphism         | Claude | MED      | -        |
| UI-005 | Responsive testing 375-1920px     | Claude | MED      | UI-003   |
| UI-006 | AiChat UI improvements            | Claude | LOW      | AI-001   |
| TEST-001 | E2E Playwright full pass        | Codex  | HIGH     | AI-001   |
| TEST-002 | Lighthouse ≥90 perf ≥95 a11y   | Codex  | MED      | UI-005   |
| CI-001 | Push feat/claude-ui-redesign PR   | Claude | HIGH     | UI-003   |
| CI-002 | Push feat/codex-ai-backend PR     | Codex  | HIGH     | AI-001   |
| INT-001 | Merge both into integration branch | BOTH  | HIGH     | CI-001, CI-002 |

---

## BLOCKED ⛔

| ID      | TITLE                              | REASON                                     |
|---------|------------------------------------|--------------------------------------------|
| PUSH-002 | Push trigger migration (DB)       | apply_migration declined — needs user OK   |
