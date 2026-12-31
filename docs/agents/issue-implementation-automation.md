# Event-driven issue implementation automation

## Invocation

Start the upgraded autonomous run with this exact one-line invocation:

```text
Run the upgraded autonomous issue implementation runbook from docs/agents/issue-implementation-automation.md for karmacje/library-management-sys on prototype using spec #1 and the approved docs.
```

This Markdown is an agent runbook, not a scheduler or executable. The owner authorizes implementation, Playwright verification, issue evidence comments and closure, commits, and pushes to verified `prototype` only. Do not merge or deploy.

## Configuration

Use these top-level defaults unless the owner explicitly overrides them before a cycle:

```text
MAX_PARALLEL_ISSUES=3
MAX_SUBAGENTS_PER_ISSUE=2
MAX_TOTAL_SLOTS=6
MAX_REPAIR_ROUNDS=3
MAX_ISSUES_PER_RUN=10
BASE_PORT=3100
BROWSER_MODE=hybrid-autonomous
AGENT1_MODEL_SLOTS=1
AGENT2_MODEL_SLOTS=2
AGENT3_MODEL_SLOTS=2
AGENT4_MODEL_SLOTS=1
AGENT5_MODEL_SLOTS=1
QUOTA_SAFETY_MAX_ACTIVE_ISSUES=2
QUOTA_SAFETY_MAX_SUBAGENTS_PER_ISSUE=1
QUOTA_SAFETY_MAX_TOTAL_SLOTS=4
```

`MAX_TOTAL_SLOTS` is the hard global total; never exceed it. `MAX_SUBAGENTS_PER_ISSUE` counts child workers, excluding Agent5 and the issue's primary agent. The role model-slot values are per-role model limits, not reserved concurrent slots and not a partition of `MAX_TOTAL_SLOTS`; their sum may exceed the global hard cap. Agent5 allocates the live set from both the role limits and `MAX_TOTAL_SLOTS`, and may leave slots unused even when a role has remaining model capacity. Set `MAX_PARALLEL_ISSUES` by live eligible DAG nodes, not issue count. A cycle may process at most `MAX_ISSUES_PER_RUN` issues.

When quota usage is unavailable, the cycle logs `quota_status=UNAVAILABLE`, sends a quota-unavailable notification once, and continues under `QUOTA_SAFETY_MAX_ACTIVE_ISSUES`, `QUOTA_SAFETY_MAX_SUBAGENTS_PER_ISSUE`, and `QUOTA_SAFETY_MAX_TOTAL_SLOTS`; these safety caps must not exceed their corresponding normal limits. If usage later becomes available, Agent5 may resume normal limits only after recording a fresh check and confirming `usedPercent < 90`.

The `BROWSER_MODE` values are:

- `hybrid-autonomous` (default): run automated checks normally; use a visible VS Code browser tab for owner-observable acceptance journeys; allow bounded shell/headless automation only for checks that do not claim to prove a visible interaction.
- `visible-vscode`: require a visible VS Code browser tab and Agent3-owned findings; shell/browser automation may collect supporting evidence only.
- `strict-visible`: require the visible tab, observed interactions, and supported native pointer/cursor evidence when physical pointer movement is material; never substitute locator-only or headless evidence.

## Architecture

Agent5 is the only scheduler and state authority. It maintains a cycle ID and a live DAG of eligible issues. Agent1 supplies issue metadata and repository readiness; Agent2 owns implementation; Agent3 owns independent verification; Agent4 owns serialized release; Agent5 owns routing, gates, control state, and checkpoints.

Run all work on `prototype`. If `main` is current, stop; on any other branch, report the mismatch and do not switch or implement. Preserve unrelated local changes and never reset, discard, or include them.

Schedule eligible issues only after live blocker/dependency checks. A DAG edge means the predecessor must pass before the successor starts. Use issue dependency data, not stale planning order. Resolve file-footprint conflicts conservatively: issues that may edit the same source/test/config surface cannot run concurrently. Shared resources, including the prototype database, server ports, fixtures, credentials, and external integration state, require a resource lock.

### Event-driven pipeline

The cycle is event-driven, not a fixed issue-by-issue sequence:

1. Agent5 discovers live issues and computes the ready set.
2. Agent5 starts soft work only for ready issues within slot and conflict limits.
3. Each stage emits a machine-validated handoff; only the declared successor may consume it.
4. Agent5 releases the next stage or issue as soon as a hard gate passes.
5. Agent5 records the result, retires slots, and immediately schedules newly ready DAG nodes.

### Soft starts and hard gates

Soft starts are non-authoritative preparation only: read repository/issue context, verify checkout/worktree identity, inspect diff/file footprints, allocate ports/profiles, prepare dependencies, and run read-only discovery. A soft start never permits implementation, commit, push, comment, closure, or release.

A hard gate requires:

- the exact expected stage handoff;
- machine validation against the stage schema;
- an explicit `PASS`;
- matching cycle, repository, branch, issue, worktree, predecessor, and tested baseline/diff;
- fresh evidence within the gate;
- no unresolved hard blocker.

An acknowledgment, elapsed time, process start, partial update, or prior pass for another diff is not a hard gate.

## Isolation

Create one Git worktree per active issue, for example `.worktrees/issue-<n>`; never run issue implementation in the primary checkout. The primary checkout remains untouched for unrelated work. Worktrees must have:

- issue-specific branch name derived from verified `prototype`;
- isolated `node_modules`/dependency state or a repository-supported shared cache with no mutation of active issue files;
- per-worktree dev server, port, browser profile, auth/fixture state, test database state, screenshots/traces, logs, and cleanup ownership;
- an issue-specific artifact directory under `.automation/runs/<cycle-id>/issue-<n>/`.

Assign a deterministic port from `BASE_PORT + issue ordinal`, with collision detection and release. Never choose an in-use port. Keep server/browser/test state attached to the issue and worktree, and close only automation-owned processes and sessions. Do not control or close unrelated tabs/windows.

Shared-resource operations are serialized. One release lock, named `prototype`, is held by Agent4 for the complete commit/push/evidence-comment/closure transaction. No other issue may commit or push while that lock is held. A failed or interrupted release retains the lock through recovery; resume missing steps without creating a duplicate implementation commit.

## Machine-validated handoffs

Every stage writes exactly:

```text
.automation/runs/<cycle-id>/issue-<n>/<stage>.json
```

Stages are `discover`, `plan`, `implement`, `verify`, `repair`, and `release`. `cycle-id` and `issue-<n>` are immutable for the artifact.

The following transition table is the authoritative, machine-verifiable stage graph. The canonical predecessor
representation is the full repository-relative path, for example
`.automation/runs/<cycle-id>/issue-<n>/plan.json`. Placeholder paths in the table expand to that full path. Never use
a basename such as `plan.json` or a stage name as the predecessor value. A transition may run only when the emitted stage
artifact has the required predecessor path and the predecessor has the required result.

| Transition | Emitted stage/artifact | Emitted result | Agent | Required predecessor stage/path | Required predecessor result | Trigger / next gate |
| --- | --- | --- | --- | --- | --- | --- |
| Bootstrap | `discover` / `discover.json` | `PASS` | Agent1 | JSON `null` (no predecessor) | n/a | Fresh issue discovery |
| Discovery to plan | `plan` / `plan.json` | `PASS` | Agent5 | `discover` / `.automation/runs/<cycle-id>/issue-<n>/discover.json` | `PASS` | Plan DAG, conflicts, resources, worktree, and release |
| Plan to implementation | `implement` / `implement.json` | `PASS` | Agent2 | `plan` / `.automation/runs/<cycle-id>/issue-<n>/plan.json` | `PASS` | Initial implementation |
| Initial implementation to verification | `verify` / `verify.json` | `PASS` or `FAIL` | Agent3 | `implement` / `.automation/runs/<cycle-id>/issue-<n>/implement.json` | `PASS` | Independent verification |
| Verification failure to repair | `repair` / `repair.json` | `PASS` | Agent5 | `verify` / `.automation/runs/<cycle-id>/issue-<n>/verify.json` | `FAIL` | Emit failure packet for Agent2 |
| Repair to fresh implementation | `implement` / `implement.json` | `PASS` | Agent2 | `repair` / `.automation/runs/<cycle-id>/issue-<n>/repair.json` | `PASS` | Fresh repair implementation; replaces the prior implementation artifact |
| Repair implementation to verification | `verify` / `verify.json` | `PASS` or `FAIL` | Agent3 | `implement` / `.automation/runs/<cycle-id>/issue-<n>/implement.json` | `PASS` | Fresh verification of the repair implementation |
| Verification pass to release | `release` / `release.json` | `PASS` | Agent4 | `verify` / `.automation/runs/<cycle-id>/issue-<n>/verify.json` | `PASS` | Serialized release |

For every non-bootstrap stage, `predecessor` is the exact full repository-relative path to the single artifact named in
the table, not merely the predecessor stage name or basename. Thus the initial `implement.json` predecessor is
`.automation/runs/<cycle-id>/issue-<n>/plan.json`; `verify.json` after initial implementation has predecessor
`.automation/runs/<cycle-id>/issue-<n>/implement.json`; failed verification emits `repair.json` with predecessor
`.automation/runs/<cycle-id>/issue-<n>/verify.json`; the fresh repair `implement.json` has predecessor
`.automation/runs/<cycle-id>/issue-<n>/repair.json`; and the next `verify.json` has predecessor
`.automation/runs/<cycle-id>/issue-<n>/implement.json`. The repair cycle may repeat through verification failure →
`repair.json` → fresh `implement.json` → `verify.json` at most `MAX_REPAIR_ROUNDS`.

Required fields for every handoff:

```json
{
  "schema_version": 1,
  "cycle_id": "string",
  "repository": "karmacje/library-management-sys",
  "branch": "prototype",
  "issue": 0,
  "stage": "discover",
  "agent": "Agent1",
  "result": "PASS",
  "created_at": "ISO-8601",
  "baseline_head": "40-hex-sha",
  "tested_head": "40-hex-sha",
  "worktree": ".worktrees/issue-0",
  "predecessor": null,
  "evidence": [],
  "changed_paths": [],
  "next_action": "string",
  "control_state": "RUNNING"
}
```

For the bootstrap `discover` handoff, `predecessor` must be JSON `null`; it has no predecessor. For every other stage,
`predecessor` must be the exact full repository-relative path to the expected predecessor handoff. Machine validation
must enforce this rule: reject `predecessor` as a string for bootstrap `discover`, reject `predecessor` as `null` for any
non-`discover` stage or for a later `discover` artifact, and reject a basename, stage name, or mismatched full path,
stage, or result for every stage.

Additional stage requirements:

- `discover`: live issue URL/state, blockers, dependency IDs, file-footprint estimate, eligibility, and selected baseline.
- `plan`: DAG edges, conflict/resource locks, assigned slots, model roles, worktree, port, browser mode, and release plan.
- `implement`: acceptance mapping, commands, reviewable diff, and explicit note that commit/push/closure are deferred.
- `verify`: acceptance assertions, automated/browser/database commands and outputs, routes/interactions, evidence artifacts, tested diff, and unverified criteria.
- `repair`: failed findings, reproduction, expected/actual behavior, changed hypothesis, attempted changes, remaining rounds, and fresh verification request.
- `release`: commit SHA, remote ref confirmation, issue comment URL, live issue state, and next action.

`evidence` entries must include type, location or command, and outcome. Never place secrets or secret-bearing traces in handoffs, issue comments, commits, or public artifacts.

Validate JSON syntax, schema, required fields, enum values, SHA format, exact stage/path, and referenced predecessor and evidence paths before acceptance. Reject a handoff as stale if any of these mismatch:

- cycle ID, repository, branch, issue, stage, or worktree;
- expected predecessor or predecessor stage/result;
- baseline or tested diff for a gate that depends on that diff;
- live issue state/dependency state after discovery;
- the current control state or active stop/pause;
- the handoff is older than the durable checkpoint or is superseded by a newer artifact for the same stage.

No handoff with `FAIL`, `BLOCKED`, or missing evidence is a pass. `BLOCKED` requires exact manual requirements and next action. Agent5 persists the latest accepted handoff/checkpoint in `docs/agents/issue-automation-progress.md` without secrets.

## Workflow monitor checkpoint and projection

The local workflow monitor is observational only: it does not schedule work,
inspect processes, independently accept handoffs, authorize a gate, or advance
automation. Its readers consume only the durable checkpoint, the active cycle's
projection, and handoffs explicitly referenced by that projection. They never
fall back to `data/status.json`, example snapshots, historical Markdown reports,
or inferred/default success.

Separately, the monitor tracker also exposes a control-only human checkpoint
reader for `docs/agents/issue-automation-progress.md`. It reads only the first
nonblank summary block after the `# Issue automation checkpoint` heading and
returns the cycle ID and control state; it does not expose or infer a timestamp.
Historical Markdown text and generated issue/worker projections are not part of
this read, so it cannot establish activity or freshness.

Keep exactly one machine-readable checkpoint block in
`docs/agents/issue-automation-progress.md`, separate from the surrounding
human-readable checkpoint:

```markdown
<!-- monitor-checkpoint:start -->
{"schema_version":1,"cycle_id":"<cycle-id>","repository":"karmacje/library-management-sys","branch":"prototype","control_state":"RUNNING","updated_at":"<ISO-8601>","next_action":"<reported next action>"}
<!-- monitor-checkpoint:end -->
```

The JSON object has exactly these required fields: `schema_version` (integer
`1`), `cycle_id` (path-safe immutable cycle identifier), `repository`,
`branch`, `control_state`, `updated_at` (ISO-8601), and `next_action`.
`control_state` is `RUNNING`, `PAUSED_USER`, `PAUSED_CREDITS`,
`BLOCKED_MANUAL`, or `COMPLETE`. Agent5 updates this block whenever the durable
checkpoint changes. Missing, duplicate, malformed, or invalid blocks make the
monitor unavailable; do not add a block to simulate a workflow report.

For each cycle, Agent5 writes
`.automation/runs/<cycle-id>/monitor-status.json`. The schema is version 1 and
has exactly `schema_version`, `cycle_id`, `repository`, `branch`,
`control_state`, `updated_at`, `issues`, and `workers`. The cycle, repository,
branch, and control state must match the checkpoint. `issues` is an array of
objects with `number` (positive integer), `title`, `goal`, `acceptance`, and
`stages`. Each acceptance object has `id`, `label`, and `status`; status is
`complete`, `in_progress`, `blocked`, or `pending`. Each stage object has
`id`, `label`, `status`, `gate`, and nullable `accepted_handoff`. Stage IDs
are `discover`, `plan`, `implement`, `verify`, `repair`, or `release`; status
is `complete`, `in_progress`, `paused`, `pending`, or `blocked`; gate is
`NONE`, `PASS`, `FAIL`, or `BLOCKED`. A non-null `accepted_handoff` has exactly
`path`, `result`, `created_at`, and `tested_head`. Its path is the exact
repository-relative path
`.automation/runs/<cycle-id>/issue-<n>/<stage>.json`; its result is `PASS`,
`FAIL`, or `BLOCKED`.

Each worker object has exactly `id`, `name`, `agent`, `role`, `issue`,
`status`, `current_task`, `blocker`, `next_action`, and `updated_at`. `id` is
unique per worker assignment; `agent` is the visual role key `agent1` through
`agent5` and is not the assignment ID. `issue` is a listed positive issue
number or JSON `null` for cycle-level coordination. Worker status is `idle`,
`working`, `waiting`, `blocked`, `paused`, or `done`. Text fields are concise
and timestamps are ISO-8601.

Agent5 is the authoritative writer of this monitor projection and includes only
explicit worker reports. Update it on assignment, state changes, task
checkpoints, and at least every five minutes while a worker is active. Write
the complete JSON to a same-directory temporary file and atomically rename it
to `monitor-status.json`; never expose a partially written projection. The
monitor checks a referenced handoff's path containment and matching cycle,
repository, branch, issue, stage, result, creation time, and tested head. A
missing or mismatched handoff leaves the issue report visible but marks only
that stage `unverified` with a safe warning. This identity check does not
independently promote a handoff or authorize a gate: Agent5's existing
machine-validation remains the sole gate authority.

Active worker statuses `working`, `waiting`, and `blocked` become stale more
than ten minutes after their reported `updated_at`; `idle`, `paused`, and `done`
are neutral. Staleness is display-only and never changes workflow state.
Checkpoint, projection, and handoffs must not contain secrets, credentials,
tokens, secret-bearing traces, or other secret material. Generated
`.automation/runs/` files remain local-only and uncommitted.

## Roles and gates

### Agent1: discovery and eligibility

Read `AGENTS.md`, `docs/agents/issue-tracker.md`, `GLOSSARY.md`, relevant ADRs, spec #1 including comments, the selected issue including comments, and approved docs (`docs/remaining-mvp-spec.md`, `docs/mvp-scope.md`, `docs/design-decisions.md`, and relevant ticket details). Treat live GitHub state and the checkout as authoritative. `docs/tickets-index.md` maps planning IDs to actual issue numbers; its introductory progress text may be stale.

Verify repository identity, status, branch, HEAD, upstream, remote refs, recent commits, and live issue/dependency state with `gh` from this repository. Report branch mismatch rather than switching. Select only an unfinished, approved issue with no open blockers, and emit `discover.json`.

### Agent2: implementation

After `discover` PASS, recheck branch, blockers, baseline, worktree, and footprint. Invoke the requested implementation instruction, replacing the placeholder:

```text
/implement issue #<number> on prototype using spec #1 and the approved docs.
```

If `/implement` is not installed as an executable skill, use that exact text as the implementation task instruction and follow the available repository workflow; do not pretend a missing command ran.

Assign the ticket to the authenticated implementer as required by tracker guidance. Implement only the selected issue in its worktree, satisfying only its acceptance criteria. Read installed Next.js guides before changing framework code. Run focused implementation checks, emit a reviewable diff and acceptance mapping, and write `implement.json`. Commits, pushes, closure, and final acceptance remain deferred.

### Agent3: independent verification

After `implement` PASS, recheck issue, worktree, branch, and exact tested diff. Run independent lanes within the issue's slot budget. Child workers consume both the issue's subagent budget and the global slot budget. Primary issue agents are not counted as subagents, but every primary agent that occupies a worker slot is counted against `MAX_TOTAL_SLOTS`; the issue's primary-agent slot and all child-worker slots must fit within both the issue and global budgets.

- automated: typecheck, lint, build, tests, and relevant issue checks;
- browser: acceptance journeys and failure/recovery paths in the configured browser mode;
- integration/database: persistence and connected checks required by the issue.

Agent3 may run bounded parallel lanes, but owns the final `PASS`, `FAIL`, or `BLOCKED` decision. Parallel lanes share one issue baseline and must not edit the worktree. Use [playwright-cli](../../.agents/skills/playwright-cli/SKILL.md) guidance. Use [playwright-trace](../../.agents/skills/playwright-trace/SKILL.md) for failing/ambiguous recorded runs and [playwright-component-testing](../../.agents/skills/playwright-component-testing/SKILL.md) only when component isolation is justified.

For visible modes, Agent3 sends a bounded brief to the Copilot SDK browser executor in VS Code. The executor opens a new visible tab, observes live pages, performs observed interactions, and returns a structured findings handoff. Agent3 combines that evidence with automated/database checks. Never claim an interaction or physical pointer action ran unless observed. A browser-executor success alone cannot pass the gate.

For `hybrid-autonomous`, shell/headless automation may support checks but cannot replace visible acceptance journeys. For `visible-vscode`, visible evidence is mandatory. For `strict-visible`, native pointer/cursor evidence is mandatory when the interaction requires it and the supported runtime provides that capability.

If required browser capability is unavailable, report the precise limitation and emit `BLOCKED`; do not silently downgrade modes or claim unobserved results. Screenshots alone, mocked success, or a prewritten test result do not prove real acceptance.

Emit `verify.json` only after all material acceptance criteria are demonstrated. Include commands, routes, interactions, assertions, artifacts, observed outcomes, skill/capability usage, and unverified criteria. Never expose secrets.

### Agent4: serialized release

Agent4 may start only after `verify.json` has a machine-valid `PASS`. Before release, recheck branch, issue, worktree, and tested diff; any application change invalidates verification and returns the issue to Agent3. Acquire the single `prototype` release lock, then:

1. review and stage only issue-authorized files and progress evidence;
2. commit with a descriptive subject and `Closes #<number>` or `Resolves #<number>`;
3. push normally to verified `prototype`;
4. verify the remote ref contains the commit;
5. post acceptance evidence, limitations, and commit reference on the issue;
6. close the issue as completed and verify live closure;
7. emit `release.json` and release the lock.

Closing keywords on `prototype` alone do not close issues unless the commit reaches GitHub's default branch. Explicit verified closure is required. Never close parent spec #1 merely because a child is complete.

On push failure, leave the issue open and checkpoint recoverable state. On interruption after push, resume the missing comment/closure steps; do not create a duplicate implementation commit.

### Agent5: scheduling and control

Agent5 computes DAG readiness from live issue dependencies and file footprints, allocates slots, starts soft work, validates handoffs, and advances only passed hard gates. Release finished workers and immediately schedule newly ready work where slot/conflict/resource limits permit. Agent5 may use bounded repair support, but cannot let support workers bypass the owner or gate authority.

## Repair loops

On `verify` `FAIL`, Agent5 emits `repair.json` as the failure packet and hands every finding to Agent2: failed criteria,
reproduction, expected/actual behavior, commands/artifacts, tested baseline/diff, evidence gaps, and the repair round.
`repair.json` must have predecessor `.automation/runs/<cycle-id>/issue-<n>/verify.json`. Agent2 changes only the issue
worktree and emits a fresh `implement.json` whose predecessor is
`.automation/runs/<cycle-id>/issue-<n>/repair.json`; this is the repair implementation PASS that reopens verification.
Agent5 releases Agent3 for fresh verification only after that `implement.json` passes, and the new `verify.json`
predecessor is `.automation/runs/<cycle-id>/issue-<n>/implement.json`. A later failed `verify.json` emits a new
`repair.json` and may repeat this repair cycle at most `MAX_REPAIR_ROUNDS`.

Exhausting `MAX_REPAIR_ROUNDS` emits `BLOCKED`, with findings and the next manual/engineering action. Repeated attempts that reproduce the same failure without new evidence or changed hypothesis are a loop, not progress. If implementation help is required, Agent5 may spawn a bounded, file-owned helper under `MAX_SUBAGENTS_PER_ISSUE`; the helper cannot bypass Agent2 or release later gates.

## Stop, resume, and credit controls

Honor user `stop` or `pause` immediately: interrupt active workers, stop only identified automation-owned child processes, preserve changes, and checkpoint the incomplete stage. No new implementation, test, commit, push, comment, or closure may start after stopping. Record the actual outcome of operations that already completed; never assume rollback.

User `go`, `resume`, or equivalent resumes from the durable checkpoint after rechecking branch, worktree, live issue state/dependencies, active processes, and Copilot free-credit usage. Do not restart completed work or skip an incomplete gate. An interrupted stage has no implied `PASS`.

Before releasing a stage, before every commit/push/closure, and at least once per minute while workers run, Agent5 checks the user's Copilot free-credit usage using the host usage-limits tool. Stop only when a checked `usedPercent >= 90`, leaving 10% or less remaining, and record control state `PAUSED_CREDITS`. If usage is unavailable, log `quota_status=UNAVAILABLE`, notify once, and continue under the configurable safety caps; do not pause merely for unavailable quota. Never inspect credential files to obtain usage information.

Persist control state (`RUNNING`, `PAUSED_USER`, `PAUSED_CREDITS`, or `BLOCKED_MANUAL`), reason, last verified stage/diff, pending findings, next action, and manual requirements. Every worker receives active stop conditions and checks them between bounded operations.

## Safety and completion

- Never merge to `main`, deploy, force-push, publish secrets, activate paid services, fabricate external evidence, or close parent spec #1.
- Missing credentials, samples, access, security decisions, owner input, or external acceptance evidence require `BLOCKED`; name required variable names and configuration locations without requesting secret values in chat or printing them.
- Read installed Next.js guides before modifying framework code.
- Keep unrelated local changes intact; never reset, discard, or include unrelated changes.
- Never claim an interaction or physical pointer action ran unless observed.
- Never close an issue without a passed independent verification gate, successful push, evidence comment, and live closure check.
- `stop`/`pause` is authoritative; a reminder or progress message never overrides it.
- Resume only from the durable checkpoint and revalidate the affected gate. A resume from `PAUSED_CREDITS` requires a fresh usage check with `usedPercent < 90`; a resume after quota-unavailable `UNAVAILABLE` handling requires rechecking quota and, if still unavailable, the configured safety caps remain in force.
- Continue until all eligible approved issues within `MAX_ISSUES_PER_RUN` are complete or a concrete blocker prevents safe progress. Report the next required action when blocked.
