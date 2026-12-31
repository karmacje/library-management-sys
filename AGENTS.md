<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Agent skills

### Issue tracker

Use GitHub Issues in karmacje/library-management-sys.
See `docs/agents/issue-tracker.md`.

### Triage labels

Use the five default triage labels.
See `docs/agents/triage-labels.md`.

### Domain docs

Use a single-context layout.
See `docs/agents/domain.md`.

### Sequential issue automation

For the owner-authorized Agent1–Agent5 issue implementation loop, follow
`docs/agents/issue-implementation-automation.md` and resume from
`docs/agents/issue-automation-progress.md`. Enforce each predecessor's explicit
PASS before releasing the next stage; commit, push, and close only after
independent Playwright acceptance verification.

### Playwright skills

Agent3 reads `.agents/skills/playwright-cli/SKILL.md` for verification guidance
and delegates visible acceptance interaction to Copilot SDK browser/computer-use tools
in VS Code, using a new visible VS Code browser tab. Copilot SDK returns findings to Agent3; Agent3 owns
the final decision. Do not use shell CLI commands for each interactive action.
Use `.agents/skills/playwright-trace/SKILL.md` to diagnose recorded failures.
Actual desktop mouse movement requires supported native computer control;
browser locator clicks alone do not prove it. Report capability limitations.
`.agents/skills/playwright-component-testing/SKILL.md` is available when
component isolation is appropriate; keep app acceptance at the approved seams.
