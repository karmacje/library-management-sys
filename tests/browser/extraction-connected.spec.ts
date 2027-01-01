import { test, expect, type Page, type APIRequestContext } from "@playwright/test";

// Both stages run through the real routes, SDK and database; only Gemini itself
// is stubbed by the loopback fixture.
const fixture = "http://127.0.0.1:54329/__test";

async function signIn(page: Page) {
  await page.addInitScript(() => {
    const revoke = URL.revokeObjectURL.bind(URL);
    const revoked: string[] = [];
    Object.assign(window, { revoked });
    URL.revokeObjectURL = (url) => { revoked.push(url); revoke(url); };
  });
  await page.goto("/catalog");
  await page.getByRole("textbox", { name: "Email", exact: true }).fill("admin@lkks.test");
  await page.getByLabel("Password", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  const area = page.getByRole("region", { name: "Connected cover extraction" });
  await expect(area).toBeVisible();
  return area;
}
async function upload(page: Page, names: string[]) {
  const image = Buffer.from(await page.evaluate(() => {
    const canvas = document.createElement("canvas"); canvas.width = 32; canvas.height = 48;
    return canvas.toDataURL("image/png").split(",")[1];
  }), "base64");
  await page.getByLabel("Upload covers", { exact: true }).setInputFiles(names.map((name) => ({ name: `${name}.png`, mimeType: "image/png", buffer: image })));
  await expect(page.getByRole("button", { name: `Remove ${names.at(-1)}.png`, exact: true })).toBeVisible();
}
const control = async (request: APIRequestContext, path: string, data: unknown = {}) => expect((await request.post(`${fixture}/${path}`, { data })).ok()).toBe(true);
const providerCalls = async (request: APIRequestContext) => (await request.get(`${fixture}/gemini`)).json();
async function books(page: Page, search: string) {
  const response = await page.request.get(`/api/catalog?search=${encodeURIComponent(search)}`);
  return (await response.json()).books as Array<{ title: string; copies: number; sub: string }>;
}
const start = (page: Page) => page.getByRole("button", { name: "Start extraction / Retry", exact: true }).click();

test("A multi-chunk batch classifies and saves new and existing Books through taxonomy races", async ({ page, request }) => {
  const genre = "Zzz Scan Shelf";
  await control(request, "taxonomy", { changes: [
    { action: "addGenre", name: genre, subName: "Keep" },
    { genre, action: "addSub", name: "Rename Me" },
    { genre, action: "addSub", name: "Delete Me" },
  ] });
  const area = await signIn(page);
  const keep = (await (await page.request.get("/api/process")).json()).taxonomy.find((row: { name: string }) => row.name === genre).subgenres[0].id;
  await control(request, "contribute", { title: "Zzz Existing", subgenreId: keep });
  await control(request, "gemini", {
    covers: ["Zzz Twin", "zzz  TWIN", "Zzz Existing", "Zzz Renamed Dest", "Zzz Uncertain", "", "Zzz Deleted Dest", "Zzz Twin", "Zzz Later"],
    destinations: { "Zzz Twin": "Keep", "Zzz Renamed Dest": "Rename Me", "Zzz Deleted Dest": "Delete Me", "Zzz Later": "Keep" },
    hold: true,
    onClassify: [
      { genre, action: "renameSub", subName: "Rename Me", name: "Renamed Shelf" },
      { genre, action: "deleteSub", subName: "Delete Me" },
    ],
  });
  await upload(page, Array.from({ length: 8 }, (_, n) => `cover-${n}`));
  expect(await providerCalls(request)).toEqual([]);
  await start(page);
  await expect.poll(async () => (await providerCalls(request)).length).toBe(2);
  await expect(area.getByText("categorizing", { exact: true }).first()).toBeVisible();

  // Captured mid-batch: queued for the next start, never added to this one.
  await upload(page, ["late"]);
  await expect(area.getByRole("listitem").filter({ hasText: "late.png" }).getByText("queued for next start", { exact: true })).toBeVisible();
  await expect(area.getByRole("button", { name: "Remove cover-0.png", exact: true })).toBeDisabled();
  await control(request, "gemini/release");
  await expect(area.getByText("Catalog saves complete. 5 saved, 3 need attention.", { exact: false })).toBeVisible();

  const model = "gemini-3.5-flash-lite";
  expect(await providerCalls(request)).toEqual([
    { kind: "extract", model, images: 6 },
    { kind: "classify", model, images: 0, titles: ["Zzz Twin", "Zzz Renamed Dest", "Zzz Uncertain"] },
    { kind: "extract", model, images: 2 },
    // The repeated Twin now matches an existing Book, so it is not reclassified.
    { kind: "classify", model, images: 0, titles: ["Zzz Deleted Dest"] },
  ]);
  expect(await books(page, "Zzz ")).toEqual([
    expect.objectContaining({ title: "Zzz Existing", copies: 2, sub: "Keep" }),
    expect.objectContaining({ title: "Zzz Renamed Dest", copies: 1, sub: "Renamed Shelf" }),
    expect.objectContaining({ title: "Zzz Twin", copies: 3, sub: "Keep" }),
  ]);
  await expect(area.getByText("The classified taxonomy destination is no longer available.", { exact: true })).toBeVisible();

  // Saved images are released; exceptions and the later capture are retained.
  const staged = area.getByRole("list", { name: "Staged covers" }).getByRole("listitem");
  await expect(staged).toHaveCount(4);
  await expect(staged.getByText("needs attention", { exact: true })).toHaveCount(3);
  expect(await page.evaluate(() => (window as unknown as { revoked: string[] }).revoked.length)).toBe(5);
  await expect(page.getByRole("region", { name: "Catalog totals" })).toContainText(String((await (await page.request.get("/api/catalog")).json()).totalCopies));

  // The next start takes only the queued cover.
  await start(page);
  await expect(area.getByText("Catalog saves complete. 1 saved, 0 need attention.", { exact: false })).toBeVisible();
  expect((await providerCalls(request)).slice(4)).toEqual([
    { kind: "extract", model, images: 1 },
    { kind: "classify", model, images: 0, titles: ["Zzz Later"] },
  ]);
  await expect(staged).toHaveCount(3);
});

test("Quota pauses and unknown save responses retry without re-extracting or recounting", async ({ page, request }) => {
  const area = await signIn(page);
  await control(request, "gemini", { covers: Array.from({ length: 7 }, (_, n) => `Zzy Retry ${n === 6 ? 0 : n}`), quota: 1 });
  await upload(page, Array.from({ length: 7 }, (_, n) => `retry-${n}`));
  await start(page);
  await expect(area.getByText("Catalog save paused. Gemini quota reached.", { exact: false })).toBeVisible();
  expect((await providerCalls(request)).map((call: { kind: string }) => call.kind)).toEqual(["extract", "classify"]);
  await expect(area.getByRole("list", { name: "Staged covers" }).getByText("paused", { exact: true })).toHaveCount(7);

  // The save commits, but its response never reaches the browser.
  let lost = false;
  await page.route("**/api/process", async (route) => {
    if (route.request().method() !== "POST" || lost) return route.continue();
    lost = true;
    await route.fetch();
    await route.abort("failed");
  });
  await page.waitForTimeout(1_100); // Honour the provider's one-second retry delay.
  await start(page);
  await expect(area.getByText("Catalog save paused. Could not reach the Catalog.", { exact: false })).toBeVisible();
  await expect(area.getByText("saved", { exact: true })).toHaveCount(0);
  await start(page);
  await expect(area.getByText("Catalog saves complete. 7 saved, 0 need attention.", { exact: false })).toBeVisible();

  expect((await providerCalls(request)).filter((call: { kind: string }) => call.kind === "extract").map((call: { images: number }) => call.images)).toEqual([6, 1]);
  expect((await books(page, "Zzy Retry")).map((book) => book.copies)).toEqual([2, 1, 1, 1, 1, 1]);
  await expect(area.getByRole("list", { name: "Staged covers" }).getByRole("listitem")).toHaveCount(0);
});

test("extraction and processing reject invalid, signed-out and wrong-origin requests before any provider call", async ({ page, request }) => {
  await control(request, "gemini");
  const headers = { Origin: "http://127.0.0.1:3110" };
  for (const path of ["/api/extract", "/api/process"]) {
    expect((await request.post(path, { headers, data: { items: [] } })).status()).toBe(401);
    expect((await request.post(path, { headers: { Origin: "https://untrusted.example" }, data: { items: [] } })).status()).toBe(403);
  }
  expect((await request.get("/api/process")).status()).toBe(401);
  await signIn(page);
  for (const items of [[], Array.from({ length: 7 }, (_, n) => ({ id: String(n), mimeType: "image/jpeg", data: "YWJj" })), [{ id: "x", mimeType: "text/plain", data: "YWJj" }]]) {
    expect((await page.request.post("/api/extract", { headers, data: { items } })).status()).toBe(400);
  }
  expect((await page.request.post("/api/process", { headers, data: { items: [{ id: "x", title: "T", author: "", publisher: "", receipt: "no" }] } })).status()).toBe(400);
  expect(await providerCalls(request)).toEqual([]);
});
