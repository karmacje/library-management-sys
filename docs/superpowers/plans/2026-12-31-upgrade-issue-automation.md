# Upgrade Issue Automation Runbook

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the sequential issue runbook with an event-driven, worktree-isolated, pipelined runbook that remains safe and internally consistent.

**Architecture:** The runbook will define a DAG scheduler, isolated worktrees and browser/server state, machine-validated JSON handoffs, parallel implementation and verification lanes, a serialized prototype release lock, and explicit soft/hard gate boundaries. It will retain existing safety rules while making quota absence non-blocking and browser verification configurable.

**Tech Stack:** Markdown runbook, Git worktrees, GitHub CLI, pnpm, Playwright, JSON handoff artifacts, shell-safe repository conventions.

**Spec:** The approved design in the 2026-12-31 conversation and [issue-implementation-automation.md](/E:/Personal%20Projects/LKKS/library-lkks/docs/agents/issue-implementation-automation.md).

## Global Constraints

- Target `prototype` only; stop on `main`; report mismatch on every other branch.
- Never merge to `main`, deploy, force-push, publish secrets, activate paid services, fabricate external evidence, or close parent spec `#1`.
- Keep unrelated local changes in the primary checkout untouched.
- Read installed Next.js guides before modifying framework code.
- Preserve `/implement issue #<number> on prototype using spec #1 and the approved docs.` and the executable-skill fallback.
- Preserve immediate `stop`/`pause`, idempotent `go`/`resume`, and control states.
- Never claim an interaction or physical pointer action ran unless observed.

---

### Task 1: Rewrite the runbook

**Files:**
- Modify: `docs/agents/issue-implementation-automation.md`

**Interfaces:**
- Produces: top-level config, DAG scheduling model, role/model routing, soft/hard gate definitions, JSON schemas, verification lanes, release procedure, stop/resume rules, and invocation guidance.
- Consumes: existing repository workflow, live issue dependencies, installed Playwright skills, and approved MVP safety requirements.

- [ ] **Step 1:** Replace the sequential runbook with a compact execution-ready architecture.
- [ ] **Step 2:** Add config defaults for `MAX_PARALLEL_ISSUES`, `MAX_SUBAGENTS_PER_ISSUE`, `MAX_TOTAL_SLOTS`, `MAX_REPAIR_ROUNDS`, `MAX_ISSUES_PER_RUN`, `BASE_PORT`, `BROWSER_MODE`, and role-based model slots.
- [ ] **Step 3:** Define worktree, DAG, file-footprint, release-lock, browser/server isolation, and JSON handoff rules.
- [ ] **Step 4:** Define Agent1/2/3/4/5 responsibilities and machine-verifiable gate transitions.
- [ ] **Step 5:** Preserve safety, branch, secret, paid-service, Next.js, browser-honesty, stop/resume, and issue-closure rules.

### Task 2: Add automation artifact ignore guidance

**Files:**
- Modify: `.gitignore`
- Create: `.automation/README.md`

**Interfaces:**
- Produces: documented local-only run artifacts and exact ignore entries.
- Consumes: runbook JSON handoff contract.

- [ ] **Step 1:** Add scoped ignore entries for `.automation/` and `.worktrees/`.
- [ ] **Step 2:** Create `.automation/README.md` describing lifecycle, secrets prohibition, and schema references.
- [ ] **Step 3:** Confirm no tracked files are renamed or removed.

### Task 3: Validate internal consistency

**Files:**
- Review: `docs/agents/issue-implementation-automation.md`
- Review: `.gitignore`
- Review: `.automation/README.md`

- [ ] **Step 1:** Check all runbook requirements against the approved design.
- [ ] **Step 2:** Verify JSON field names, stage transitions, and stale-handoff rejection conditions are consistent.
- [ ] **Step 3:** Verify `BROWSER_MODE` behavior and quota-unavailable behavior do not deadlock.
- [ ] **Step 4:** Run `git diff --check` and inspect the scoped diff.

### Task 4: Record repository findings

**Files:**
- Modify: `docs/agents/issue-implementation-automation.md` only if final runbook needs a repository-finding note.

- [ ] **Step 1:** Record that `/implement` is not installed as an executable skill and the task instruction fallback applies.
- [ ] **Step 2:** Record Playwright scripts/config and the absence of `/implement`.
- [ ] **Step 3:** Record live issue state and stale planning text in `docs/tickets-index.md`.
- [ ] **Step 4:** Preserve the exact one-line autonomous invocation in the runbook.
