import * as t from "./lib.mjs";
const browser = await t.launch();
const page = await t.newUser(browser);
await t.signup(page, "Dbg User", `dbg+${Date.now()}@fable.test`, "boardpass123");
await t.createBoard(page, "Debug Board");
await t.addColumn(page, "To Do");
await t.addColumn(page, "Doing");
await t.addColumn(page, "Done");
await page.waitForTimeout(300);

// Count DOM mutations over 1.5s to detect a render loop.
const mutations = await page.evaluate(async () => {
  let count = 0;
  const obs = new MutationObserver((muts) => { count += muts.length; });
  obs.observe(document.body, { childList: true, subtree: true, attributes: true, characterData: true });
  await new Promise((r) => setTimeout(r, 1500));
  obs.disconnect();
  return count;
});
console.log("DOM mutations in 1.5s:", mutations);
console.log("react errors:", t.consoleErrors(page).slice(0, 5));

try {
  await t.addCard(page, "To Do", "First card");
  console.log("addCard OK");
} catch (e) {
  console.log("addCard FAILED:", e.message.split("\n")[0]);
  await page.screenshot({ path: "shots/debug-addcard-fail.png" });
}
await browser.close();
