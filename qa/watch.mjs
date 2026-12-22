import * as E from "../dist/engine.mjs";
import { watchStep, verifyWatch } from "../dist/watch.mjs";
import { chooseAIAction } from "../dist/ai.mjs";
import assert from "node:assert/strict";
const costs = new Set(),
  counts = { play: 0, event: 0, go: 0, react: 0, auto: 0, mp: 0, battle: 0 };
for (const sc of [1, 2, 3]) {
  let s = E.createGame(sc, 3, 331),
    ref = E.createGame(sc, 3, 331),
    resumed = false;
  while (!s.end && s.serial < 3000) {
    const t = s.q[0];
    const view = E.getPlayerView(s, t.h);
    assert.ok(!view.watch);
    const pick = chooseAIAction(view);
    const a = E.legalActions(s)[pick.index];
    const serial = s.serial;
    E.applyAction(ref, pick.index);
    const e = watchStep(s, a.index);
    if (e.battle) counts.battle++;
    if (e.auto) {
      counts.auto++;
      assert.ok(E.C[e.auto]);
    }
    if (t.k === "play" || (t.k === "react" && !a.skip)) {
      counts[t.k]++;
      assert.equal(e.card, a.id);
      if (a.act === "event") {
        counts.event++;
        assert.equal(e.use, "發動事件");
      }
      if (a.act === "go") {
        counts.go++;
        assert.match(e.action, /啟動 .+兵力/);
        assert.match(e.use, /行動點/);
      }
    }
    if (t.k === "march" && !a.skip) {
      counts.mp++;
      costs.add(a.c);
      assert.ok(e.mp.includes("本步 −" + a.c + " 移動力"));
      assert.ok(e.mp.includes("餘 " + t.mp + " 移動力"));
      if (!resumed) {
        const snap = E.loadGame(E.saveGame(s));
        assert.ok(verifyWatch(snap));
        resumed = true;
      }
    }
    assert.ok(!s.watch.pending);
    assert.equal(s.serial, serial + 1);
    const { watch, ...rest } = s;
    assert.deepEqual(rest, ref);
  }
  assert.ok(s.end && resumed);
  assert.ok(verifyWatch(E.loadGame(E.saveGame(s))));
  console.log(E.scenes[sc], s.serial, "actions", s.watch.step, "steps", s.end.reason);
}
console.log(
  counts,
  [...costs].sort((a, b) => a - b),
);
for (const n of Object.values(counts)) assert.ok(n > 0);
for (const x of [0, 0.5, 1, 2, 3]) assert.ok(costs.has(x));
