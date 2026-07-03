import * as t from "./lib.mjs";
const b = await t.launch(); const p = await t.newUser(b);
await t.signup(p, "A", `a+${Date.now()}@fable.test`, "boardpass123");
await t.createBoard(p, "AnimBoard");
await t.addColumn(p, "To Do"); await t.addColumn(p, "Doing"); await t.addColumn(p, "Done");
// list running CSS animations on the page
const anims = await p.evaluate(() => document.getAnimations().map(a => ({
  name: a.animationName || (a.effect && a.effect.getKeyframes && 'keyframe'),
  playState: a.playState,
  target: a.effect && a.effect.target ? (a.effect.target.getAttribute('data-testid') || a.effect.target.className?.slice(0,40) || a.effect.target.tagName) : '?'
})));
console.log("running animations:", JSON.stringify(anims, null, 1));
await b.close();
