import * as t from "./lib.mjs";

const browser = await t.launch();
const page = await t.newUser(browser);
const email = `maya+${Date.now()}@fable.test`;

console.log("\n▶ Core flow: signup, boards, columns, cards, drag-and-drop\n");

await t.signup(page, "Maya Chen", email, "boardpass123");
t.ok(page.url().endsWith("/"), "signup lands on boards dashboard");
t.ok(await t.bodyHas(page, "Your first board starts here"), "zero-board empty state renders");

const bid = await t.createBoard(page, "Product Launch");
t.ok(!!bid, "board created and navigated to /board/:id");
t.ok(await t.bodyHas(page, "Build your board"), "zero-column empty state renders");

await t.addColumn(page, "To Do");
await t.addColumn(page, "Doing");
await t.addColumn(page, "Done");
t.ok((await t.columnCount(page)) === 3, "three columns created");

await t.addCard(page, "To Do", "Design the landing page");
await t.addCard(page, "To Do", "Write launch email");
await t.addCard(page, "Doing", "Set up analytics");
t.ok((await t.countCards(page, "To Do")) === 2, "two cards in To Do");

// Edit a card title via modal
await t.openCard(page, "Design the landing page");
await page.evaluate(() => document.querySelector("#card-title").click());
await t.dfill(page, "textarea#card-title", "Design the landing hero");
await page.keyboard.press("Enter");
await page.waitForTimeout(300);
await page.keyboard.press("Escape");
await page.waitForTimeout(300);
t.ok(await t.hasCard(page, "Design the landing hero"), "card title edit saved and visible");

// Drag a card To Do → Done
t.ok((await t.cardColumn(page, "Write launch email")) === "To Do", "card starts in To Do");
await t.dragCardTo(page, "Write launch email", "Done");
const afterCol = await t.cardColumn(page, "Write launch email");
t.ok(afterCol === "Done", `card dragged To Do → Done (now in ${afterCol})`);

// Persistence across reload
await page.reload();
await t.waitForBoardReady(page);
await page.waitForTimeout(700);
t.ok((await t.cardColumn(page, "Write launch email")) === "Done", "card position persists after reload");

const errs = t.consoleErrors(page);
t.ok(errs.length === 0, `no console errors${errs.length ? ": " + errs.slice(0, 3).join(" | ") : ""}`);

await page.screenshot({ path: "shots/core-board.png" });
console.log("  📸 shots/core-board.png");

await browser.close();
process.exit(t.summary() ? 0 : 1);
