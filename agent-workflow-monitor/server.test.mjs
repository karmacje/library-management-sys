import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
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
  return new Promise((resolve, reject) => {
    const request = httpRequest(
      { hostname: "127.0.0.1", port, path: "/api/status", headers },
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
