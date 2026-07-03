import * as t from "./lib.mjs";

const browser = await t.launch();
const page = await t.newUser(browser);
const ts = Date.now();

await t.signup(page, "Maya Chen", `showcase+${ts}@fable.test`, "boardpass123");
const bid = await t.createBoard(page, "Q3 Product Launch");
const token = await t.tokenOf(page);

const mk = async (name) => (await t.apiAs(token, "POST", `/boards/${bid}/columns`, { name })).data.column;
const todo = await mk("Backlog");
const doing = await mk("In Progress");
await mk("In Review");
await mk("Shipped");

const label = async (name, color) => (await t.apiAs(token, "POST", `/boards/${bid}/labels`, { name, color })).data.label;
const bug = await label("Bug", "#F43F5E");
const feature = await label("Feature", "#7C6BF5");
const design = await label("Design", "#06B6D4");

const me = (await t.apiAs(token, "GET", "/auth/me")).data.user;
async function card(col, title, opts = {}) {
  const c = (await t.apiAs(token, "POST", `/boards/${bid}/cards`, { columnId: col.id, title, description: opts.desc, dueDate: opts.due })).data.card;
  for (const l of opts.labels ?? []) await t.apiAs(token, "POST", `/boards/${bid}/cards/${c.id}/labels`, { labelId: l.id });
  if (opts.assign) await t.apiAs(token, "POST", `/boards/${bid}/cards/${c.id}/assignees`, { userId: me.id });
  return c;
}

await card(todo, "Finalize pricing page copy", { labels: [feature], due: Date.now() + 3 * 864e5 });
await card(todo, "Migrate analytics events", { labels: [bug] });
const hero = await card(doing, "Design the launch hero section", {
  desc: "Full-bleed hero with the animated product shot. Needs the final gradient system and the headline locked with marketing.",
  labels: [design, feature],
  due: Date.now() - 864e5,
  assign: true,
});
await card(doing, "Wire up the checkout flow", { labels: [feature], assign: true });
await t.apiAs(token, "POST", `/boards/${bid}/cards/${hero.id}/comments`, { body: "Pushed the first pass — @[Maya Chen](" + me.id + ") can you sanity-check the spacing scale?" });
await t.apiAs(token, "POST", `/boards/${bid}/cards/${hero.id}/comments`, { body: "Looks great. Let's lock the gradient and ship it. 🚀" });

// Board overview
await t.openBoardUrl(page, bid);
await page.waitForTimeout(600);
await page.screenshot({ path: "shots/showcase-board.png" });

// Card modal with comments
await t.openCard(page, "Design the launch hero section");
await page.waitForTimeout(600);
await page.screenshot({ path: "shots/showcase-card.png" });

await browser.close();
console.log("captured showcase-board.png and showcase-card.png");
