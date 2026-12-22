# Library LKKS: project and Matt skills guide

## What completing the 19 tickets means

The approved tickets are intended to finish the scoped MVP, including validation. A ticket being closed is not sufficient: its acceptance criteria must be demonstrated, relevant tests must pass, and external setup dependencies must be resolved.

| Tickets | Result |
| --- | --- |
| T01–T02 | A maintainable, verified prototype with retry, confidence exceptions, retakes, and consistent copy output |
| T03–T06 | Real sign-in, invited Staff, shared Supabase Catalog, reliable copy mutations, and persistent Admin taxonomy |
| T07–T10 | Real two-stage Gemini processing, automatic saves, recoverable batches, and exception correction |
| T11 | Searchable, paginated shared Catalog and full filtered exports |
| T12–T15 | Real CSV/Excel migration, source mapping, approved quantity defaults, chunked commits, reports, and safe resume/reimport |
| T16 | Classification hints, limited dry-runs, and safe taxonomy reset |
| T17–T18 | Evidence from real covers, free-tier checks, and representative/actual 9,900+ record import and search tests |
| T19 | Production-mode rehearsal, service setup instructions, and a concrete supported deployment plan |

This produces the approved MVP, not every feature in the original PRD. Later interview choices superseded some original requirements. Loans, borrowers, separate editions, accession numbers, permanent cover storage, public registration, document/PDF imports, open-source edition, fuzzy matching, paid-model fallback, and closed-app background work remain outside scope.

Deployment readiness and public launch are separate. T19 does not authorize creating paid infrastructure or publishing the app automatically. The owner must supply the necessary accounts/credentials and authorize the actual deployment.

## Current checkpoint

- Repository: karmacje/library-management-sys.
- Baseline branch: prototype; saved checkpoint: 137aaab, "Prototype MVP core".
- App was stopped at the checkpoint.
- Spec: https://github.com/karmacje/library-management-sys/issues/1.
- All 19 draft ticket slices were approved. They have not yet been published as GitHub issues.
- T01–T19 are planning identifiers, not GitHub issue numbers. Do not assume T01 means issue #1; #1 is the parent spec.
- Recheck Git status, branch, and remote state before starting a later session. This guide is a checkpoint description, not a live status feed.

## The workflow

### 1. Configure the repository once

Use /setup-matt-pocock-skills to choose the tracker, triage labels, and domain documentation layout. This is already completed for LKKS. The configuration can be edited directly later; it does not need rerunning for every feature.

### 2. Resolve the product decisions

Use /grill-with-docs for a feature whose requirements are not yet clear. It interviews you and records resolved domain vocabulary/decisions. Avoid restarting the whole interview when implementing an already approved ticket.

/grill-me is the interview-only alternative without the repository documentation workflow. In a repository, prefer /grill-with-docs.

### 3. Publish a specification

/to-spec turns the discussed decisions into a durable implementation specification and publishes it to the configured tracker. It includes user stories, implementation/testing decisions, and exclusions. It is not an instruction to implement the whole project.

For LKKS, issue #1 already serves this purpose. Do not recreate it each session.

### 4. Publish the approved slices

/to-tickets breaks the spec into independently demonstrable slices, each with acceptance criteria and genuine blocking dependencies. It asks for approval of the breakdown before publishing. This approval has already been given for LKKS.

When resuming, say:

```text
Publish the approved 19 tickets from docs/tickets-draft.md as sub-issues of spec #1. Apply ready-for-agent and native blocking links. Do not restart the interview or implementation. Leave the parent body and status unchanged. Report the T01–T19 to GitHub issue-number mapping.
```

ready-for-agent means the ticket is specified for implementation, not that it has no blockers. Start only a ticket whose blockers are all completed. Do not triage the tickets again; they are already planned.

### 5. Implement one ready ticket

For a first project, use /implement one ticket at a time. Supply its actual published issue URL plus parent spec reference. Use a fresh chat/session for each completed slice when practical; the ticket and spec carry the requirements forward.

```text
/implement Work only on <published ticket URL>, using parent spec #1. Verify the checkout and blocking issues first. Use the agreed browser and persistence test seams. Do not work on downstream tickets or activate paid services. Stop before committing or pushing so I can review the diff.
```

The installed /implement skill normally drives /tdd, commits to the current branch, then runs /code-review and commits review fixes. The explicit instruction above overrides automatic committing. Remove it only when you want the skill's normal commit behavior. A commit does not necessarily mean a push or deployment is authorized.

Make the branch choice explicit before coding. To preserve the prototype checkpoint, a feature branch based on that checkpoint can hold each slice; alternatively, deliberately use one integration branch. Do not start from the older main branch and accidentally omit the prototype.

The existing spec selects browser-visible journeys as the main acceptance boundary, plus isolated database integration checks for transaction/concurrency/RLS behavior and a controlled Gemini boundary stub. /tdd means failing behavior test, minimal implementation, then the next behavior—not a large batch of speculative tests. Reuse the agreed boundaries rather than asking the same product questions every ticket.

### 6. Verify and review against a fixed baseline

Ask for concrete evidence, not just "done":

```text
Check this ticket's acceptance criteria against the actual diff. Report completed, incomplete, and unverified behavior. Run pnpm typecheck, pnpm lint, pnpm build, and pnpm test. Do not close the ticket or push while material acceptance criteria are incomplete.
```

/code-review checks both repository standards and the originating specification, using a fixed commit/branch as its comparison point. Always supply that point so it reviews the intended slice.

For the first implementation slice based on this checkpoint:

```text
/code-review Review changes since 137aaab against spec #1 and the current ticket. Include uncommitted and untracked work.
```

For subsequent tickets, use the actual ticket-start commit, not 137aaab forever. Comparing every ticket to main would include unrelated prior work.

If you imposed a no-commit gate, authorize committing/pushing only after the diff and checks are reviewable. Then ask to record acceptance evidence on the issue and close it only when its criteria are met. Verify the resulting branch/commit and work only newly unblocked tickets afterward.

## Context management: continue, compact, fresh session, handoff

| Situation | Action |
| --- | --- |
| Same feature, same session, context is manageable | Continue; no special skill needed |
| Completed ticket, next ticket is fully documented | Start a fresh chat with that ticket, spec, and correct checkout |
| Long ongoing session, same work, context needs reducing | Use the host's compact/context-management facility where available |
| Switching agent/tool/repository, or carrying unfinished work into another session | Use /handoff with a precise next-task description |

/compact is not a Matt skill installed by this plugin. Its availability and behavior belong to the host. Codex can compact conversation context automatically; do not assume every app supports the same slash command. Compacting does not publish specs, create commits, or replace durable issue documentation.

/handoff writes a dated, redacted Markdown continuation note in the operating system's temporary directory, not the repository. It points to specs, issues, decisions, and commits rather than duplicating them. Its purpose is portable unfinished-work context; it is not necessary after every completed ticket.

Example pause prompt:

```text
/handoff Continue the current LKKS ticket later. Include the current branch and commit, completed and unverified acceptance criteria, test commands/results, concrete blockers, and the next action. Reference spec #1 and the ticket instead of copying them. Exclude all secrets. Give me the saved path.
```

Example resume prompt:

```text
Read <handoff-file-path>. Verify the actual branch, worktree, issue status, and blockers before acting. Continue only the named ticket. Do not repeat completed stages, restart the product interview, commit, or push without my instruction.
```

Temporary handoff files can be cleaned by the operating system. Keep permanent requirements, decisions, and progress evidence in the repository and GitHub; do not make a temporary note their only copy.

## Owner tasks that remain manual

The agent should prepare precise instructions and placeholders. The owner supplies or completes:

- Google AI Studio/API project and key, actual free-tier/model access, and no paid billing activation.
- Supabase project values, initial Admin bootstrap, and authorized staff-invitation recipients.
- Original CSV/Excel files and decisions about missing-copy defaults during import.
- Representative real book-cover samples and review of measured extraction/classification quality.
- Hosting account/environment values and authorization for a real deployment.

Do not paste secret keys into chat or commit them. Missing access must remain an explicit blocker; passing mocked tests is not evidence of successful live integration.

## When unsure

Use /ask-matt with the actual situation, such as: "The current ticket is implemented, tests pass, and I have not committed. Which installed skill should I use next?" It routes you to the relevant workflow; it does not require starting the entire setup/interview again.

Use /retro after a substantial build or difficult session to improve the agent environment, documentation pointers, standards, and automated checks. It is optional process improvement, not another product-feature interview.
