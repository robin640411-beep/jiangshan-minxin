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
    const count = t.k === "march" && !a.skip ? Math.ceil(a.c) || 1 : 1;
    E.applyAction(ref, pick.index);
    for (let i = 1; i <= count; i++) {
      const e = watchStep(s, i === 1 ? a.index : 99999);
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
          assert.match(e.action, /啟動 .+SP/);
          assert.match(e.use, /OC/);
        }
      }
      if (t.k === "march" && !a.skip) {
        counts.mp++;
        costs.add(a.c);
        assert.ok(e.mp.includes("已付 " + Math.min(i, a.c) + " / " + a.c));
        assert.ok(e.mp.includes("餘 " + (t.mp - (i < count ? i : 0)) + " MP"));
      }
      if (i < count) {
        assert.deepEqual(s.watch.pending, { index: a.index, paid: i });
        assert.equal(s.serial, serial);
        if (!resumed) {
          const snap = E.loadGame(E.saveGame(s));
          assert.ok(verifyWatch(snap));
          snap.watch.pending.paid += 1;
          assert.ok(!verifyWatch(snap));
          resumed = true;
        }
      }
    }
    assert.ok(!s.watch.pending);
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
