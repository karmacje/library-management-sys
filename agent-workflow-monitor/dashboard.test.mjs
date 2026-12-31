import assert from "node:assert/strict";
import test from "node:test";
import { chromium } from "@playwright/test";
import { createStatusServer } from "./server.mjs";

const CHECKPOINT_PAUSED = {
  schemaVersion: 1,
  cycleId: "paused-test",
  controlState: "PAUSED_USER",
  source: "human_checkpoint",
};

async function startServer(t) {
  const server = createStatusServer({ port: 0 });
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
  return `http://127.0.0.1:${server.address().port}`;
}

async function openDashboard(t, {
  statusResponses,
  controlResponses = [{ status: 503, body: { error: "unavailable" } }],
  reducedMotion = "no-preference",
} = {}) {
  const baseUrl = await startServer(t);
  const browser = await chromium.launch({ headless: true });
  t.after(() => browser.close());
  const context = await browser.newContext({ reducedMotion });
  const page = await context.newPage();
  t.after(() => context.close());
  let statusIndex = 0;
  let controlIndex = 0;
  await page.addInitScript(() => {
    window.__monitorIntervals = [];
    const originalSetInterval = window.setInterval.bind(window);
    window.setInterval = (callback, delay, ...args) => {
      window.__monitorIntervals.push(delay);
      return originalSetInterval(callback, delay, ...args);
    };
  });
  await page.route("**/api/status", (route) => {
    const response = statusResponses[Math.min(statusIndex++, statusResponses.length - 1)];
    return route.fulfill({
      status: response.status ?? 200,
      contentType: "application/json",
      body: JSON.stringify(response.body ?? response),
    });
  });
  await page.route("**/api/control-state", (route) => {
    const response = controlResponses[Math.min(controlIndex++, controlResponses.length - 1)];
    return route.fulfill({
      status: response.status ?? 200,
      contentType: "application/json",
      body: JSON.stringify(response.body ?? response),
    });
  });
  const statusResponse = page.waitForResponse("**/api/status");
  await page.goto(baseUrl);
  await statusResponse;
  return { page };
}

function statusSnapshot({ controlState = "RUNNING", workers = [], issues = [] } = {}) {
  return {
    schemaVersion: 1,
    cycleId: "generated-test",
    updatedAt: new Date().toISOString(),
    controlState,
    repository: "karmacje/library-management-sys",
    branch: "prototype",
    nextAction: "Continue the accepted workflow.",
    issues,
    workers,
  };
}

function worker({ id, agent, name, role, issue = 9, status, currentTask, updatedAt } = {}) {
  return {
    id,
    name,
    agent,
    role,
    issue,
    status,
    currentTask,
    blocker: "",
    nextAction: "Report progress.",
    updatedAt: updatedAt ?? new Date().toISOString(),
  };
}

function issueReport(title = "Retained issue report") {
  return {
    number: 9,
    title,
    goal: "Display validated workflow progress.",
    acceptance: [],
    stages: [],
  };
}

function countResponseCalls(page, pathname) {
  return page.evaluate((path) =>
    performance.getEntriesByType("resource").filter((entry) => new URL(entry.name).pathname === path).length,
  pathname);
}

test("checkpoint-only PAUSED_USER displays five static role characters", async (t) => {
  const { page } = await openDashboard(t, {
    statusResponses: [{ status: 503, body: { error: "unavailable" } }],
    controlResponses: [CHECKPOINT_PAUSED],
  });

  assert.equal(await page.locator(".agent-card").count(), 5);
  assert.equal(await page.locator("#connection-banner").evaluate((el) => el.classList.contains("paused") && !el.classList.contains("error")), true);
  assert.equal(await page.locator("#connection-mark").textContent(), "||");
  assert.equal(await page.locator("#connection-title").textContent(), "Automation paused · checkpoint only");
  assert.match(await page.locator("#connection-message").textContent(), /paused-test.*PAUSED_USER.*human_checkpoint/i);
  assert.equal(await page.locator("#control-state").textContent(), "PAUSED_USER");
  assert.equal(await page.locator("#cycle-id").textContent(), "paused-test");
  assert.equal(await page.locator("#status-source").textContent(), "human_checkpoint · timestamp unavailable");
  assert.deepEqual(await page.locator(".agent-card").evaluateAll((cards) =>
    cards.map((card) => ({
      name: card.querySelector(".agent-name").textContent,
      role: card.querySelector(".agent-role").textContent,
    })),
  ), [
    { name: "Scout", role: "Discovery and eligibility" },
    { name: "Builder", role: "Implementation" },
    { name: "Verifier", role: "Independent verification" },
    { name: "Releaser", role: "Serialized release" },
    { name: "Coordinator", role: "Workflow coordination" },
  ]);
  assert.equal(await page.locator(".agent-card.is-working, .agent-card.is-waiting, .agent-card .coder-scene").count(), 0);
  assert.equal(await page.locator("#office-sim .sim-cube").count(), 5);
  assert.equal(await page.locator("#office-sim .sim-cube-desk.is-empty").count(), 5);
  assert.equal(await page.locator("#office-sim .sim-cube.is-occupied").count(), 0);
  assert.equal(await page.locator("#office-sim .office-actor").count(), 5);
  assert.equal(await page.locator(".agent-card.is-goofy").count(), 5);
  assert.equal(await page.locator(".agent-card .idle-mug").count(), 5);
  assert.equal(await page.locator(".agent-card").evaluateAll((cards) => cards.every((card) =>
    !card.hasAttribute("data-worker-id") &&
    !card.hasAttribute("data-agent-id") &&
    !card.querySelector(".agent-assignment, .agent-detail, .agent-state.working, .agent-state.waiting") &&
    card.querySelector(".agent-state")?.textContent === "No active report" &&
    card.querySelector(".agent-bubble.is-banter .agent-bubble-meta")?.textContent === "banter · no active report" &&
    (card.querySelector(".agent-bubble-text")?.textContent?.trim().length ?? 0) > 0 &&
    getComputedStyle(card.querySelector(".sprite")).animationName !== "none",
  )), true);
  assert.equal(await page.locator(".agent-card button, dialog").count(), 0);
  await page.locator(".agent-card").first().click();
  assert.equal(await page.locator("dialog, [role='dialog']").count(), 0);
  assert.deepEqual(await page.evaluate(() => window.__monitorIntervals), [30000, 300000]);
  assert.equal(await countResponseCalls(page, "/api/control-state"), 1);
});

test("valid generated status takes precedence and empty worker reports show placeholders", async (t) => {
  const { page } = await openDashboard(t, {
    statusResponses: [statusSnapshot()],
    controlResponses: [CHECKPOINT_PAUSED],
  });

  assert.equal(await page.locator(".agent-card").count(), 5);
  assert.equal(await page.locator("#cycle-id").textContent(), "generated-test");
  assert.equal(await page.locator("#control-state").textContent(), "RUNNING");
  assert.equal(await page.locator("#status-source").textContent(), "GET /api/status");
  assert.equal(await countResponseCalls(page, "/api/control-state"), 0);
  assert.equal(await page.locator(".agent-card.is-working, .agent-card.is-waiting").count(), 0);
});

test("fresh RUNNING workers receive working and role-specific waiting animations", async (t) => {
  const { page } = await openDashboard(t, {
    statusResponses: [
      statusSnapshot({
        workers: [
          worker({
            id: "worker-builder",
            agent: "agent2",
            name: "Builder",
            role: "Implementation",
            status: "working",
            currentTask: "Implement the requested change.",
          }),
          worker({
            id: "worker-verifier",
            agent: "agent3",
            name: "Verifier",
            role: "Independent verification",
            status: "waiting",
            currentTask: "Wait for implementation.",
          }),
        ],
      }),
    ],
  });

  const working = page.locator(".agent-card[data-worker-id='worker-builder']");
  const waiting = page.locator(".agent-card[data-worker-id='worker-verifier']");
  assert.equal(await working.count(), 1);
  assert.equal(await working.evaluate((card) => card.classList.contains("is-working")), true);
  assert.equal(await working.locator(".coder-scene").count(), 1);
  assert.equal(await working.locator(".coder-scene.is-frantic").count(), 0);
  assert.equal(await working.locator(".coder-hands").evaluate((hands) => getComputedStyle(hands).animationName), "typing-hands");
  assert.equal(await waiting.evaluate((card) => card.classList.contains("is-waiting")), true);
  assert.equal(await waiting.locator(".sprite").evaluate((sprite) => getComputedStyle(sprite).animationName), "wait-verifier");
});

test("fresh RUNNING repair or fix tasks render the frantic flame coder scene", async (t) => {
  const { page } = await openDashboard(t, {
    statusResponses: [
      statusSnapshot({
        workers: [
          worker({
            id: "worker-repair",
            agent: "agent2",
            name: "Builder",
            role: "Implementation",
            status: "working",
            currentTask: "Repair failed Playwright assertion.",
          }),
        ],
      }),
    ],
  });

  const scene = page.locator(".agent-card[data-worker-id='worker-repair'] .coder-scene.is-frantic");
  assert.equal(await scene.count(), 1);
  assert.equal(await scene.locator(".coder-flame").evaluate((flame) => getComputedStyle(flame).animationName), "flame-flicker");
});

test("fresh workers remain static when generated control state is PAUSED_USER", async (t) => {
  const { page } = await openDashboard(t, {
    statusResponses: [
      statusSnapshot({
        controlState: "PAUSED_USER",
        workers: [worker({
          id: "worker-builder",
          agent: "agent2",
          name: "Builder",
          role: "Implementation",
          status: "working",
          currentTask: "Retained report.",
        })],
      }),
    ],
  });

  assert.equal(await page.locator(".agent-card[data-worker-id='worker-builder']").count(), 1);
  assert.equal(await page.locator(".agent-card.is-working, .agent-card.is-waiting").count(), 0);
});

test("blocked, paused-credits, and complete generated states suppress worker animations", async (t) => {
  for (const controlState of ["PAUSED_CREDITS", "BLOCKED_MANUAL", "COMPLETE"]) {
    await t.test(controlState, async (subtest) => {
      const { page } = await openDashboard(subtest, {
        statusResponses: [
          statusSnapshot({
            controlState,
            workers: [worker({
              id: "worker-builder",
              agent: "agent2",
              name: "Builder",
              role: "Implementation",
              status: "waiting",
              currentTask: "Wait for authorization.",
            })],
          }),
        ],
      });

      assert.equal(await page.locator(".agent-card.is-working, .agent-card.is-waiting").count(), 0);
    });
  }
});

test("stale workers remain static while retaining their reported status", async (t) => {
  const { page } = await openDashboard(t, {
    statusResponses: [
      statusSnapshot({
        workers: [worker({
          id: "worker-builder",
          agent: "agent2",
          name: "Builder",
          role: "Implementation",
          status: "working",
          currentTask: "Stale report.",
          updatedAt: new Date(Date.now() - 10 * 60 * 1000 - 1).toISOString(),
        })],
      }),
    ],
  });

  const card = page.locator(".agent-card[data-worker-id='worker-builder']");
  assert.equal(await card.locator(".agent-state").textContent(), "Working · stale");
  assert.equal(await card.evaluate((element) => element.classList.contains("is-working") || element.classList.contains("is-waiting")), false);
});

test("unavailable status and control-state feeds show placeholders without inventing pause state", async (t) => {
  const { page } = await openDashboard(t, {
    statusResponses: [{ status: 503, body: { error: "unavailable" } }],
    controlResponses: [{ status: 503, body: { error: "unavailable" } }],
  });

  assert.equal(await page.locator(".agent-card").count(), 5);
  assert.equal(await page.locator("#connection-banner").evaluate((el) => el.classList.contains("error") && !el.classList.contains("paused")), true);
  assert.equal(await page.locator("#connection-title").textContent(), "Tracker unavailable");
  assert.equal(await page.locator("#control-state").textContent(), "Unavailable");
  assert.notEqual(await page.locator("#control-state").textContent(), "PAUSED_USER");
  assert.equal(await page.locator("#status-source").textContent(), "Unavailable");
  assert.equal(await page.locator(".agent-card.is-working, .agent-card.is-waiting").count(), 0);
});

test("invalid checkpoint control-state data is not displayed as authoritative", async (t) => {
  const { page } = await openDashboard(t, {
    statusResponses: [{ status: 503, body: { error: "unavailable" } }],
    controlResponses: [{
      schemaVersion: 1,
      cycleId: "paused-test",
      controlState: "PAUSED_USER",
      source: "human_checkpoint",
      worker: { status: "working" },
    }],
  });

  assert.equal(await page.locator("#connection-banner").evaluate((el) => el.classList.contains("error") && !el.classList.contains("paused")), true);
  assert.equal(await page.locator("#connection-title").textContent(), "Tracker unavailable");
  assert.equal(await page.locator("#control-state").textContent(), "Unavailable");
  assert.equal(await page.locator("#status-source").textContent(), "Unavailable");
  assert.equal(await page.locator(".agent-card").count(), 5);
  assert.equal(await page.locator(".agent-card.is-working, .agent-card.is-waiting").count(), 0);
});

test("failed refresh retains the last good report but shows checkpoint state and stops animation", async (t) => {
  const { page } = await openDashboard(t, {
    statusResponses: [
      statusSnapshot({
        issues: [issueReport()],
        workers: [worker({
          id: "worker-builder",
          agent: "agent2",
          name: "Builder",
          role: "Implementation",
          status: "working",
          currentTask: "Last good task report.",
        })],
      }),
      { status: 503, body: { error: "unavailable" } },
    ],
    controlResponses: [CHECKPOINT_PAUSED],
  });
  assert.equal(await page.locator(".agent-card.is-working").count(), 1);

  const statusResponse = page.waitForResponse((response) =>
    new URL(response.url()).pathname === "/api/status",
  );
  const controlResponse = page.waitForResponse((response) =>
    new URL(response.url()).pathname === "/api/control-state",
  );
  await page.locator("#refresh-button").click();
  await Promise.all([statusResponse, controlResponse]);

  assert.equal(await page.locator("#connection-title").textContent(), "Tracker unavailable · showing last good report");
  assert.equal(await page.locator("#cycle-id").textContent(), "paused-test");
  assert.equal(await page.locator("#control-state").textContent(), "PAUSED_USER");
  assert.equal(await page.locator("#status-source").textContent(), "human_checkpoint · timestamp unavailable");
  assert.equal(await page.locator(".issue-report h2").textContent(), "Retained issue report");
  assert.equal(await page.locator(".agent-card .agent-bubble").textContent(), "Last good task report.");
  assert.equal(await page.locator(".agent-card.is-working, .agent-card.is-waiting").count(), 0);
  assert.match(await page.locator("#connection-message").textContent(), /Last good tracker update:/);
});

test("non-503 status errors stay error banners even when checkpoint is PAUSED_USER", async (t) => {
  const { page } = await openDashboard(t, {
    statusResponses: [{ status: 500, body: { error: "internal error" } }],
    controlResponses: [CHECKPOINT_PAUSED],
  });

  assert.equal(await page.locator("#connection-banner").evaluate((el) => el.classList.contains("error") && !el.classList.contains("paused")), true);
  assert.equal(await page.locator("#connection-title").textContent(), "Tracker unavailable");
  assert.equal(await page.locator("#control-state").textContent(), "PAUSED_USER");
  assert.equal(await page.locator(".agent-card.is-working, .agent-card.is-waiting").count(), 0);
});

test("real task-bubble text changes trigger a one-shot transition only when text differs", async (t) => {
  const { page } = await openDashboard(t, {
    statusResponses: [
      statusSnapshot({
        workers: [worker({
          id: "worker-builder",
          agent: "agent2",
          name: "Builder",
          role: "Implementation",
          status: "working",
          currentTask: "Initial task.",
        })],
      }),
      statusSnapshot({
        workers: [worker({
          id: "worker-builder",
          agent: "agent2",
          name: "Builder",
          role: "Implementation",
          status: "working",
          currentTask: "Initial task.",
        })],
      }),
      statusSnapshot({
        workers: [worker({
          id: "worker-builder",
          agent: "agent2",
          name: "Builder",
          role: "Implementation",
          status: "working",
          currentTask: "Updated task.",
        })],
      }),
    ],
  });

  const bubble = page.locator(".agent-card[data-worker-id='worker-builder'] .agent-bubble");
  assert.equal(await bubble.evaluate((el) => el.classList.contains("bubble-updated")), false);

  const unchangedRefresh = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/status");
  await page.locator("#refresh-button").click();
  await unchangedRefresh;
  assert.equal(await bubble.evaluate((el) => el.classList.contains("bubble-updated")), false);

  const changedRefresh = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/status");
  await page.locator("#refresh-button").click();
  await changedRefresh;
  assert.equal(await bubble.textContent(), "Updated task.");
  assert.equal(await bubble.evaluate((el) => el.classList.contains("bubble-updated")), true);
  assert.equal(await bubble.evaluate((el) => getComputedStyle(el).animationName), "bubble-refresh");
});

test("reduced motion disables worker and bubble animations", async (t) => {
  const { page } = await openDashboard(t, {
    reducedMotion: "reduce",
    statusResponses: [
      statusSnapshot({
        workers: [worker({
          id: "worker-builder",
          agent: "agent2",
          name: "Builder",
          role: "Implementation",
          status: "working",
          currentTask: "Implement the requested change.",
        })],
      }),
      statusSnapshot({
        workers: [worker({
          id: "worker-builder",
          agent: "agent2",
          name: "Builder",
          role: "Implementation",
          status: "working",
          currentTask: "Refined task.",
        })],
      }),
    ],
  });

  const card = page.locator(".agent-card[data-worker-id='worker-builder']");
  assert.equal(await card.evaluate((element) => element.classList.contains("is-working")), true);
  assert.equal(await card.locator(".coder-hands").evaluate((hands) => getComputedStyle(hands).animationName), "none");

  const changedRefresh = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/status");
  await page.locator("#refresh-button").click();
  await changedRefresh;
  assert.equal(await card.locator(".agent-bubble").evaluate((el) => getComputedStyle(el).animationName), "none");
});

test("reduced motion disables goofy lounge animations on no-report placeholders", async (t) => {
  const { page } = await openDashboard(t, {
    reducedMotion: "reduce",
    statusResponses: [{ status: 503, body: { error: "unavailable" } }],
    controlResponses: [CHECKPOINT_PAUSED],
  });

  assert.equal(await page.locator(".agent-card.is-goofy").count(), 5);
  assert.equal(await page.locator(".agent-card.is-goofy .sprite").first().evaluate((el) => getComputedStyle(el).animationName), "none");
  assert.equal(await page.locator(".agent-card.is-goofy .idle-mug").first().evaluate((el) => getComputedStyle(el).animationName), "none");
});
