import * as E from "../dist/engine.mjs";
import { chooseAIAction } from "../dist/ai.mjs";
import fs from "node:fs";
const rows = [];
for (let sc = 1; sc <= 3; sc++) {
  let s = E.createGame(sc, 0, 1849),
    seen = new Set(),
    history = [];
  while (!s.end && seen.size < 2 && history.length < 120) {
    let t = s.q[0],
      full = t.k == "play" && !seen.has(t.h),
      ms = full ? 3200 : t.k == "march" ? 280 : 130,
      n = 0,
      start = performance.now(),
      a = chooseAIAction(E.getPlayerView(s, t.h), ms, (_, k) => (n = k));
    if (full) {
      seen.add(t.h);
      rows.push({
        sc,
        side: E.side[t.h],
        decision: a.label,
        id: a.id,
        samples: n,
        ms: Math.round(performance.now() - start),
      });
    }
    E.applyAction(s, a);
    history.push(a.index);
  }
  if (seen.size != 2) throw Error("coverage");
  let v = E.createGame(sc, 0, 1849);
  for (let a of history) E.applyAction(v, a);
  if (E.saveGame(v) != E.saveGame(s)) throw Error("replay");
}
console.log(rows);
fs.writeFileSync("qa/thinking.json", JSON.stringify(rows));
