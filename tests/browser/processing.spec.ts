import { test, expect } from "@playwright/test";
import fs from "node:fs/promises";

const nav = async (page: import("@playwright/test").Page, name: string) =>
  page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: new RegExp(`^${name}`) }).click();

test("completed output aggregates matching contributions and counts all processed covers", async ({ page }) => {
  await page.goto("/");
  await nav(page, "Scan books");
  await page.getByRole("button", { name: "Load 8 demo covers" }).click();
  await page.getByRole("button", { name: "Start Processing" }).click();
  await expect(page.getByText("Batch complete. Successful records are in your library.")).toBeVisible();
  await expect(page.getByText("8 covers processed · 7 saved · 1 Needs Attention", { exact: true })).toBeVisible();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download .txt", exact: true }).click();
  const text = await fs.readFile((await (await downloadPromise).path())!, "utf8");
  expect(text.match(/Dune by Frank Herbert/g)).toHaveLength(1);
  expect(text).toContain("Dune by Frank Herbert, Published by Ace, Copies 2 — Fiction / Speculative Fiction");
  const markdownPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download .md", exact: true }).click();
  const markdown = await fs.readFile((await (await markdownPromise).path())!, "utf8");
  expect(markdown).toBe("# Processed books\n\n" + text);
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.getByRole("button", { name: "Copy Text", exact: true }).click();
  await expect.poll(() => page.evaluate(async () => (await navigator.clipboard.readText()).replace(/\r\n/g, "\n"))).toBe(text);

});

test("a service pause resumes categorization without recounting completed chunks", async ({ page }) => {
  await page.goto("/");
  await nav(page, "Scan books");
  await page.getByLabel("Demo request scenario").selectOption("service");
  await page.getByRole("button", { name: "Load 8 demo covers" }).click();
  await page.getByRole("button", { name: "Start Processing" }).click();
  await expect(page.getByRole("status", { name: "Batch status" })).toContainText("Paused");
  await expect(page.getByRole("status", { name: "Batch status" })).toContainText("Extracted text is ready");
  await expect(page.getByText("7 covers processed · 6 saved · 1 Needs Attention", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Retry categorization" }).click();
  await expect(page.getByText("Batch complete. Successful records are in your library.")).toBeVisible();
  await expect(page.getByText("8 covers processed · 7 saved · 1 Needs Attention", { exact: true })).toBeVisible();
  await nav(page, "Library");
  await page.getByRole("textbox", { name: "Search catalog" }).fill("Dune");
  await expect(page.getByRole("row").filter({ has: page.getByRole("button", { name: "Dune", exact: true }) }).getByText("7", { exact: true })).toBeVisible();
});

test("confidence, unreadable and category exceptions are isolated while blank metadata saves", async ({ page }) => {
  await page.goto("/");
  await nav(page, "Scan books");
  await expect(page.getByRole("button", { name: "Load exception demo" })).toBeVisible();
  await page.getByRole("button", { name: "Load exception demo" }).click();
  await page.getByRole("button", { name: "Start Processing" }).click();
  await expect(page.getByText("5 covers processed · 1 saved · 4 Needs Attention", { exact: true })).toBeVisible();
  await nav(page, "Needs Attention");
  await expect(page.getByText(/74%.*75%/)).toBeVisible();
  await expect(page.getByText(/No readable title/)).toBeVisible();
  await expect(page.getByText(/not a book/i)).toBeVisible();
  const category = page.getByRole("article", { name: "Island Stories" });
  await category.getByRole("button", { name: "Choose category" }).click();
  await page.getByRole("button", { name: "Save category", exact: true }).click();
  await expect(category).toHaveCount(0);
  const low = page.getByRole("article", { name: "Café Astronomy" });
  await low.getByRole("button", { name: "Correct result" }).click();
  await expect(page.getByLabel("Book title")).toHaveValue("Café Astronomy");
  await page.getByRole("button", { name: "Correct & save" }).click();
  await expect(low).toHaveCount(0);
  await nav(page, "Library");
  await page.getByRole("textbox", { name: "Search catalog" }).fill("Blank Metadata Book");
  const blank = page.getByRole("row").filter({ has: page.getByRole("button", { name: "Blank Metadata Book", exact: true }) });
  await expect(blank).toBeVisible();
  await expect(blank).not.toContainText("Unknown");
});

test("replacing an exception prepares only that cover and releases its preview after save", async ({ page }) => {
  await page.goto("/");
  const imageData = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 2400; canvas.height = 1600;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "white"; context.fillRect(0, 0, 2400, 1600);
    context.fillStyle = "black"; context.font = "120px sans-serif"; context.fillText("Retaken Cover", 100, 300);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  await nav(page, "Scan books");
  await page.getByRole("button", { name: "Load exception demo" }).click();
  await page.getByRole("button", { name: "Start Processing" }).click();
  await expect(page.getByText("Batch complete. Successful records are in your library.")).toBeVisible();
  await nav(page, "Needs Attention");
  const unreadable = page.getByRole("article", { name: "Unreadable cover" });
  await expect(unreadable.getByRole("button", { name: "Replace cover" })).toBeVisible();
  const chooserPromise = page.waitForEvent("filechooser");
  await unreadable.getByRole("button", { name: "Replace cover" }).click();
  await (await chooserPromise).setFiles({ name: "Retaken Cover.png", mimeType: "image/png", buffer: Buffer.from(imageData, "base64") });
  await expect(unreadable).toHaveCount(0);
  await expect(page.getByRole("article", { name: "Café Astronomy" })).toBeVisible();
  await nav(page, "Scan books");
  const image = page.getByAltText(/Retaken Cover.png/);
  await expect(image).toBeVisible();
  await expect.poll(() => image.evaluate((element: HTMLImageElement) => [element.naturalWidth, element.naturalHeight])).toEqual([1280, 853]);
  const preview = await image.getAttribute("src");
  await page.getByRole("button", { name: "Start Processing" }).click();
  await expect(page.getByText("5 covers processed · 2 saved · 3 Needs Attention", { exact: true })).toBeVisible();
  await expect(image).toHaveCount(0);
  expect(await page.evaluate(async (url) => { try { await fetch(url!); return true; } catch { return false; } }, preview)).toBe(false);
  await nav(page, "Library");
  await page.getByRole("textbox", { name: "Search catalog" }).fill("Retaken Cover");
  await expect(page.getByRole("button", { name: "Retaken Cover", exact: true })).toBeVisible();
});

test("Stop saves the active six-cover chunk and leaves later covers queued", async ({ page }) => {
  await page.goto("/");
  await nav(page, "Scan books");
  await page.getByRole("button", { name: "Load 8 demo covers" }).click();
  await page.getByRole("button", { name: "Start Processing" }).click();
  await expect(page.getByText(/Chunk 1 of 2 · Extracting/)).toBeVisible();
  await page.getByRole("button", { name: "Stop after chunk" }).click();
  await expect(page.getByText("Stopped after the current chunk. Remaining covers are still queued.")).toBeVisible();
  await expect(page.getByText("6 covers processed · 5 saved · 1 Needs Attention", { exact: true })).toBeVisible();
  await expect(page.getByText("2 waiting", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Start Processing" }).click();
  await expect(page.getByText("8 covers processed · 7 saved · 1 Needs Attention", { exact: true })).toBeVisible();
});

test("captures added during a batch wait for the next explicit start", async ({ page }) => {
  await page.goto("/");
  await nav(page, "Scan books");
  await page.getByRole("button", { name: "Load 8 demo covers" }).click();
  await page.getByRole("button", { name: "Start Processing" }).click();
  await expect(page.getByText(/Chunk 1 of 2 · Extracting/)).toBeVisible();
  await page.getByRole("button", { name: "Load 8 demo covers" }).click();
  await expect(page.getByText("Batch complete. Successful records are in your library.")).toBeVisible();
  await expect(page.getByText("8 covers processed · 7 saved · 1 Needs Attention", { exact: true })).toBeVisible();
  await expect(page.getByText("8 waiting", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Start Processing" }).click();
  await expect(page.getByText("16 covers processed · 14 saved · 2 Needs Attention", { exact: true })).toBeVisible();
});

test("quota pauses on the same simulated model and repeated Retry cannot add copies twice", async ({ page }) => {
  await page.goto("/");
  await nav(page, "Scan books");
  await page.getByLabel("Demo request scenario").selectOption("quota");
  await page.getByRole("button", { name: "Load 8 demo covers" }).click();
  await page.getByRole("button", { name: "Start Processing" }).click();
  await expect(page.getByRole("status", { name: "Batch status" })).toContainText("quota exhausted");
  await expect(page.getByRole("status", { name: "Batch status" })).toContainText("same simulated model");
  await page.getByRole("button", { name: "Retry categorization" }).dblclick();
  await expect(page.getByText("8 covers processed · 7 saved · 1 Needs Attention", { exact: true })).toBeVisible();
  await nav(page, "Library");
  await page.getByRole("textbox", { name: "Search catalog" }).fill("Dune");
  await expect(page.getByRole("row").filter({ has: page.getByRole("button", { name: "Dune", exact: true }) }).getByText("7", { exact: true })).toBeVisible();
});

test("matching scans preserve a corrected category and new duplicate uploads combine with blank metadata", async ({ page }) => {
  await page.goto("/");
  await expect(async () => {
    await page.getByRole("button", { name: "Dune", exact: true }).click();
    await expect(page.getByRole("dialog", { name: "Book details" })).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 15_000 });
  await page.getByRole("combobox", { name: "Genre", exact: true }).selectOption("Non-Fiction");
  await page.getByRole("button", { name: "Save changes" }).click();
  const png = await page.evaluate(() => {
    const canvas = document.createElement("canvas"); canvas.width = 320; canvas.height = 480;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "white"; context.fillRect(0, 0, 320, 480);
    context.fillStyle = "black"; context.font = "32px sans-serif"; context.fillText("New Pair", 20, 80);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  await nav(page, "Scan books");
  const chooserPromise = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Upload covers", exact: true }).click();
  await (await chooserPromise).setFiles([
    { name: "New Pair.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") },
    { name: "New Pair.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") },
  ]);
  const image = page.getByAltText("Cover 1: New Pair.png");
  await expect.poll(() => image.evaluate((element: HTMLImageElement) => [element.naturalWidth, element.naturalHeight])).toEqual([320, 480]);
  await page.getByRole("button", { name: "Load 8 demo covers" }).click();
  await page.getByRole("button", { name: "Start Processing" }).click();
  await expect(page.getByText("10 covers processed · 9 saved · 1 Needs Attention", { exact: true })).toBeVisible();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download .txt", exact: true }).click();
  const text = await fs.readFile((await (await downloadPromise).path())!, "utf8");
  expect(text).toContain("New Pair, Copies 2 — Fiction / Speculative Fiction");
  expect(text).toContain("Dune by Frank Herbert, Published by Ace, Copies 2 — Non-Fiction / Biography, History & Society");
  await nav(page, "Library");
  await page.getByRole("textbox", { name: "Search catalog" }).fill("New Pair");
  const row = page.getByRole("row").filter({ has: page.getByRole("button", { name: "New Pair", exact: true }) });
  await expect(row.getByText("2", { exact: true })).toBeVisible();
});

test("a Book saved after category correction bypasses classifier errors on later matching scans", async ({ page }) => {
  await page.goto("/");
  await nav(page, "Scan books");
  await page.getByRole("button", { name: "Load exception demo" }).click();
  await page.getByRole("button", { name: "Start Processing" }).click();
  await expect(page.getByText("5 covers processed · 1 saved · 4 Needs Attention", { exact: true })).toBeVisible();
  await nav(page, "Needs Attention");
  await page.getByRole("article", { name: "Island Stories" }).getByRole("button", { name: "Choose category" }).click();
  await page.getByRole("combobox", { name: "Genre", exact: true }).selectOption("Non-Fiction");
  await page.getByRole("button", { name: "Save category", exact: true }).click();
  await nav(page, "Scan books");
  await page.getByRole("button", { name: "Load exception demo" }).click();
  await page.getByRole("button", { name: "Start Processing" }).click();
  await expect(page.getByText("10 covers processed · 4 saved · 6 Needs Attention", { exact: true })).toBeVisible();
  await nav(page, "Library");
  await page.getByRole("textbox", { name: "Search catalog" }).fill("Island Stories");
  const row = page.getByRole("row").filter({ has: page.getByRole("button", { name: "Island Stories", exact: true }) });
  await expect(row.getByText("2", { exact: true })).toBeVisible();
  await expect(row).toContainText("Non-Fiction");
});
