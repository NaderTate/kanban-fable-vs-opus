import * as t from "./lib.mjs";

const browser = await t.launch();
const page = await t.newUser(browser);
const ctx = page.context();
const ts = Date.now();

console.log("\n▶ Offline / reconnect / resync (R6)\n");

await t.signup(page, "Ola Offline", `ola+${ts}@fable.test`, "boardpass123");
const bid = await t.createBoard(page, "Offline Board");
await t.addColumn(page, "Col");
await t.addCard(page, "Col", "Original");
const token = await t.tokenOf(page);

// Confirm we start online
t.ok(await t.until(() => page.evaluate(() => document.querySelector("[data-testid=conn-status]")?.getAttribute("data-status") === "online"), 3000), "starts with a live connection");

// Go offline
await ctx.setOffline(true);
t.ok(
  await t.until(() => page.evaluate(() => {
    const s = document.querySelector("[data-testid=conn-status]")?.getAttribute("data-status");
    return s === "offline" || !!document.querySelector("[data-testid=offline-banner]");
  }), 6000),
  "lost connection shows a visible offline indicator (R6)",
);

// A different client changes the board while we're disconnected (node fetch is unaffected)
await t.apiAs(token, "POST", `/boards/${bid}/cards`, { columnId: (await t.apiAs(token, "GET", `/boards/${bid}`)).data.columns[0].id, title: "AddedWhileOffline" });
// We should NOT see it yet (still offline)
await t.sleep(600);
t.ok(!(await t.hasCard(page, "AddedWhileOffline")), "changes made while disconnected are not yet visible");

// Reconnect
await ctx.setOffline(false);
t.ok(await t.until(() => page.evaluate(() => document.querySelector("[data-testid=conn-status]")?.getAttribute("data-status") === "online"), 12000), "auto-reconnects when the server is reachable again (R6)");

// Full resync picks up the change made while we were disconnected
t.ok(await t.until(() => t.hasCard(page, "AddedWhileOffline"), 5000), "resync on reconnect includes changes made while disconnected (R6)");
// Original data still intact
t.ok(await t.hasCard(page, "Original"), "board state remains consistent after resync (R6)");

await browser.close();
process.exit(t.summary() ? 0 : 1);
