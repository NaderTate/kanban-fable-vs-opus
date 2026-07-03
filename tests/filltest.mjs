import * as t from "./lib.mjs";
const b = await t.launch(); const p = await t.newUser(b);
await t.signup(p, "F", `f+${Date.now()}@fable.test`, "boardpass123");
await t.createBoard(p, "FillBoard");
await t.addColumn(p, "To Do");
await p.locator('[data-column-name="To Do"] [data-testid=add-card]').first().dispatchEvent("click");
await p.waitForTimeout(200);
const ta = p.locator('[data-column-name="To Do"] textarea').first();
try { await ta.fill("Hello card", { timeout: 4000 }); console.log("fill OK"); }
catch(e){ console.log("fill FAILED:", e.message.split("\n")[0]); }
// try a regular click on a static button (the search icon) to see if ALL clicks stall
try { await p.getByRole("button", { name: "Command palette" }).click({ timeout: 4000 }); console.log("topbar click OK"); }
catch(e){ console.log("topbar click FAILED:", e.message.split("\n")[0]); }
await b.close();
