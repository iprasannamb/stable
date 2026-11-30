# Claude Code skills

Project-scoped skills live in `.claude/skills/`, so every teammate's Claude Code session loads them. Each one was read in full (`SKILL.md` plus any scripts) before it was installed.

| Skill | Source (pinned commit) | Purpose here |
|---|---|---|
| `frontend-design` | [anthropics/skills](https://github.com/anthropics/skills/tree/e4bb5d960d87126ff3b3a8af1a104b7db67560ba/skills/frontend-design) | Visual direction and copy rules for the dashboard: it adapts the reference image without making the result look templated. |
| `webapp-testing` | [anthropics/skills](https://github.com/anthropics/skills/tree/e4bb5d960d87126ff3b3a8af1a104b7db67560ba/skills/webapp-testing) | Playwright browser checks and screenshots at 375, 768 and 1440 px in both themes. `scripts/with_server.py` starts `npm run dev`, waits for the port and then runs a script. Needs Python with the Playwright package. |
| `vercel-react-best-practices` | [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills/tree/5a37a6329fbad3666c3207392a6a7c0110e92efb/skills/react-best-practices) | 70 React/Next.js performance rules (waterfalls, bundle size, RSC serialization) toward the Lighthouse ≥ 90 target. |
| `web-design-guidelines` | [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills/tree/5a37a6329fbad3666c3207392a6a7c0110e92efb/skills/web-design-guidelines) | Accessibility and UX audit of UI files: focus rings, contrast and keyboard navigation for the Phase 6 polish. Its rules are bundled with the skill, so it makes no network calls. |

## Considered and skipped

- **Next.js-specific skills:** Next.js 16.3+ ships version-matched docs in `node_modules/next/dist/docs/` and writes `AGENTS.md`, which replaced the old `next-best-practices` skill. `next-dev-loop` (in vercel/next.js) needs a global `agent-browser` install; Playwright already covers that check.
- **`web-artifacts-builder`, `canvas-design`, `theme-factory`** and the other document skills don't apply to this app.
- **`deploy-to-vercel` and `vercel-optimize`:** this project runs locally and in Docker, not on Vercel.

## Updating

Re-clone the source repo, diff the skill folder against `.claude/skills/<name>`, read the changes, copy the folder over, and update the commit hash above.
