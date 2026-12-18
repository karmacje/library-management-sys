# Issue tracker: GitHub

Issues and specs live in karmacje/library-management-sys.
Use the gh CLI from this repository.

Before creating issues, verify the target with:
gh repo view --json nameWithOwner

Use gh issue create/view/list/edit/comment/close.
For multiline content, write a temporary file and use --body-file.

Use native GitHub sub-issues and blocking dependencies.
If unavailable, record "Part of #N" and "Blocked by: #N"
in issue bodies.

Before closing an issue, post an explanation.
Only create issues in this repository.

PRs as a request surface: no.

"Publish to the issue tracker" means create a GitHub issue.
"Fetch the relevant ticket" means read its issue and comments.

For wayfinder, use one issue labelled wayfinder:map and
linked child issues labelled wayfinder:research,
wayfinder:prototype, wayfinder:grilling, or wayfinder:task.
Choose unassigned children with no open blockers in map order.
Assign a ticket before working; record findings on resolution.
