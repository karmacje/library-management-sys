import { test, expect, type Page, type APIRequestContext } from "@playwright/test";

const origin = "http://127.0.0.1:3110";
test("existing-account acceptance uses the entered credentials even when another account has a session", async ({ page }) => {
  await admin(page);
  await invite(page, "outsider@lkks.test");
  await expect(page.getByRole("status").filter({ hasText: "No email was sent" })).toBeVisible();
  const link = await page.getByRole("link", { name: "Acceptance link for outsider@lkks.test", exact: true }).getAttribute("href");
  await page.goto(link!);
  await page.getByRole("textbox", { name: "Email", exact: true }).fill("outsider@lkks.test");
  await page.getByLabel("Password", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "Accept invitation", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Invitation accepted" })).toBeVisible();
  await page.getByRole("link", { name: "Open shared Catalog", exact: true }).click();
  await expect(page.getByText("Connected · Staff", { exact: true })).toBeVisible();
  // Restore the shared fixture so the independent existing-account journey
  // below can still exercise a fresh pending invitation for this recipient.
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await admin(page);
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Remove access for outsider@lkks.test", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Staff access removed" })).toBeVisible();
});

async function admin(page: Page) {
  await page.goto("/catalog");
  await page.getByRole("textbox", { name: "Email", exact: true }).fill("admin@lkks.test");
  await page.getByLabel("Password", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("region", { name: "Manage library access" })).toBeVisible();
}
async function invite(page: Page, email: string) {
  await page.getByRole("textbox", { name: "Staff email", exact: true }).fill(email);
  await page.getByRole("button", { name: "Invite Staff", exact: true }).click();
}
async function letter(request: APIRequestContext, email: string) {
  return (await request.get(`http://127.0.0.1:54329/__test/mailbox?email=${encodeURIComponent(email)}`)).json();
}
async function accept(page: Page, url: string) {
  await page.goto(url);
  await page.getByLabel("New password", { exact: true }).fill("isolated-staff-password");
  await page.getByLabel("Confirm password", { exact: true }).fill("isolated-staff-password");
  await page.getByRole("button", { name: "Accept invitation", exact: true }).click();
}

test("closing a removal confirmation with a window focus event preserves the removal and its feedback", async ({ page, browser, request }) => {
  const email = "focus-staff@lkks.test";
  await admin(page);
  await invite(page, email);
  await expect(page.getByRole("status").filter({ hasText: "Invitation email sent" })).toBeVisible();
  const mail = await letter(request, email);
  const context = await browser.newContext();
  try {
    const staff = await context.newPage();
    await accept(staff, mail.url);
    await expect(staff.getByRole("status").filter({ hasText: "Invitation accepted" })).toBeVisible();
    await page.getByRole("button", { name: "Refresh Catalog", exact: true }).click();
    const remove = page.getByRole("button", { name: `Remove access for ${email}`, exact: true });
    await expect(remove).toBeVisible();
    // A native confirmation can return focus to its parent window before
    // the mutation finishes. Reproduce that browser event deterministically.
    await page.evaluate(() => { window.confirm = () => { window.dispatchEvent(new Event("focus")); return true; }; });
    await remove.click();
    await expect(page.getByRole("status").filter({ hasText: "Staff access removed" })).toBeVisible();
    await expect(page.getByRole("button", { name: `Remove access for ${email}`, exact: true })).toHaveCount(0);
    expect((await staff.request.get("/api/catalog")).status()).toBe(403);
  } finally { await context.close(); }
});

test("Admin emails an isolated recipient; acceptance grants Staff, server denies administration, removal blocks the existing session", async ({ page, browser, request }) => {
  const email = "new-staff@lkks.test";
  await admin(page);
  await invite(page, email);
  await expect(page.getByRole("status").filter({ hasText: "Invitation email sent" })).toBeVisible();
  const mail = await letter(request, email);
  const recipient = await browser.newContext();
  try {
    const staff = await recipient.newPage();
    await accept(staff, mail.url);
    await expect(staff.getByRole("status").filter({ hasText: "Invitation accepted" })).toBeVisible();
    expect(staff.url()).not.toContain("token_hash");
    await staff.getByRole("link", { name: "Open shared Catalog", exact: true }).click();
    await expect(staff.getByText("Connected · Staff", { exact: true })).toBeVisible();
    await expect(staff.getByRole("button", { name: "Shared Atlas", exact: true })).toBeVisible();
    await expect(staff.getByRole("region", { name: "Manage library access" })).toHaveCount(0);
    expect((await staff.request.get("/api/members")).status()).toBe(403);
    for (const data of [{ action: "invite", email: "forbidden@lkks.test" }, { action: "remove", id: mail.account.id }, { action: "cancel", id: new URL(mail.url).searchParams.get("invitation") }]) {
      expect((await staff.request.post("/api/members", { headers: { Origin: origin }, data })).status()).toBe(403);
    }
    await page.getByRole("button", { name: "Refresh Catalog", exact: true }).click();
    const remove = page.getByRole("button", { name: `Remove access for ${email}`, exact: true });
    await expect(remove).toBeVisible();
    page.once("dialog", (dialog) => dialog.accept());
    await remove.click();
    await expect(page.getByRole("status").filter({ hasText: "Staff access removed" })).toBeVisible();
    expect((await staff.request.get("/api/catalog")).status()).toBe(403);
    await staff.reload();
    await expect(staff.getByText("Shared Atlas", { exact: true })).toHaveCount(0);
    await expect(staff.getByRole("alert").filter({ hasText: "does not have access" })).toBeVisible();
    await expect(page.getByText("Connected · Admin", { exact: true })).toBeVisible();
  } finally { await recipient.close(); }
});

test("cancelled invitations cannot grant access and sending errors never claim success", async ({ page, browser, request }) => {
  await admin(page);
  await invite(page, "cancelled@lkks.test");
  await expect(page.getByRole("status").filter({ hasText: "Invitation email sent" })).toBeVisible();
  const mail = await letter(request, "cancelled@lkks.test");
  await page.getByRole("button", { name: "Cancel invitation for cancelled@lkks.test", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Invitation cancelled" })).toBeVisible();
  const context = await browser.newContext();
  try {
    const recipient = await context.newPage();
    await accept(recipient, mail.url);
    await expect(recipient.getByRole("alert").filter({ hasText: "cancelled, expired" })).toBeVisible();
    expect((await recipient.request.get("/api/catalog")).status()).toBe(401);
  } finally { await context.close(); }
  await request.post("http://127.0.0.1:54329/__test/mail-failure", { data: { enabled: true } });
  try {
    await invite(page, "failed@lkks.test");
    await expect(page.getByRole("alert").filter({ hasText: "Invitation email was rejected" })).toBeVisible();
    await expect(page.getByText("email failed · no access granted", { exact: true })).toBeVisible();
    expect(await letter(request, "failed@lkks.test")).toBeNull();
  } finally { await request.post("http://127.0.0.1:54329/__test/mail-failure", { data: { enabled: false } }); }
});

test("an existing account accepts only its own invitation with its existing password; repeated invitations are blocked", async ({ page, browser }) => {
  await admin(page);
  await invite(page, "outsider@lkks.test");
  await expect(page.getByRole("status").filter({ hasText: "No email was sent" })).toBeVisible();
  const link = await page.getByRole("link", { name: "Acceptance link for outsider@lkks.test", exact: true }).getAttribute("href");
  await invite(page, "outsider@lkks.test");
  await expect(page.getByRole("alert").filter({ hasText: "already has access or a pending invitation" })).toBeVisible();
  const context = await browser.newContext();
  try {
    const recipient = await context.newPage();
    await recipient.goto(link!);
    await recipient.getByRole("textbox", { name: "Email", exact: true }).fill("outsider@lkks.test");
    await recipient.getByLabel("Password", { exact: true }).fill("test-password");
    await recipient.getByRole("button", { name: "Accept invitation", exact: true }).click();
    await expect(recipient.getByRole("status").filter({ hasText: "Invitation accepted" })).toBeVisible();
    await recipient.getByRole("link", { name: "Open shared Catalog", exact: true }).click();
    await expect(recipient.getByText("Connected · Staff", { exact: true })).toBeVisible();
    await expect(recipient.getByRole("button", { name: "Shared Atlas", exact: true })).toBeVisible();
  } finally { await context.close(); }
});

test("membership requests enforce origin and reject role/library injection; sign-out clears other tabs and local recovery remains empty", async ({ page, context }) => {
  await admin(page);
  const other = await context.newPage();
  await other.goto("/catalog");
  await expect(other.getByRole("button", { name: "Shared Atlas", exact: true })).toBeVisible();
  expect((await page.request.post("/api/members", { headers: { Origin: "https://foreign.test" }, data: { action: "invite", email: "csrf@lkks.test" } })).status()).toBe(403);
  expect((await page.request.post("/api/members", { headers: { Origin: origin }, data: { action: "invite", email: "injected@lkks.test", role: "admin", libraryId: "other" } })).status()).toBe(400);
  const list = await page.request.get("/api/members");
  expect(list.headers()["cache-control"]).toContain("no-store");
  expect((await list.text())).not.toContain("sb_secret_");
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(other.getByRole("textbox", { name: "Email", exact: true })).toBeVisible();
  await expect(other.getByText("Shared Atlas", { exact: true })).toHaveCount(0);
  await expect(other.getByRole("region", { name: "Manage library access" })).toHaveCount(0);
  expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([]);
  expect((await other.request.get("/api/members")).status()).toBe(401);
});

test("a role downgrade immediately denies server administration and removes the Admin panel after revalidation", async ({ page, request }) => {
  await admin(page);
  await request.post("http://127.0.0.1:54329/__test/admin-role", { data: { role: "staff" } });
  try {
    expect((await page.request.get("/api/members")).status()).toBe(403);
    expect((await page.request.post("/api/members", { headers: { Origin: origin }, data: { action: "invite", email: "downgraded@lkks.test" } })).status()).toBe(403);
    await page.getByRole("button", { name: "Refresh Catalog", exact: true }).click();
    await expect(page.getByText("Connected · Staff", { exact: true })).toBeVisible();
    await expect(page.getByRole("region", { name: "Manage library access" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Shared Atlas", exact: true })).toBeVisible();
  } finally { await request.post("http://127.0.0.1:54329/__test/admin-role", { data: { role: "admin" } }); }
});

test("a delayed Admin membership list cannot reappear after sign-out", async ({ page }) => {
  await admin(page);
  let release!: () => void;
  let intercepted!: () => void;
  const held = new Promise<void>((resolve) => { release = resolve; });
  const ready = new Promise<void>((resolve) => { intercepted = resolve; });
  await page.route("**/api/members", async (route) => {
    try {
      const response = await route.fetch(); intercepted(); await held;
      await route.fulfill({ response });
    } catch { /* Aborting a private request on sign-out is expected. */ }
  });
  await page.getByRole("button", { name: "Refresh Catalog", exact: true }).click();
  await ready;
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  release();
  await expect(page.getByRole("textbox", { name: "Email", exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Manage library access" })).toHaveCount(0);
  await expect(page.getByText("Shared Atlas", { exact: true })).toHaveCount(0);
});
