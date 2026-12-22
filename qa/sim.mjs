import * as E from "../dist/engine.mjs";
import { chooseAIAction } from "../dist/ai.mjs";
import fs from "node:fs";
let sc = +process.argv[2],
  count = +process.argv[3] || 200,
  ms = +process.argv[4] || 0;
let rows = [],
  summary = { sc, ms, events: {}, oc: {}, wins: [0, 0, 0, 0], turns: 0, steps: 0 };
for (let seed = 1; seed <= count; seed++) {
  let s = E.createGame(sc, 0, seed);
  s.sim = true;
  let seq = [],
    a;
  try {
    while (!s.end && s.serial < 2000) {
      a = chooseAIAction(ms ? E.getPlayerView(s, s.q[0].h) : s, ms);
      let h = s.q[0].h;
      if (a.act) {
        let d = a.act == "event" ? summary.events : summary.oc;
        d[a.id] = (d[a.id] || 0) + 1;
      }
      seq.push(a.index);
      E.applyAction(s, a, true);
      if (
        !Number.isFinite(s.sw[1] + s.sw[2] + s.pol) ||
        (s.report && !Number.isFinite(s.report.A + s.report.B))
      )
        throw Error("NaN");
      if (s.b.some((b) => b.n < 0 || b.g < 0 || b.u < 0 || !!b.s != b.n + b.u + b.g > 0)) throw Error("SP");
    }
    if (!s.end) throw Error("stuck");
    rows.push({ seed, t: s.t, end: s.end, sw: s.sw, pol: s.pol, seq });
    summary.wins[s.end.w]++;
    summary.turns += s.t;
    summary.steps += s.serial;
  } catch (e) {
    console.log(sc, seed, s.serial, s.t, s.r, a, e);
    process.exit(1);
  }
  if (seed % 50 == 0) console.log(seed, summary.wins);
}
fs.writeFileSync("qa/results-" + sc + "-" + ms + ".json", JSON.stringify({ summary, rows }));
console.log(sc, summary.wins, summary.steps);
