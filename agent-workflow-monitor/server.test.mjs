import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { request as httpRequest } from "node:http";
import path from "node:path";
import test from "node:test";
import { createStatusServer } from "./server.mjs";

const CHECKPOINT_START = "<!-- monitor-checkpoint:start -->";
const CHECKPOINT_END = "<!-- monitor-checkpoint:end -->";

function checkpoint(overrides = {}) {
  return {
    schema_version: 1,
    cycle_id: "monitor-server-test",
    repository: "karmacje/library-management-sys",
    branch: "prototype",
    control_state: "RUNNING",
    updated_at: "2027-01-01T00:00:00.000Z",
    next_action: "Read the workflow tracker.",
    ...overrides,
  };
}

function projection() {
  return {
    schema_version: 1,
    cycle_id: "monitor-server-test",
    repository: "karmacje/library-management-sys",
    branch: "prototype",
    control_state: "RUNNING",
    updated_at: "2027-01-01T00:00:00.000Z",
    issues: [],
    workers: [],
  };
}

async function createTrackerFixture(t) {
  const root = await mkdtemp(path.join(process.cwd(), ".monitor-server-fixture-"));
  t.after(() => rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 20 }));

  const checkpointPath = path.join(root, "docs", "agents", "issue-automation-progress.md");
  const projectionPath = path.join(
    root,
    ".automation",
    "runs",
    "monitor-server-test",
    "monitor-status.json",
  );
  await mkdir(path.dirname(checkpointPath), { recursive: true });
  await mkdir(path.dirname(projectionPath), { recursive: true });
  await writeFile(
    checkpointPath,
    `# Workflow checkpoint\n${CHECKPOINT_START}\n${JSON.stringify(checkpoint())}\n${CHECKPOINT_END}\n`,
    "utf8",
  );
  await writeFile(projectionPath, JSON.stringify(projection()), "utf8");

  return { root, checkpointPath, projectionPath };
}

async function createControlStateFixture(t) {
  const root = await mkdtemp(path.join(process.cwd(), ".monitor-control-fixture-"));
  t.after(() => rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 20 }));

  const checkpointPath = path.join(root, "docs", "agents", "issue-automation-progress.md");
  await mkdir(path.dirname(checkpointPath), { recursive: true });
  await writeFile(
    checkpointPath,
    [
      "# Issue automation checkpoint",
      "",
      "- Cycle: `monitor-server-test`. Repository: `karmacje/library-management-sys`.",
      "- Control state: `PAUSED_USER` pending the next authorized action.",
      "",
      "## Historical notes",
      "- Control state: `RUNNING`",
      "",
    ].join("\n"),
    "utf8",
  );

  return { root, checkpointPath };
}

async function startServer(t, repositoryRoot) {
  const server = createStatusServer({ port: 0, repositoryRoot });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  t.after(
    () =>
      new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      }),
  );

  const { port } = server.address();
  return { baseUrl: `http://127.0.0.1:${port}`, port };
}

async function writeCheckpoint(filePath, value) {
  await writeFile(
    filePath,
    `# Workflow checkpoint\n${CHECKPOINT_START}\n${JSON.stringify(value)}\n${CHECKPOINT_END}\n`,
    "utf8",
  );
}

async function requestStatusWithHeaders(port, headers) {
  return requestPathWithHeaders(port, "/api/status", headers);
}

async function requestControlStateWithHeaders(port, headers) {
  return requestPathWithHeaders(port, "/api/control-state", headers);
}

async function requestPathWithHeaders(port, requestPath, headers) {
  return new Promise((resolve, reject) => {
    const request = httpRequest(
      { hostname: "127.0.0.1", port, path: requestPath, headers },
      (response) => {
        response.resume();
        response.once("end", () => resolve(response.statusCode));
      },
    );
    request.once("error", reject);
    request.end();
  });
}

test("serves a validated tracker response and reads changed files on each request", async (t) => {
  const fixture = await createTrackerFixture(t);
  const { baseUrl } = await startServer(t, fixture.root);

  const firstResponse = await fetch(`${baseUrl}/api/status`);
  assert.equal(firstResponse.status, 200);
  assert.match(firstResponse.headers.get("cache-control"), /no-store/);
  assert.equal((await firstResponse.json()).nextAction, "Read the workflow tracker.");

  await writeCheckpoint(fixture.checkpointPath, checkpoint({ next_action: "Read it again." }));
  const secondResponse = await fetch(`${baseUrl}/api/status`);
  assert.equal(secondResponse.status, 200);
  assert.equal((await secondResponse.json()).nextAction, "Read it again.");
});

test("returns a safe 503 when the checkpoint or projection is absent", async (t) => {
  for (const missingFile of ["checkpoint", "projection"]) {
    await t.test(missingFile, async (subtest) => {
      const fixture = await createTrackerFixture(subtest);
      const { baseUrl } = await startServer(subtest, fixture.root);
      await rm(missingFile === "checkpoint" ? fixture.checkpointPath : fixture.projectionPath);

      const response = await fetch(`${baseUrl}/api/status`);
      assert.equal(response.status, 503);
      const body = await response.json();
      assert.equal(typeof body.error, "string");
      assert.ok(body.error.length > 0);
      assert.equal(body.error.includes(fixture.root), false);
    });
  }
});

test("rejects unexpected Host and Origin headers", async (t) => {
  const fixture = await createTrackerFixture(t);
  const { baseUrl, port } = await startServer(t, fixture.root);

  assert.equal(
    await requestStatusWithHeaders(port, { host: `example.test:${port}` }),
    403,
  );

  const rejectedOrigin = await fetch(`${baseUrl}/api/status`, {
    headers: { origin: "https://example.test" },
  });
  assert.equal(rejectedOrigin.status, 403);
});

test("rejects non-GET methods", async (t) => {
  const fixture = await createTrackerFixture(t);
  const { baseUrl } = await startServer(t, fixture.root);

  const response = await fetch(`${baseUrl}/api/status`, { method: "POST" });
  assert.equal(response.status, 405);
  assert.equal(response.headers.get("allow"), "GET");
});

test("does not accept a request-supplied tracker path or body", async (t) => {
  const fixture = await createTrackerFixture(t);
  const { baseUrl } = await startServer(t, fixture.root);

  const pathQuery = await fetch(
    `${baseUrl}/api/status?path=${encodeURIComponent(fixture.checkpointPath)}`,
  );
  assert.equal(pathQuery.status, 200);
  assert.equal((await pathQuery.json()).nextAction, "Read the workflow tracker.");

  const bodyRequest = await fetch(`${baseUrl}/api/status`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ repositoryRoot: fixture.root }),
  });
  assert.equal(bodyRequest.status, 400);

  const nestedPath = await fetch(`${baseUrl}/api/status/${encodeURIComponent(fixture.root)}`);
  assert.equal(nestedPath.status, 404);
});

test("serves the exact control-only checkpoint response", async (t) => {
  const fixture = await createControlStateFixture(t);
  const { baseUrl } = await startServer(t, fixture.root);

  const response = await fetch(`${baseUrl}/api/control-state`);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("cache-control"), /no-store/);
  assert.deepEqual(await response.json(), {
    schemaVersion: 1,
    cycleId: "monitor-server-test",
    controlState: "PAUSED_USER",
    source: "human_checkpoint",
  });

  const pathQuery = await fetch(
    `${baseUrl}/api/control-state?path=${encodeURIComponent(fixture.checkpointPath)}`,
  );
  assert.equal(pathQuery.status, 200);
  assert.equal((await pathQuery.json()).cycleId, "monitor-server-test");

  const bodyRequest = await fetch(`${baseUrl}/api/control-state`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ repositoryRoot: fixture.root }),
  });
  assert.equal(bodyRequest.status, 400);

  const nestedPath = await fetch(`${baseUrl}/api/control-state/${encodeURIComponent(fixture.root)}`);
  assert.equal(nestedPath.status, 404);
});

test("returns a safe 503 when the control checkpoint is absent or invalid", async (t) => {
  await t.test("absent", async (subtest) => {
    const fixture = await createControlStateFixture(subtest);
    const { baseUrl } = await startServer(subtest, fixture.root);
    await rm(fixture.checkpointPath);

    const response = await fetch(`${baseUrl}/api/control-state`);
    assert.equal(response.status, 503);
    const body = await response.json();
    assert.equal(typeof body.error, "string");
    assert.ok(body.error.length > 0);
    assert.equal(body.error.includes(fixture.root), false);
  });

  await t.test("invalid", async (subtest) => {
    const fixture = await createControlStateFixture(subtest);
    const { baseUrl } = await startServer(subtest, fixture.root);
    const invalidText = await readFile(fixture.checkpointPath, "utf8");
    await writeFile(
      fixture.checkpointPath,
      invalidText.replace("PAUSED_USER", "UNKNOWN"),
      "utf8",
    );

    const response = await fetch(`${baseUrl}/api/control-state`);
    assert.equal(response.status, 503);
    const body = await response.json();
    assert.equal(typeof body.error, "string");
    assert.ok(body.error.length > 0);
    assert.equal(body.error.includes(fixture.root), false);
  });
});

test("rejects unexpected Host and Origin headers on the control route", async (t) => {
  const fixture = await createControlStateFixture(t);
  const { port } = await startServer(t, fixture.root);

  assert.equal(
    await requestControlStateWithHeaders(port, { host: `example.test:${port}` }),
    403,
  );

  const baseUrl = `http://127.0.0.1:${port}`;
  const rejectedOrigin = await fetch(`${baseUrl}/api/control-state`, {
    headers: { origin: "https://example.test" },
  });
  assert.equal(rejectedOrigin.status, 403);
});

test("rejects non-GET methods on the control route", async (t) => {
  const fixture = await createControlStateFixture(t);
  const { baseUrl } = await startServer(t, fixture.root);

  const response = await fetch(`${baseUrl}/api/control-state`, { method: "POST" });
  assert.equal(response.status, 405);
  assert.equal(response.headers.get("allow"), "GET");
});

test("keeps status unavailable without machine-readable checkpoint or projection", async (t) => {
  await t.test("machine-readable block absent", async (subtest) => {
    const fixture = await createControlStateFixture(subtest);
    const { baseUrl } = await startServer(subtest, fixture.root);

    const response = await fetch(`${baseUrl}/api/status`);
    assert.equal(response.status, 503);
  });

  await t.test("projection absent", async (subtest) => {
    const fixture = await createTrackerFixture(subtest);
    const { baseUrl } = await startServer(subtest, fixture.root);
    await rm(fixture.projectionPath);

    const response = await fetch(`${baseUrl}/api/status`);
    assert.equal(response.status, 503);
  });
});
