# Workflow Monitor Tracker Integration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the local monitor display workflow-generated checkpoints, accepted handoffs, and explicit worker heartbeats instead of a manually published snapshot.

**Architecture:** Agent5 remains the workflow authority and writes a machine-readable checkpoint plus an atomic per-cycle monitor projection. A read-only local server validates these sources and referenced accepted handoffs; the browser displays only reported state and never infers activity or advances gates.

**Tech Stack:** Node.js built-in HTTP/filesystem APIs, built-in `node:test`, HTML/CSS/vanilla JavaScript, Copilot SDK browser tools for visible acceptance checks.

**Spec:** `docs/superpowers/specs/2027-01-01-workflow-monitor-trackers-design.md`

## Global Constraints

- The monitor is an observational view. It does not schedule agents, run work, inspect processes, validate release authorization, or advance automation gates.
- Agent5 is the authoritative writer of the monitor projection. It records only explicit worker reports, updating on assignment, state changes, task checkpoints, and at least every five minutes while a worker is active.
- Agent5's existing handoff validation remains the authority for gate acceptance; the monitor only checks identity and displays the accepted projection. It must never independently promote a handoff or authorize a gate.
- The dashboard fetches the latest report on initial load, on manual refresh, when a hidden tab becomes visible, and every five minutes.
- Active reports older than ten minutes are marked stale and cannot trigger working/waiting animations.
- The monitor does not fall back to `data/status.json`, the example snapshot, historical Markdown reports, or a success-shaped default.
- All reads remain local and read-only. The monitor binds only to loopback and must resolve tracker paths within the repository's approved tracker directories.
- The workflow must not put secrets in the checkpoint, projection, or handoffs. Keep generated `.automation/runs/` files ignored and uncommitted.

---

### Task 1: Define and validate the workflow tracker contract

**Files:**
- Modify: `docs/agents/issue-implementation-automation.md`
- Modify: `.automation/README.md`
- Create: `agent-workflow-monitor/tracker-store.mjs`
- Create: `agent-workflow-monitor/tracker-store.test.mjs`

**Interfaces:**
- `parseCheckpointText(text)` returns the validated checkpoint object with `schema_version`, `cycle_id`, `repository`, `branch`, `control_state`, `updated_at`, and `next_action`.
- `readWorkflowStatus(repositoryRoot, { nowMs })` returns the validated monitor projection with camel-case API fields: `schemaVersion`, `cycleId`, `repository`, `branch`, `controlState`, `updatedAt`, `nextAction`, `issues`, and `workers`.
- Each API issue has `number`, `title`, `goal`, `acceptance[]`, and `stages[]`. Each API stage retains reported `status` and `gate` and adds `handoffStatus` (`none`, `valid`, or `unverified`) plus a safe warning when its handoff cannot be verified.
- Each API worker has `id`, `name`, `agent`, `role`, nullable `issue`, `status`, `currentTask`, `blocker`, `nextAction`, and `updatedAt`. `id` is unique per worker assignment; `agent` is one of `agent1` through `agent5` and selects the character style.
- `getWorkerFreshness(worker, nowMs)` returns `fresh`, `stale`, or `neutral`; `working`, `waiting`, and `blocked` are stale after ten minutes, while `idle`, `paused`, and `done` are neutral.

- [ ] **Step 1: Write tracker-reader tests using isolated temporary repositories**

Create fixture helpers in `tracker-store.test.mjs` using `mkdtemp` under the OS temporary directory. Each test writes only into its own temporary root and removes that exact root with `t.after`.

Use these test cases:

```js
test("reads a unique checkpoint block and matching monitor projection", async (t) => {
  const root = await createTrackerFixture(t);
  const report = await readWorkflowStatus(root, { nowMs: Date.parse("2027-01-01T00:00:00.000Z") });
  assert.equal(report.cycleId, "monitor-test");
  assert.equal(report.controlState, "RUNNING");
  assert.equal(report.workers[0].currentTask, "Verify the tracker projection.");
});
```

Also add tests that expect rejection for absent/duplicate checkpoint markers, invalid JSON, mismatched cycle/repository/branch/control state, invalid enum values, duplicate worker IDs, unsafe handoff paths, and handoff identity/result/creation-time/tested-head mismatches. Add a focused freshness test for a working report at nine minutes and one at eleven minutes.

- [ ] **Step 2: Run the new tests and confirm the contract failures are expected**

Run: `node --test .\agent-workflow-monitor\tracker-store.test.mjs`

Expected before implementation: tests fail because `tracker-store.mjs` and the reader exports do not yet exist.

- [ ] **Step 3: Document the checkpoint and projection contract**

In the runbook, define one checkpoint block in `docs/agents/issue-automation-progress.md`, delimited by `<!-- monitor-checkpoint:start -->` and `<!-- monitor-checkpoint:end -->`. Specify its exact required JSON fields and `control_state` values. Define `.automation/runs/<cycle-id>/monitor-status.json` at the cycle root with `schema_version: 1`, matching cycle/repository/branch/control state, `updated_at`, `issues`, and `workers`.

Specify the exact acceptance/stage/worker field names and enums from the approved spec, require each worker's `agent` field to be one of `agent1` through `agent5`, make `id` unique per worker assignment, define the nullable `accepted_handoff` object (`path`, `result`, `created_at`, `tested_head`), Agent5 ownership, atomic write behavior, update triggers, five-minute worker cadence, and secret exclusions. Update `.automation/README.md` to document the cycle-root status file and keep all generated run files local-only.

- [ ] **Step 4: Implement the pure and filesystem tracker reader**

Implement `parseCheckpointText`, `readWorkflowStatus`, and `getWorkerFreshness` in `tracker-store.mjs`. Read only the fixed checkpoint path and cycle-root/issue-specific `.automation/runs/` paths. Reject malformed top-level tracker data and mismatched checkpoint/projection identity. Validate the path pattern before resolving it and ensure its real path remains inside the current cycle/issue directory.

For a bad or missing handoff reference, keep the issue report but return `handoffStatus: "unverified"` and a bounded warning; the UI must not render that stage's reported `PASS` as an accepted gate. Do not inspect `data/status.json` or scan historical Markdown files.

- [ ] **Step 5: Run the tracker-reader tests**

Run: `node --test .\agent-workflow-monitor\tracker-store.test.mjs`

Expected: all valid-source, malformed-source, mismatch, handoff-path, handoff-identity, and freshness cases pass.

- [ ] **Step 6: Commit only Task 1 files**

```powershell
git add -- docs\agents\issue-implementation-automation.md .automation\README.md agent-workflow-monitor\tracker-store.mjs agent-workflow-monitor\tracker-store.test.mjs
git commit -m "feat: define workflow monitor tracker contract" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

Do not add `.automation/runs/` data or the existing untracked dashboard directory wholesale.

---

### Task 2: Serve the project trackers and retire manual snapshot publishing

**Files:**
- Modify: `agent-workflow-monitor/server.mjs`
- Create: `agent-workflow-monitor/server.test.mjs`
- Modify: `agent-workflow-monitor/README.md`
- Delete: `agent-workflow-monitor/status-store.mjs`
- Delete: `agent-workflow-monitor/status-store.test.mjs`
- Delete: `agent-workflow-monitor/publish-status.mjs`
- Delete: `agent-workflow-monitor/data/status.example.json`
- Preserve without reading or deleting: ignored `agent-workflow-monitor/data/status.json`

**Interfaces:**
- `createStatusServer({ port, repositoryRoot })` serves `GET /api/status` by calling `readWorkflowStatus(repositoryRoot)`.
- The default repository root is the parent of `agent-workflow-monitor/`; `repositoryRoot` is injectable only as a function option for isolated tests, not from request parameters or an environment variable.
- Missing/invalid checkpoint or projection returns HTTP `503` with a safe JSON error. Existing host/origin checks, loopback binding, no-cache headers, and GET-only behavior remain.

- [ ] **Step 1: Write server integration tests with temporary tracker roots**

Add tests that start `createStatusServer({ port: 0, repositoryRoot: fixtureRoot })` on loopback and fetch `/api/status`. Cover a valid response, a second request after changing the fixture (proving reads are fresh), an absent checkpoint/projection returning `503`, rejected Host/Origin, rejected non-GET methods, and no API route that accepts a filesystem path or body.

- [ ] **Step 2: Run the focused server test and observe the missing integration**

Run: `node --test .\agent-workflow-monitor\server.test.mjs`

Expected before implementation: the tests fail because the server still reads `data/status.json` and does not accept an injected repository root.

- [ ] **Step 3: Route the server API through the tracker reader**

Resolve the default repository root from the monitor directory, import `readWorkflowStatus`, and have `/api/status` read the tracker files on every request. For ephemeral-port tests, validate Host/Origin against the server's actual bound port. Preserve loopback-only binding, `Cache-Control: no-store`, path restrictions, and read-only HTTP methods. Return the reader's safe error for tracker unavailability; do not silently return the old snapshot.

- [ ] **Step 4: Remove the obsolete manual feed and document startup**

Delete the four legacy status/publisher files listed above. Keep `data/.gitignore` and the ignored local `data/status.json` untouched. Rewrite the monitor README to describe the checkpoint, per-cycle tracker, five-minute polling/heartbeat, ten-minute stale threshold, local-only reads, and the fact the monitor displays reports but does not independently verify agent work.

- [ ] **Step 5: Run both focused Node suites**

Run: `node --test .\agent-workflow-monitor\tracker-store.test.mjs .\agent-workflow-monitor\server.test.mjs`

Expected: all tracker validation, path-safety, fresh-read, and HTTP behavior tests pass.

- [ ] **Step 6: Commit only Task 2 files**

```powershell
git add -- agent-workflow-monitor\server.mjs agent-workflow-monitor\server.test.mjs agent-workflow-monitor\README.md agent-workflow-monitor\status-store.mjs agent-workflow-monitor\status-store.test.mjs agent-workflow-monitor\publish-status.mjs agent-workflow-monitor\data\status.example.json
git commit -m "feat: serve workflow-generated monitor status" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

If `git add` reports deleted paths, stage their deletions with `git add -u --` restricted to `agent-workflow-monitor/`; do not stage ignored runtime status data.

---

### Task 3: Render live tracker state and preserve the pixel-agent experience

**Files:**
- Modify: `agent-workflow-monitor/index.html`
- Modify: `agent-workflow-monitor/README.md` only if browser-tested UI behavior needs clearer operating instructions

**Interfaces:**
- The browser consumes the validated `/api/status` response from Task 2.
- Issue panels render every reported issue's goal, acceptance items, and stage/gate results.
- Worker cards render every explicitly reported worker; `worker.agent` maps to one of the five existing character-role styles while `worker.id` remains unique per assignment.
- Fresh working and waiting workers animate; stale/blocked/paused/idle/done workers remain still. An unavailable feed disables active animation even if the last good report was fresh.

- [x] **Step 1: Exercise the new UI contract before changing it**

Open the dashboard in the browser and intercept `/api/status` with a fixture containing two `issues[]` entries and multiple `workers[]` entries. Assert that both issue titles and a reported worker card are visible. Expected before implementation: the assertion fails and the connection banner reports the old snapshot shape is invalid because the current page requires singular `issue` and `agents`.

- [x] **Step 2: Update the dashboard validator and add dynamic issue/worker rendering**

Replace the fixed `issue`/`agents` response contract with `issues[]` and `workers[]`. Render all reported issue summaries and all worker cards using text nodes/`textContent`; retain escaped text, non-clickable articles, persistent task bubbles, the separate “Working now” group, and the existing pixel-coder scene. Render an explicit empty state when there are no reported issues or workers; do not synthesize active agents.

Map character styling and role-specific waiting loops through the worker's canonical `agent` role (`agent1` through `agent5`), not its unique worker ID. Show `worker.issue` on the card when present. Render a visible warning for `handoffStatus: "unverified"` and do not display its reported PASS gate as accepted.

- [x] **Step 3: Set five-minute polling and unavailable-feed behavior**

Change the status-fetch polling label and its `setInterval` from 30 seconds to `300000` milliseconds. Keep the separate 30-second local card repaint so heartbeat ages can cross the stale threshold between fetches. Keep the immediate initial fetch, manual Refresh, and refresh-on-visible behavior. When a request fails, retain the last good snapshot only under the existing prominent error banner, mark it as unavailable, rerender cards with working/waiting animations disabled, and show the last update age; clear that condition only after a valid response.

- [x] **Step 4: Run syntax and API-backed browser acceptance**

Run: `node --check .\agent-workflow-monitor\server.mjs`

Use the Copilot SDK browser tools with a test-only intercepted `/api/status` response; do not write fake heartbeat or handoff files into the real `.automation/runs/` directory. Verify:

1. Two reported issues both render with their own goal, acceptance counts, stage statuses, and gates.
2. A fresh working worker is in “Working now”, has its task bubble, and shows the animated coder scene.
3. A fresh waiting worker has its non-clickable bubble and role-specific idle loop.
4. A stale worker and an unverified handoff remain static and do not display a PASS gate.
5. Clicking a card opens no modal/dialog.
6. Reduced-motion mode disables coder hands, waiting sprite, screen/cursor animations.
7. The polling label and timer are five minutes; manual refresh still requests updated tracker content.
8. A failed API refresh shows the error banner and stops active animations without replacing the last snapshot with legacy or success-shaped data.

- [x] **Step 5: Verify the real monitor's truthful no-tracker state**

Open `http://127.0.0.1:4179/` and confirm the API reports tracker unavailability while no workflow-generated checkpoint block and `monitor-status.json` exist. Confirm the dashboard does not fall back to the historical example/status file and does not animate any unreported agent.

> **Live service note:** The project checkpoint has no monitor markers and `.automation/runs/` has no `monitor-status.json`. After confirming port 4179 had no listener, the updated tracker-backed server was started there. Its API now returns HTTP 503 with the missing-checkpoint reason, and the dashboard shows tracker unavailable with no issue or worker cards.

- [x] **Step 6: Review and commit only the UI change**

Run: `git diff --check`

```powershell
git add -- agent-workflow-monitor\index.html
git commit -m "feat: render workflow tracker updates in monitor" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

Do not commit generated `.automation/runs/` files, ignored status data, or unrelated changes.
