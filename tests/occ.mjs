import * as t from "./lib.mjs";
const b = await t.launch(); const p = await t.newUser(b);
await t.signup(p, "O", `o+${Date.now()}@fable.test`, "boardpass123");
await t.createBoard(p, "OccBoard");
await t.addColumn(p, "To Do"); await t.addColumn(p, "Doing"); await t.addColumn(p, "Done");
await p.waitForTimeout(400);
const info = await p.evaluate(() => {
  const btn = document.querySelector('[data-column-name="To Do"] [data-testid=add-card]');
  const r = btn.getBoundingClientRect();
  const cx = r.left + r.width/2, cy = r.top + r.height/2;
  const top = document.elementFromPoint(cx, cy);
  function desc(el){ if(!el) return null; return { tag: el.tagName, testid: el.getAttribute('data-testid'), cls: (el.className||'').toString().slice(0,60) }; }
  // walk up from top to see hierarchy
  let chain = []; let e = top; for(let i=0;i<4&&e;i++){ chain.push(desc(e)); e = e.parentElement; }
  return { btnRect: {x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height)}, cx:Math.round(cx), cy:Math.round(cy), topElement: desc(top), isButtonItself: top===btn || btn.contains(top), chain };
});
console.log(JSON.stringify(info, null, 1));
await b.close();
