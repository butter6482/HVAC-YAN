# OWNERSHIP — INNOVA AIR CONDITION Parallel Workstreams
# Actualizado: 2026-12-09

## CLAUDE — Workstream A (UI/UX/Frontend)
### Branch: feat/claude-ui-redesign
### Worktree: c:/Users/aleja/Downloads/HVAC-YAN/hvac-yan

### Archivos propiedad de CLAUDE:
- src/pages/DashboardPage.tsx ✅ DONE (glassmorphism v1)
- src/pages/AgendaPage.tsx ✅ DONE (blue selected day, 3:2 layout, CTA)
- src/pages/ClientsPage.tsx
- src/pages/SettingsPage.tsx
- src/pages/ReportPage.tsx
- src/components/Navigation.tsx
- src/components/MaintenanceCard.tsx
- src/components/StatusBadge.tsx
- src/components/AiChat.tsx (UI only — backend pertenece a Codex)
- src/index.css ✅ DONE (agenda-day-* classes)
- tailwind.config.js
- public/ (assets, logo, SW)

### Responsabilidades:
- Target design visual match
- Glassmorphism (cards, navbar, sidebar)
- Responsive (375px → 1920px)
- Branding (Electric Blue, Golden Orange)
- Animaciones y transiciones
- Accessibility visual (contraste, focus rings)
- UI states (loading, error, empty)

---

## CODEX — Workstream B (Backend/AI/Tests)
### Branch: feat/codex-ai-backend
### Worktree: c:/Users/aleja/Downloads/HVAC-YAN/hvac-yan-codex

### Archivos propiedad de CODEX:
- supabase/functions/ai-chat/index.ts
- supabase/functions/send-push/index.ts (si existe)
- supabase/migrations/ (nuevas migraciones)
- src/services/pushService.ts ✅ DONE (RLS fix applied by Claude)
- src/hooks/ (lógica de datos)
- e2e/ (Playwright tests)
- .github/workflows/
- src/utils/

### Responsabilidades:
- AI Assistant (Groq, OpenRouter fallback, herramientas)
- Tool calling validation (12 tools)
- Push notifications (service worker, subscription lifecycle)
- Google Calendar (create, update, cancel, timezone)
- Unit tests y E2E
- Build, lint, typecheck CI
- Error handling, timeouts, AbortController

---

## ARCHIVOS COMPARTIDOS (requieren coordinación)
- src/components/AiChat.tsx: Codex implementa lógica → Claude integra UI
- src/types/index.ts: Claude añade tipos UI → Codex añade tipos backend
- package.json: coordinar antes de añadir deps

---

## INTEGRATION BRANCH
### Branch: feat/innova-v3-integration
Recibe cherry-picks / merges verificados de ambos workstreams.
Requisito para merge: lint + typecheck + build + E2E passing.
