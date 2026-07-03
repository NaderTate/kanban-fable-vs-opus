import { readFileSync } from "node:fs";
import * as t from "./lib.mjs";

// The ONLY address we ever send real email to (monitored; invented addresses bounce).
const SELFTEST = "nadertate+selftest@gmail.com";
const BACKEND_LOG = "C:/Users/Nader/AppData/Local/Temp/kanban-backend.log";
const ts = Date.now();

console.log("\n▶ Email: invitations (R9) + mention notifications (R17)\n");

// Cleanup any prior self-test account so the invite→create-account path is exercised.
try {
  t.dbtool("delete-user", SELFTEST);
} catch {
  /* ignore */
}

function logHas(substr) {
  try {
    return readFileSync(BACKEND_LOG, "utf8").includes(substr);
  } catch {
    return false;
  }
}

// Owner + board + a card (all via API; owner email is invented → never emailed)
const maya = (await t.apiAs(null, "POST", "/auth/signup", { email: `owner+${ts}@fable.test`, name: "Maya Chen", password: "boardpass123" })).data;
const bid = (await t.apiAs(maya.token, "POST", "/boards", { name: `Team ${ts}` })).data.board.id;
const col = (await t.apiAs(maya.token, "POST", `/boards/${bid}/columns`, { name: "Review" })).data.column;
const card = (await t.apiAs(maya.token, "POST", `/boards/${bid}/cards`, { columnId: col.id, title: "Ship the release" })).data.card;

// ── R9: invitation with a REAL email send ────────────────────────────────
const inv = await t.apiAs(maya.token, "POST", `/boards/${bid}/invitations`, { email: SELFTEST, role: "member" });
t.ok(inv.status === 200 && inv.data.emailSent === true, `invitation email sent via SMTP to ${SELFTEST} (R9)`);
await t.sleep(2500);
t.ok(logHas(`[email] sent to ${SELFTEST}`), "backend confirms the invitation email was sent (R9)");

const token = t.dbtool("invite-token", `Team ${ts}`, SELFTEST);
t.ok(token.length > 20, "single-use invite token generated (cryptographically random) (R9)");

const info = (await t.apiAs(null, "GET", `/auth/invitations/${token}`)).data;
t.ok(info.valid === true && info.email === SELFTEST && info.emailHasAccount === false, "invite lookup returns board + email, no account yet (R9)");

// Accept by creating an account with the invited email
const accept = await t.apiAs(null, "POST", `/auth/invitations/${token}/accept`, { name: "Self Tester", password: "selftestpass1" });
t.ok(accept.status === 200 && accept.data.alreadyMember === false && accept.data.boardId === bid, "accepting the invite joins the board (R9)");
const selfId = accept.data.user.id;
const selfToken = accept.data.token;
t.ok((await t.apiAs(selfToken, "GET", `/boards/${bid}`)).status === 200, "joined member can access the board (R9)");

// Reused token is rejected
const reuse = await t.apiAs(null, "POST", `/auth/invitations/${token}/accept`, { name: "Dupe", password: "whatever12" });
t.ok(reuse.status === 400, `reused invite token is rejected (got ${reuse.status}) (R9)`);

// Tampered token is rejected (no crash)
const tampered = await t.apiAs(null, "GET", `/auth/invitations/${token}TAMPERED`);
t.ok(tampered.status === 200 && tampered.data.valid === false, "tampered token shows a clear invalid state, never a crash (R9)");

// Inviting an already-member is handled gracefully
const dup = await t.apiAs(maya.token, "POST", `/boards/${bid}/invitations`, { email: SELFTEST, role: "member" });
t.ok(dup.status === 200 && dup.data.alreadyMember === true, "inviting an existing member is handled gracefully (R9)");

// ── R17: mention notification with a REAL email send ─────────────────────
const emailCount = () => (readFileSync(BACKEND_LOG, "utf8").match(/\[email\] sent to /g) || []).length;

// Let any prior async sends flush, then measure a stable baseline.
await t.sleep(1500);
const c0 = emailCount();

// (1) single mention, (2) same person twice in one comment, (3) self-mention
const mention = await t.apiAs(maya.token, "POST", `/boards/${bid}/cards/${card.id}/comments`, {
  body: `Hey @[Self Tester](${selfId}) can you review this?`,
});
t.ok(mention.status === 200 && mention.data.comment.mentions.length === 1, "comment with @mention posts and records the mention (R17)");

const twice = await t.apiAs(maya.token, "POST", `/boards/${bid}/cards/${card.id}/comments`, {
  body: `@[Self Tester](${selfId}) and again @[Self Tester](${selfId})`,
});
t.ok(twice.data.comment.mentions.length === 1, "mentioning the same person twice in one comment yields one mention (R17)");

const selfMention = await t.apiAs(maya.token, "POST", `/boards/${bid}/cards/${card.id}/comments`, {
  body: `note to self @[Maya Chen](${maya.user.id})`,
});
t.ok(selfMention.data.comment.mentions.length === 0, "mentioning yourself records no mention (R17)");

// Wait generously for the real SMTP sends, then verify the total.
await t.until(() => emailCount() - c0 >= 2, 8000);
await t.sleep(1500);
const sent = emailCount() - c0;
t.ok(logHas(`[email] sent to ${SELFTEST}: Maya Chen mentioned you`), "mention email names the mentioner and card, sent to the member (R17)");
t.ok(
  sent === 2,
  `exactly 2 mention emails sent across the 3 comments — one per mentioning comment, twice-in-one deduped, self excluded (got ${sent}) (R17)`,
);

// Deep link opens the app focused on the card (inject the joined member's session)
const browser = await t.launch();
const page = await t.newUser(browser);
await page.goto(`${t.BASE}/`);
await page.evaluate((tok) => localStorage.setItem("fable_kanban_token", tok), selfToken);
await page.goto(`${t.BASE}/board/${bid}?card=${card.id}`);
await t.until(() => page.evaluate(() => !!document.querySelector("#card-title")), 6000);
const opened = await page.evaluate(() => document.querySelector("#card-title")?.textContent);
t.ok(opened === "Ship the release", `mention deep link opens the app focused on the card (R17): "${opened}"`);

await browser.close();
process.exit(t.summary() ? 0 : 1);
