import { test, expect } from "@playwright/test";

test("A member explicitly extracts a seven-cover batch as six plus one without Catalog saves",async({page})=>{
  await page.goto("/catalog");await page.getByRole("textbox",{name:"Email",exact:true}).fill("admin@lkks.test");await page.getByLabel("Password",{exact:true}).fill("test-password");await page.getByRole("button",{name:"Sign in",exact:true}).click();
  const area=page.getByRole("region",{name:"Connected cover extraction"});await expect(area).toBeVisible();
  for(const items of [[],Array.from({length:7},(_,n)=>({id:String(n),mimeType:"image/jpeg",data:"YWJj"})),[{id:"x",mimeType:"text/plain",data:"YWJj"}]]) expect((await page.request.post("/api/extract",{headers:{Origin:"http://127.0.0.1:3110"},data:{items}})).status()).toBe(400);
  const chunks:number[]=[];
  await page.route("**/api/extract",async route=>{const {items}=route.request().postDataJSON();chunks.push(items.length);expect(items.every((i:{mimeType:string;data:string})=>i.mimeType==="image/jpeg"&&i.data.length>0)).toBe(true);await route.fulfill({json:{model:"controlled-provider",usage:{promptTokenCount:123},items:items.map((i:{id:string},n:number)=>({id:i.id,status:n===0?"needs-attention":"ready",title:`Extracted ${chunks.length}-${n}`,author:"",publisher:"",confidence:n===0?.5:.95,fieldConfidence:{title:n===0?.5:.95,author:0,publisher:0}}))}});});
  const image=Buffer.from(await page.evaluate(()=>{const canvas=document.createElement("canvas");canvas.width=32;canvas.height=48;const ctx=canvas.getContext("2d")!;ctx.fillStyle="white";ctx.fillRect(0,0,32,48);return canvas.toDataURL("image/png").split(",")[1];}),"base64");
  await area.getByLabel("Upload covers",{exact:true}).setInputFiles(Array.from({length:7},(_,n)=>({name:`cover-${n}.png`,mimeType:"image/png",buffer:image})));
  await expect(area.getByRole("button",{name:"Remove cover-6.png",exact:true})).toBeVisible();expect(chunks).toEqual([]);
  await page.getByRole("button",{name:"Refresh Catalog",exact:true}).click();await expect(area.getByRole("button",{name:"Remove cover-6.png",exact:true})).toBeVisible();
  await area.getByRole("button",{name:"Start extraction / Retry",exact:true}).click();await expect(area.getByText("Extraction complete.",{exact:false})).toBeVisible();expect(chunks).toEqual([6,1]);
  await expect(area.getByRole("list",{name:"Extraction results"}).getByRole("listitem")).toHaveCount(7);await expect(area.getByText("Title confidence:",{exact:false}).first()).toBeVisible();await expect(area.getByText("Nothing has been saved to the Catalog.",{exact:false})).toBeVisible();await expect(page.getByRole("region",{name:"Catalog totals"})).toContainText("5");
});

test("extraction rejects signed-out and wrong-origin requests before any provider call",async({request})=>{
  expect((await request.post("/api/extract",{headers:{Origin:"http://127.0.0.1:3110"},data:{items:[]}})).status()).toBe(401);
  expect((await request.post("/api/extract",{headers:{Origin:"https://untrusted.example"},data:{items:[]}})).status()).toBe(403);
});
