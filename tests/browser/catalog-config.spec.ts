import { test, expect } from "@playwright/test";

test("an unconfigured shared Catalog explains setup without pretending to sign in", async ({ page, request }) => {
  await page.goto("/catalog");
  await expect(page.getByRole("heading", { name: "Shared Catalog" })).toBeVisible();
  await expect(page.getByRole("alert").filter({ hasText: "setup is not complete" })).toContainText("setup is not complete");
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeDisabled();
  const response = await request.get("/api/catalog");
  expect(response.status()).toBe(503);
  expect((await response.json()).code).toBe("not-configured");
});
