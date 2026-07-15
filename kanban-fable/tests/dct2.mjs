import * as t from "./lib.mjs";
const browser = await t.launch();
const page = await t.newUser(browser);
await t.signup(page, "D", `d4+${Date.now()}@fable.test`, "boardpass123");
console.log("bh1", await t.bodyHas(page, "Your first board starts here"));
await t.createBoard(page, "DCT2");
console.log("bh2", await t.bodyHas(page, "Build your board"));
await t.addColumn(page, "To Do");
await t.addColumn(page, "Doing");
await t.addColumn(page, "Done");
console.log("cols", await t.columnCount(page));
try {
  await t.addCard(page, "To Do", "First card here");
  console.log("addCard OK, cards:", await t.countCards(page, "To Do"));
} catch(e){ console.log("addCard FAILED:", e.message); }
await browser.close();
