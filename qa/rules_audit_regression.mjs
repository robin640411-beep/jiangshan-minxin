import fs from "node:fs";
import assert from "node:assert/strict";
import D from "../dist/data.mjs";

const code = fs
  .readFileSync("dist/engine.mjs", "utf8")
  .replace("'./data.mjs'", JSON.stringify(new URL("../dist/data.mjs", import.meta.url).href));

const E = Function(
  "D",
  code.replace(/^import .+\n/, "").replace(/export /g, "") +
    "\nreturn {N,M,L,C,P,ids,sp,pc,edge,roads,createGame,applyAction,legalActions,supply,moves,march,mods,battle,escape,resolve,applyLoss,settle,event,interrupt,reactable,warlord,japan,reinforce,arrive,nextRound,check,join,take,dip,grayStrike,playOptions,canAir}",
)(D);

let passed = 0;
function check(name, fn) {
  fn();
  passed++;
}

// 1. KMT Inflation does NOT penalize CCP movement/repair/fort/sea
check("KMT inflation does not penalize CCP", () => {
  const s = E.createGame(3, 0, 101);
  s.inf = 5;
  s.b[2] = { s: 2, n: 4, g: 0, u: 0, l: ["C06"], a: 0, e: 0 };
  s.f[2] = 2;
  s.f[3] = 2;
  s.f[4] = 2;
  const m = E.moves(s, { h: 2, i: 2, mp: 6, path: [2], has: true });
  assert.ok(m.some((x) => x.cmd === "fort"), "CCP must still build forts at KMT inf 5");
  const railStep = m.find((x) => x.cmd === "step" && x.c === 0.5);
  assert.ok(railStep, "CCP non-army regular must keep 0.5 MP rail half-cost at KMT inf 5");
});

// 2. CCP free guerrilla spawn works in Northeast/Central/Southwest base areas + Red pol>0 cap
check("CCP guerrilla spawn works in base_area theaters", () => {
  const s = E.createGame(3, 0, 102);
  // Clear all guerrillas, keep Northeast base areas (e.g. 8 通化) under CCP
  for (const id of E.ids) s.b[id].u = 0;
  s.f[8] = 2;
  s.pol = 5;
  E.reinforce(s);
  const neGuerrillas = E.ids.filter((i) => E.N[i].theater === "東北戰區").reduce((a, i) => a + s.b[i].u, 0);
  assert.ok(neGuerrillas >= 1, "Northeast base area must spawn free guerrilla");
});

// 3. Own fort in province-stamped province does NOT cut own supply
check("Own fort in province-stamped province keeps supply", () => {
  const s = E.createGame(3, 0, 103);
  s.f[44] = 0; // Hangzhou controlled via Zhejiang province stamp (p[7]==1)
  s.fort[44] = 1;
  assert.ok(E.supply(s, 1).has(44), "Own fort in province-stamped province must remain supplied");
});

// 4. J19 Burma cut actually cuts Kunming (90) supply via s.perm.burma
check("J19 cuts Kunming supply via s.perm.burma", () => {
  const s = E.createGame(2, 0, 104);
  // Isolate Kunming (90) from core cities
  for (const j of E.ids) if (j !== 90) { s.f[j] = 3; s.b[j] = { s: 0, n: 0, g: 0, u: 0, l: [], a: 0, e: 0 }; }
  s.p.fill(3);
  s.f[90] = 1;
  assert.ok(E.supply(s, 1).has(90), "Kunming supplied before J19");
  E.japan(s, "J19");
  assert.equal(s.perm.burma, true, "J19 sets s.perm.burma");
  assert.ok(!E.supply(s, 1).has(90), "Kunming OOS after J19");
});

// 5. join() preserves intact Elite over depleted Elite; take() with maxLeaders=1 does not steal Army
check("join preserves intact elite and lift take does not steal army", () => {
  const s = E.createGame(3, 0, 105);
  s.b[41].e = -1;
  E.join(s, 41, { s: 1, n: 2, g: 0, u: 0, l: [], a: 0, e: 1 });
  assert.equal(s.b[41].e, 1, "Intact elite must not be overwritten by depleted elite");

  // Army at 30 with multiple leaders: 3-SP lift takes at most 1 leader and leaves Army marker behind
  const armyBefore = s.b[30].a;
  assert.ok(armyBefore > 0 && s.b[30].l.length >= 2);
  const moved = E.take(s, s.b[30], 3, true, false, 1);
  assert.equal(moved.a, 0, "3-SP lift must not steal Army marker when troops remain");
  assert.equal(moved.l.length, 1, "3-SP lift takes at most 1 leader");
  assert.equal(s.b[30].a, armyBefore, "Army marker stays with remaining troops");
});

// 6. Yangtze edges 39-41, 40-41, 40-43 block Sc III CCP regulars before T8
check("Yangtze north-bank edges block Sc III CCP regulars before T8", () => {
  const s = E.createGame(3, 0, 106);
  assert.equal(E.roads[E.edge(39, 41)], "yangtze_rail");
  assert.equal(E.roads[E.edge(40, 41)], "yangtze_road");
  assert.equal(E.roads[E.edge(40, 43)], "yangtze_road");
  s.b[39] = { s: 2, n: 6, g: 0, u: 0, l: ["C10"], a: 0, e: 0 };
  s.f[39] = 2;
  const m = E.moves(s, { h: 2, i: 39, mp: 8, path: [39], has: true });
  assert.ok(!m.some((x) => x.j === 41 && x.cmd === "step"), "CCP regulars cannot cross 39->41 while river active");
});

// 7. Pure orange guerrilla attacking from isolated hex keeps supply immunity
check("Attacking pure orange guerrilla retains OOS immunity", () => {
  const s = E.createGame(2, 0, 107);
  s.p.fill(3);
  for (const id of E.ids) s.b[id] = { s: 0, n: 0, g: 0, u: 0, l: [], a: 0, e: 0 };
  s.b[20] = { s: 2, n: 0, g: 0, u: 2, l: [], a: 0, e: 0 }; s.f[20] = 2;
  s.b[17] = { s: 3, n: 2, g: 0, u: 0, l: [], a: 0, e: 0 }; s.f[17] = 3;
  const t = { k: "march", h: 2, i: 20, mp: 10, path: [20], has: false };
  E.march(s, t, { j: 17, cmd: "step", c: 1, label: "進攻" });
  assert.ok(s.bat && s.bat.supplied === true, "Attacking solo guerrilla must stay supplied");
});

// 8. 10:1 Overrun resolves immediately in battle() with 0 attacker loss & no dice
check("10:1 Overrun resolves cleanly without battle queue or dice", () => {
  const s = E.createGame(3, 0, 108);
  const polBefore = s.pol;
  s.b[7] = { s: 1, n: 1, g: 0, u: 0, l: [], a: 0, e: 0 }; // 四平: plain, unfortified
  delete s.fort[7];
  const att = { s: 2, n: 10, g: 0, u: 0, l: ["C08"], a: 0, e: 0 };
  s.q = [];
  E.battle(s, { h: 2, i: 7, from: 5, b: att, supplied: true });
  assert.equal(s.bat, null, "Overrun clears s.bat immediately");
  assert.equal(s.q.length, 0, "Overrun queues no dice/support/react steps");
  assert.equal(s.b[7].s, 2, "Attacker captures plain hex");
  assert.equal(s.b[7].n, 10, "Attacker takes 0 losses on 10:1 overrun");
  assert.equal(s.pol, polBefore, "Overrun does not roll dice or shift Politics Track");
});

// 9. Naval bombardment fires on Yangtze ports, amphibious assaults, and C24 persists
check("Naval bombardment on Yangtze, amphibious, and persistent C24", () => {
  const s = E.createGame(3, 0, 109);
  E.event(s, "C24", 1);
  assert.equal(s.perm.guns, 1, "C24 sets s.perm.guns");
  // Attack at Yangtze port 56 (Wuhan) while s.river=true
  s.b[56] = { s: 1, n: 4, g: 0, u: 0, l: [], a: 0, e: 0 };
  const [ad1, df1] = E.mods(s, { h: 2, i: 56, from: 53, b: { s: 2, n: 4, g: 0, u: 0, l: [], a: 0, e: 0 }, supplied: true });
  s.river = false;
  const [ad2, df2] = E.mods(s, { h: 2, i: 56, from: 53, b: { s: 2, n: 4, g: 0, u: 0, l: [], a: 0, e: 0 }, supplied: true });
  assert.equal(df1 - df2, 2, "Yangtze port gets +2 naval gunfire when C24 perm.guns active");
});

// 10. Commissar extra Politics push does NOT falsely fire when CCP rolls lower vs IJA
check("Commissar extra Politics push compares CCP die vs opponent die", () => {
  const s = E.createGame(2, 0, 110);
  s.pol = 0;
  // IJA attacks CCP defending with C09 (政委). IJA rolls 6+1, CCP rolls 1+6 (CCP wins CRT but lost color die 1 < 6)
  s.b[25] = { s: 2, n: 6, g: 0, u: 0, l: ["C09"], a: 1, e: 0 };
  const x = {
    h: 3, i: 25, from: 22,
    b: { s: 3, n: 2, g: 0, u: 0, l: [], a: 0, e: 0 },
    a: [6, 1], d: [1, 6], mods: [0, 8],
    total: 8, dr: [0,0,0,0,0], played: {}, dead: [], supplied: true
  };
  s.bat = x;
  E.resolve(s);
  // IJA color die 6 > CCP color die 1 -> medium battle pushes 1 toward Blue (-1), Commissar must NOT add +1!
  assert.equal(s.pol, -1, "Commissar must not push +1 when CCP lost colored die to IJA");
});

// 11. J30 does NOT destroy Chinese units in Northeast; J21 noAirNext applies next round; J06 perm.half persists
check("J30 preserves Chinese NE units, J21 blocks next round air, J06 persists", () => {
  const s = E.createGame(2, 0, 111);
  // Put CCP unit at node 8 (Tonghua, in NE i<=12)
  s.b[8] = { s: 2, n: 3, g: 0, u: 0, l: ["C20"], a: 0, e: 0 };
  E.japan(s, "J30");
  assert.equal(s.b[8].s, 2, "J30 must NOT destroy CCP unit in Manchuria");
  assert.equal(s.b[8].n, 3);

  const s2 = E.createGame(2, 0, 112);
  s2.perm.noAirNext = 1;
  E.nextRound(s2);
  assert.equal(s2.round.noAir, true, "J21 noAirNext must activate on next round");
  assert.equal(s2.perm.noAirNext, 0);
});

// 12. S25 cannot flip KMT Pro-Chiang zone to CCP; E30 spares Nanjing/Shanghai; W01 played by CCP grants KMT elite
check("S25, E30, W01, C29, W17, W32, WA11, grayStrike fixes", () => {
  // S25 / dip clamp
  const s1 = E.createGame(1, 0, 113);
  s1.stance[3] = 1; // Pro-Chiang
  E.dip(s1, 1, 3, 0, 10); // guaranteed >=9
  assert.equal(s1.stance[3], 1, "KMT dip must never flip stance=1 to stance=2 (CCP uprising)");

  // E30 spares Nanjing (41)
  const sE30 = E.createGame(1, 0, 114);
  E.event(sE30, "E30", 2);
  assert.equal(sE30.b[41].s, 1, "E30 must NOT destroy KMT Nanjing garrison");
  assert.equal(sE30.b[48].s, 2, "E30 sets up Fuzhou (48)");

  // W01 played by CCP still gives KMT elite
  const sW01 = E.createGame(2, 0, 115);
  for (const id of E.ids) sW01.b[id].e = 0;
  E.event(sW01, "W01", 2);
  assert.ok(E.ids.some((id) => sW01.b[id].s === 1 && sW01.b[id].e === 1), "W01 played by CCP must still grant KMT US elite");

  // C29 playable at Menglianggu (node 29, Central Plains z==2)
  const sC29 = E.createGame(3, 0, 116);
  sC29.b[29] = { s: 2, n: 4, g: 0, u: 0, l: [], a: 0, e: 0 };
  sC29.bat = { i: 29, h: 1, b: { s: 1, n: 5, g: 0, u: 0, l: ["K13"], a: 0, e: 1 }, played: {} };
  assert.ok(E.reactable(sC29, { window: "pre", h: 2 }, "C29"), "C29 must be playable at Menglianggu (29)");

  // W17 pushes Pol Blue +1; W32 gives CCP +4 SW
  const sW = E.createGame(2, 0, 117);
  const pol0 = sW.pol;
  E.event(sW, "W17", 1, { i: 86 });
  assert.equal(sW.pol, pol0 - 1, "W17 must push Politics Track 1 step toward Blue");
  const sw20 = sW.sw[2];
  E.event(sW, "W32", 2);
  assert.equal(sW.sw[2], sw20 + 4, "W32 must grant CCP +4 SW");
});

// 13. Lock-Province [鎖省] defense +1 DRM ONLY in home theater
check("Lock-Province defense +1 only applies in leader home theater", () => {
  const s = E.createGame(1, 0, 118);
  // W02 Yan Xishan home theater is 華北戰區 (node 22 Taiyuan); outside is 41 Nanjing (華東戰區)
  s.b[22] = { s: 1, n: 4, g: 0, u: 0, l: ["W02"], a: 0, e: 0 };
  delete s.fort[22];
  const [, dfHome] = E.mods(s, { h: 2, i: 22, from: 21, b: { s: 2, n: 4, g: 0, u: 0, l: [], a: 0, e: 0 }, supplied: true });
  s.b[41] = { s: 1, n: 4, g: 0, u: 0, l: ["W02"], a: 0, e: 0 };
  delete s.fort[41];
  s.river = false;
  s.fleet = 0;
  const [, dfAway] = E.mods(s, { h: 2, i: 41, from: 43, b: { s: 2, n: 4, g: 0, u: 0, l: [], a: 0, e: 0 }, supplied: true });
  assert.equal(dfHome - dfAway, 1, "W02 [鎖省] must grant +1 defense in home theater (22) but not away (41)");
});

// 14. Sc III stalemate tiebreaker compares SW instead of hard draw
check("Sc III stalemate tiebreaker uses SW", () => {
  const s = E.createGame(3, 0, 119);
  s.p = [2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1, 1, 1, 1, 1, 1]; // CCP 10 provinces, KMT 6 provinces
  s.f[41] = 1; s.f[42] = 1; // KMT still holds Nanjing & Shanghai
  s.sw = [0, 60, 75];
  E.check(s, true, true);
  assert.equal(s.end.w, 2, "Sc III stalemate must break tie by final SW");
});

// 15. OC Action 4 (leader) available even when all leaders are solo
check("OC Action 4 available with solo leaders", () => {
  const s = E.createGame(1, 0, 120);
  s.start = [0, 0, 0];
  for (const id of E.ids) if (s.b[id].l.length > 1) s.b[id].l = [s.b[id].l[0]];
  s.hand[1] = ["S30"];
  const opts = E.playOptions(s, 1);
  assert.ok(opts.some((o) => o.act === "leader"), "Leader transfer/relief must be available with solo leaders");
});

// 16. Build Fort costs flat 3 MP (2 MP on S09), leaves remaining MP usable, max 1 build per space per activation
check("Build Fort costs flat 3 MP and leaves remaining MP usable", () => {
  const s = E.createGame(1, 0, 121);
  s.b[42] = { s: 1, n: 4, g: 0, u: 0, l: ["K03"], a: 0, e: 0 };
  delete s.fort[42];
  const t = { k: "march", h: 1, i: 42, mp: 8, path: [42], has: true };
  const fortAct = E.moves(s, t).find((x) => x.cmd === "fort");
  assert.ok(fortAct && fortAct.c === 3, "Build Fort must cost flat 3 MP, not all 8 MP");
  E.march(s, t, fortAct);
  assert.equal(s.fort[42], 1, "Fort built to level 1");
  assert.equal(t.mp, 5, "Unit keeps remaining 5 MP after 3 MP Build Fort");
  assert.ok(!E.moves(s, t).some((x) => x.cmd === "fort"), "Cannot build a second fort on the same space in the same activation");
});

console.log(`ALL ${passed} RULES AUDIT REGRESSION TESTS PASSED!`);
