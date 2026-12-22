# Published MVP tickets

Parent specification: [#1](https://github.com/karmacje/library-management-sys/issues/1). This is the plan/tracking issue, not an implementation prerequisite ticket.

All 19 issues are open, labelled ready-for-agent, attached as native sub-issues, and have verified native blocking dependencies. A ready-for-agent label does not override open blockers. Start T01 (#2); close the parent only after the child work and overall acceptance are satisfied.

| Plan ID | GitHub issue | Title | Blocked by |
| --- | --- | --- | --- |
| T01 | [#2](https://github.com/karmacje/library-management-sys/issues/2) | Establish a verified prototype integration seam | None |
| T02 | [#3](https://github.com/karmacje/library-management-sys/issues/3) | Complete the demo processing and exception journey | [#2](https://github.com/karmacje/library-management-sys/issues/2) |
| T03 | [#4](https://github.com/karmacje/library-management-sys/issues/4) | Sign in and read a real shared Catalog | [#2](https://github.com/karmacje/library-management-sys/issues/2) |
| T04 | [#5](https://github.com/karmacje/library-management-sys/issues/5) | Invite Staff and enforce real membership roles | [#4](https://github.com/karmacje/library-management-sys/issues/4) |
| T05 | [#6](https://github.com/karmacje/library-management-sys/issues/6) | Save, correct, and merge real Book quantities atomically | [#4](https://github.com/karmacje/library-management-sys/issues/4) |
| T06 | [#7](https://github.com/karmacje/library-management-sys/issues/7) | Manage a persistent taxonomy with safe reassignment | [#4](https://github.com/karmacje/library-management-sys/issues/4) |
| T07 | [#8](https://github.com/karmacje/library-management-sys/issues/8) | Extract real cover text with one free-tier Gemini model | [#3](https://github.com/karmacje/library-management-sys/issues/3), [#4](https://github.com/karmacje/library-management-sys/issues/4) |
| T08 | [#9](https://github.com/karmacje/library-management-sys/issues/9) | Auto-classify and save each six-item scan chunk | [#6](https://github.com/karmacje/library-management-sys/issues/6), [#7](https://github.com/karmacje/library-management-sys/issues/7), [#8](https://github.com/karmacje/library-management-sys/issues/8) |
| T09 | [#10](https://github.com/karmacje/library-management-sys/issues/10) | Pause, stop, and recover real scan batches safely | [#9](https://github.com/karmacje/library-management-sys/issues/9) |
| T10 | [#11](https://github.com/karmacje/library-management-sys/issues/11) | Resolve real Needs Attention items and retake covers | [#9](https://github.com/karmacje/library-management-sys/issues/9) |
| T11 | [#12](https://github.com/karmacje/library-management-sys/issues/12) | Search and export the full shared Catalog | [#4](https://github.com/karmacje/library-management-sys/issues/4) |
| T12 | [#13](https://github.com/karmacje/library-management-sys/issues/13) | Preview real CSV files with explicit mapping and quantity approval | [#4](https://github.com/karmacje/library-management-sys/issues/4) |
| T13 | [#14](https://github.com/karmacje/library-management-sys/issues/14) | Preview the real three-sheet Excel workbook | [#13](https://github.com/karmacje/library-management-sys/issues/13) |
| T14 | [#15](https://github.com/karmacje/library-management-sys/issues/15) | Commit a reviewed import as an atomic Catalog update | [#6](https://github.com/karmacje/library-management-sys/issues/6), [#13](https://github.com/karmacje/library-management-sys/issues/13) |
| T15 | [#16](https://github.com/karmacje/library-management-sys/issues/16) | Resume imports and prevent repeat-source inflation | [#14](https://github.com/karmacje/library-management-sys/issues/14), [#15](https://github.com/karmacje/library-management-sys/issues/15) |
| T16 | [#17](https://github.com/karmacje/library-management-sys/issues/17) | Test classification hints and reset taxonomy safely | [#9](https://github.com/karmacje/library-management-sys/issues/9) |
| T17 | [#18](https://github.com/karmacje/library-management-sys/issues/18) | Validate Gemini accuracy and free-tier operating settings | [#10](https://github.com/karmacje/library-management-sys/issues/10), [#11](https://github.com/karmacje/library-management-sys/issues/11) |
| T18 | [#19](https://github.com/karmacje/library-management-sys/issues/19) | Rehearse the 9,900+ Book migration and Catalog performance | [#12](https://github.com/karmacje/library-management-sys/issues/12), [#16](https://github.com/karmacje/library-management-sys/issues/16) |
| T19 | [#20](https://github.com/karmacje/library-management-sys/issues/20) | Rehearse deployment and complete owner setup guidance | [#5](https://github.com/karmacje/library-management-sys/issues/5), [#17](https://github.com/karmacje/library-management-sys/issues/17), [#18](https://github.com/karmacje/library-management-sys/issues/18), [#19](https://github.com/karmacje/library-management-sys/issues/19) |


Published using the to-tickets workflow. Parent issue title/body/status were preserved. Publication did not begin implementation or commit/push application changes.
