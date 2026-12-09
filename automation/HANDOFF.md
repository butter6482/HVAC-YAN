# HANDOFF — Agent Context

## Context as of session start
- Main branch: PR #8 merged successfully (CI passed)
- Redesign (Groq AI + INNOVA brand) is live in main
- Branch for overnight: `feat/overnight-visual-v1`

## AI Assistant Status
- Edge function deployed as v3
- Multi-provider: Groq 120B → Groq 20B → OpenRouter
- Correct OpenAI tool calling format implemented
- **NEEDS REAL TEST** — verify end-to-end via Playwright

## Visual Status
- Base dark theme applied but doesn't match target glassmorphism design
- Target: deep dark, glass cards, blue glow, golden orange CTAs
- Reference: artifacts/reference/target-design.png

## Security Constraints (NEVER VIOLATE)
- GROQ_API_KEY: Supabase secret only, never in code/commits/logs
- Never disable RLS
- yan@hvacyan.app is production — never test with it
- Never expose service role key in frontend

## If Claude Unavailable
1. Codex takes over as primary
2. Use `codex exec -s workspace-write --approve-for-me -C [project] "prompt"`
3. For analysis: use Ollama gpt-oss:20b at http://localhost:11434
4. Check this file and state.json to understand what was done

## If Codex Also Unavailable
- Ollama (gpt-oss:20b) handles analysis, log reading, test classification
- No destructive operations without Claude or Codex available

## Key Files
- `src/index.css` — main styles, CSS variables
- `tailwind.config.js` — color palette
- `src/components/Navigation.tsx` — sidebar + mobile nav
- `src/pages/LoginPage.tsx` — login page
- `supabase/functions/ai-chat/index.ts` — AI edge function (v3)
- `automation/state.json` — current progress
- `automation/logs/` — all logs
