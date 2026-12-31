# Issue automation local artifacts

This directory is local-only run state for the event-driven issue automation
described in [`docs/agents/issue-implementation-automation.md`](../docs/agents/issue-implementation-automation.md).
The runbook is the source of truth for its lifecycle, stage transitions, gates,
and handoff schema.

Each run creates an immutable cycle and issue-specific artifact directory:

```text
.automation/runs/<cycle-id>/issue-<n>/
```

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
are ignored as local-only state. This `.automation/README.md` is the trackable
exception; do not commit generated runs or worktree contents.
