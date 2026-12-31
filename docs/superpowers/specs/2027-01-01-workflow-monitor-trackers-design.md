# Workflow Monitor Tracker Integration Design

## Purpose

Make the local workflow monitor reflect the repository's automation trackers
instead of a separately maintained dashboard snapshot. Preserve the existing
pixel-art characters, non-clickable chat bubbles, working/waiting animations,
and reduced-motion behavior.

The monitor is an observational view. It does not schedule agents, run work,
inspect processes, validate release authorization, or advance automation gates.

## Sources of truth

The monitor reads three workflow-owned sources:

1. `docs/agents/issue-automation-progress.md` remains the durable checkpoint.
   Add exactly one block delimited by
   `<!-- monitor-checkpoint:start -->` and
   `<!-- monitor-checkpoint:end -->`. The content between the markers is one
   JSON object with `schema_version: 1`, `cycle_id`, `repository`, `branch`,
   `control_state`, `updated_at`, and `next_action`. Agent5 updates it whenever
   the durable checkpoint changes. Missing, duplicate, or invalid blocks are
   errors.
2. `.automation/runs/<cycle-id>/monitor-status.json` is a generated, atomic
   projection of current worker reports and accepted issue progress. It
   includes issue goals, acceptance statuses, stage statuses/gates, and
   references to the handoffs Agent5 has accepted.
3. The referenced
   `.automation/runs/<cycle-id>/issue-<n>/<stage>.json` files remain the
   immutable evidence for those accepted stage reports.

Agent5 is the authoritative writer of the monitor projection. It records only
explicit worker reports, updating on assignment, state changes, task
checkpoints, and at least every five minutes while a worker is active. The
projection includes worker identity/name, role, issue, status, current task,
blocker, next action, and `updated_at`. It may include multiple workers for a
role when issues or helper slots run in parallel.

For control-state visibility only, the server also reads the current
human-readable checkpoint summary in
`docs/agents/issue-automation-progress.md`. It reads only the cycle ID and
recognized `Control state` value from the initial summary block; it does not
parse historical entries or derive issue, stage, worker, task, or activity
data. This checkpoint-only state is labeled with its source and has no
freshness timestamp. It is not a substitute for the marked machine-readable
block or the generated projection.

The initial summary block is the first consecutive nonblank block after the
`# Issue automation checkpoint` heading. The reader requires exactly one
`- Cycle: \`<cycle-id>\`` line and exactly one
`- Control state: \`<state>\`` line in that block. The cycle ID must pass the
same path-safe validation as the machine-readable checkpoint, and the state
must be one of the control-state enum values above. Missing, duplicate, or
invalid values make only the control-state response unavailable; the reader
never searches later checkpoint history for a substitute.

The projection has `schema_version: 1`, `cycle_id`, `repository`, `branch`,
`control_state`, `updated_at`, `issues`, and `workers`. `control_state` is one
of `RUNNING`, `PAUSED_USER`, `PAUSED_CREDITS`, `BLOCKED_MANUAL`, or `COMPLETE`.
Each issue has a positive `number`, `title`, `goal`, `acceptance`, and
`stages`. Acceptance entries contain `id`, `label`, and `status` (`complete`,
`in_progress`, `blocked`, or `pending`). Stage entries contain `id`, `label`,
`status` (`complete`, `in_progress`, `paused`, `pending`, or `blocked`),
`gate` (`NONE`, `PASS`, `FAIL`, or `BLOCKED`), and a nullable
accepted-handoff reference containing its exact repository-relative path,
result, `created_at`, and `tested_head`.

Worker entries contain a unique `id`, `name`, `agent`, `role`, nullable issue
number, `status` (`idle`, `working`, `waiting`, `blocked`, `paused`, or
`done`), `current_task`, `blocker`, `next_action`, and `updated_at`. All
timestamps are ISO-8601. The checkpoint and projection must match on cycle,
repository, branch, and control state. Worker issue numbers must refer to a
listed issue or be null for cycle-level coordination.

Each non-null handoff reference must be inside the matching
`.automation/runs/<cycle-id>/issue-<n>/` directory and match the reported
cycle, repository, branch, issue, stage, result, creation time, and tested
head. Agent5's existing handoff validation remains the authority for gate
acceptance; the monitor only checks identity and displays the accepted
projection. A handoff reference that fails these checks makes only that stage
unverified and displays a warning; it cannot show a successful gate. The
monitor must never independently promote a handoff or authorize a gate.

## Runtime and display behavior

The loopback Node server reads the checkpoint, projection, and referenced
handoffs from the repository root. It accepts no arbitrary file paths and
exposes no write endpoint. `GET /api/status` remains strict and returns an
explicit unavailable response when the marked checkpoint or projection is
missing or malformed. A separate read-only `GET /api/control-state` returns
`schemaVersion: 1`, the recognized `cycleId` and `controlState`, and the
constant source `human_checkpoint` from the current human-readable checkpoint
summary. It includes no freshness timestamp and returns HTTP 503 when no valid
current control state can be read. It does not return or infer worker or issue
data. Both endpoints retain the same loopback, Host/Origin, GET-only, and
no-cache protections.

When `/api/status` returns tracker-unavailable, the dashboard also requests
`/api/control-state` as part of the same initial, manual, visibility, and
five-minute refresh lifecycle. Other status data remains unavailable until a
valid generated projection arrives.

The UI displays the reported cycle/control state, issue goal and acceptance,
stage/gate progress, accepted handoff references, and one character per
reported worker. If no worker projection is available or its `workers` array
is empty, the UI shows the five known role characters as a static roster
labeled “No active report”; these placeholders have no assignment, task, or
worker status. Speech bubbles show that no task report is available and remain
non-interactive. A recognized checkpoint-only control state is labeled as
checkpoint data with freshness unknown. A valid generated projection takes
precedence.

Fresh `working` workers use the animated coder scene and fresh `waiting`
workers use their role-specific idle animation only when the control state is
`RUNNING`. Any paused, blocked, or complete control state suppresses active
animations, including when a recent worker report still says `working` or
`waiting`. Stale, blocked, paused, idle, and done workers remain still.
Existing reduced-motion preferences disable all animation.

Freshness is based on each worker's `updated_at`. Active reports older than ten
minutes are marked stale and cannot trigger working/waiting animations. The UI
may show the last reported task with an explicit stale label, but must not
present it as current activity.

If the checkpoint or projection is missing or malformed, the API returns an
explicit unavailable response and the UI shows a tracker error. The separate
control-state response may still show a recognized value from the current
human-readable checkpoint summary, clearly labeled as untimestamped
checkpoint data; the UI must not treat it as a worker report or a successful
status snapshot. It may retain the last valid screen only with a prominent
stale/unavailable warning. If a
referenced handoff is missing, malformed, stale, or mismatched, only its stage
is unverified and visibly warned. The monitor does not fall back to
`data/status.json`, the example snapshot, historical Markdown reports, or a
success-shaped default. No report means no assertion that an agent is active.

## Privacy and safety

All reads remain local and read-only. The monitor binds only to loopback and
must resolve tracker paths within the repository's approved tracker
directories. It does not inspect process lists, private reasoning, credentials,
traces, cover bytes, or external services. The workflow must not put secrets in
the checkpoint, projection, or handoffs.

Retire the manual `data/status.json` publishing path as a data source. Remove
or clearly deprecate its publisher/example so future workflow runs do not
require duplicate status entry. Preserve any existing ignored local snapshot
without reading or deleting it.

## Workflow contract updates

Update `docs/agents/issue-implementation-automation.md` and `.automation/README.md`
to define the checkpoint block and `monitor-status.json` schema, atomic update
behavior, worker-report cadence, accepted-handoff references, freshness
semantics, and secret exclusions. The projection is written through a
same-directory temporary file followed by an atomic rename. Keep generated run
directories ignored and uncommitted.

## Verification

Focused automated tests must cover:

- valid checkpoint, worker, issue, stage, and handoff-reference parsing;
- rejection of malformed data, mismatched cycle/repository/branch/issue,
  handoff paths outside their issue directory, and mismatched handoff
  identity/result;
- fresh versus stale worker status and the rule that stale workers do not
  animate;
- missing tracker files returning an explicit unavailable/error state without
  a fallback to the legacy snapshot;
- API refreshes reading updated project tracker content.
- control-state-only parsing from the current checkpoint summary, with no
  historical-line or worker-state inference;
- paused control state remaining visible without a generated projection, while
  static roster placeholders never claim active worker reports;
- suppression of working and waiting animations whenever global control state
  is not `RUNNING`, even if an explicit worker timestamp is fresh.

Browser acceptance must retain the existing pixel scene, speech bubbles,
working/roster grouping, role-specific waiting animations, non-clickable
cards, and reduced-motion behavior while showing the new tracker data.
