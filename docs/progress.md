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
