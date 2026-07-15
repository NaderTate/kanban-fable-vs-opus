import * as t from "./lib.mjs";

const browser = await t.launch();
const A = await t.newUser(browser);
const ts = Date.now();
const email = `fiona+${ts}@fable.test`;

console.log("\n▶ Filters: URL-encoded, live, reproducible (R18)\n");

await t.signup(A, "Fiona Filter", email, "boardpass123");
const bid = await t.createBoard(A, "Filter Board");
await t.addColumn(A, "All");
await t.addCard(A, "All", "Alpha task");
await t.addCard(A, "All", "Beta task");
await t.addCard(A, "All", "Gamma task");

const token = await t.tokenOf(A);
// Create a label and apply to Alpha
await t.apiAs(token, "POST", `/boards/${bid}/labels`, { name: "Bug", color: "#F43F5E" });
let state = (await t.apiAs(token, "GET", `/boards/${bid}`)).data;
const bug = state.labels.find((l) => l.name === "Bug");
const alpha = state.cards.find((c) => c.title === "Alpha task");
const beta = state.cards.find((c) => c.title === "Beta task");
await t.apiAs(token, "POST", `/boards/${bid}/cards/${alpha.id}/labels`, { labelId: bug.id });

// Apply the label filter via URL
await A.goto(`${t.BASE}/board/${bid}?labels=${bug.id}`);
await t.waitForBoardReady(A);
await A.waitForTimeout(500);
t.ok(
  (await t.hasCard(A, "Alpha task")) && !(await t.hasCard(A, "Beta task")) && !(await t.hasCard(A, "Gamma task")),
  "label filter shows only matching cards (R18)",
);

// Realtime respects filter: a remote change that makes Beta match → it appears live
await t.apiAs(token, "POST", `/boards/${bid}/cards/${beta.id}/labels`, { labelId: bug.id });
t.ok(await t.until(() => t.hasCard(A, "Beta task"), 2000), "remote change making a card match appears in filtered view live (R18)");

// …and a change that makes it stop matching → it disappears live
await t.apiAs(token, "DELETE", `/boards/${bid}/cards/${beta.id}/labels/${bug.id}`);
t.ok(await t.until(async () => !(await t.hasCard(A, "Beta task")), 2000), "remote change making a card stop matching removes it live (R18)");

// Free-text search filter (AND semantics, its own dimension)
await A.goto(`${t.BASE}/board/${bid}?q=gamma`);
await t.waitForBoardReady(A);
await A.waitForTimeout(400);
t.ok(
  (await t.hasCard(A, "Gamma task")) && !(await t.hasCard(A, "Alpha task")),
  "free-text search filters cards by title (R18)",
);

// URL reproduces the exact filtered view in another member's window
const B = await t.newUser(browser);
await t.login(B, email, "boardpass123");
await B.goto(`${t.BASE}/board/${bid}?labels=${bug.id}`);
await t.waitForBoardReady(B);
await B.waitForTimeout(500);
t.ok(
  (await t.hasCard(B, "Alpha task")) && !(await t.hasCard(B, "Gamma task")),
  "copying the filtered URL into another window reproduces the view (R18)",
);

t.ok(t.consoleErrors(A).length === 0, `no console errors (${t.consoleErrors(A).length})`);

await browser.close();
process.exit(t.summary() ? 0 : 1);
