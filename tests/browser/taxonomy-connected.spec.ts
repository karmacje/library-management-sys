import { test, expect } from "@playwright/test";
test("Admin taxonomy settings persist and update navigation without AI", async ({ page, browser, request }) => {
 await page.goto("/catalog");
 await page.getByRole("textbox",{name:"Email",exact:true}).fill("admin@lkks.test");
 await page.getByLabel("Password",{exact:true}).fill("test-password");
 await page.getByRole("button",{name:"Sign in",exact:true}).click();
 const settings=page.getByRole("region",{name:"Taxonomy settings"});
 await expect(settings).toBeVisible();
 await settings.getByLabel("New category name").fill("Browser Shelf");
 await settings.getByLabel("Target or initial sub-genre").fill("Browser Child");
 await settings.getByRole("button",{name:"Save taxonomy change"}).click();
 await expect(page.getByRole("button",{name:/^Browser Shelf /})).toBeVisible();
 await page.reload();
 await expect(page.getByRole("button",{name:/^Browser Shelf /})).toBeVisible();
 await settings.getByLabel("Taxonomy action").selectOption("renameGenre");
 await settings.getByRole("combobox",{name:/^Target genre/}).selectOption({label:"Browser Shelf"});
 await settings.getByLabel("New category name").fill("Browser Renamed");
 await settings.getByRole("button",{name:"Save taxonomy change"}).click();
 await expect(page.getByRole("button",{name:/^Browser Renamed /})).toBeVisible();
 await settings.getByLabel("Taxonomy action").selectOption("deleteGenre");
 await settings.getByRole("combobox",{name:/^Target genre/}).selectOption({label:"Browser Renamed"});
 await settings.getByRole("button",{name:"Save taxonomy change"}).click();
 await expect(page.getByRole("button",{name:/^Browser Renamed /})).toHaveCount(0);
 // Create a journey-owned member: connected.spec.ts deliberately revokes the
 // shared Staff account, so relying on that account makes suite order matter.
 const email="taxonomy-staff@lkks.test";
 await page.getByRole("textbox",{name:"Staff email",exact:true}).fill(email);
 await page.getByRole("button",{name:"Invite Staff",exact:true}).click();
 await expect(page.getByRole("status").filter({hasText:"Invitation email sent"})).toBeVisible();
 const mail=await (await request.get(`http://127.0.0.1:54329/__test/mailbox?email=${encodeURIComponent(email)}`)).json();
 const staffContext=await browser.newContext();
 try {
  const staff=await staffContext.newPage();
  await staff.goto(mail.url);
  await staff.getByLabel("New password",{exact:true}).fill("taxonomy-test-password");
  await staff.getByLabel("Confirm password",{exact:true}).fill("taxonomy-test-password");
  await staff.getByRole("button",{name:"Accept invitation",exact:true}).click();
  await expect(staff.getByRole("status").filter({hasText:"Invitation accepted"})).toBeVisible();
  await staff.getByRole("link",{name:"Open shared Catalog",exact:true}).click();
  await expect(staff.getByText("Connected · Staff",{exact:true})).toBeVisible();
  await expect(staff.getByRole("region",{name:"Taxonomy settings"})).toHaveCount(0);
  expect((await staff.request.post("/api/taxonomy",{data:{action:"addGenre",name:"Denied",subName:"No"}})).status()).toBe(403);
 } finally {await staffContext.close();}
});

