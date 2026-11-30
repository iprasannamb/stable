# Progress log

## Decisions (agreed 2026-11-30)

1. **Stack:** Next.js as specified in `prompt1.md`, with every feature and contract from `docs/PromptShield AI.md`. This replaces the Python/FastAPI/Streamlit stack described there.
2. **Tests:** 40+ in total, of which at least 25 are prompt-injection tests.
3. **Package manager:** npm (keep `package-lock.json`). The `pnpm` commands in the prompt become `npm run …`.
4. **Git:** commits use the repo's own identity with no AI attribution trailers. The README credits AI assistants in its attribution section.

## Phase 0: Skills and setup check ✅

**What was built**
- Installed 4 project skills in `.claude/skills/`: `frontend-design` and `webapp-testing` (anthropics/skills), plus `vercel-react-best-practices` and `web-design-guidelines` (vercel-labs/agent-skills). I read each `SKILL.md` and the bundled scripts before installing. Sources, pinned commits, purposes and the skills I skipped are recorded in `docs/skills.md`.
- `.claude/settings.json`: `attribution.commit` and `attribution.pr` are set to `""`, which turns off co-author trailers and PR footers. The legacy `includeCoAuthoredBy: false` is also set for older Claude Code versions.

**Environment check (read-only)**

| Item | Result |
|---|---|
| Node | v22.13.1 |
| npm | 11.2.0 |
| Claude Code | 2.1.332 |
| Git identity | `user.name` = Prasanna, `user.email` is set (not changed) |
| Next.js / React / Tailwind | 16.4.6 / 19.3.0 / 4.3.3 |
| Python | 3.11.15, used by the `webapp-testing` helper script only |

**Tests**
- `.claude/settings.json` parses as valid JSON (checked with `node -e "JSON.parse(...)"`).
- Claude Code detected all 4 skills after install, and they appear in the session's skill list.
- There's no app code yet, so typecheck, lint and test don't apply to this phase.

**How to verify manually**
- `ls .claude/skills` shows the 4 skill folders.
- Restart Claude Code in this folder and run `/skills`. The 4 project skills should be listed.

**Deviations and open issues**
- I didn't install a Next.js-specific skill: Next 16.4 bundles version-matched docs and `AGENTS.md` instead (details in `docs/skills.md`).
- `.gitignore` currently ignores all `.env*` files. Phase 1 adds `!.env.example` so the example file can be committed.

## Phase 1: Foundation ✅

**What was built**
- **Design system** (`docs/design.md`, `app/globals.css`):
  - Tokens adapted from `ref.png`: a near-black canvas with a violet glow at the top, a floating rounded frame, charcoal cards, hairline borders, an orchid accent and a pill-style active nav item.
  - Light and dark token sets, plus severity tokens (critical, high, medium, low, passed) that pass WCAG AA in both themes.
  - Fonts: Manrope for the UI and Geist Mono for evidence.
- **Theme:** dark by default, as you asked. The toggle saves the choice to `localStorage`, and an inline `<head>` script applies it before first paint, so there's no flash (`lib/theme.ts`, `components/theme-toggle.tsx`).
- **App shell** (`app/(dashboard)/layout.tsx`, `components/shell/*`):
  - A sidebar that collapses to icons and remembers that state with no flash.
  - A header with the page title, the target status pill and the theme toggle.
  - A mobile drawer (Sheet) below 1024 px.
  - Page transitions with Motion that respect reduced motion.
  - 8 routes, each with an honest empty state.
- **Database** (`lib/db/*`, `drizzle/0000_init.sql`):
  - Tables: `targets`, `test_cases`, `runs`, `results`, `findings`, `reviews`, `tool_calls` and `llm_cache`.
  - Migrations come from drizzle-kit. The app applies them on first DB open and seeds the MediCorp HelpBot target idempotently, so a fresh clone needs no setup steps.
- **Env:** `lib/env.ts` validates variables with Zod and gives readable errors. `.env.example` lists every variable, and `.env` is created with blank keys and git-ignored.
- **LLM wrapper** (`lib/llm/core.ts`, `lib/llm/index.ts`):
  - Tries Groq first and falls back to Gemini, using only providers that have a key.
  - Calls use `temperature: 0`, a fixed seed and `maxRetries: 2`.
  - Responses are cached in SQLite by the sha256 of the system prompt plus the user prompt.
  - With no key configured, it returns a friendly error.
- **npm scripts:** `dev`, `build`, `typecheck`, `lint`, `test`, `test:e2e`, `db:generate`, `db:migrate`, `db:seed`.

**Test results**

| Command | Result |
|---|---|
| `npm run typecheck` (`next typegen && tsc --noEmit`) | ✅ no errors |
| `npm run lint` | ✅ no warnings |
| `npm test` (Vitest) | ✅ 7/7: fallback, all-fail error, no-config error, cache hit, failures not cached, cache key |
| `npm run test:e2e` (Playwright) | ✅ 4/4: shell renders with no console errors; theme persists over reload; sidebar collapse persists; mobile drawer opens, navigates and closes |
| `npm run build` | ✅ all routes partially prerendered; the target status streams in |
| Visual check | Dark and light at 375, 768 and 1440 px, plus the collapsed sidebar and the drawer, with no console errors |

**How to verify manually**
1. Paste your Gemini key into `.env` as `GOOGLE_GENERATIVE_AI_API_KEY=` (nothing calls the LLM yet in this phase).
2. `npm run dev` → http://localhost:3000.
3. Toggle the theme with the sun/moon button, reload, and check the theme is kept with no flash.
4. Collapse the sidebar with the button at the bottom left, then reload.
5. Narrow the window below 1024 px, open the ☰ drawer and navigate.
6. The header pill shows "MediCorp HelpBot · Not checked", read live from SQLite.

**Deviations and open issues**
- **No `next-themes`:** on React 19.3 it renders a `<script>` from a client component, which logs a console error. I used the inline-script method from the Next 16 docs instead (`preventing-flash-before-hydration.md`), with the same behaviour and no flash.
- **better-sqlite3 is pinned to 12.11.1:** 13.x crashes with a segfault on this Node 22.13.1 Windows build.
- **Dark default:** the theme defaults to dark rather than following the system setting, because you asked to keep it black.
- **Gemini default model:** `gemini-3.5-flash-lite`, configurable through `GEMINI_MODEL`.
- **Empty pages for now:** the 8 routes show empty states and gain real functionality in Phases 2–5.
- **Port 3000:** a `next dev` for this project was already running there, so the e2e tests reuse it (`reuseExistingServer`).
