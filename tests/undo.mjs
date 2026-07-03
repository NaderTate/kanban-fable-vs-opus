import * as t from "./lib.mjs";

const browser = await t.launch();
const page = await t.newUser(browser);
const ts = Date.now();

console.log("\n▶ Undo / redo (R13/R21)\n");

await t.signup(page, "Uma Undo", `uma+${ts}@fable.test`, "boardpass123");
await t.createBoard(page, "Undo Board");
await t.addColumn(page, "Alpha");
await t.addColumn(page, "Beta");
await t.addCard(page, "Alpha", "Mover");

// Move via UI so it enters the per-user undo stack
await t.dragCardTo(page, "Mover", "Beta");
t.ok((await t.cardColumn(page, "Mover")) === "Beta", "card moved Alpha → Beta");

// Undo → back to Alpha
await t.dclick(page, "[data-testid=undo-btn]");
t.ok(await t.until(async () => (await t.cardColumn(page, "Mover")) === "Alpha", 2500), "Ctrl+Z / undo restores card to Alpha (R13)");

// Redo → forward to Beta (wait for the undo round-trip to enable redo)
await t.until(() => page.evaluate(() => !document.querySelector("[data-testid=redo-btn]").disabled), 3000);
await t.dclick(page, "[data-testid=redo-btn]");
t.ok(await t.until(async () => (await t.cardColumn(page, "Mover")) === "Beta", 2500), "redo re-applies the move to Beta (R21)");

// New action clears redo stack
await t.dragCardTo(page, "Mover", "Alpha"); // new move (records history, clears redo)
await t.until(async () => (await t.cardColumn(page, "Mover")) === "Alpha", 2000);
const redoDisabled = await page.evaluate(() => document.querySelector("[data-testid=redo-btn]").disabled);
t.ok(redoDisabled === true, "a new action clears the redo stack (R21)");

// Undo of a target deleted elsewhere → graceful skip, no crash
await t.addCard(page, "Alpha", "Ghost"); // records a create in undo stack
const token = await t.tokenOf(page);
const state = (await t.apiAs(token, "GET", `/boards/${t.boardId(page)}`)).data;
const ghost = state.cards.find((c) => c.title === "Ghost");
await t.apiAs(token, "DELETE", `/boards/${t.boardId(page)}/cards/${ghost.id}`); // deleted "elsewhere"
await t.until(() => page.evaluate(() => !document.body.innerText.includes("Ghost")), 2000);
await t.dclick(page, "[data-testid=undo-btn]"); // undo the create (delete) → target already gone
await t.sleep(800);
const boardStillThere = (await t.columnCount(page)) === 2;
const skipToast = await t.bodyHas(page, "no longer exists");
t.ok(boardStillThere, "undo of a deleted target does not crash the board (R13)");
t.ok(skipToast, "undo of a deleted target shows a graceful skip toast (R13)");

t.ok(t.consoleErrors(page).length === 0, `no console errors (${t.consoleErrors(page).length})`);

await browser.close();
process.exit(t.summary() ? 0 : 1);
