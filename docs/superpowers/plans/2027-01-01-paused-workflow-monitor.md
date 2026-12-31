# Paused Workflow Monitor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show the current paused control state and five static character placeholders when worker reports are unavailable, without inventing active work.

**Architecture:** Keep `GET /api/status` strict for generated issues and worker reports. Add a separate read-only control-state reader and endpoint for the current human-readable checkpoint summary; the dashboard uses it only when the generated status is unavailable. Static characters have no assignment or task, and animation requires `RUNNING` plus a fresh explicit worker report.

**Tech Stack:** Node.js built-in filesystem, HTTP, and `node:test`; vanilla HTML/CSS/JavaScript; Copilot SDK browser tools.

**Spec:** `docs/superpowers/specs/2027-01-01-workflow-monitor-trackers-design.md`

## Global Constraints

- `GET /api/status` remains strict and returns an unavailable response when the marked checkpoint or projection is missing or malformed.
- The control-state reader extracts only the cycle ID and recognized control state from the first human-readable summary block; it does not infer workers, issues, tasks, stages, or activity.
- Checkpoint-only state is labeled `human_checkpoint` and has no freshness timestamp.
- A valid generated projection takes precedence over checkpoint-only state.
- Static roster placeholders have no assignment, task, or worker status; they never assert that an agent is active.
- Working and waiting animations require `controlState === "RUNNING"` and a fresh explicit worker report.
- Keep all reads local and read-only. Do not create or edit real checkpoint markers, `.automation/runs/` projections, or handoff files.
- Keep issue #9 in `PAUSED_USER`; do not resume issue work, commit issue changes, push, create a PR, deploy, or close an issue.
- Preserve unrelated worktree changes and the existing monitor server; restart only the server process started by this task after implementation.

---

### Task 1: Parse checkpoint-only control state

**Files:**
- Modify: `agent-workflow-monitor/tracker-store.mjs`
- Modify: `agent-workflow-monitor/tracker-store.test.mjs`
- Modify: `docs/agents/issue-implementation-automation.md`
- Modify: `.automation/README.md`

**Interfaces:**
- Produces `readCheckpointControlState(repositoryRoot)`.
- Returns exactly `{ schemaVersion: 1, cycleId, controlState, source: "human_checkpoint" }`.
- It does not return `updatedAt`; consumers must label the state as untimestamped.
- The parser reads only the first consecutive nonblank summary block after `# Issue automation checkpoint`, requiring exactly one path-safe `- Cycle: \`<cycle-id>\`` and one allowed `- Control state: \`<state>\`` line.

- [ ] **Step 1: Add failing tests for current-summary parsing**

In `tracker-store.test.mjs`, add a helper that writes a human-readable summary without machine markers:

```js
function humanCheckpointText(controlState = "PAUSED_USER") {
  return [
    "# Issue automation checkpoint",
    "",
    "- Cycle: `monitor-test`. Repository: `karmacje/library-management-sys`.",
    `- Control state: \`${controlState}\` pending the next authorized action.`,
    "",
    "## Historical notes",
    "- Control state: `RUNNING`",
    "",
  ].join("\n");
}
```

Add this temporary-root fixture and baseline test:

```js
async function createHumanCheckpointFixture(t, text = humanCheckpointText()) {
  const root = await mkdtemp(path.join(tmpdir(), "workflow-control-"));
  t.after(() => rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 20 }));
  const checkpointPath = path.join(root, "docs", "agents", "issue-automation-progress.md");
  await mkdir(path.dirname(checkpointPath), { recursive: true });
  await writeFile(checkpointPath, text, "utf8");
  return root;
}

test("reads the current human checkpoint state without using history", async (t) => {
  const root = await createHumanCheckpointFixture(t);
  assert.deepEqual(await readCheckpointControlState(root), {
    schemaVersion: 1,
    cycleId: "monitor-test",
    controlState: "PAUSED_USER",
    source: "human_checkpoint",
  });
});
```

Add separate rejection cases for absent cycle/state lines, duplicate current
cycle/state lines, an unsupported state, and an unsafe cycle ID. Keep the
historical `RUNNING` line after the blank line so the baseline test proves
history is ignored.

- [ ] **Step 2: Run the new tests and observe the expected failure**

Run: `node --test .\agent-workflow-monitor\tracker-store.test.mjs`

Expected: the new tests fail because `readCheckpointControlState` is not exported.

- [ ] **Step 3: Implement the fixed-path summary reader**

Export `readCheckpointControlState(repositoryRoot)` from `tracker-store.mjs`. Reuse the reader's fixed checkpoint path and real-path containment checks. Validate the exact heading, first summary block, one cycle line, one control-state line, the existing cycle-ID rule, and the existing `CONTROL_STATES` set. Do not search past the first blank line or return freeform reason text.

Inside `readCheckpointControlState(repositoryRoot)`, resolve and validate the
fixed checkpoint path with the existing realpath helpers, then read it with
`const text = await readFile(checkpointPath, "utf8")`. Select only the first
nonblank block after the heading:

```js
const source = text.startsWith("\uFEFF") ? text.slice(1) : text;
const lines = source.split(/\r?\n/);
const headingIndex = lines.findIndex((line) => line.trim() !== "");
if (headingIndex < 0 || lines[headingIndex] !== "# Issue automation checkpoint") {
  throw new TypeError("Checkpoint summary heading is invalid.");
}
let index = headingIndex + 1;
while (index < lines.length && lines[index].trim() === "") index += 1;
const summary = [];
while (index < lines.length && lines[index].trim() !== "") summary.push(lines[index++]);
const cycleLines = summary.filter((line) => line.startsWith("- Cycle: "));
const stateLines = summary.filter((line) => line.startsWith("- Control state: "));
if (cycleLines.length !== 1 || stateLines.length !== 1) {
  throw new TypeError("Checkpoint summary must contain one cycle and control state.");
}
const cycleMatch = /^- Cycle: `([^`]+)`(?:[. ].*)?$/.exec(cycleLines[0]);
const stateMatch = /^- Control state: `([A-Z_]+)`(?:\s|$)/.exec(stateLines[0]);
if (!cycleMatch || !stateMatch) throw new TypeError("Checkpoint summary is invalid.");
const cycleId = requireCycleId(cycleMatch[1]);
const controlState = requireEnum(stateMatch[1], CONTROL_STATES, "control_state");
return { schemaVersion: 1, cycleId, controlState, source: "human_checkpoint" };
```

Use the existing imported `readFile`, `realpath`, and path helpers. Preserve
their bounded `TypeError` messages and do not catch unrelated programming
errors.

- [ ] **Step 4: Run tracker tests and update the contract docs**

Run: `node --test .\agent-workflow-monitor\tracker-store.test.mjs`

Expected: all tracker tests pass. Update the monitor section in the runbook and `.automation/README.md` to distinguish the control-only human checkpoint read from generated issue/worker projections and to state that it has no timestamp and cannot establish activity.

- [ ] **Step 5: Commit Task 1 files**

```powershell
git add -- agent-workflow-monitor\tracker-store.mjs agent-workflow-monitor\tracker-store.test.mjs docs\agents\issue-implementation-automation.md .automation\README.md
git commit -m "feat: read paused monitor control state" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

---

### Task 2: Expose the control-only API

**Files:**
- Modify: `agent-workflow-monitor/server.mjs`
- Modify: `agent-workflow-monitor/server.test.mjs`
- Modify: `agent-workflow-monitor/README.md`

**Interfaces:**
- Adds `GET /api/control-state`.
- A valid response is `{ schemaVersion: 1, cycleId, controlState, source: "human_checkpoint" }`.
- Invalid or missing current checkpoint summary returns HTTP `503` with a safe JSON error.
- The route uses the existing loopback binding, Host/Origin checks, GET-only policy, and no-cache security headers. It accepts no request path or body.

- [ ] **Step 1: Add failing endpoint tests**

Extend the existing temporary repository fixture in `server.test.mjs` with the human-readable summary from Task 1. Add tests that:
- Add `createControlStateFixture(t)` beside `createTrackerFixture(t)`; it writes only a checkpoint with the human-readable summary and creates no machine markers or projection.
- A checkpoint with no machine markers returns HTTP `200` from `/api/control-state` and the exact response shape above.
- An absent or invalid current summary returns HTTP `503` and a nonempty safe error.
- Unexpected Host/Origin and non-GET requests remain rejected on the new route.
- `/api/status` remains HTTP `503` for a missing machine-readable block or projection.

Assert the successful response exactly:

```js
const response = await fetch(`${baseUrl}/api/control-state`);
assert.equal(response.status, 200);
assert.deepEqual(await response.json(), {
  schemaVersion: 1,
  cycleId: "monitor-server-test",
  controlState: "PAUSED_USER",
  source: "human_checkpoint",
});
```

- [ ] **Step 2: Run server tests and confirm the endpoint is missing**

Run: `node --test .\agent-workflow-monitor\server.test.mjs`

Expected: the new route tests fail because `/api/control-state` is not in the server's fixed route allowlist.

- [ ] **Step 3: Add the read-only route**

Import `readCheckpointControlState`. Add `/api/control-state` to the exact allowed paths and route it through the same request guards as `/api/status`. Return only the helper's validated fields; keep `/api/status` unchanged.

```js
if (requestPath === "/api/control-state") {
  try {
    sendJson(res, 200, await readCheckpointControlState(repositoryRoot));
  } catch (error) {
    const message = error instanceof TypeError
      ? error.message
      : "Checkpoint control state is unavailable.";
    sendJson(res, 503, { error: message });
  }
  return;
}
```

- [ ] **Step 4: Verify API tests and document the route**

Run: `node --test .\agent-workflow-monitor\tracker-store.test.mjs .\agent-workflow-monitor\server.test.mjs`

Expected: all tracker and server tests pass. Document that the new route reports only the untimestamped control state and never supplies issue or worker data.

- [ ] **Step 5: Commit Task 2 files**

```powershell
git add -- agent-workflow-monitor\server.mjs agent-workflow-monitor\server.test.mjs agent-workflow-monitor\README.md
git commit -m "feat: expose checkpoint control state" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

---

### Task 3: Render paused state and static character roster

**Files:**
- Modify: `agent-workflow-monitor/index.html`
- Modify: `agent-workflow-monitor/README.md`
- Create: `agent-workflow-monitor/dashboard.test.mjs`

**Interfaces:**
- A successful `/api/status` response supplies the control state and explicit worker reports.
- Only after `/api/status` is unavailable does the page request `/api/control-state`.
- If no worker reports exist, show the five fixed role characters with `No active report` status and a bubble saying no task report is available.
- A valid generated status takes precedence over checkpoint-only state.

- [ ] **Step 1: Verify the current paused state fails the desired browser check**

In `dashboard.test.mjs`, launch the local monitor server on an ephemeral
loopback port and a Playwright Chromium page. Intercept `/api/status` as
`503` and `/api/control-state` as a valid checkpoint-only `PAUSED_USER`
response. Assert the desired result: five static role cards, a visible
`PAUSED_USER` state, and no active animation. Run this test before changing
`index.html` and confirm it fails because the current page shows no cards and
`Unavailable`. Keep the interception inside the test and do not create or
modify tracker files.

Add browser cases for the static fallback roster, fresh `RUNNING` working and
waiting workers, fresh workers under `PAUSED_USER`, stale workers, and an
unavailable control-state response. Also test a valid `RUNNING` report followed
by a failed status refresh and checkpoint-only `PAUSED_USER`: retain the last
good issue/worker display under an unavailable warning, show the checkpoint
state, and suppress animation. Verify placeholder cards have no worker IDs,
issue assignments, task claims, or active status, and that reduced-motion
removes animation. Keep test data intercepted; do not write it to the repository.

- [ ] **Step 2: Implement checkpoint-state display and static placeholders**

Add each fixed role's name and role label to the existing `roles` data. On `/api/status` failure, request `/api/control-state`; if valid, show its cycle and control state with a visible `human_checkpoint · timestamp unavailable` label. If no worker projection exists or its `workers` array is empty, render five static role cards with no assignment IDs, issue numbers, tasks, or worker statuses. Set each bubble to `No active task report.` Do not label a placeholder as working or waiting.

When retaining last-good issue/worker content after a failed refresh, use the
newly read checkpoint control state for the visible control label and animation
gate. Keep last-good issue/worker content under the unavailable banner; do not
claim it is current.

Update the Dashboard section in `agent-workflow-monitor/README.md` to explain
that the five no-report characters are static placeholders, not worker
assignments, and that checkpoint-only control state is untimestamped and
contains no issue or worker data.

- [ ] **Step 3: Gate animation on global workflow state**

Require all of these before adding `is-working` or `is-waiting` classes:
1. The generated status is valid and available.
2. `controlState === "RUNNING"`.
3. The explicit worker status matches `working` or `waiting`.
4. The worker heartbeat is no older than the existing ten-minute threshold.

When global state is paused, blocked, complete, unavailable, or unknown, render all reported workers statically. Preserve reduced-motion behavior and the existing working/waiting visuals when the requirements above are met.

The two active-state checks must use the generated snapshot, not the
checkpoint-only control value:

```js
const canAnimate = !feedUnavailable &&
  currentSnapshot?.controlState === "RUNNING" &&
  !workerIsStale(worker, now);
const isWorking = canAnimate && worker.status === "working";
const isWaiting = canAnimate && worker.status === "waiting";
```

- [ ] **Step 4: Verify paused, active, and failed-feed browser behavior**

Use the visible Copilot SDK browser with the real repository state first:
- The checkpoint-only route reports `PAUSED_USER`.
- The dashboard shows five static characters, the pause state, and no fabricated tasks or active workers.
- No coder or waiting animation class is present.

Then run the automated `dashboard.test.mjs` browser checks with test-only
intercepted API responses:
- A `RUNNING` response with fresh explicit working and waiting workers shows the coder and role-specific waiting animations.
- A `PAUSED_USER` response with a fresh worker still suppresses both animations.
- A stale worker and a failed `/api/control-state` response do not trigger animations or fabricate a pause state.

Finally verify no character opens a modal, the network poll remains five minutes, and reduced motion still disables animation. Do not write mocked data to the repository.

- [ ] **Step 5: Run focused checks and commit Task 3**

Run:

```powershell
node --test .\agent-workflow-monitor\tracker-store.test.mjs .\agent-workflow-monitor\server.test.mjs
node --test .\agent-workflow-monitor\dashboard.test.mjs
node --check .\agent-workflow-monitor\server.mjs
git diff --check
```

Parse the inline dashboard script with Node, inspect the exact diff, and restart only the monitor server started by this task on port 4179. Confirm the real browser page reports `PAUSED_USER`, five static no-report characters, and no active animation.

```powershell
git add -- agent-workflow-monitor\index.html agent-workflow-monitor\README.md agent-workflow-monitor\dashboard.test.mjs
git commit -m "feat: show paused monitor roster" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

Do not modify issue #9 worktree contents or generated tracker files.
