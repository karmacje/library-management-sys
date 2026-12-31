import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import {
  getWorkerFreshness,
  parseCheckpointText,
  readWorkflowStatus,
} from "./tracker-store.mjs";

const NOW = Date.parse("2027-01-01T00:00:00.000Z");
const CHECKPOINT_START = "<!-- monitor-checkpoint:start -->";
const CHECKPOINT_END = "<!-- monitor-checkpoint:end -->";

function checkpoint(overrides = {}) {
  return {
    schema_version: 1,
    cycle_id: "monitor-test",
    repository: "karmacje/library-management-sys",
    branch: "prototype",
    control_state: "RUNNING",
    updated_at: "2027-01-01T00:00:00.000Z",
    next_action: "Verify the tracker projection.",
    ...overrides,
  };
}

function checkpointText(value = checkpoint()) {
  return [
    "# Durable workflow checkpoint",
    CHECKPOINT_START,
    JSON.stringify(value),
    CHECKPOINT_END,
    "",
  ].join("\n");
}

function handoff(overrides = {}) {
  return {
    schema_version: 1,
    cycle_id: "monitor-test",
    repository: "karmacje/library-management-sys",
    branch: "prototype",
    issue: 9,
    stage: "verify",
    result: "PASS",
    created_at: "2027-01-01T00:00:00.000Z",
    tested_head: "a".repeat(40),
    ...overrides,
  };
}

function projection(overrides = {}) {
  return {
    schema_version: 1,
    cycle_id: "monitor-test",
    repository: "karmacje/library-management-sys",
    branch: "prototype",
    control_state: "RUNNING",
    updated_at: "2027-01-01T00:00:00.000Z",
    issues: [
      {
        number: 9,
        title: "Tracker reader",
        goal: "Display validated workflow progress.",
        acceptance: [
          { id: "reader", label: "Validate the source", status: "complete" },
        ],
        stages: [
          {
            id: "verify",
            label: "Independent verification",
            status: "complete",
            gate: "PASS",
            accepted_handoff: {
              path: ".automation/runs/monitor-test/issue-9/verify.json",
              result: "PASS",
              created_at: "2027-01-01T00:00:00.000Z",
              tested_head: "a".repeat(40),
            },
          },
        ],
      },
    ],
    workers: [
      {
        id: "worker-9-verify",
        name: "Verifier",
        agent: "agent3",
        role: "Independent verification",
        issue: 9,
        status: "working",
        current_task: "Verify the tracker projection.",
        blocker: "",
        next_action: "Report the result.",
        updated_at: "2027-01-01T00:00:00.000Z",
      },
    ],
    ...overrides,
  };
}

async function createTrackerFixture(t, { checkpoint: checkpointValue, status: statusValue, handoff: handoffValue } = {}) {
  const root = await mkdtemp(path.join(tmpdir(), "workflow-monitor-"));
  t.after(() => rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 20 }));

  const checkpointPath = path.join(root, "docs", "agents", "issue-automation-progress.md");
  const cyclePath = path.join(root, ".automation", "runs", "monitor-test");
  const handoffPath = path.join(cyclePath, "issue-9", "verify.json");
  const statusPath = path.join(cyclePath, "monitor-status.json");

  await mkdir(path.dirname(checkpointPath), { recursive: true });
  await mkdir(path.dirname(handoffPath), { recursive: true });
  await writeFile(checkpointPath, checkpointText(checkpointValue), "utf8");
  await writeFile(statusPath, JSON.stringify(statusValue ?? projection()), "utf8");
  await writeFile(handoffPath, JSON.stringify(handoffValue ?? handoff()), "utf8");

  return {
    root,
    statusPath,
    handoffPath,
  };
}

test("reads a unique checkpoint block and matching monitor projection", async (t) => {
  const fixture = await createTrackerFixture(t);
  const report = await readWorkflowStatus(fixture.root, { nowMs: NOW });

  assert.equal(report.cycleId, "monitor-test");
  assert.equal(report.controlState, "RUNNING");
  assert.equal(report.nextAction, "Verify the tracker projection.");
  assert.equal(report.workers[0].currentTask, "Verify the tracker projection.");
  assert.equal(report.workers[0].agent, "agent3");
  assert.equal(report.issues[0].stages[0].handoffStatus, "valid");
  assert.equal(report.issues[0].stages[0].gate, "PASS");
});

test("rejects absent, duplicate, and invalid checkpoint blocks", () => {
  assert.throws(() => parseCheckpointText("No checkpoint block."), /checkpoint/i);

  const duplicate = checkpointText() + checkpointText();
  assert.throws(() => parseCheckpointText(duplicate), /exactly one|duplicate/i);

  const invalidJson = checkpointText().replace(
    JSON.stringify(checkpoint()),
    '{"schema_version":',
  );
  assert.throws(() => parseCheckpointText(invalidJson), /JSON|checkpoint/i);
});

test("rejects checkpoint and projection identity mismatches", async (t) => {
  for (const [field, value] of [
    ["cycle_id", "different-cycle"],
    ["repository", "other/repository"],
    ["branch", "other-branch"],
    ["control_state", "PAUSED_USER"],
  ]) {
    await t.test(field, async (subtest) => {
      const fixture = await createTrackerFixture(subtest, {
        checkpoint: checkpoint({ [field]: value }),
      });
      await assert.rejects(readWorkflowStatus(fixture.root, { nowMs: NOW }), /mismatch/i);
    });
  }
});

test("rejects invalid tracker enums and duplicate worker assignment IDs", async (t) => {
  const invalidEnum = projection();
  invalidEnum.issues[0].acceptance[0].status = "passed";
  const invalidFixture = await createTrackerFixture(t, { status: invalidEnum });
  await assert.rejects(readWorkflowStatus(invalidFixture.root, { nowMs: NOW }), /status/i);

  const duplicateWorkers = projection();
  duplicateWorkers.workers.push({ ...duplicateWorkers.workers[0], agent: "agent4" });
  const duplicateFixture = await createTrackerFixture(t, { status: duplicateWorkers });
  await assert.rejects(readWorkflowStatus(duplicateFixture.root, { nowMs: NOW }), /worker.*ID|ID.*unique/i);
});

test("rejects invalid projection JSON and does not substitute another status source", async (t) => {
  const fixture = await createTrackerFixture(t);
  await writeFile(fixture.statusPath, "{", "utf8");

  await assert.rejects(
    readWorkflowStatus(fixture.root, { nowMs: NOW }),
    /invalid JSON/i,
  );
});

test("rejects an unsafe handoff path without promoting its reported PASS gate", async (t) => {
  const unsafe = projection();
  unsafe.issues[0].stages[0].accepted_handoff.path =
    ".automation/runs/monitor-test/issue-9/../../../../outside.json";
  const fixture = await createTrackerFixture(t, { status: unsafe });
  const report = await readWorkflowStatus(fixture.root, { nowMs: NOW });
  const stage = report.issues[0].stages[0];

  assert.equal(stage.handoffStatus, "unverified");
  assert.equal(stage.gate, "PASS");
  assert.match(stage.warning, /could not be verified/i);
});

test("keeps the issue report but marks a missing referenced handoff unverified", async (t) => {
  const fixture = await createTrackerFixture(t);
  await rm(fixture.handoffPath);

  const report = await readWorkflowStatus(fixture.root, { nowMs: NOW });
  assert.equal(report.issues.length, 1);
  assert.equal(report.issues[0].stages[0].handoffStatus, "unverified");
});

test("marks mismatched handoff identity or evidence fields unverified", async (t) => {
  for (const [field, value] of [
    ["cycle_id", "other-cycle"],
    ["repository", "other/repository"],
    ["branch", "other-branch"],
    ["issue", 10],
    ["stage", "implement"],
    ["result", "FAIL"],
    ["created_at", "2026-12-31T23:59:00.000Z"],
    ["tested_head", "b".repeat(40)],
  ]) {
    await t.test(field, async (subtest) => {
      const fixture = await createTrackerFixture(subtest, {
        handoff: handoff({ [field]: value }),
      });
      const report = await readWorkflowStatus(fixture.root, { nowMs: NOW });
      assert.equal(report.issues[0].stages[0].handoffStatus, "unverified");
      assert.match(report.issues[0].stages[0].warning, /could not be verified/i);
    });
  }
});

test("marks workers stale after ten minutes while neutral states stay neutral", () => {
  const worker = { status: "working", updatedAt: "2027-01-01T00:00:00.000Z" };

  assert.equal(getWorkerFreshness(worker, NOW + 9 * 60 * 1000), "fresh");
  assert.equal(getWorkerFreshness(worker, NOW + 11 * 60 * 1000), "stale");
  assert.equal(getWorkerFreshness({ ...worker, status: "paused" }, NOW), "neutral");
});
