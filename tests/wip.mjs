import * as t from "./lib.mjs";

const browser = await t.launch();
const page = await t.newUser(browser);
const ts = Date.now();

console.log("\n▶ WIP limits (R20)\n");

await t.signup(page, "Will Ip", `will+${ts}@fable.test`, "boardpass123");
const bid = await t.createBoard(page, "WIP Board");
await t.addColumn(page, "Todo");
await t.addColumn(page, "Limited");
await t.addCard(page, "Todo", "Card A");
await t.addCard(page, "Limited", "Card B");

const token = await t.tokenOf(page);
const state = (await t.apiAs(token, "GET", `/boards/${bid}`)).data;
const limited = state.columns.find((c) => c.name === "Limited");

// Set WIP limit of 1 on "Limited" (already holds 1 card → at limit)
await t.apiAs(token, "PATCH", `/boards/${bid}/columns/${limited.id}`, { wipLimit: 1 });
t.ok(await t.until(() => page.evaluate((n) => document.querySelector(`[data-column-name="${n}"]`).textContent.includes("1/1"), "Limited"), 2000), "column header shows count against limit (1/1) (R20)");

// Direct API: creating a card in the full column is rejected server-side (409)
const overflowCreate = await t.apiAs(token, "POST", `/boards/${bid}/cards`, { columnId: limited.id, title: "Overflow" });
t.ok(overflowCreate.status === 409, `server rejects create over WIP limit with 409 (got ${overflowCreate.status}) (R20)`);

// UI: try to add another card to the full column → rolled back + toast
await t.addCard(page, "Limited", "Card C").catch(() => {});
await t.sleep(900);
t.ok(!(await t.hasCard(page, "Card C")), "over-limit create is rolled back in the UI (R20)");
t.ok(await t.bodyHas(page, "WIP limit"), "over-limit shows a toast explaining the limit (R20)");

// UI: drag Card A (Todo) into the full column → rejected, rolls back to Todo
await t.dragCardTo(page, "Card A", "Limited");
await t.sleep(900);
t.ok((await t.cardColumn(page, "Card A")) === "Todo", "over-limit move is rejected & rolled back to origin (R20)");

// Direct API: moving into the full column is rejected server-side (409)
const cardA = (await t.apiAs(token, "GET", `/boards/${bid}`)).data.cards.find((c) => c.title === "Card A");
const overflowMove = await t.apiAs(token, "POST", `/boards/${bid}/cards/${cardA.id}/move`, { columnId: limited.id });
t.ok(overflowMove.status === 409, `server rejects move over WIP limit with 409 (got ${overflowMove.status}) (R20)`);

t.ok(t.consoleErrors(page).length === 0, `no console errors (${t.consoleErrors(page).length})`);

await browser.close();
process.exit(t.summary() ? 0 : 1);
