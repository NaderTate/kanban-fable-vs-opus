import { chromium } from "playwright";
const b = await chromium.launch(); const p = await b.newPage();
await p.goto("http://localhost:5173/login");
await p.waitForTimeout(1500);
console.log("tab-signup count:", await p.evaluate(() => document.querySelectorAll('[data-testid=tab-signup]').length));
console.log("body:", (await p.evaluate(() => document.body.innerText)).slice(0,120).replace(/\n/g,' | '));
await b.close();
