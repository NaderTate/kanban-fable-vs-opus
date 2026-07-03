import * as t from "./lib.mjs";
const browser = await t.launch();
const page = await t.newUser(browser);
await t.signup(page, "D", `d3+${Date.now()}@fable.test`, "boardpass123");
await t.createBoard(page, "DCT");
await t.addColumn(page, "To Do");
await t.addColumn(page, "Doing");
await t.addColumn(page, "Done");
console.log("cols", await t.columnCount(page));
try {
  await t.dclick(page, '[data-column-name="To Do"] [data-testid=add-card]');
  console.log("dclick OK");
  await page.waitForTimeout(200);
  console.log("textarea:", await page.evaluate(() => document.querySelectorAll('[data-column-name="To Do"] textarea').length));
} catch(e){ console.log("dclick FAILED:", e.message); }
await browser.close();
