import * as t from "./lib.mjs";

const browser = await t.launch();
const page = await t.newUser(browser);
const ts = Date.now();
const email = `xtra+${ts}@fable.test`;

console.log("\n▶ Command palette (R22), Activity feed (R19), Boards (R14)\n");

await t.signup(page, "Xander X", email, "boardpass123");
const bidA = await t.createBoard(page, "Alpha Board");
await t.addColumn(page, "To Do");
await t.addCard(page, "To Do", "Alpha only card");

// ── R22 command palette ──────────────────────────────────────────────────
await page.keyboard.press("Control+k");
t.ok(await t.until(() => page.evaluate(() => !!document.querySelector('[cmdk-input]')), 3000), "Ctrl+K opens the command palette (R22)");
// Fuzzy search a card and jump to it
await t.dfill(page, "[cmdk-input]", "Alpha only");
await t.sleep(300);
await page.keyboard.press("Enter");
t.ok(await t.until(() => page.evaluate(() => document.querySelector("#card-title")?.textContent === "Alpha only card"), 3000), "palette: search a card and jump to it opens its modal (R22)");
await page.keyboard.press("Escape"); // close modal
await t.sleep(200);

// Create a card via the palette
await page.keyboard.press("Control+k");
await t.until(() => page.evaluate(() => !!document.querySelector('[cmdk-input]')), 2000);
await t.sleep(300);
// Click the "New card in To Do" create action directly
await page.evaluate(() => {
  const item = [...document.querySelectorAll("[cmdk-item]")].find((i) => /new card in/i.test(i.textContent) && /to do/i.test(i.textContent));
  item?.click();
});
await t.sleep(300);
await t.dfill(page, "[cmdk-input]", "Palette made this");
await page.keyboard.press("Enter"); // create
t.ok(await t.until(() => t.hasCard(page, "Palette made this"), 3000), "palette: create a card in a chosen column (R22)");
await page.keyboard.press("Escape");
await t.sleep(200);

// ── R19 activity feed ────────────────────────────────────────────────────
await t.dclick(page, "[data-testid=activity-btn]");
await t.sleep(400);
t.ok(await t.bodyHas(page, 'added card "Alpha only card"'), "activity feed shows recent human-readable actions (R19)");
// live update: a new action appears in the feed
await t.addCard(page, "To Do", "Feed live card");
t.ok(await t.until(() => t.bodyHas(page, 'added card "Feed live card"'), 2500), "activity feed updates live (R19)");
// undo → appears marked as undo
await t.dclick(page, "[data-testid=undo-btn]");
t.ok(await t.until(() => page.evaluate(() => {
  const items = [...document.querySelectorAll("aside li")];
  return items.some((li) => /undo/i.test(li.textContent));
}), 2500), "undo action appears in the feed marked as undo (R19)");

// card history tab shows that card's own entries
await t.openCard(page, "Alpha only card");
await page.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "History")?.click());
await t.sleep(500);
t.ok(await t.bodyHas(page, 'added card "Alpha only card"'), "card modal history tab shows that card's entries (R19)");
await page.keyboard.press("Escape");
await t.sleep(200);

// ── R14 boards: isolation, rename, delete ────────────────────────────────
const token = await t.tokenOf(page);
const bidB = (await t.apiAs(token, "POST", "/boards", { name: "Beta Board" })).data.board.id;
const colB = (await t.apiAs(token, "POST", `/boards/${bidB}/columns`, { name: "B col" })).data.column;
await t.apiAs(token, "POST", `/boards/${bidB}/cards`, { columnId: colB.id, title: "Beta only card" });
// Board A must not contain Beta's card (isolation)
await t.openBoardUrl(page, bidA);
t.ok((await t.hasCard(page, "Alpha only card")) && !(await t.hasCard(page, "Beta only card")), "each board is fully isolated (R14)");

// Owner renames board A → reflected
await t.apiAs(token, "PATCH", `/boards/${bidA}`, { name: "Alpha Renamed" });
t.ok(await t.until(() => t.bodyHas(page, "Alpha Renamed"), 2500), "owner can rename the board, reflected live (R14)");

// Owner deletes board B → removed from the board list
await t.apiAs(token, "DELETE", `/boards/${bidB}`);
await t.sleep(500);
const boards = (await t.apiAs(token, "GET", "/boards")).data.boards;
t.ok(!boards.some((b) => b.id === bidB), "owner can delete a board; it's removed (R14)");

t.ok(t.consoleErrors(page).length === 0, `no console errors (${t.consoleErrors(page).length})`);

await browser.close();
process.exit(t.summary() ? 0 : 1);
