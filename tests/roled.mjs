import * as t from "./lib.mjs";
const b = await t.launch(); const p = await t.newUser(b);
await t.signup(p, "R", `r+${Date.now()}@fable.test`, "boardpass123");
await t.createBoard(p, "RoleBoard");
await t.addColumn(p, "To Do");
await t.addColumn(p, "Doing");
await t.addColumn(p, "Done");
for (let i=0;i<8;i++){
  const d = await p.evaluate(() => {
    const cols = [...document.querySelectorAll('[data-testid=column]')].map(c => ({
      name: c.getAttribute('data-column-name'),
      addcard: c.querySelectorAll('[data-testid=add-card]').length,
      textarea: c.querySelectorAll('textarea').length,
    }));
    return { colCount: cols.length, cols, role: document.body.innerText.match(/OWNER|VIEWER/)?.[0] };
  });
  console.log(`t${i}:`, JSON.stringify(d));
  await p.waitForTimeout(150);
}
await b.close();
