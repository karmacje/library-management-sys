# Agent Workflow Monitor

A local-only, observational dashboard for following the repository's AI-agent
workflow. It is isolated from the production Next.js application and has no
production routes, external services, or deployment configuration.

## Start the monitor

From this directory, run:

```powershell
node .\server.mjs
```

Then open <http://127.0.0.1:4179>. The server binds only to loopback. Press
Ctrl+C in the terminal to stop it.

The default tracker root is this monitor's parent repository directory. The
server accepts an alternate root only through the `repositoryRoot` option to
`createStatusServer`, for isolated tests; requests and environment variables
cannot select a filesystem path.

## Tracker source and freshness

The monitor reads the workflow checkpoint at
`docs/agents/issue-automation-progress.md` and the matching cycle projection at
`.automation/runs/<cycle-id>/monitor-status.json`. The checkpoint's marked
block selects the cycle ID. If a stage references an accepted handoff, the
monitor reads that handoff from the same cycle's
`.automation/runs/<cycle-id>/issue-<issue>/<stage>.json` path and reports
whether its recorded fields match; this does not independently verify that an
agent performed the reported work.

The workflow updates the checkpoint and projection when state changes and at
least every five minutes while reporting active work. The page polls the API
every five minutes, refreshes when a hidden tab becomes visible, and also has a
manual Refresh button. Its 30-second local repaint updates heartbeat ages
between requests. Active workers are marked stale after ten minutes without a
heartbeat; stale data is never converted into an idle or successful result.

The server performs local, read-only file access on each `GET /api/status`
request. It does not use manual snapshots, historical reports, process
inspection, or success-shaped fallback data. It does not schedule agents, run
work, validate release authorization, or advance automation gates. Keep secrets
out of the checkpoint, projection, and handoffs; generated `.automation/runs/`
files remain ignored and uncommitted.

`GET /api/control-state` is a read-only control-only view of the current human
checkpoint summary. It reports only `schemaVersion`, `cycleId`, `controlState`,
and `source: "human_checkpoint"`; it is untimestamped and never supplies issue
or worker data. If the current summary is absent or invalid, the route returns
HTTP 503. It uses the same loopback, Host/Origin, GET-only, and no-cache
security policy as `/api/status`.

## Dashboard

Each reported issue has its own goal, acceptance checklist, and stage/gate
panel. Worker data and issue associations come only from explicit worker
reports. The worker character style follows its canonical `agent` role, not its
unique assignment ID. If a refresh fails, the last good report remains under a
prominent error banner and active animations stop until a valid report arrives.

When no worker reports are available, the five characters are role
placeholders, not worker assignments; they have no worker IDs, issue
assignments, task claims, or active worker status. They play decorative goofy
lounge motions with steaming coffee mugs and rotating role banter explicitly
labeled `banter · no active report`, so they never imply active work. If
`/api/status` returns HTTP 503 because no generated projection is available yet
and `/api/control-state` reports a valid `PAUSED_USER` checkpoint summary, the
dashboard displays a calm “Automation paused · checkpoint only” notice instead
of an error banner. If the control-state endpoint is also unavailable, or if a
different error occurs, the red “Tracker unavailable” error banner remains. That
`human_checkpoint` state is untimestamped and contains no issue or worker data;
it never replaces a valid generated status.

The characters share a live 2D third-person pixel-art office room with
windows, a whiteboard, hallway plants, individual cubicles that always display
their desk setup (chair, desk, monitor, keyboard, and plant), and a
coffee/watercooler break corner. Active working agents walk to their desks, sit,
and type (with a frantic flame variant for repair/fix/retry/error tasks);
idle/paused/no-report characters roam the hallway using front, back, and
sideways walking sprites and stand by in the break corner with coffee mugs and
staggered non-overlapping banter bubbles. Fresh working workers sit in the glowing
“Working now · active desks” bay; the remaining roles sit in the “Roster ·
cubicles” bay below. Each character has a non-clickable pixel speech
bubble beside them showing their reported current task, with a subtle one-shot
transition when newly reported task text changes; idle/paused/no-report cards
without task text cycle through labeled decorative banter instead. Fresh
workers type at a pixel desk with a monitor, keyboard, and desk plant (with a
frantic flame variant for repair/fix/retry/error tasks), fresh waiting agents
have role-specific standby motions, and idle/paused/done roles lounge with a
steaming coffee mug. Stale and blocked states stay still, and reduced-motion
preferences disable animations and banter rotation.
