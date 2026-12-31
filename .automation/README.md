# Issue automation local artifacts

This directory is local-only run state for the event-driven issue automation
described in [`docs/agents/issue-implementation-automation.md`](../docs/agents/issue-implementation-automation.md).
The runbook is the source of truth for its lifecycle, stage transitions, gates,
handoff schema, and monitor tracker contract.

Each run creates an immutable cycle and issue-specific artifact directory:

```text
.automation/runs/<cycle-id>/issue-<n>/
```

The cycle root also contains Agent5's atomically written workflow-monitor
projection:

```text
.automation/runs/<cycle-id>/monitor-status.json
```

It contains only explicit issue and worker reports. Agent5 updates it on
assignments, state changes, task checkpoints, and at least every five minutes
while a worker is active. The monitor reads the cycle-root projection alongside
the single marked durable checkpoint block in
`docs/agents/issue-automation-progress.md`; it does not infer activity or
advance gates. A mismatched or missing handoff is displayed as unverified.

The monitor has a separate control-only read of the human checkpoint in
`docs/agents/issue-automation-progress.md`: it validates the first summary block
after `# Issue automation checkpoint` and reports only the cycle ID and control
state. It does not read generated issue/worker projections or historical
Markdown, has no timestamp, and cannot establish activity or freshness.

Within that directory, each stage writes exactly one JSON handoff at:

```text
.automation/runs/<cycle-id>/issue-<n>/<stage>.json
```

Stages are `discover`, `plan`, `implement`, `verify`, `repair`, and `release`.
The successor stage consumes only the machine-validated predecessor handoff
specified by the runbook. Stale, superseded, malformed, or mismatched handoffs
must not advance a gate. Retain the latest accepted handoff/checkpoint while
needed for recovery and auditing, then remove run artifacts according to the
runbook or repository cleanup policy.

Never place secrets, credentials, tokens, secret-bearing traces, or secret
material in handoffs, issue comments, commits, or public artifacts. Redact or
exclude sensitive values before persisting evidence.

Generated run state under `.automation/runs/` and the root `.worktrees/` directory
are ignored as local-only state, including `monitor-status.json`; do not create
or commit sample/seed run data. This `.automation/README.md` is the trackable
exception; do not commit generated runs or worktree contents.
