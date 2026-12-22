import { test, expect } from "@playwright/test";

test("Staff retries a lost success response and merges a correction into the existing category", async ({ page }) => {
  await signIn(page, "staff@lkks.test");
  const sample = page.locator("section").filter({ has: page.getByRole("heading", { name: "Connected capture · sample contribution", exact: true }) });
  await sample.getByLabel("Title", { exact: true }).fill("Staff Merge Target");
  let lost = false;
  await page.route("**/api/catalog/mutate", async (route) => {
    if (!lost && route.request().postDataJSON().action === "contribute") {
      const committed = await route.fetch();
      expect(committed.ok()).toBe(true);
      lost = true;
      await route.abort("failed");
    } else await route.continue();
  });
  const save=sample.getByRole("button", { name: "Save / retry sample contribution", exact: true });
  await save.click();
  await expect(sample.getByRole("status")).toContainText("Save could not be confirmed");
  await save.click();
  await expect(sample.getByRole("status")).toHaveText("Already saved. Copies unchanged.");
  await page.unroute("**/api/catalog/mutate");
  await sample.getByRole("button", { name: "Start another physical copy", exact: true }).click();
  await sample.getByLabel("Title", { exact: true }).fill("Staff Merge Source");
  await sample.getByRole("combobox", { name: "Genre", exact: true }).selectOption({ label: "Fiction" });
  await sample.getByRole("combobox", { name: "Sub-genre", exact: true }).selectOption({ label: "Manga" });
  await save.click();
  await expect(sample.getByRole("status")).toHaveText("Saved to shared Catalog.");
  await page.getByRole("button", { name: "Staff Merge Source", exact: true }).click();
  const dialog=page.getByRole("dialog");
  await dialog.getByLabel("Title", { exact: true }).fill("Staff Merge Target");
  await dialog.getByLabel("Copies", { exact: true }).fill("3");
  await dialog.getByRole("button", { name: "Save correction", exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Staff Merge Source", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Staff Merge Target", exact: true }).click();
  await expect(dialog.getByLabel("Copies", { exact: true })).toHaveValue("4");
  await expect(dialog.getByRole("combobox", { name: "Genre", exact: true })).toHaveValue("Non-Fiction");
  await expect(dialog.getByRole("combobox", { name: "Sub-genre", exact: true })).toHaveValue("Biography, History & Society");
  await dialog.getByRole("button", { name: "View attributed Catalog history", exact: true }).click();
  await expect(dialog.getByLabel("Catalog history")).toContainText("10000000-0000-4000-8000-000000000002");
  await dialog.getByLabel("Confirm title", { exact: true }).fill("Staff Merge Target");
  await dialog.getByLabel("Confirm Copies", { exact: true }).fill("4");
  await dialog.getByRole("button", { name: "Delete whole record", exact: true }).click();
  await expect(dialog).not.toBeVisible();
});

test("mutation boundary rejects signed-out, wrong-origin and nonmember writes", async ({ page }) => {
  const payload={ action:"contribute",receipt:"40000000-0000-4000-8000-000000000001",title:"Forbidden Contribution",genre:"Non-Fiction",sub:"Biography, History & Society" };
  const origin="http://127.0.0.1:3110";
  expect((await page.request.post("/api/catalog/mutate", {headers:{Origin:origin},data:payload})).status()).toBe(401);
  await signIn(page,"admin@lkks.test");
  await expect(page.getByText("Connected · Admin", { exact:true })).toBeVisible();
  expect((await page.request.post("/api/catalog/mutate", {headers:{Origin:"https://another-site.test"},data:payload})).status()).toBe(403);
  await page.getByRole("button",{name:"Sign out",exact:true}).click();
  await expect(page.getByLabel("Email",{exact:true})).toBeVisible();
  // Authenticate through the app's real server boundary. Sign-in rejects the
  // outsider's membership before creating an application session.
  await signIn(page,"outsider@lkks.test");
  await expect(page.getByRole("alert").filter({hasText:"does not have access"})).toBeVisible();
  expect((await page.request.post("/api/catalog/mutate", {headers:{Origin:origin},data:payload})).status()).toBe(401);
});

test("sample contribution retry and persisted correction/delete journey", async ({ page }) => {
  await signIn(page, "admin@lkks.test");
  const sample = page.locator("section").filter({ has: page.getByRole("heading", { name: "Connected capture · sample contribution", exact: true }) });
  await sample.getByLabel("Title", { exact: true }).fill("Mutation Journey");
  await sample.getByRole("button", { name: "Save / retry sample contribution", exact: true }).click();
  await expect(sample.getByRole("status")).toHaveText("Saved to shared Catalog.");
  await sample.getByRole("button", { name: "Save / retry sample contribution", exact: true }).click();
  await expect(sample.getByRole("status")).toHaveText("Already saved. Copies unchanged.");
  await page.getByRole("button", { name: "Mutation Journey", exact: true }).click();
  const dialog=page.getByRole("dialog");
  await dialog.getByLabel("Copies", { exact: true }).fill("4");
  await dialog.getByLabel("Title", { exact: true }).fill("Mutation Journey Corrected");
  await dialog.getByLabel("Author", { exact: true }).fill("Corrected Author");
  await dialog.getByLabel("Publisher", { exact: true }).fill("Corrected Publisher");
  await dialog.getByRole("combobox", { name: "Genre", exact: true }).selectOption({ label: "Fiction" });
  await dialog.getByRole("combobox", { name: "Sub-genre", exact: true }).selectOption({ label: "Manga" });
  await dialog.getByRole("button", { name: "Save correction", exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Mutation Journey Corrected", exact: true }).click();
  await expect(dialog.getByLabel("Copies", { exact: true })).toHaveValue("4");
  await expect(dialog.getByLabel("Author", { exact: true })).toHaveValue("Corrected Author");
  await expect(dialog.getByLabel("Publisher", { exact: true })).toHaveValue("Corrected Publisher");
  await expect(dialog.getByRole("combobox", { name: "Genre", exact: true })).toHaveValue("Fiction");
  await expect(dialog.getByRole("combobox", { name: "Sub-genre", exact: true })).toHaveValue("Manga");
  await dialog.getByRole("button", { name: "View attributed Catalog history", exact: true }).click();
  await expect(dialog.getByLabel("Catalog history")).toContainText("correct");
  await dialog.getByLabel("Confirm title", { exact: true }).fill("Mutation Journey Corrected");
  await dialog.getByLabel("Confirm Copies", { exact: true }).fill("4");
  await dialog.getByRole("button", { name: "Delete whole record", exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await expect(page.getByRole("button", { name: "Mutation Journey Corrected", exact: true })).toHaveCount(0);
});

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
  expect((await page.request.post("/api/catalog/mutate", {
    headers: { Origin: "http://127.0.0.1:3110" },
    data: { action: "contribute", receipt: "40000000-0000-4000-8000-000000000002", title: "Revoked contribution", genre: "Non-Fiction", sub: "Biography, History & Society" },
  })).status()).toBe(403);
});
