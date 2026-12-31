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
exposes no write endpoint. The dashboard fetches the latest report on initial
load, on manual refresh, when a hidden tab becomes visible, and every five
minutes.

The UI displays the reported cycle/control state, issue goal and acceptance,
stage/gate progress, accepted handoff references, and one character per
reported worker. Speech bubbles continue to show the reported current task
without click interaction. Fresh `working` workers use the animated coder
scene; fresh `waiting` workers use their role-specific idle animation. Stale,
blocked, paused, idle, and done workers remain still. Existing reduced-motion
preferences disable all animation.

Freshness is based on each worker's `updated_at`. Active reports older than ten
minutes are marked stale and cannot trigger working/waiting animations. The UI
may show the last reported task with an explicit stale label, but must not
present it as current activity.

If the checkpoint or projection is missing or malformed, the API returns an
explicit unavailable response and the UI shows a tracker error; it may retain
the last valid screen only with a prominent stale/unavailable warning. If a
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

Browser acceptance must retain the existing pixel scene, speech bubbles,
working/roster grouping, role-specific waiting animations, non-clickable
cards, and reduced-motion behavior while showing the new tracker data.
