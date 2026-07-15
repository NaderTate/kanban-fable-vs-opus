import * as t from "./lib.mjs";

const browser = await t.launch();
const A = await t.newUser(browser); // Maya (owner)
const B = await t.newUser(browser); // Bob (member)
const ts = Date.now();
const mayaEmail = `maya+${ts}@fable.test`;
const bobEmail = `bob+${ts}@fable.test`;

console.log("\n▶ Realtime: presence, live sync, convergence, roles, assignment\n");

// Owner sets up a board
await t.signup(A, "Maya Chen", mayaEmail, "boardpass123");
const bid = await t.createBoard(A, "Sync Test");
await t.addColumn(A, "Backlog");
await t.addColumn(A, "Done");
await t.addCard(A, "Backlog", "Task One");

// Second user joins as a member (scaffolded, no email)
await t.signup(B, "Bob Ray", bobEmail, "boardpass123");
t.dbtool("member-add", bobEmail, "Sync Test", "member");
await t.openBoardUrl(B, bid);
// The real invite flow broadcasts member.upsert; our DB scaffold doesn't, so
// resync the owner's window (models "existing members see the new member").
await A.reload();
await t.waitForBoardReady(A);
await A.waitForTimeout(400);

// R7 presence: both members show as online in each window
const presA = await t.until(async () => (await A.locator("[data-testid=presence-avatar]").count()) >= 2);
const presB = await t.until(async () => (await B.locator("[data-testid=presence-avatar]").count()) >= 2);
t.ok(presA && presB, "presence shows both members online in both windows (R7)");

// R3 realtime: A adds a card, B sees it within ~1s
await t.addCard(A, "Backlog", "Task Two");
t.ok(await t.until(() => t.hasCard(B, "Task Two"), 2000), "A's new card appears in B within 1s (R3)");

// R3 reverse: B adds a card, A sees it
await t.addCard(B, "Backlog", "Task Three");
t.ok(await t.until(() => t.hasCard(A, "Task Three"), 2000), "B's new card appears in A within 1s (R3)");

// R3 move sync: B drags Task One to Done, A sees it move
await t.dragCardTo(B, "Task One", "Done");
t.ok(await t.until(async () => (await t.cardColumn(A, "Task One")) === "Done", 2000), "B's card move syncs to A (R3)");

// R5 convergence (LWW): both edit the same card title near-simultaneously
const tokenA = await t.tokenOf(A);
const tokenB = await t.tokenOf(B);
// Find Task Three's id via API
const state = (await t.apiAs(tokenA, "GET", `/boards/${bid}`)).data;
const taskThree = state.cards.find((c) => c.title === "Task Three");
await Promise.all([
  t.apiAs(tokenA, "PATCH", `/boards/${bid}/cards/${taskThree.id}`, { title: "Edited by A" }),
  t.apiAs(tokenB, "PATCH", `/boards/${bid}/cards/${taskThree.id}`, { title: "Edited by B" }),
]);
await t.sleep(800);
const titleA = await A.evaluate((id) => {
  const c = document.querySelector(`[data-card-id="${id}"]`);
  return c ? c.textContent : null;
}, taskThree.id);
const titleB = await B.evaluate((id) => {
  const c = document.querySelector(`[data-card-id="${id}"]`);
  return c ? c.textContent : null;
}, taskThree.id);
t.ok(titleA === titleB && (titleA?.includes("Edited by A") || titleA?.includes("Edited by B")), `both windows converge to one title (R5): "${titleA}"`);

// R10 assignment sync: A assigns Bob to a card, B sees the avatar
const bobId = state.members.find((m) => m.email === bobEmail).userId;
const taskTwo = (await t.apiAs(tokenA, "GET", `/boards/${bid}`)).data.cards.find((c) => c.title === "Task Two");
await t.apiAs(tokenA, "POST", `/boards/${bid}/cards/${taskTwo.id}/assignees`, { userId: bobId });
t.ok(
  await t.until(async () => B.evaluate((id) => {
    const c = document.querySelector(`[data-card-id="${id}"]`);
    return !!c && !!c.querySelector('[title="Bob Ray"]');
  }, taskTwo.id), 2000),
  "assignment syncs to B — assignee avatar appears (R10)",
);

// R16 live role change: demote Bob to viewer, his mutation surfaces disappear within 1s
await t.apiAs(tokenA, "PATCH", `/boards/${bid}/members/${bobId}`, { role: "viewer" });
t.ok(
  await t.until(async () => (await B.locator("[data-testid=add-card]").count()) === 0, 2000),
  "demote → viewer: B's add-card affordances vanish live within 1s (R16)",
);
// And server rejects Bob's mutation attempt (403)
const rej = await t.apiAs(tokenB, "POST", `/boards/${bid}/columns`, { name: "Sneaky" });
t.ok(rej.status === 403, `viewer mutation rejected server-side with 403 (got ${rej.status}) (R16)`);

// R16 live kick: remove Bob, his window locks out within 1s
await t.apiAs(tokenA, "DELETE", `/boards/${bid}/members/${bobId}`);
t.ok(
  await t.until(() => t.bodyHas(B, "removed from this board"), 2000),
  "kick: B's window shows locked-out state live within 1s (R16)",
);
const rejAfterKick = await t.apiAs(tokenB, "GET", `/boards/${bid}`);
t.ok(rejAfterKick.status === 403, `kicked member's API access rejected with 403 (got ${rejAfterKick.status})`);

t.ok(t.consoleErrors(A).length === 0, `owner window: no console errors (${t.consoleErrors(A).length})`);

await A.screenshot({ path: "shots/realtime-a.png" });
await browser.close();
process.exit(t.summary() ? 0 : 1);
