import { readFile, realpath } from "node:fs/promises";
import path from "node:path";

const CHECKPOINT_START = "<!-- monitor-checkpoint:start -->";
const CHECKPOINT_END = "<!-- monitor-checkpoint:end -->";
const CONTROL_STATES = new Set([
  "RUNNING",
  "PAUSED_USER",
  "PAUSED_CREDITS",
  "BLOCKED_MANUAL",
  "COMPLETE",
]);
const ACCEPTANCE_STATUSES = new Set(["complete", "in_progress", "blocked", "pending"]);
const STAGE_STATUSES = new Set(["complete", "in_progress", "paused", "pending", "blocked"]);
const GATES = new Set(["NONE", "PASS", "FAIL", "BLOCKED"]);
const HANDOFF_RESULTS = new Set(["PASS", "FAIL", "BLOCKED"]);
const WORKER_STATUSES = new Set(["idle", "working", "waiting", "blocked", "paused", "done"]);
const AGENT_KEYS = new Set(["agent1", "agent2", "agent3", "agent4", "agent5"]);
const STAGE_IDS = new Set(["discover", "plan", "implement", "verify", "repair", "release"]);
const MAX_TEXT_LENGTH = 500;
const ACTIVE_FRESHNESS_MS = 10 * 60 * 1000;
const ISO_TIMESTAMP =
  /^\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/;
const CHECKPOINT_KEYS = [
  "schema_version",
  "cycle_id",
  "repository",
  "branch",
  "control_state",
  "updated_at",
  "next_action",
];
const PROJECTION_KEYS = [
  "schema_version",
  "cycle_id",
  "repository",
  "branch",
  "control_state",
  "updated_at",
  "issues",
  "workers",
];
const HANDOFF_REFERENCE_KEYS = ["path", "result", "created_at", "tested_head"];

function requireRecord(value, field) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new TypeError(`${field} must be an object.`);
  }
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) {
    throw new TypeError(`${field} must be a plain object.`);
  }
  return value;
}

function requireKeys(value, keys, field) {
  requireRecord(value, field);
  const actual = Object.keys(value).sort();
  const expected = [...keys].sort();
  if (
    actual.length !== expected.length ||
    actual.some((key, index) => key !== expected[index])
  ) {
    throw new TypeError(`${field} has missing or unexpected fields.`);
  }
}

function requireString(value, field, { allowEmpty = false } = {}) {
  if (typeof value !== "string") {
    throw new TypeError(`${field} must be a string.`);
  }
  if (value.length > MAX_TEXT_LENGTH) {
    throw new TypeError(`${field} is too long (maximum ${MAX_TEXT_LENGTH} characters).`);
  }
  if (!allowEmpty && value.trim().length === 0) {
    throw new TypeError(`${field} must not be empty.`);
  }
  return value;
}

function requireTimestamp(value, field) {
  if (
    typeof value !== "string" ||
    !ISO_TIMESTAMP.test(value) ||
    !Number.isFinite(Date.parse(value))
  ) {
    throw new TypeError(`${field} must be a valid ISO timestamp.`);
  }
  const datePart = value.slice(0, 10);
  if (new Date(`${datePart}T00:00:00.000Z`).toISOString().slice(0, 10) !== datePart) {
    throw new TypeError(`${field} must be a valid ISO timestamp.`);
  }
  return value;
}

function requireEnum(value, allowed, field) {
  if (typeof value !== "string" || !allowed.has(value)) {
    throw new TypeError(`${field} is invalid.`);
  }
  return value;
}

function requireCycleId(value) {
  const cycleId = requireString(value, "cycle_id");
  if (
    cycleId.length > 100 ||
    cycleId === "." ||
    cycleId === ".." ||
    !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(cycleId)
  ) {
    throw new TypeError("cycle_id is invalid.");
  }
  return cycleId;
}

function validateCheckpoint(checkpoint) {
  requireKeys(checkpoint, CHECKPOINT_KEYS, "Checkpoint");
  if (checkpoint.schema_version !== 1) {
    throw new TypeError("Checkpoint schema_version must be 1.");
  }
  return {
    schema_version: 1,
    cycle_id: requireCycleId(checkpoint.cycle_id),
    repository: requireString(checkpoint.repository, "repository"),
    branch: requireString(checkpoint.branch, "branch"),
    control_state: requireEnum(checkpoint.control_state, CONTROL_STATES, "control_state"),
    updated_at: requireTimestamp(checkpoint.updated_at, "updated_at"),
    next_action: requireString(checkpoint.next_action, "next_action"),
  };
}

export function parseCheckpointText(text) {
  if (typeof text !== "string") {
    throw new TypeError("Checkpoint input must be text.");
  }
  const source = text.startsWith("\uFEFF") ? text.slice(1) : text;
  const startCount = source.split(CHECKPOINT_START).length - 1;
  const endCount = source.split(CHECKPOINT_END).length - 1;
  if (startCount !== 1 || endCount !== 1) {
    throw new TypeError("Checkpoint must contain exactly one marked block.");
  }

  const start = source.indexOf(CHECKPOINT_START) + CHECKPOINT_START.length;
  const end = source.indexOf(CHECKPOINT_END);
  if (end < start) {
    throw new TypeError("Checkpoint markers are out of order.");
  }

  let checkpoint;
  try {
    checkpoint = JSON.parse(source.slice(start, end).trim());
  } catch {
    throw new TypeError("Checkpoint block must contain valid JSON.");
  }
  return validateCheckpoint(checkpoint);
}

function validateAcceptance(entry, field) {
  requireKeys(entry, ["id", "label", "status"], field);
  return {
    id: requireString(entry.id, `${field}.id`),
    label: requireString(entry.label, `${field}.label`),
    status: requireEnum(entry.status, ACCEPTANCE_STATUSES, `${field}.status`),
  };
}

function validateStage(entry, field) {
  requireKeys(entry, ["id", "label", "status", "gate", "accepted_handoff"], field);
  return {
    id: requireEnum(entry.id, STAGE_IDS, `${field}.id`),
    label: requireString(entry.label, `${field}.label`),
    status: requireEnum(entry.status, STAGE_STATUSES, `${field}.status`),
    gate: requireEnum(entry.gate, GATES, `${field}.gate`),
    accepted_handoff: entry.accepted_handoff,
  };
}

function validateIssue(issue, field) {
  requireKeys(issue, ["number", "title", "goal", "acceptance", "stages"], field);
  if (!Number.isSafeInteger(issue.number) || issue.number <= 0) {
    throw new TypeError(`${field}.number must be a positive integer.`);
  }
  if (!Array.isArray(issue.acceptance) || !Array.isArray(issue.stages)) {
    throw new TypeError(`${field}.acceptance and ${field}.stages must be arrays.`);
  }
  return {
    number: issue.number,
    title: requireString(issue.title, `${field}.title`),
    goal: requireString(issue.goal, `${field}.goal`),
    acceptance: issue.acceptance.map((entry, index) =>
      validateAcceptance(entry, `${field}.acceptance[${index}]`),
    ),
    stages: issue.stages.map((entry, index) =>
      validateStage(entry, `${field}.stages[${index}]`),
    ),
  };
}

function validateWorker(worker, field) {
  requireKeys(
    worker,
    [
      "id",
      "name",
      "agent",
      "role",
      "issue",
      "status",
      "current_task",
      "blocker",
      "next_action",
      "updated_at",
    ],
    field,
  );
  const issue = worker.issue;
  if (issue !== null && (!Number.isSafeInteger(issue) || issue <= 0)) {
    throw new TypeError(`${field}.issue must be a positive integer or null.`);
  }
  return {
    id: requireString(worker.id, `${field}.id`),
    name: requireString(worker.name, `${field}.name`),
    agent: requireEnum(worker.agent, AGENT_KEYS, `${field}.agent`),
    role: requireString(worker.role, `${field}.role`),
    issue,
    status: requireEnum(worker.status, WORKER_STATUSES, `${field}.status`),
    currentTask: requireString(worker.current_task, `${field}.current_task`, { allowEmpty: true }),
    blocker: requireString(worker.blocker, `${field}.blocker`, { allowEmpty: true }),
    nextAction: requireString(worker.next_action, `${field}.next_action`, { allowEmpty: true }),
    updatedAt: requireTimestamp(worker.updated_at, `${field}.updated_at`),
  };
}

function validateProjection(projection) {
  requireKeys(projection, PROJECTION_KEYS, "Monitor projection");
  if (projection.schema_version !== 1) {
    throw new TypeError("Projection schema_version must be 1.");
  }
  if (!Array.isArray(projection.issues) || !Array.isArray(projection.workers)) {
    throw new TypeError("Projection issues and workers must be arrays.");
  }
  const issues = projection.issues.map((entry, index) =>
    validateIssue(entry, `issues[${index}]`),
  );
  const issueNumbers = new Set(issues.map((issue) => issue.number));
  if (issueNumbers.size !== issues.length) {
    throw new TypeError("Issue numbers must be unique.");
  }

  const workers = projection.workers.map((entry, index) =>
    validateWorker(entry, `workers[${index}]`),
  );
  const workerIds = new Set(workers.map((worker) => worker.id));
  if (workerIds.size !== workers.length) {
    throw new TypeError("Worker IDs must be unique per assignment.");
  }
  for (const worker of workers) {
    if (worker.issue !== null && !issueNumbers.has(worker.issue)) {
      throw new TypeError("Worker issue must refer to a listed issue or be null.");
    }
  }

  return {
    schemaVersion: 1,
    cycleId: requireCycleId(projection.cycle_id),
    repository: requireString(projection.repository, "repository"),
    branch: requireString(projection.branch, "branch"),
    controlState: requireEnum(projection.control_state, CONTROL_STATES, "control_state"),
    updatedAt: requireTimestamp(projection.updated_at, "updated_at"),
    issues,
    workers,
  };
}

function isInside(directory, target) {
  const relative = path.relative(directory, target);
  return relative !== "" && relative !== ".." && !relative.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(relative);
}

function samePath(left, right) {
  return path.relative(left, right) === "";
}

async function readJsonFile(filePath) {
  let text;
  try {
    text = await readFile(filePath, "utf8");
  } catch {
    throw new TypeError("A required workflow tracker file is unavailable.");
  }
  try {
    return JSON.parse(text.startsWith("\uFEFF") ? text.slice(1) : text);
  } catch {
    throw new TypeError("A workflow tracker file contains invalid JSON.");
  }
}

async function checkedRealPath(targetPath, allowedDirectory) {
  let realPath;
  try {
    realPath = await realpath(targetPath);
  } catch {
    throw new TypeError("A required workflow tracker file is unavailable.");
  }
  if (!isInside(allowedDirectory, realPath)) {
    throw new TypeError("A workflow tracker path is outside its approved directory.");
  }
  return realPath;
}

async function realDirectory(targetPath, message) {
  try {
    return await realpath(targetPath);
  } catch {
    throw new TypeError(message);
  }
}

function isValidReference(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }
  const keys = Object.keys(value).sort();
  return keys.length === HANDOFF_REFERENCE_KEYS.length &&
    [...HANDOFF_REFERENCE_KEYS].sort().every((key, index) => key === keys[index]);
}

async function verifyHandoff({
  repositoryRoot,
  cycleDirectory,
  cycleId,
  repository,
  branch,
  issueNumber,
  stage,
  reference,
}) {
  if (!isValidReference(reference) || !STAGE_IDS.has(stage.id)) {
    return false;
  }
  try {
    if (
      typeof reference.path !== "string" ||
      reference.path !== `.automation/runs/${cycleId}/issue-${issueNumber}/${stage.id}.json` ||
      !HANDOFF_RESULTS.has(reference.result) ||
      reference.result !== stage.gate ||
      typeof reference.tested_head !== "string" ||
      !/^[0-9a-f]{40}$/i.test(reference.tested_head)
    ) {
      return false;
    }
    requireTimestamp(reference.created_at, "accepted_handoff.created_at");

    const issueDirectory = path.join(cycleDirectory, `issue-${issueNumber}`);
    const issueDirectoryReal = await realpath(issueDirectory);
    if (!samePath(issueDirectoryReal, issueDirectory)) {
      return false;
    }
    const handoffPath = path.join(
      repositoryRoot,
      ".automation",
      "runs",
      cycleId,
      `issue-${issueNumber}`,
      `${stage.id}.json`,
    );
    const handoffRealPath = await checkedRealPath(handoffPath, issueDirectoryReal);
    const handoff = await readJsonFile(handoffRealPath);
    if (handoff === null || typeof handoff !== "object" || Array.isArray(handoff)) {
      return false;
    }
    return handoff.schema_version === 1 &&
      handoff.cycle_id === cycleId &&
      handoff.repository === repository &&
      handoff.branch === branch &&
      handoff.issue === issueNumber &&
      handoff.stage === stage.id &&
      handoff.result === reference.result &&
      handoff.created_at === reference.created_at &&
      handoff.tested_head === reference.tested_head;
  } catch {
    return false;
  }
}

function stageApiShape(stage, handoffStatus) {
  return {
    id: stage.id,
    label: stage.label,
    status: stage.status,
    gate: stage.gate,
    handoffStatus,
    ...(handoffStatus === "unverified"
      ? { warning: "Accepted handoff could not be verified." }
      : {}),
    acceptedHandoff: handoffStatus === "valid"
      ? {
          path: stage.accepted_handoff.path,
          result: stage.accepted_handoff.result,
          createdAt: stage.accepted_handoff.created_at,
          testedHead: stage.accepted_handoff.tested_head,
        }
      : null,
  };
}

export async function readCheckpointControlState(repositoryRoot) {
  let root;
  try {
    root = await realpath(repositoryRoot);
  } catch {
    throw new TypeError("Repository root is unavailable.");
  }

  const checkpointDirectory = path.join(root, "docs", "agents");
  const checkpointDirectoryReal = await realDirectory(
    checkpointDirectory,
    "Checkpoint directory is unavailable.",
  );
  if (!samePath(checkpointDirectoryReal, checkpointDirectory)) {
    throw new TypeError("Checkpoint directory is outside its approved location.");
  }
  const checkpointPath = await checkedRealPath(
    path.join(checkpointDirectory, "issue-automation-progress.md"),
    checkpointDirectoryReal,
  );
  let text;
  try {
    text = await readFile(checkpointPath, "utf8");
  } catch {
    throw new TypeError("Checkpoint file is unavailable.");
  }

  const source = text.startsWith("\uFEFF") ? text.slice(1) : text;
  const lines = source.split(/\r?\n/);
  const headingIndex = lines.findIndex((line) => line.trim() !== "");
  if (headingIndex < 0 || lines[headingIndex] !== "# Issue automation checkpoint") {
    throw new TypeError("Checkpoint summary heading is invalid.");
  }
  let index = headingIndex + 1;
  while (index < lines.length && lines[index].trim() === "") index += 1;
  const summary = [];
  while (index < lines.length && lines[index].trim() !== "") summary.push(lines[index++]);
  const cycleLines = summary.filter((line) => line.startsWith("- Cycle: "));
  const stateLines = summary.filter((line) => line.startsWith("- Control state: "));
  if (cycleLines.length !== 1 || stateLines.length !== 1) {
    throw new TypeError("Checkpoint summary must contain one cycle and control state.");
  }
  const cycleMatch = /^- Cycle: `([^`]+)`(?:[. ].*)?$/.exec(cycleLines[0]);
  const stateMatch = /^- Control state: `([A-Z_]+)`(?:\s|$)/.exec(stateLines[0]);
  if (!cycleMatch || !stateMatch) throw new TypeError("Checkpoint summary is invalid.");
  const cycleId = requireCycleId(cycleMatch[1]);
  const controlState = requireEnum(stateMatch[1], CONTROL_STATES, "control_state");
  return { schemaVersion: 1, cycleId, controlState, source: "human_checkpoint" };
}

export async function readWorkflowStatus(repositoryRoot, { nowMs = Date.now() } = {}) {
  if (!Number.isFinite(nowMs)) {
    throw new TypeError("nowMs must be a finite timestamp.");
  }

  let root;
  try {
    root = await realpath(repositoryRoot);
  } catch {
    throw new TypeError("Repository root is unavailable.");
  }

  const checkpointDirectory = path.join(root, "docs", "agents");
  const checkpointDirectoryReal = await realDirectory(
    checkpointDirectory,
    "Checkpoint directory is unavailable.",
  );
  if (!samePath(checkpointDirectoryReal, checkpointDirectory)) {
    throw new TypeError("Checkpoint directory is outside its approved location.");
  }
  const checkpointPath = await checkedRealPath(
    path.join(checkpointDirectory, "issue-automation-progress.md"),
    checkpointDirectoryReal,
  );
  let checkpointText;
  try {
    checkpointText = await readFile(checkpointPath, "utf8");
  } catch {
    throw new TypeError("Checkpoint file is unavailable.");
  }
  const checkpoint = parseCheckpointText(checkpointText);

  const automationDirectory = path.join(root, ".automation");
  const automationDirectoryReal = await realDirectory(
    automationDirectory,
    "Automation tracker directory is unavailable.",
  );
  if (!samePath(automationDirectoryReal, automationDirectory)) {
    throw new TypeError("Automation directory is outside its approved location.");
  }
  const runsDirectory = path.join(automationDirectory, "runs");
  const runsDirectoryReal = await realDirectory(
    runsDirectory,
    "Run tracker directory is unavailable.",
  );
  if (!samePath(runsDirectoryReal, runsDirectory)) {
    throw new TypeError("Run directory is outside its approved location.");
  }
  const cycleDirectory = path.join(runsDirectory, checkpoint.cycle_id);
  const cycleDirectoryReal = await realDirectory(
    cycleDirectory,
    "Cycle projection is unavailable or mismatched.",
  );
  if (!samePath(cycleDirectoryReal, cycleDirectory)) {
    throw new TypeError("Cycle directory is outside the approved run directory.");
  }

  const projectionPath = await checkedRealPath(
    path.join(cycleDirectoryReal, "monitor-status.json"),
    cycleDirectoryReal,
  );
  const projection = validateProjection(await readJsonFile(projectionPath));
  for (const identity of ["cycleId", "repository", "branch", "controlState"]) {
    const checkpointKey = identity === "cycleId"
      ? "cycle_id"
      : identity === "controlState"
        ? "control_state"
        : identity;
    if (projection[identity] !== checkpoint[checkpointKey]) {
      throw new TypeError(`Checkpoint and projection ${identity} mismatch.`);
    }
  }

  const issues = [];
  for (const issue of projection.issues) {
    const stages = [];
    for (const stage of issue.stages) {
      let handoffStatus = "none";
      if (stage.accepted_handoff !== null) {
        handoffStatus = await verifyHandoff({
          repositoryRoot: root,
          cycleDirectory: cycleDirectoryReal,
          cycleId: projection.cycleId,
          repository: projection.repository,
          branch: projection.branch,
          issueNumber: issue.number,
          stage,
          reference: stage.accepted_handoff,
        }) ? "valid" : "unverified";
      } else if (stage.gate !== "NONE") {
        handoffStatus = "unverified";
      }
      stages.push(stageApiShape(stage, handoffStatus));
    }
    issues.push({
      number: issue.number,
      title: issue.title,
      goal: issue.goal,
      acceptance: issue.acceptance,
      stages,
    });
  }

  return {
    schemaVersion: 1,
    cycleId: projection.cycleId,
    repository: projection.repository,
    branch: projection.branch,
    controlState: projection.controlState,
    updatedAt: projection.updatedAt,
    nextAction: checkpoint.next_action,
    issues,
    workers: projection.workers,
  };
}

export function getWorkerFreshness(worker, nowMs = Date.now()) {
  if (!["working", "waiting", "blocked"].includes(worker?.status)) {
    return "neutral";
  }
  const updatedAtMs = Date.parse(worker.updatedAt);
  if (!Number.isFinite(updatedAtMs) || !Number.isFinite(nowMs)) {
    return "stale";
  }
  return nowMs - updatedAtMs > ACTIVE_FRESHNESS_MS ? "stale" : "fresh";
}
