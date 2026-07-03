import * as t from "./lib.mjs";
const b = await t.launch(); const p = await t.newUser(b);
await t.signup(p, "S", `s+${Date.now()}@fable.test`, "boardpass123");
await t.createBoard(p, "SelBoard");
await t.addColumn(p, "To Do");
await t.addColumn(p, "Doing");
await t.addColumn(p, "Done");
await p.waitForTimeout(400);
const d = await p.evaluate(() => {
  const col = document.querySelector('[data-column-name="To Do"]');
  const addInCol = col ? col.querySelector('[data-testid=add-card]') : null;
  return {
    combined: document.querySelectorAll('[data-column-name="To Do"] [data-testid=add-card]').length,
    colByName: document.querySelectorAll('[data-column-name="To Do"]').length,
    colTagName: col ? col.tagName : null,
    colHasTestidColumn: col ? col.getAttribute('data-testid') : null,
    addCardIsDescendant: !!addInCol,
    addCardParentChain: addInCol ? (()=>{let e=addInCol,ch=[];for(let i=0;i<5&&e;i++){ch.push(e.getAttribute('data-column-name')||e.getAttribute('data-testid')||e.tagName);e=e.parentElement;}return ch;})() : null,
  };
});
console.log(JSON.stringify(d, null, 1));
await b.close();
