import * as t from "./lib.mjs";
const browser = await t.launch();
const page = await t.newUser(browser);
await t.signup(page, "Maya Chen", `maya+${Date.now()}@fable.test`, "boardpass123");
console.log("a", await t.bodyHas(page, "Your first board starts here"));
const bid = await t.createBoard(page, "Product Launch");
console.log("b", !!bid, await t.bodyHas(page, "Build your board"));
await t.addColumn(page, "To Do");
await t.addColumn(page, "Doing");
await t.addColumn(page, "Done");
console.log("cols", await t.columnCount(page));
for (let i=0;i<10;i++){
  const n = await page.evaluate(() => document.querySelectorAll('[data-column-name="To Do"] [data-testid=add-card]').length);
  const nAny = await page.evaluate(() => document.querySelectorAll('[data-testid=add-card]').length);
  console.log(`poll${i}: combined=${n} anyAddCard=${nAny} url=${page.url?page.url():''}`);
  if(i===0) console.log("  url:", page.url());
  await page.waitForTimeout(150);
}
await browser.close();
