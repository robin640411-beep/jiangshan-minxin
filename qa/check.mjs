import fs from "node:fs";
import assert from "node:assert/strict";
const code = fs
  .readFileSync("dist/engine.mjs", "utf8")
  .replace("'./data.mjs'", JSON.stringify(new URL("../dist/data.mjs", import.meta.url).href));
import D from "../dist/data.mjs";
const test = Function(
  "D",
  code.replace(/^import .+\n/, "").replace(/export /g, "") +
    "\nreturn {N,M,L,C,P,ids,sp,createGame,combatResult,applyAction,legalActions,event,interrupt,reactable,postJapan,warlord,japan,after,run,choice,check,reinforce,retreat,setSW,destroy,close,forced,battle,occupy,getPlayerView,saveGame,loadGame,boss,zones}",
)(D);
const { N, M, L, C, P, ids, sp, createGame, combatResult, applyAction, legalActions } = test;
let cards = [],
  errors = [],
  assertions = 0;
function verify(v, m) {
  assert.ok(v, m);
  assertions++;
}
function invariant(s) {
  verify(s.sw.every(Number.isFinite) && Number.isFinite(s.pol) && s.inf >= 0 && s.inf <= 5, "軌道");
  verify(
    s.b.every((b) => Math.min(b.n, b.g, b.u) >= 0 && !!b.s == b.n + b.g + b.u > 0),
    "兵力",
  );
  let l = s.b.flatMap((x) => x.l);
  verify(l.length == new Set(l).size, "將領重複");
}
verify(
  ids.length == 90 &&
    P.length == 16 &&
    M.edges.length == 224 &&
    Object.keys(C).length == 210 &&
    Object.keys(L).length == 90,
  "資料總數",
);
for (let id in L)
  for (let face of ["front", "back"])
    verify(fs.existsSync("dist/art/leaders/" + id + "_" + face + ".webp"), id);
for (let sc = 1; sc <= 3; sc++) {
  let s = createGame(sc, 0, 921);
  let dLen = sc == 3 ? 71 : 72;
  verify(
    s.deck.length == dLen &&
      new Set(s.deck).size == dLen &&
      (sc != 3 || !s.deck.includes("C19")) &&
      s.ai.length == [0, 24, 29, 0][sc],
    "組牌",
  );
  assert.deepEqual(
    s.b.reduce(
      (a, b) => {
        a[b.s] += b.n + b.g + b.u;
        return a;
      },
      [0, 0, 0, 0, 0],
    ),
    [[], [0, 20, 15, 0, 32], [0, 38, 15, 20, 0], [0, 59, 32, 0, 0]][sc],
  );
  if (sc == 2)
    verify(
      s.ai.length == 29 && !s.ai.includes("J30") && s.cup[3].length == 14 && s.cup[1].length == 24,
      "29張混洗與日軍抽取杯",
    );
  while (s.q[0].k != "play")
    applyAction(
      s,
      legalActions(s).find((a) => a.skip),
    );
  verify(s.hand[1].length == 7 && s.hand[2].length == 7, "首輪手牌");
  let publicState = test.getPlayerView(s, 1);
  verify(
    !publicState.seed &&
      publicState.hand[2].every((c) => c == "?") &&
      publicState.deck.every((c) => c == "?"),
    "隱藏資訊",
  );
  verify(JSON.stringify(test.loadGame(test.saveGame(s))) == JSON.stringify(s), "存檔");
}
for (let n of [5, 6, 19, 20])
  for (let a = 2; a <= 22; a++)
    for (let b = 2; b <= 22; b++) {
      let { win, al, dl } = combatResult(n, a, b);
      verify(typeof win == "boolean" && al >= 0 && dl >= 0, "CRT");
    }
assert.deepEqual(combatResult(16, 14, 12), { al: 3, dl: 3, win: true });
verify(!combatResult(16, 14, 12, true).win, "五大城");
let s = createGame(3);
verify(test.boss(s, s.b[29]) == "C10", "資歷");
test.setSW(s, 1, -3);
verify(s.sw[1] == 87 && s.mood[1] == 1, "小變動");
test.setSW(s, 1, -5, true);
verify(s.sw[1] == 79 && s.mood[1] == -1, "氣勢");
s.t = 7;
s.inf = 4;
verify(test.forced(s, "C07"), "強制條件");
s.inf = 3;
verify(!test.forced(s, "C07"), "未達條件");
let a = createGame(2);
a.t = 8;
a.r = 6;
a.start = [0, 0, 0];
a.ai = [];
a.q = [{ k: "after" }];
a.perm.soviet = 1;
a.hand[1] = ["S01"];
a.hand[2] = ["S02"];
a.first = 1;
test.run(a);
verify(
  a.q[0].k == "play" && a.r == 7 && sp(a, 51) == 2 && sp(a, 2) == 2 && !a.b.some((b) => b.s == 3),
  "受降",
);
for (let sc of [1, 2, 3]) {
  let a = createGame(sc);
  a.t = 10;
  test.check(a, true, true);
  verify(a.end, "終局");
  if (sc == 2) {
    a = createGame(2);
    a.p.fill(3);
    test.check(a, false, true);
    verify(a.end.w == 3, "共同亡國");
  }
}
{
  const s = createGame(3, 0, 499);
  const initial = ids.reduce((a, i) => a + sp(s, i), 0);
  s.q = [];
  test.event(s, "S20", 1);
  const first = s.q.shift();
  const split = first.opts.find((o) => o.split);
  const original = sp(s, split.i);
  test.choice(s, first, split);
  const second = s.q.shift();
  verify(second.opts.every((o) => o.i !== split.i) && second.opts.length > 0, "S20 第二格");
  const target = second.opts[0],
    before = sp(s, target.i);
  test.choice(s, second, target);
  verify(
    sp(s, split.i) === original + 1 &&
      sp(s, target.i) === before + 1 &&
      ids.reduce((a, i) => a + sp(s, i), 0) === initial + 2,
    "S20 數量",
  );
  invariant(s);
}
const ctx = {
  S11: "pre",
  S12: "pre",
  S13: "move",
  S14: "pre",
  S15: "post",
  S16: "pre",
  S17: "result",
  S18: "pre",
  S27: "move",
  S28: "move",
  S29: "move",
  E06: "ai",
  E24: "move",
  W09: "ai",
  W16: "move",
  W38: "ai",
  W39: "ai",
  W40: "ai",
};
for (let [id, c] of Object.entries(C)) {
  try {
    verify(fs.existsSync("dist/art/cards/" + id + ".webp"), id);
    let sc = id.startsWith("WA") || id.startsWith("E") ? 1 : /^[JW]/.test(id) ? 2 : 3,
      h = c.side == "CCP" ? 2 : 1;
    let s = createGame(sc, 0, 4321);
    s.q = [];
    s.t = 8;
    s.r = 3;
    s.inf = sc == 3 ? 3 : 0;
    s.hand[h] = [id];
    s.hand[3 - h] = ["S30"];
    s.paid = [0, 0, 0];
    s.start = [0, 0, 0];
    let note = "";
    if (id.startsWith("WA")) {
      for (let v of [-1, 0, 1, 2]) {
        let d = structuredClone(s);
        d.stance[test.zones.indexOf(c.region)] = v;
        test.warlord(d, id);
        invariant(d);
        if (d.q[0]?.kind == "pay")
          for (let o of d.q[0].opts) {
            let x = structuredClone(d);
            test.choice(x, x.q[0], o);
            invariant(x);
          }
      }
      note = "四態指令";
    } else if (id.startsWith("J")) {
      test.japan(s, id);
      invariant(s);
      note = "日軍翻牌";
    } else if (c.category == "interrupt") {
      let defensive = ["S12", "S18", "E27", "W08", "W15", "W18", "C16", "C20", "C30", "C29"].includes(id),
        i =
          {
            C30: 76,
            C20: 51,
            C29: 41,
            C16: 56,
            W18: 61,
            W20: 69,
            W21: 56,
            W25: 21,
            W35: 21,
            E27: 59,
            S14: 22,
          }[id] || 41;
      let att = defensive ? (sc == 2 ? 3 : 3 - h) : h,
        d = defensive ? h : sc == 2 ? 3 : 3 - h;
      test.occupy(s, i, d, 3);
      let b = { s: att, n: 6, u: 0, g: 0, a: 1, e: 1, l: [] };
      s.bat = {
        i,
        from: 30,
        h: att,
        b,
        dr: [0, 0, 0, 0, 0],
        played: {},
        a: [2, 3],
        d: [2, 4],
        sea: 1,
        res: { winner: d, loser: att },
      };
      s.fort[i] = 1;
      s.air = 3;
      s.inf = 1;
      let t = {
        k: "react",
        window: ctx[id] || "pre",
        h,
        id: { E06: "WA01", W09: "J01", W39: "J01" }[id] || "J14",
        march: { mp: 8, h: 3 - h },
        inter: id == "S13",
        i,
      };
      verify(test.reactable(s, t, id), "正確中斷窗 " + id);
      verify(!test.reactable(s, { ...t, window: "illegal" }, id), "錯誤中斷窗");
      test.interrupt(s, t, { id });
      verify(!s.hand[h].includes(id), "消耗手牌");
      note = "合法與非法中斷時機";
    } else {
      if (id == "S23") s.temp.oos41 = 1;
      if (id == "C07") s.inf = 4;
      if (id == "C38") s.pol = 4;
      if (id == "E09") s.stance[1] = -1;
      if (id == "C33") s.b[26].g = 3;
      if (id == "W34") {
        s.f[20] = 3;
      }
      if (id == "E29") s.b[61].g = 2;
      if (id == "S21" || id == "S22") s.cut[1118] = 1;
      if (id == "C02") s.pol = 4;
      if (id == "C18") s.fleet = 42;
      s.q = [{ k: "play", h }];
      let actions = legalActions(s);
      verify(
        actions.some((a) => a.act == "event"),
        "缺少合法事件 " + id,
      );
      if (test.forced(s, id))
        verify(
          actions.every((a) => a.act == "event"),
          "強制不可 OC",
        );
      else
        verify(
          actions.some((a) => a.act != "event"),
          "沒有 OC",
        );
      s.q = [];
      test.event(s, id, h);
      for (let t of s.q)
        if (t.kind == "event")
          for (let o of t.opts) {
            let clone = structuredClone(s);
            test.event(clone, id, h, o);
            invariant(clone);
          }
      note = "合法出牌與效果入口";
    }
    invariant(s);
    cards.push({ id, title: c.title, note });
  } catch (e) {
    console.log(id, e.message, e.stack.split("\n").filter((x) => x.includes("check.mjs"))[0]);
    errors.push(id);
  }
}
console.log("通過", cards.length, "斷言", assertions, "失敗", errors);
if (errors.length) process.exit(1);
fs.writeFileSync("qa/card-coverage.json", JSON.stringify(cards, null, 2));
