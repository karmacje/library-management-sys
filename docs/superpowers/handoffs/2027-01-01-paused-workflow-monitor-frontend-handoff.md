# Workflow Monitor Front-End Handoff

## Current goal

Finish the local pixel-art workflow monitor so the owner can see where the
issue automation is relative to its goal, whether it is paused, and what
reported workers are doing. Keep the view truthful: read only workflow data
that the automation has generated; never seed or invent agent activity.

Issue #9 / T08 (`issue-9-autonomous-20261231`) remains `PAUSED_USER`. Do not
resume it as part of this front-end work.

## Requested front-end behavior

- A self-contained HTML/CSS/JavaScript monitor with a polished pixel-art/game
  appearance.
- Named agent characters with their job/role shown.
- Distinguish working agents from other reported workers.
- Working characters type/code at a small computer; explicitly waiting
  workers have role-specific standby motions; other requested idle/goofy
  motions should remain cosmetic and must not claim that a worker is active.
- Pixel-game-style chat bubbles beside characters. Bubble content must come
  from actual worker reports and update when those reports change, not from
  generated demo messages.
- Characters and bubbles are not clickable and open no modal.
- Poll tracker data every five minutes, retain manual refresh, and preserve
  reduced-motion behavior.
- Show issue goal/acceptance progress and a legible paused/unavailable state.
- Do not show fake workers, tasks, issues, or successful saves. The workflow
  monitor must only read real automation-generated tracker data.

## What is implemented

The page is [agent-workflow-monitor/index.html](../../../agent-workflow-monitor/index.html).
It includes five pixel role characters, task bubbles, a working coder scene,
role-specific waiting animations, five-minute polling, manual refresh, and
reduced-motion CSS. The animation classes are applied only to fresh explicit
worker reports when the generated workflow state is `RUNNING`.

When there are no worker reports, it displays the five roles as static
placeholders with `No active report` and `No active task report.` labels.
They have no worker ID, assignment, task, or working/waiting status. This is
the expected current appearance, not missing tracker data being silently
filled with fake workers.

The control-only endpoint reads the initial human-readable checkpoint summary:

- `GET /api/control-state` returns HTTP 200 with
  `{"schemaVersion":1,"cycleId":"issue-9-autonomous-20261231","controlState":"PAUSED_USER","source":"human_checkpoint"}`.
- It returns no timestamp, issue, task, or worker information.
- `GET /api/status` is intentionally strict. It returns HTTP 503 with
  `{"error":"Checkpoint must contain exactly one marked block."}` because the
  checkpoint currently has no machine-readable monitor block. No generated
  `monitor-status.json` projection is available for the paused cycle.

The dashboard therefore shows the valid checkpoint-only pause state alongside
a red `Tracker unavailable` banner. The user reported that banner as an error.
The 503 is not evidence that the control-state endpoint failed; it means the
generated issue/worker projection is unavailable. Whether to render this
known checkpoint-only pause as a calmer informational notice is still an
open UI decision.

## Current observed state and environment

- Repository: `karmacje/library-management-sys`.
- Primary checkout: `E:\\Personal Projects\\LKKS\\library-lkks`.
- Branch: `prototype`; tested `HEAD` is
  `1a6ede984171826fe73b846ca4884934f202f37b`.
- `origin/prototype` was `b54be37abd9a5a1db4b2072454315c823d820fe4`; the local
  branch was eight commits ahead. No push, merge, PR, deployment, or issue
  closure was performed.
- The existing `.worktrees/issue-9` worktree is on `issue-9-t08` at
  `b54be37abd9a5a1db4b2072454315c823d820fe4` and already has dirty #9 files.
  They were preserved and not changed by this monitor task.
- The current local monitor process was started attached in PowerShell shell
  `525` on `127.0.0.1:4179`. The earlier detached launch exited; if the current
  shell/session ends, restart it from `agent-workflow-monitor` with
  `node .\\server.mjs`.
- The VS Code browser page was opened at `http://127.0.0.1:4179/`. Browser
  page ID at the last open was
  `8b25206d-b193-4b69-b235-3d3c05acc2a7`.
- At the last viewport measurement, browser width was 565 px and document
  width was 550 px (no horizontal overflow). The supplied screenshot is
  cropped before the roster and shows the red tracker-unavailable banner.
- Quota information was unavailable in the existing issue-cycle checkpoint;
  no credential files were inspected and no issue work was resumed.

## Diagnostics and attempts

1. Reproduced the displayed error in the browser and confirmed it is the
   strict `/api/status` HTTP 503, not a client-side exception.
2. Confirmed `/api/control-state` separately returns the valid `PAUSED_USER`
   summary when the monitor server is running.
3. Confirmed the current DOM has five `static-role` cards, all marked
   `No active report`, and no `is-working`/`is-waiting` classes.
4. Read the implementation: the coder and waiting animation CSS/keyframes
   exist. Their classes are gated by an available generated snapshot,
   `controlState === "RUNNING"`, and a fresh explicit worker report. With
   `PAUSED_USER` and no projection, they correctly do not animate.
5. Re-ran the focused monitor suites:

   ```powershell
   node --test .\agent-workflow-monitor\tracker-store.test.mjs .\agent-workflow-monitor\server.test.mjs .\agent-workflow-monitor\dashboard.test.mjs
   ```

   Result: 59 passed, 0 failed. Independent task reviews and final code review
   found no significant issues.
6. One earlier server start used the wrong path (`node .\\server.mjs` from the
   repository root) and failed with `MODULE_NOT_FOUND`; starting from the
   monitor folder or using `node .\\agent-workflow-monitor\\server.mjs` is
   correct.

## Files changed in the monitor work

Three local feature commits were added after the design baseline:

- `26678b1` — checkpoint-only control-state reader and tests.
- `13de9ca` — `/api/control-state`, server tests, and endpoint docs.
- `1a6ede9` — dashboard fallback, static roster, browser tests, and README.

Files changed across this implementation:

- `agent-workflow-monitor/tracker-store.mjs`
- `agent-workflow-monitor/tracker-store.test.mjs`
- `agent-workflow-monitor/server.mjs`
- `agent-workflow-monitor/server.test.mjs`
- `agent-workflow-monitor/index.html`
- `agent-workflow-monitor/dashboard.test.mjs`
- `agent-workflow-monitor/README.md`
- `docs/agents/issue-implementation-automation.md`
- `.automation/README.md`

Preserved unrelated/untracked content includes
`agent-workflow-monitor/data/`,
`docs/superpowers/plans/2027-01-01-workflow-monitor-tracker-integration.md`,
and `docs/superpowers/plans/2027-01-01-paused-workflow-monitor.md`.

## Decisions still needed before more UI work

The user asked to pause before answering the following presentation choices.
Do not assume answers:

1. While `PAUSED_USER` and with no worker reports, should role placeholders
   have subtle decorative idle motion while still saying `No active report`,
   or remain completely still? Active typing/waiting must remain tied to real
   fresh reports.
2. When the checkpoint clearly says `PAUSED_USER` but `/api/status` is 503
   because no generated projection exists, should the UI replace the red
   error banner with a calm “Automation paused · checkpoint only” notice?
   Keep a genuine error state if the control-state endpoint is also unavailable.
3. Should real task-bubble changes get a subtle transition when newly reported
   task text changes? Keep text sourced only from accepted current worker
   reports; do not rotate fictional messages.

After the owner answers, present a bounded design for approval before making
further UI changes. Do not add fake tracker files or demo worker reports.

## Remaining review note

The final reviewer called direct `/api/control-state` query/body/nested-path/
no-cache assertions an optional minor coverage improvement. The endpoint
reuses the existing tested request guards; no blocking findings remain.
