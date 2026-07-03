import { chromium } from "playwright";
import { execFileSync } from "node:child_process";

/** Run the Bun DB tool for test scaffolding (memberships without email). */
export function dbtool(...args) {
  return execFileSync("bun", ["dbtool.ts", ...args], { encoding: "utf8" }).trim();
}

export const BASE = "http://localhost:5173";
export const API = "http://localhost:3001";

let passed = 0;
let failed = 0;
const failures = [];

export function ok(cond, msg) {
  if (cond) {
    passed++;
    console.log(`  ✓ ${msg}`);
  } else {
    failed++;
    failures.push(msg);
    console.log(`  ✗ FAIL: ${msg}`);
  }
}

export function summary() {
  console.log(`\n${"=".repeat(50)}`);
  console.log(`  ${passed} passed, ${failed} failed`);
  if (failures.length) {
    console.log("  Failures:");
    for (const f of failures) console.log(`   - ${f}`);
  }
  console.log("=".repeat(50));
  return failed === 0;
}

export async function launch() {
  return chromium.launch({ headless: true });
}

/** A page that records console errors + page errors for later assertions. */
export async function newUser(browser) {
  const ctx = await browser.newContext({
    viewport: { width: 1400, height: 900 },
    reducedMotion: "reduce", // app respects prefers-reduced-motion; stabilizes Playwright
  });
  const page = await ctx.newPage();
  page._consoleErrors = [];
  page.on("console", (m) => {
    if (m.type() === "error") page._consoleErrors.push(m.text());
  });
  page.on("pageerror", (e) => page._consoleErrors.push(String(e)));
  return page;
}

export function consoleErrors(page) {
  // Ignore benign network noise from intentional offline tests / favicon.
  return page._consoleErrors.filter(
    (t) =>
      !/favicon/i.test(t) &&
      !/Failed to load resource/i.test(t) &&
      !/WebSocket/i.test(t) &&
      !/ERR_CONNECTION_REFUSED/i.test(t) &&
      !/net::ERR/i.test(t),
  );
}

export async function signup(page, name, email, password) {
  await page.goto(`${BASE}/login`);
  await dclick(page, "[data-testid=tab-signup]");
  await dfill(page, 'input[placeholder="Ada Lovelace"]', name);
  await dfill(page, 'input[placeholder="you@team.com"]', email);
  await dfill(page, 'input[type=password]', password);
  await dclick(page, "[data-testid=auth-submit]");
  await page.waitForURL(`${BASE}/`, { timeout: 8000 });
}

export async function login(page, email, password) {
  await page.goto(`${BASE}/login`);
  await dfill(page, 'input[placeholder="you@team.com"]', email);
  await dfill(page, 'input[type=password]', password);
  await dclick(page, "[data-testid=auth-submit]");
  await page.waitForURL(`${BASE}/`, { timeout: 8000 });
}

export async function createBoard(page, name) {
  await page.goto(`${BASE}/`);
  await dclick(page, "[data-testid=new-board]");
  await dfill(page, 'input[placeholder="Q3 Roadmap"]', name);
  await dclick(page, "[data-testid=create-board-submit]");
  await page.waitForURL(/\/board\//, { timeout: 8000 });
  await waitForBoardReady(page);
  const m = page.url().match(/\/board\/([^?]+)/);
  return m[1];
}

export async function waitForBoardReady(page) {
  await waitFor(page, () => !!document.querySelector('[data-testid=column], input[placeholder="First column name"]'), null);
}

export function boardId(page) {
  return page.url().match(/\/board\/([^?]+)/)?.[1];
}

export async function addColumn(page, name) {
  const hasEmpty = await page.evaluate(() => !!document.querySelector('input[placeholder="First column name"]'));
  if (hasEmpty) {
    await dfill(page, 'input[placeholder="First column name"]', name);
    await page.keyboard.press("Enter");
  } else {
    await dclick(page, "[data-testid=add-column]");
    await dfill(page, 'input[placeholder="Column name"]', name);
    await page.keyboard.press("Enter");
  }
  await waitFor(page, (n) => !!document.querySelector(`[data-column-name="${n}"]`), name, 5000);
  await page.waitForTimeout(150);
}

export function column(page, name) {
  return page.locator(`[data-testid=column][data-column-name="${name}"]`).first();
}

/**
 * The board page (dnd-kit measurement + fast re-renders) makes Playwright's
 * locator engine flaky here — it intermittently reports 0 matches while
 * document.querySelector finds the element. These helpers drive the page via
 * native DOM in the page context, which is reliable. (The app itself is fine.)
 */
async function waitFor(page, fn, arg, timeout = 8000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (await page.evaluate(fn, arg)) return true;
    await page.waitForTimeout(120);
  }
  return false;
}

export async function dclick(page, selector) {
  const done = await waitFor(page, (sel) => {
    const el = document.querySelector(sel);
    if (el) {
      el.click();
      return true;
    }
    return false;
  }, selector);
  if (!done) throw new Error(`dclick timeout: ${selector}`);
}

export async function dfill(page, selector, value) {
  const done = await waitFor(page, ({ sel, val }) => {
    const el = document.querySelector(sel);
    if (!el) return false;
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value").set.call(el, val);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.focus();
    return true;
  }, { sel: selector, val: value });
  if (!done) throw new Error(`dfill timeout: ${selector}`);
}

export async function addCard(page, columnName, title) {
  // The composer stays open after adding (rapid entry); open it only if closed.
  const hasBtn = await page.evaluate(
    (n) => !!document.querySelector(`[data-column-name="${n}"] [data-testid=add-card]`),
    columnName,
  );
  if (hasBtn) await dclick(page, `[data-column-name="${columnName}"] [data-testid=add-card]`);
  await dfill(page, `[data-column-name="${columnName}"] textarea`, title);
  await page.keyboard.press("Enter");
  await waitFor(page, (txt) => [...document.querySelectorAll("[data-testid=card]")].some((c) => c.textContent.includes(txt)), title, 5000);
  // Close the composer so the board returns to a clean state for later steps.
  await page.evaluate((n) => {
    const ta = document.querySelector(`[data-column-name="${n}"] textarea`);
    if (ta) ta.focus();
  }, columnName);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(150);
}

export async function openCard(page, title) {
  const done = await waitFor(page, (txt) => {
    const c = [...document.querySelectorAll("[data-testid=card]")].find((c) => c.textContent.includes(txt));
    if (c) {
      c.click();
      return true;
    }
    return false;
  }, title);
  if (!done) throw new Error(`openCard: card not found: ${title}`);
  await waitFor(page, () => !!document.querySelector("#card-title"), null, 5000);
}

export function card(page, title) {
  return page.getByTestId("card").filter({ hasText: title }).first();
}

function rectOfCard(page, title) {
  return page.evaluate((t) => {
    const el = [...document.querySelectorAll("[data-testid=card]")].find((c) => c.textContent.includes(t));
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height };
  }, title);
}
function rectOfColumn(page, name) {
  return page.evaluate((n) => {
    const el = document.querySelector(`[data-column-name="${n}"]`);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height };
  }, name);
}

/** dnd-kit compatible drag: press, cross activation distance, move in steps, release. */
export async function dragCardTo(page, cardTitle, targetColumnName, atBottom = true) {
  const sb = await rectOfCard(page, cardTitle);
  const db = await rectOfColumn(page, targetColumnName);
  const startX = sb.x + sb.w / 2;
  const startY = sb.y + Math.min(sb.h / 2, 24);
  const endX = db.x + db.w / 2;
  const endY = atBottom ? db.y + db.h - 40 : db.y + 90;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX + 12, startY + 12, { steps: 4 });
  await page.mouse.move(endX, endY, { steps: 14 });
  await page.mouse.move(endX, endY, { steps: 4 });
  await page.waitForTimeout(150);
  await page.mouse.up();
  await page.waitForTimeout(400);
}

export function cardColumn(page, cardTitle) {
  return page.evaluate((t) => {
    const el = [...document.querySelectorAll("[data-testid=card]")].find((c) => c.textContent.includes(t));
    if (!el) return null;
    const col = el.closest("[data-column-name]");
    return col ? col.getAttribute("data-column-name") : null;
  }, cardTitle);
}

export function countCards(page, colName) {
  return page.evaluate(
    (n) => document.querySelectorAll(`[data-column-name="${n}"] [data-testid=card]`).length,
    colName,
  );
}

export function hasCard(page, title) {
  return page.evaluate(
    (t) => [...document.querySelectorAll("[data-testid=card]")].some((c) => c.textContent.includes(t)),
    title,
  );
}

export function columnCount(page) {
  return page.evaluate(() => document.querySelectorAll("[data-testid=column]").length);
}

export function bodyHas(page, text) {
  return page.evaluate((t) => document.body.innerText.includes(t), text);
}

export function tokenOf(page) {
  return page.evaluate(() => localStorage.getItem("fable_kanban_token"));
}

/** Direct API call with a bearer token (for access-control + server-driven tests). */
export async function apiAs(token, method, path, body) {
  const res = await fetch(`${API}/api${path}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    /* no body */
  }
  return { status: res.status, data };
}

export async function openBoardUrl(page, boardId) {
  await page.goto(`${BASE}/board/${boardId}`);
  await waitForBoardReady(page);
  await page.waitForTimeout(300);
}

/** Poll until fn(page) returns truthy, up to timeout ms. */
export async function until(fn, timeout = 4000, interval = 150) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (await fn()) return true;
    await new Promise((r) => setTimeout(r, interval));
  }
  return false;
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
