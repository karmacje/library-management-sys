import { test, expect } from "@playwright/test";

test("browser autofill attributes do not warn or break Catalog controls", async ({ page }) => {
  const hydrationErrors: string[] = [];
  page.on("console", (message) => {
    if (/hydrat|server rendered HTML/i.test(message.text())) hydrationErrors.push(message.text());
  });
  // Emulate iOS Chrome modifying the parsed DOM before hydration.
  await page.addInitScript(() => {
    const inject = () => {
      document.documentElement?.setAttribute("__gcrremoteframetoken", "browser-owned");
      document.querySelector('[aria-label="Search catalog"]')?.setAttribute("__gcruniqueid", "1");
      document.querySelector('[aria-label="Sort books"]')?.setAttribute("__gcruniqueid", "2");
    };
    new MutationObserver(inject).observe(document, { childList: true, subtree: true });
    inject();
  });
  await page.goto("/");
  const search = page.getByRole("textbox", { name: "Search catalog" });
  const sort = page.getByRole("combobox", { name: "Sort books" });
  await expect(search).toHaveAttribute("__gcruniqueid", "1");
  await expect(sort).toHaveAttribute("__gcruniqueid", "2");
  await expect(page.locator("html")).toHaveAttribute("__gcrremoteframetoken", "browser-owned");
  // A slow development bundle can leave controls visible before hydration.
  // Retry the user action until its observable result confirms interactivity.
  await expect(async () => {
    await search.clear();
    await search.fill("Dune");
    await expect(page.getByRole("button", { name: "Atomic Habits", exact: true })).toHaveCount(0, { timeout: 1000 });
  }).toPass({ timeout: 15_000 });
  await expect(page.getByRole("button", { name: "Dune", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Atomic Habits", exact: true })).toHaveCount(0);
  await search.clear();
  await sort.selectOption("copies");
  await expect(sort).toHaveValue("copies");
  await expect(page.getByRole("table").locator("tbody tr").first()).toContainText("Atomic Habits");
  expect(hydrationErrors).toEqual([]);
});
