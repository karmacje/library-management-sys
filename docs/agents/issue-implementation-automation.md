# Sequential issue implementation automation

## Invocation

Read this file and resume the approved MVP issues in `karmacje/library-management-sys`. Agent5 coordinates Agent1 through Agent4 strictly in sequence. This Markdown is an agent runbook; it does not install a scheduler or run by itself.

The owner authorizes implementation, Playwright verification, issue evidence comments and closure, commits, and pushes to the verified `prototype` branch. Do not merge or deploy. This instruction supersedes the older review-before-commit example in `docs/matt-workflow-guide.md` for this workflow.

## Requirements

- Read `AGENTS.md`, `docs/agents/issue-tracker.md`, `GLOSSARY.md`, relevant ADRs, spec #1 including comments, the selected issue including comments, and the approved docs (`docs/remaining-mvp-spec.md`, `docs/mvp-scope.md`, `docs/design-decisions.md`, and relevant ticket details).
- Treat live GitHub state and the checkout as authoritative. `docs/tickets-index.md` maps planning IDs to actual issue numbers; its introductory progress text may be stale. Spec #1 is the parent, not ticket T01.
- Start only one issue at a time, with all blocking issues completed. Resume unfinished work before selecting a new issue in approved ticket order.
- Keep unrelated local changes intact. Never reset, discard, or include unrelated changes in a commit. Never force-push.
- Do not publish secrets, activate paid services, or invent missing external verification. Record missing credentials, samples, access, or acceptance evidence as blockers.

## Agent5: coordinator

Spawn or reactivate only the agent whose preceding gate has passed. Await each agent's explicit final handoff before releasing its successor. An acknowledgment, elapsed time, process start, or partial update is not a passed gate. With four concurrent slots, release finished workers or reuse them; all four workers need not run simultaneously.

Each handoff records cycle ID, repository, branch, issue, baseline HEAD, result (`PASS`, `FAIL`, or `BLOCKED`), evidence, changed paths, and next permitted action. Reject stale handoffs from a different issue, branch, or cycle. Persist the latest checkpoint in `docs/agents/issue-automation-progress.md` without secrets.

## Failure resolution and escalation

1. When Agent3 returns a final `FAIL`, Agent5 hands all verification findings back to Agent2: failed acceptance criteria, reproduction steps, expected/actual behavior, commands and artifacts, tested baseline/diff, and unresolved evidence gaps. Agent4 remains waiting.
2. Agent2 addresses those findings and sends a new final implementation handoff. Only after Agent2's new `PASS` does Agent5 release Agent3 for fresh verification. Repeat this repair/verification cycle until Agent3 returns `PASS`; a previous pass for a different diff is invalid.
3. Any agent that is stuck must stop its current attempt and hand off to Agent5 why it is stuck, approaches tried, evidence, outstanding work, and recommended next action. Repeated attempts that reproduce the same failure without new evidence or a changed hypothesis constitute a loop; do not repeat indefinitely.
4. For an engineering problem that Agent2 cannot resolve and that requires no manual intervention, Agent5 may spawn Agent2.1 to help Agent2. Give it a bounded investigation and explicit file ownership to prevent conflicting edits. Agent2 owns integration, evaluates the help, and decides whether its new implementation handoff is `PASS`. Agent2.1 cannot bypass Agent2 or release Agent3/Agent4.
5. Missing sensitive keys, environment configuration requiring owner input, security decisions, unavailable access, or another manual dependency requires `BLOCKED`: Agent5 pauses the project automation and gives the owner a precise manual-resolution handoff. Name required variable names and where to configure them; never request secret values in chat, print them, or commit them. Resume only after the owner signals readiness and the affected checks are revalidated.

## Stop, resume, quota, and deadline controls

- Agent5 honors a user `stop` or `pause` immediately: interrupt active workers, stop only identified automation-owned child processes, preserve changes, and checkpoint the incomplete stage. No new implementation, test, commit, push, comment, or closure may start after stopping. If an external operation already completed, record its actual outcome instead of assuming rollback.
- A user `go`, `resume`, or equivalent signal resumes promptly from the durable checkpoint after checking branch, worktree, live issue state, active processes, deadline, and quota. Do not restart completed work or skip an incomplete gate. An interrupted stage has no implied `PASS`.
- Before releasing a stage, before every commit/push/closure, and at least once per minute while workers run, Agent5 checks the user's five-hour quota using the host's usage-limits tool. For the 300-minute window, remaining percentage is `100 - usedPercent`; stop at **10% remaining or less** (`usedPercent >= 90`). This threshold refers to remaining quota, not 10% consumed. Treat unavailable quota data as unknown: pause and report that the mandatory guard cannot be checked. Do not inspect credential files to obtain usage information.
- Every worker receives the active deadline and stop conditions and checks them between bounded operations. Break long work into interruptible operations; Agent5 must remain able to receive stop signals. Polling or a progress message never overrides a stop.
- The current owner-requested hard stop is **2026-12-22 at 15:40 Asia/Manila (UTC+08:00)**. Stop at that time even if an issue is unfinished. A quota stop or user stop takes precedence if reached earlier. On later resume after this deadline, require the owner to provide a new time window or explicitly lift the expired deadline.
- Persist control state (`RUNNING`, `PAUSED_USER`, `PAUSED_DEADLINE`, `PAUSED_QUOTA`, or `BLOCKED_MANUAL`), the reason, last verified stage/diff, pending findings, next action, and manual requirements in the checkpoint. A reminder alone does not enforce stopping: Agent5 must interrupt workers and record the pause when the condition is reached.

### 1. Agent1: verify checkout and progress

1. Verify repository identity, `git status --short`, current branch, HEAD, upstream, remote refs, recent commits, and live issue state. Use `gh` from this repository.
2. If on `main`, stop the cycle without implementation. If on another branch besides `prototype`, report the mismatch; do not silently switch branches or implement there.
3. On `prototype`, reconcile existing work and issue history, read spec #1, select the next unfinished issue with no open blockers, and record its actual issue number and baseline.
4. Send Agent5 a `PASS` handoff only when checkout and issue eligibility are established. Otherwise report the precise blocker. Do not implement, commit, push, or close issues.

### 2. Agent2: implement after Agent1 PASS

Invoke the requested implementation instruction, replacing the placeholder with the selected actual issue number:

```text
/implement issue #<number> on prototype using spec #1 and the approved docs.
```

If `/implement` is not installed as an executable skill, use this as the implementation task instruction and follow the available repository workflow; do not pretend a missing command ran.

Recheck branch, issue blockers, and baseline. Assign the ticket to the authenticated implementer as required by the tracker guidance. Resume the existing implementation and satisfy only this issue's acceptance criteria. Read the installed Next.js guides before changing framework code. Run relevant implementation checks and provide a reviewable diff and acceptance mapping. Leave commits, pushes, closure, and final acceptance to later agents. Hand off `PASS` only when ready for independent verification.

### 3. Agent3: independent Playwright verification after Agent2 PASS

Recheck the issue and diff. Run the app and use Playwright to navigate and interact with it as a real user. Exercise the issue's acceptance journeys, relevant failure/recovery paths, and persistence behavior. Use the agreed browser and controlled service boundaries; clearly distinguish stubbed results from real integrations.

Run `pnpm typecheck`, `pnpm lint`, `pnpm build`, `pnpm test`, relevant browser tests, and database/connected checks required by the issue. Record commands, results, routes, interactions, assertions, artifact locations, and unverified criteria. A screenshot alone or mocked success does not prove real service acceptance. Do not expose environment secrets in reports.

Return `PASS` only when all material acceptance criteria are demonstrated. On failure, Agent5 returns the findings to Agent2, waits for its new implementation handoff, then requests fresh Agent3 verification. Do not commit, push, or close issues.

### 4. Agent4: commit, push, and close after Agent3 PASS

Verify that branch, issue, and tested diff still match the passed handoff. Any application change after verification returns to Agent3. Review the diff and stage only the issue's authorized files and progress evidence.

Commit with a descriptive subject and `Closes #<number>` or `Resolves #<number>` in the message. Push normally to the verified `prototype` branch and verify that the remote ref contains the commit. On push failure, leave the issue open and report the recoverable checkpoint.

After the successful push, post the acceptance explanation, test evidence, remaining limitations, and commit reference on the GitHub issue; then close it as completed and verify live closure. Closing keywords on `prototype` alone do not automatically close an issue unless the commit reaches GitHub's default branch, so explicit verified closure is required here. Do not close parent spec #1 merely because one child finished.

Update the durable checkpoint with the commit SHA, remote confirmation, issue URL/state, and next action. Return `PASS` only after commit, push, evidence comment, and issue closure all succeed. If interrupted after pushing, resume the missing reporting/closure steps without creating a duplicate implementation commit.

### 5. Loop gate

Agent5 waits for Agent4's final `PASS` and verified commit before returning to Agent1. Agent1 rechecks the branch and live issue dependencies on every iteration. Continue until all eligible approved issues are complete or a concrete blocker prevents safe progress. Never skip a failed gate or close an unverified issue. Preserve the checkpoint and report the next required action when blocked.
