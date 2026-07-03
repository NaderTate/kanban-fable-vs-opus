import * as t from "./lib.mjs";

console.log("\n▶ Access control (R8) + rate limiting (R15)\n");

const ts = Date.now();
const mayaEmail = `access-maya+${ts}@fable.test`;
const eveEmail = `access-eve+${ts}@fable.test`;

// Set up an owner + board, and a non-member, all via API
const maya = (await t.apiAs(null, "POST", "/auth/signup", { email: mayaEmail, name: "Maya", password: "boardpass123" })).data;
const eve = (await t.apiAs(null, "POST", "/auth/signup", { email: eveEmail, name: "Eve", password: "boardpass123" })).data;
const bid = (await t.apiAs(maya.token, "POST", "/boards", { name: "Private Board" })).data.board.id;

// R8: unauthenticated request → 401
t.ok((await t.apiAs(null, "GET", `/boards/${bid}`)).status === 401, "logged-out GET board → 401 (R8)");
t.ok((await t.apiAs(null, "POST", `/boards/${bid}/columns`, { name: "X" })).status === 401, "logged-out mutation → 401 (R8)");

// R8: authenticated non-member → 403
t.ok((await t.apiAs(eve.token, "GET", `/boards/${bid}`)).status === 403, "non-member GET board → 403 (R8)");
t.ok((await t.apiAs(eve.token, "POST", `/boards/${bid}/columns`, { name: "X" })).status === 403, "non-member mutation → 403 (R8)");

// Member (owner) is allowed
t.ok((await t.apiAs(maya.token, "GET", `/boards/${bid}`)).status === 200, "owner GET board → 200 (R8)");

// R15: failed-login rate limit (keyed per account + IP) → eventually 429, generic message
const loginEmail = `ratelimit+${ts}@fable.test`;
await t.apiAs(null, "POST", "/auth/signup", { email: loginEmail, name: "RL", password: "correcthorse1" });
let sawGeneric401 = false;
let saw429 = false;
let leaks = false;
for (let i = 0; i < 12; i++) {
  const r = await t.apiAs(null, "POST", "/auth/login", { email: loginEmail, password: "wrongpass" });
  if (r.status === 401) {
    sawGeneric401 = true;
    if (/exist|no account|not found/i.test(r.data?.error ?? "")) leaks = true;
  }
  if (r.status === 429) {
    saw429 = true;
    if (/exist|no account|not found/i.test(r.data?.error ?? "")) leaks = true;
    break;
  }
}
t.ok(sawGeneric401, "failed logins return 401 with generic message (R15)");
t.ok(saw429, "too many failed logins → 429 (R15)");
t.ok(!leaks, "429/401 messages do not leak whether the account exists (R15)");

// R15: invitation rate limit (keyed per member). Inviting an existing member
// counts toward the limit but sends no email — so we can exhaust it safely.
let inviteSaw429 = false;
for (let i = 0; i < 25; i++) {
  const r = await t.apiAs(maya.token, "POST", `/boards/${bid}/invitations`, { email: mayaEmail, role: "member" });
  if (r.status === 429) {
    inviteSaw429 = true;
    break;
  }
}
t.ok(inviteSaw429, "invitation sends are rate-limited per member → 429 (R15)");

process.exit(t.summary() ? 0 : 1);
