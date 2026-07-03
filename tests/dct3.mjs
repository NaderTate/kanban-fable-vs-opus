import * as t from "./lib.mjs";
const browser = await t.launch();
const page = await t.newUser(browser);
await t.signup(page, "Maya Chen", `maya+${Date.now()}@fable.test`, "boardpass123");
await t.bodyHas(page, "Your first board starts here");
await t.createBoard(page, "Product Launch");
await t.bodyHas(page, "Build your board");
await t.addColumn(page, "To Do");
await t.addColumn(page, "Doing");
await t.addColumn(page, "Done");
console.log("cols", await t.columnCount(page));
try { await t.addCard(page, "To Do", "Design the landing page"); console.log("addCard1 OK"); }
catch(e){ console.log("addCard1 FAILED:", e.message); }
await browser.close();
