import { test, expect } from "@playwright/test";

test("an invited member signs in, reloads the shared Catalog, and signs out", async ({ page, request }) => {
  expect((await request.get("/api/catalog")).status()).toBe(401);
  await page.goto("/catalog");
  await expect(page.getByRole("textbox", { name: "Email", exact: true })).toBeVisible();
  await page.getByRole("textbox", { name: "Email", exact: true }).fill("admin@lkks.test");
  await page.getByLabel("Password", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByText("Connected · Admin", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Shared Atlas", exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Catalog totals" }).getByText("2", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Shared Atlas", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Email", exact: true })).toBeVisible();
  await expect(page.getByText("Shared Atlas", { exact: true })).toHaveCount(0);
  expect((await page.request.get("/api/catalog")).status()).toBe(401);
  await page.reload();
  await expect(page.getByText("Shared Atlas", { exact: true })).toHaveCount(0);
});

async function signIn(page: import("@playwright/test").Page, email: string, password = "test-password") {
  await page.goto("/catalog");
  await page.getByRole("textbox", { name: "Email", exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

test("Admin and Staff read the same Books from separate sessions", async ({ page, browser }) => {
  await signIn(page, "admin@lkks.test");
  const staffContext = await browser.newContext();
  try {
    const staff = await staffContext.newPage();
    await signIn(staff, "staff@lkks.test");
    await expect(staff.getByText("Connected · Staff", { exact: true })).toBeVisible();
    await expect(staff.getByRole("table")).toHaveText((await page.getByRole("table").textContent()) || "");
    await staff.getByRole("button", { name: /^Fiction / }).click();
    await expect(staff.getByRole("button", { name: "Shared Story", exact: true })).toBeVisible();
    await expect(staff.getByRole("button", { name: "Shared Atlas", exact: true })).toHaveCount(0);
    await expect(staff.getByRole("button", { name: "Save changes", exact: true })).toHaveCount(0);
    await expect(staff.getByRole("button", { name: "Export CSV", exact: true })).toHaveCount(0);
  } finally { await staffContext.close(); }
});

test("bad credentials and a valid nonmember never expose Catalog records", async ({ page }) => {
  await signIn(page, "admin@lkks.test", "wrong-password");
  await expect(page.getByRole("alert").filter({ hasText: "Email or password" })).toBeVisible();
  await expect(page.getByText("Shared Atlas", { exact: true })).toHaveCount(0);
  await page.getByRole("textbox", { name: "Email", exact: true }).fill("outsider@lkks.test");
  await page.getByLabel("Password", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "does not have access" })).toBeVisible();
  expect((await page.request.get("/api/catalog")).status()).toBe(401);
  await expect(page.getByText("Shared Atlas", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /sign up|register|magic link/i })).toHaveCount(0);
});

test("session cookies are HttpOnly and cross-origin authentication requests are denied", async ({ page }) => {
  const rejected = await page.request.post("/api/auth/sign-in", { headers: { Origin: "https://another-site.test" }, data: { email: "admin@lkks.test", password: "test-password" } });
  expect(rejected.status()).toBe(403);
  await signIn(page, "admin@lkks.test");
  await expect(page.getByRole("button", { name: "Shared Atlas", exact: true })).toBeVisible();
  const authCookies = (await page.context().cookies()).filter((cookie) => cookie.name.includes("auth-token"));
  expect(authCookies.length).toBeGreaterThan(0);
  expect(authCookies.every((cookie) => cookie.httpOnly && cookie.sameSite === "Lax")).toBe(true);
  expect(await page.evaluate(() => document.cookie.includes("auth-token"))).toBe(false);
  const response = await page.request.get("/api/catalog");
  expect(response.headers()["cache-control"]).toContain("no-store");
  const body = await response.json();
  expect(body).not.toHaveProperty("access_token");
  expect(body).not.toHaveProperty("refresh_token");
  const logout = await page.request.post("/api/auth/sign-out", { headers: { Origin: "https://another-site.test" }, data: {} });
  expect(logout.status()).toBe(403);
  expect((await page.request.get("/api/catalog")).status()).toBe(200);
});

test("a delayed Catalog response cannot restore shared data after sign-out", async ({ page }) => {
  await signIn(page, "admin@lkks.test");
  await expect(page.getByRole("button", { name: "Shared Atlas", exact: true })).toBeVisible();
  let release!: () => void;
  let intercepted!: () => void;
  let delivered!: () => void;
  const held = new Promise<void>((resolve) => { release = resolve; });
  const ready = new Promise<void>((resolve) => { intercepted = resolve; });
  const finished = new Promise<void>((resolve) => { delivered = resolve; });
  await page.route("**/api/catalog?**", async (route) => {
    try {
      const response = await route.fetch();
      intercepted();
      await held;
      await route.fulfill({ response });
    } catch { /* Aborted requests after sign-out are expected. */ }
    finally { delivered(); }
  });
  await page.getByRole("button", { name: "Refresh Catalog", exact: true }).click();
  await ready;
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Email", exact: true })).toBeVisible();
  release();
  await finished;
  await page.getByRole("textbox", { name: "Email", exact: true }).fill("staff@lkks.test");
  await expect(page.getByText("Shared Atlas", { exact: true })).toHaveCount(0);
  expect((await page.request.get("/api/catalog")).status()).toBe(401);
});

test("service failure hides Catalog data and Retry revalidates membership", async ({ page, request }) => {
  await signIn(page, "admin@lkks.test");
  await expect(page.getByRole("button", { name: "Shared Atlas", exact: true })).toBeVisible();
  try {
    await request.post("http://127.0.0.1:54329/__test/unavailable", { data: { enabled: true } });
    await page.getByRole("button", { name: "Refresh Catalog", exact: true }).click();
    await expect(page.getByRole("alert").filter({ hasText: "could not be reached" })).toBeVisible();
    await expect(page.getByText("Shared Atlas", { exact: true })).toHaveCount(0);
  } finally { await request.post("http://127.0.0.1:54329/__test/unavailable", { data: { enabled: false } }); }
  await page.getByRole("button", { name: "Retry connection", exact: true }).click();
  await expect(page.getByRole("button", { name: "Shared Atlas", exact: true })).toBeVisible();
});

test("revoking Staff membership denies the next read and clears the visible Catalog", async ({ page, request }) => {
  await signIn(page, "staff@lkks.test");
  await expect(page.getByRole("button", { name: "Shared Atlas", exact: true })).toBeVisible();
  await request.post("http://127.0.0.1:54329/__test/revoke-staff");
  await page.reload();
  await expect(page.getByRole("alert").filter({ hasText: "does not have access" })).toBeVisible();
  await expect(page.getByText("Shared Atlas", { exact: true })).toHaveCount(0);
  expect((await page.request.get("/api/catalog")).status()).toBe(403);
});
