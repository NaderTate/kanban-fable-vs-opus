import { chromium } from "playwright";
const b = await chromium.launch();
const p = await b.newPage();
await p.goto("http://localhost:5173");
await p.waitForTimeout(800);
console.log("TITLE:", await p.title());
console.log("URL:", p.url());
await b.close();
console.log("OK");
