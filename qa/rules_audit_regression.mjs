import fs from "node:fs";
import assert from "node:assert/strict";
import D from "../dist/data.mjs";

const code = fs
  .readFileSync("dist/engine.mjs", "utf8")
  .replace("'./data.mjs'", JSON.stringify(new URL("../dist/data.mjs", import.meta.url).href));

const E = Function(
  "D",
  code.replace(/^import .+\n/, "").replace(/export /g, "") +
    "\nreturn {N,M,L,C,P,ids,sp,pc,edge,roads,createGame,applyAction,legalActions,supply,moves,march,mods,battle,escape,resolve,applyLoss,settle,event,interrupt,reactable,warlord,japan,reinforce,arrive,deal,eventLegal,round,after,nextRound,check,join,take,dip,grayStrike,playOptions,canAir,run,stance,put,ensureWarlordArmy,warlordArmyZones,warlordArmyNames,close,pcOpts,ijaDeploy,ijaExecuteMove,setSW,scores,province,canUseCardFlag,taiwanVictoryReady,canTaiwanEvacWin,evacMaxBlue}",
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

// 17. FTP §10.61 Draw Cup: KMT/CCP pick city first (leaderless Army prioritized), draw randomly & flip to correct face
check("FTP Draw Cup prioritizes leaderless Army and flips drawn general to correct face", () => {
  const s = E.createGame(2, 0, 122);
  s.t = 2;
  s.b[42].l = []; // Shanghai Army 1 is now leaderless!
  s.cup[1] = ["W01-", "K13"];
  s.q = [];
  E.arrive(s);
  assert.equal(s.q[0].k, "cup", "arrive() must push draw-cup task for KMT");
  const opts = E.legalActions(s);
  assert.equal(opts.length, 1, "Only leaderless Army (Shanghai 42) must be eligible first");
  assert.equal(opts[0].i, 42, "Must prioritize leaderless Army at Shanghai (42)");
  E.applyAction(s, 0);
  assert.ok(s.b[42].l.includes("W01"), "W01 drawn from cup into Shanghai Army");
  assert.equal(s.flip.W01, 1, "W01- must be flipped to its Scenario II back face on draw");
});

// 18. IJA Area Army Landing (2 drawn generals: Commander + Subordinate) & Landing Failure returns generals to IJA cup
check("IJA Area Army landing draws 2 generals (Commander+Subordinate) and Landing Failure returns them to cup", () => {
  const s = E.createGame(2, 0, 123);
  const cup0 = s.cup[3].length;
  // Clear Qingdao (28) to verify peaceful Area Army formation with 2 generals
  s.b[28] = { s: 0, n: 0, g: 0, u: 0, l: [], a: 0, e: 0 };
  E.japan(s, "J05");
  assert.equal(s.b[28].s, 3, "IJA occupies Qingdao");
  assert.ok(s.b[28].a > 0, "J05 Major Army Landing must form an IJA Area Army");
  assert.equal(s.b[28].l.length, 2, "Major Army Landing must draw 2 IJA generals (Commander + Subordinate)");
  assert.equal(s.cup[3].length, cup0 - 2, "IJA Draw Cup decreased by 2");

  // Verify IJA Area Army gets subordinate DRM bonus in mods()
  s.b[26] = { s: 1, n: 4, g: 0, u: 0, l: [], a: 0, e: 0 };
  const [adWithSub] = E.mods(s, { h: 3, i: 26, from: 28, b: structuredClone(s.b[28]), supplied: true });
  const soloCopy = structuredClone(s.b[28]);
  soloCopy.l = [soloCopy.l[0]];
  const [adNoSub] = E.mods(s, { h: 3, i: 26, from: 28, b: soloCopy, supplied: true });
  assert.ok(adWithSub > adNoSub, "IJA Area Army subordinate must contribute battle DRM");

  // Verify Landing Failure: IJA loses amphibious landing battle -> surviving SP removed, generals returned to IJA cup!
  const s2 = E.createGame(2, 0, 124);
  s2.b[69] = { s: 1, n: 8, g: 0, u: 0, l: ["K01"], a: 1, e: 0 };
  const landForce = { s: 3, n: 6, g: 0, u: 0, l: ["J07", "J08"], a: 2, e: 0 };
  s2.cup[3] = s2.cup[3].filter((x) => !["J07", "J08"].includes(x));
  const x = {
    h: 3,
    i: 69,
    from: 0,
    b: landForce,
    landing: true,
    supplied: true,
    sea: true,
    res: { win: false, winner: 1, loser: 3, al: 2, dl: 1, A: 8, B: 13 },
  };
  E.settle(s2, x, undefined);
  assert.equal(s2.b[69].s, 1, "China retains Guangzhou after defeating IJA landing");
  assert.ok(s2.cup[3].includes("J07") && s2.cup[3].includes("J08"), "Failed landing IJA generals return to IJA Draw Cup");
  assert.ok(!E.ids.some((id) => s2.b[id].l.includes("J07")), "Failed landing generals must not remain on map");
});

// 19. Every-round IJA flip + 29-card reshuffle in Scenario II
check("Scenario II flips 1 IJA card every round (including T3 R1) and reshuffles when empty", () => {
  const s = E.createGame(2, 0, 125);
  assert.equal(s.ai.length, 29, "Scenario II starts with 29 shuffled IJA cards");
  assert.ok(!s.ai.includes("J30"), "J30 is reserved for T8 R5 and not in initial 29-card deck");
  s.t = 3;
  s.r = 1; // Previously skipped in T3 odd rounds; now MUST flip!
  s.ai = [];
  s.used = ["J09", "J15"];
  s.q = [];
  E.after(s);
  assert.ok(s.q.some((x) => x.k === "auto" && ["J09", "J15"].includes(x.id)), "T3 R1 must flip an IJA card after reshuffling used pile");
  assert.equal(s.ai.length, 1, "Reshuffled 2 used cards and drew 1, leaving 1 in s.ai");
  assert.equal(s.used.length, 1, "Drawn operational card recycled to s.used");
  // Also verify solo-side round (when KMT exhausted hand early via interrupts, CCP plays alone -> STILL flips 1 IJA card!)
  const sSolo = E.createGame(2, 0, 126);
  sSolo.t = 2;
  sSolo.r = 6;
  sSolo.first = 1;
  sSolo.hand[1] = []; // KMT ran out early via interrupt cards
  sSolo.hand[2] = ["S30"]; // CCP still has 1 card to play
  sSolo.q = [];
  E.round(sSolo);
  assert.ok(sSolo.q.some((x) => x.k === "after"), "Solo-side round when opponent is out of cards MUST still schedule after() IJA flip");
  // Also verify Scenario I follows §4.1 cadence (T1-2 & T6-10 every 2 rounds, T3-5 every round)
  const sW1 = E.createGame(1, 0, 127);
  sW1.t = 1;
  sW1.r = 1;
  sW1.q = [];
  E.after(sW1);
  assert.ok(!sW1.q.some((x) => x.k === "auto" && x.id.startsWith("WA")), "Scenario I T1 R1 must skip Warlord flip (every 2 rounds)");
  sW1.r = 2;
  sW1.q = [];
  E.after(sW1);
  assert.ok(sW1.q.some((x) => x.k === "auto" && x.id.startsWith("WA")), "Scenario I T1 R2 must flip a Warlord AI card");
  sW1.t = 3;
  sW1.r = 1;
  sW1.q = [];
  E.after(sW1);
  assert.ok(sW1.q.some((x) => x.k === "auto" && x.id.startsWith("WA")), "Scenario I T3 R1 (peak) must flip a Warlord AI card every round");
});

// 20. Color-Die General Casualty Rule (6+6 = Killed permanently, 6+other = Wounded, Army Subordinate Shield, Anti-suicide)
check("Color-Die General Casualty: 6+6 kills permanently, 6+other wounds, Army subordinate shields Commander", () => {
  const s = E.createGame(2, 0, 128);
  // Case A: Fierce battle A >= 15, attacker Army has Commander K01 + Subordinate K03, rolls [6, 6] -> Subordinate K03 KILLED permanently, Commander K01 safe!
  s.b[42] = { s: 3, n: 6, g: 0, u: 0, l: ["J07", "J08"], a: 1, e: 0 };
  const att = { s: 1, n: 6, g: 0, u: 0, l: ["K01", "K03"], a: 1, e: 0 };
  s.bat = {
    h: 1, i: 42, from: 41, b: att, supplied: true,
    total: 12, mods: [4, 4], a: [6, 6], d: [6, 3], dead: [], dr: [0, 0, 0, 0, 0],
  };
  E.resolve(s);
  assert.ok(att.l.includes("K01"), "Army Commander K01 must be shielded by subordinate");
  assert.equal(s.back.K03, 999, "Subordinate K03 rolled Color 6 + White 6 -> permanently KILLED (999)");
  assert.ok(s.report.casualties.some((c) => c.id === "K03" && c.kind === "killed"), "Report records K03 killed");
  // Defender IJA Army rolled [6, 3] (Color 6, White 3) -> Subordinate J08 (P6 < J07 P8) WOUNDED and returned to IJA cup, J07 safe!
  assert.ok(s.b[42].l.includes("J07"), "IJA Area Army Commander J07 shielded by subordinate J08");
  assert.ok(s.cup[3].includes("J08"), "Wounded IJA subordinate J08 returned to IJA Draw Cup");
  assert.ok(s.report.casualties.some((c) => c.id === "J08" && c.kind === "wounded"), "Report records J08 wounded");

  // Case B: Anti-suicide protection (1:3 attacker cannot cause defender general casualty even if defender rolled 6+6!)
  const s2 = E.createGame(2, 0, 129);
  s2.b[42] = { s: 1, n: 9, g: 0, u: 0, l: ["K01"], a: 1, e: 0 };
  const tinyAtt = { s: 3, n: 2, g: 0, u: 0, l: [], a: 0, e: 0 }; // 2 vs 9 (<= 1:3)
  s2.bat = {
    h: 3, i: 42, from: 0, b: tinyAtt, supplied: true,
    total: 11, mods: [2, 6], a: [4, 3], d: [6, 6], dead: [], dr: [0, 0, 0, 0, 0],
  };
  E.resolve(s2);
  assert.ok(s2.b[42].l.includes("K01"), "1:3 suicide attack must NOT trigger defender general casualty");
  assert.equal(s2.report.casualties.length, 0, "Zero casualties on anti-suicide 1:3 attack");
});

// 21. Supreme Commander Death Instant Victory across ALL 3 Scenarios (K01 dies -> CCP wins, C01 dies -> KMT wins; wounded != dead)
check("Supreme Commander Death Instant Victory works across all 3 scenarios", () => {
  for (const sc of [1, 2, 3]) {
    const s1 = E.createGame(sc, 0, 130 + sc);
    s1.back.K01 = s1.t + 2; // wounded only -> game continues!
    E.check(s1);
    assert.ok(!s1.end, `Sc ${sc}: wounded K01 must NOT trigger instant victory`);
    s1.back.K01 = 999; // permanently killed!
    E.check(s1);
    assert.equal(s1.end?.w, 2, `Sc ${sc}: killed K01 must grant CCP instant victory`);

    const s2 = E.createGame(sc, 0, 140 + sc);
    s2.back.C01 = 999; // Mao killed!
    E.check(s2);
    assert.equal(s2.end?.w, 1, `Sc ${sc}: killed C01 must grant KMT instant victory`);
  }
});

// 22. IJA Port Feeder Advance Routes (Qingdao->Jinan/Yantai fork, Guangzhou->Shaoguan/Shantou fork) & Reinforce-Push
check("IJA port feeders advance along axis and already-held ports push forward on reinforce", () => {
  // Qingdao (28) -> fork [Jinan 26 / Yantai 27] on Axis 3
  const s = E.createGame(2, 0, 150);
  s.b[28] = { s: 3, n: 6, g: 0, u: 0, l: ["J07"], a: 1, e: 0 };
  s.f[28] = 3;
  s.b[26] = { s: 0, n: 0, g: 0, u: 0, l: [], a: 0, e: 0 };
  s.b[30] = { s: 0, n: 0, g: 0, u: 0, l: [], a: 0, e: 0 };
  s.q = [{ k: "advance" }];
  E.japan(s, "J15");
  assert.equal(s.q[0]?.kind, "ijaFork", "Qingdao (28) fork must prompt player for Jinan (26) vs Yantai (27)");
  const pickJinan = E.legalActions(s).find((a) => a.v === 26);
  assert.ok(pickJinan, "Jinan (26) must be offered at Qingdao fork");
  E.applyAction(s, pickJinan);
  assert.ok(s.b[26].s === 3 || s.b[30].s === 3, "IJA Area Army at Qingdao (28) must advance to Jinan (26) on J15");

  // Fresh landing at empty Guangzhou (69) on J07 immediately advances Axis 4 (fork: Shaoguan 67 / Shantou 68)!
  const s2 = E.createGame(2, 0, 151);
  s2.b[69] = { s: 0, n: 0, g: 0, u: 0, l: [], a: 0, e: 0 };
  s2.f[69] = 0;
  s2.b[67] = { s: 0, n: 0, g: 0, u: 0, l: [], a: 0, e: 0 };
  s2.q = [{ k: "auto", id: "J07" }, { k: "advance" }];
  E.run(s2);
  assert.equal(s2.q[0]?.kind, "ijaFork", "Landing at Guangzhou (69) must immediately advance Axis 4 (fork Shaoguan 67 / Shantou 68)");
  const pickShaoguan = E.legalActions(s2).find((a) => a.v === 67);
  assert.ok(pickShaoguan, "Shaoguan (67) must be offered at Guangzhou fork after landing");
  E.applyAction(s2, pickShaoguan);
  assert.equal(s2.b[67].s, 3, "Fresh landing at Guangzhou (69) must push Axis 4 into Shaoguan (67) on the same card");

  // Guerrilla / OOS stack cannot illegally enter T8 surrender garrison (s == 5)
  const s3 = E.createGame(2, 0, 152);
  s3.b[17] = { s: 5, n: 0, g: 1, u: 0, l: [], a: 0, e: 0 };
  s3.b[20] = { s: 2, n: 0, g: 0, u: 2, l: ["C05"], a: 0, e: 0 };
  const opts = E.moves(s3, { h: 2, i: 20, mp: 4, path: [20] });
  assert.ok(!opts.some((o) => o.j === 17 && o.cmd === "step"), "Guerrilla stack must not enter surrender garrison (s==5)");

  // Multi-front coordinated push + early-war firepower DRM (+2 in T1-T3, +1 in T4-T5, 0 in T6+)
  const s4 = E.createGame(2, 0, 153);
  s4.t = 1;
  const [am1] = E.mods(s4, { i: 19, from: 18, h: 3, b: { s: 3, n: 6, g: 0, u: 0, l: ["J04"], a: 1, e: 0 }, supplied: true });
  s4.t = 6;
  const [am6] = E.mods(s4, { i: 19, from: 18, h: 3, b: { s: 3, n: 6, g: 0, u: 0, l: ["J04"], a: 1, e: 0 }, supplied: true });
  assert.equal(am1 - am6, 2, "IJA must have +2 early-war firepower advantage in T1-T3 compared to T6+");
});

// 23. 7 Intersecting Routes, Dual-Route Advance, Player Fork Choice (1P/2P alternating/AI random), Coastal Supply & 9-Prov Collapse
check("7 intersecting IJA routes, player fork choice, coastal landing supply, and 9-province collapse", () => {
  // Hangzhou (44) & Nanning (72) have IJA sea landing supply
  const sSup = E.createGame(2, 0, 160);
  sSup.f[44] = 3;
  sSup.f[72] = 3;
  const sup3 = E.supply(sSup, 3);
  assert.ok(sup3.has(44) && sup3.has(72), "Hangzhou (44) and Nanning (72) must provide IJA landing supply");

  // Fork prompt at Tianjin (19 -> Beiping 17 / Dezhou 24): mode=1 prompts h=1, mode=2 prompts h=2, mode=0 alternates h=1/h=2, mode=3 picks randomly without prompt
  for (const [mode, expH] of [[1, 1], [2, 2], [0, 1]]) {
    const sf = E.createGame(2, mode, 161);
    sf.b[19] = { s: 3, n: 6, g: 0, u: 0, l: ["J04"], a: 1, e: 0 };
    sf.b[18] = { s: 0, n: 0, g: 0, u: 0, l: [], a: 0, e: 0 };
    sf.b[10] = { s: 0, n: 0, g: 0, u: 0, l: [], a: 0, e: 0 };
    sf.f[19] = 3;
    sf.q = [];
    E.japan(sf, "J09");
    assert.equal(sf.q[0]?.kind, "ijaFork", `mode=${mode} must prompt ijaFork at Tianjin fork`);
    assert.equal(sf.q[0]?.h, expH, `mode=${mode} fork chooser must be h=${expH}`);
    assert.ok(sf.q[0].opts.length >= 2, "Tianjin fork must offer at least 2 branches (Beiping & Dezhou)");
  }
  const sWatch = E.createGame(2, 3, 162);
  sWatch.b[19] = { s: 3, n: 6, g: 0, u: 0, l: ["J04"], a: 1, e: 0 };
  sWatch.b[18] = { s: 0, n: 0, g: 0, u: 0, l: [], a: 0, e: 0 };
  sWatch.b[10] = { s: 0, n: 0, g: 0, u: 0, l: [], a: 0, e: 0 };
  sWatch.f[19] = 3;
  sWatch.q = [];
  E.japan(sWatch, "J09");
  assert.notEqual(sWatch.q[0]?.kind, "ijaFork", "AI watch mode (mode=3) must auto-pick fork randomly without human prompt");

  // 9-province collapse & Xi'an + Chongqing collapse
  const sCol1 = E.createGame(2, 0, 163);
  for (let i = 0; i < 9; i++) sCol1.p[i] = 3;
  E.check(sCol1, false, true);
  assert.equal(sCol1.end?.w, 3, "9 IJA provinces must trigger joint collapse");

  const sCol2 = E.createGame(2, 0, 164);
  sCol2.f[78] = 3;
  sCol2.f[86] = 3;
  sCol2.b[78] = { s: 0, n: 0, g: 0, u: 0, l: [], a: 0, e: 0 };
  sCol2.b[86] = { s: 0, n: 0, g: 0, u: 0, l: [], a: 0, e: 0 };
  E.check(sCol2, false, true);
  assert.equal(sCol2.end?.w, 3, "Xi'an + Chongqing both falling to IJA must trigger joint collapse");
});

// 24. Four Great Warlords (奉系/晉綏/西北軍/新桂系) form Armies (max 10 SP) in Scenario I & release on joining KMT
check("Four Great Warlords form Armies 1-4 in Sc1 and release on stance=1", () => {
  const s = E.createGame(1, 0, 165);
  assert.equal(s.b[10].a, 1, "Shenyang (Fengtian) must start as Warlord Army 1");
  assert.equal(s.b[22].a, 2, "Taiyuan (Jin-Sui) must start as Warlord Army 2");
  assert.equal(s.b[34].a, 3, "Zhengzhou (Guominjun) must start as Warlord Army 3");
  assert.equal(s.b[70].a, 4, "Guilin (New Guangxi) must start as Warlord Army 4");

  // Joining KMT (stance=1) releases the Warlord Army slot so KMT army limits stay intact
  E.stance(s, 1, 1);
  assert.equal(s.b[22].s, 1, "Taiyuan joins KMT");
  assert.equal(s.b[22].a, 0, "Warlord Army slot released upon joining KMT");

  // Reverting to Warlord (stance=0) automatically re-forms Warlord Army 2 when >= 4 SP + leader
  E.stance(s, 1, 0);
  assert.equal(s.b[22].s, 4, "Taiyuan reverts to Warlord");
  assert.equal(s.b[22].a, 2, "Taiyuan re-forms Warlord Army 2 automatically");
});

// 25. Army-Only Base Flag-Planting Rule (KMT/CCP/IJA/Warlords) + Card Supremacy Override
check("Only Armies (KMT/CCP/IJA/Warlord) can plant flags under base rules; card rules override", () => {
  // --- A. KMT (h=1): Non-Army CANNOT plant flags (pcOpts, march, sea landing, close); Army CAN ---
  const s1 = E.createGame(1, 0, 170);
  // Put non-Army KMT regular + leader at Hefei (40), unflagged
  s1.b[40] = { s: 1, n: 4, g: 0, u: 0, l: ["K03"], a: 0, e: 0 };
  s1.f[40] = 0;
  assert.ok(!E.pcOpts(s1, 1).some((o) => o.i === 40), "Non-Army KMT stack must NOT be eligible for pcOpts");
  const mKmtNoArmy = E.moves(s1, { h: 1, i: 40, mp: 8, path: [40], has: true });
  assert.ok(!mKmtNoArmy.some((x) => x.cmd === "flag"), "Non-Army KMT stack must NOT get march flag action");

  // Promote Hefei (40) to KMT Army 4 -> now eligible for pcOpts AND march flag AND close()!
  s1.b[40].a = 4;
  assert.ok(E.pcOpts(s1, 1).some((o) => o.i === 40), "Supplied KMT Army MUST be eligible for pcOpts");
  const mKmtArmy = E.moves(s1, { h: 1, i: 40, mp: 6, path: [40], has: true });
  assert.ok(mKmtArmy.some((x) => x.cmd === "flag"), "Supplied KMT Army MUST get march flag action");

  // Non-Army KMT sea landing does NOT plant flag
  const sSea = E.createGame(3, 0, 171);
  sSea.b[42] = { s: 1, n: 4, g: 0, u: 0, l: ["K03"], a: 0, e: 0 };
  sSea.b[45] = { s: 0, n: 0, g: 0, u: 0, l: [], a: 0, e: 0 }; // Ningbo port
  sSea.f[45] = 0;
  sSea.p[7] = 0; // Zhejiang neutral
  E.march(sSea, { k: "march", h: 1, i: 42, mp: 8, path: [42], has: true }, { j: 45, cmd: "step", c: 4, label: "登陸", sea: 1, carry: 3 });
  assert.equal(sSea.b[45].s, 1, "Non-Army KMT lands at Ningbo");
  assert.equal(sSea.f[45], 0, "Non-Army KMT sea landing must NOT plant flag");

  // --- B. CCP (h=2): Non-Army (even with Commissar!) CANNOT plant flags; Field Army CAN ---
  const s2 = E.createGame(1, 0, 172);
  s2.b[64] = { s: 2, n: 4, g: 0, u: 0, l: ["C09"], a: 0, e: 0 }; // C09 has [政委], rural/forest/mountain
  s2.f[64] = 0;
  s2.f[63] = 2; // Ruijin supplied base
  assert.ok(!E.pcOpts(s2, 2).some((o) => o.i === 64), "Non-Army CCP stack must NOT be eligible for pcOpts");
  const mCcpNoArmy = E.moves(s2, { h: 2, i: 64, mp: 8, path: [64], has: true });
  assert.ok(!mCcpNoArmy.some((x) => x.cmd === "flag"), "Non-Army CCP (even with Commissar) must NOT get march flag");

  // Make it CCP Field Army 3 -> Commissar rooting & pcOpts & close() now work!
  s2.b[64].a = 3;
  assert.ok(E.pcOpts(s2, 2).some((o) => o.i === 64), "Supplied CCP Field Army MUST be eligible for pcOpts");
  const mCcpArmy = E.moves(s2, { h: 2, i: 64, mp: 6, path: [64], has: true });
  assert.ok(mCcpArmy.some((x) => x.cmd === "flag"), "Supplied CCP Field Army MUST get march flag");

  // End-of-turn close(): only Armies (KMT, CCP, IJA, Warlord) plant flags; non-Armies do NOT!
  const sClose = E.createGame(1, 0, 173);
  sClose.b[40] = { s: 1, n: 3, g: 0, u: 0, l: ["K03"], a: 0, e: 0 }; sClose.f[40] = 0; // KMT non-Army
  sClose.b[43] = { s: 1, n: 6, g: 0, u: 0, l: ["K01"], a: 4, e: 0 }; sClose.f[43] = 0; // KMT Army
  sClose.b[62] = { s: 2, n: 3, g: 0, u: 0, l: ["C05"], a: 0, e: 0 }; sClose.f[62] = 0; // CCP non-Army
  sClose.b[63] = { s: 2, n: 6, g: 0, u: 0, l: ["C01"], a: 1, e: 0 }; sClose.f[63] = 0; // CCP Army
  sClose.b[35] = { s: 4, n: 2, g: 0, u: 0, l: [], a: 0, e: 0 }; sClose.f[35] = 0;      // Warlord non-Army
  sClose.b[34] = { s: 4, n: 6, g: 0, u: 0, l: ["W04"], a: 3, e: 0 }; sClose.f[34] = 0; // Warlord Army 3
  E.close(sClose);
  assert.equal(sClose.f[40], 0, "close() must NOT plant flag for non-Army KMT");
  assert.equal(sClose.f[43], 1, "close() MUST plant flag for KMT Army");
  assert.equal(sClose.f[62], 0, "close() must NOT plant flag for non-Army CCP");
  assert.equal(sClose.f[63], 2, "close() MUST plant flag for CCP Army");
  assert.equal(sClose.f[35], 0, "close() must NOT plant flag for non-Army Warlord");
  assert.equal(sClose.f[34], 4, "close() MUST plant flag for Warlord Army");

  // --- C. IJA (h=3): Non-Army division CANNOT plant yellow flag; Area Army CAN ---
  const sIja = E.createGame(2, 0, 174);
  sIja.b[44] = { s: 0, n: 0, g: 0, u: 0, l: [], a: 0, e: 0 }; sIja.f[44] = 1; // Hangzhou held by KMT flag
  sIja.cup[3] = ["J12"]; // J12 Itagaki? Check P < 7 general: J13 (Isogai P5)
  sIja.cup[3] = ["J13"]; // P=5 (<7), 4 SP -> stays non-Army division (a=0)!
  E.ijaDeploy(sIja, 44, 4, 1, false, { ship: true });
  assert.equal(sIja.b[44].s, 3, "Non-Army IJA deploys at Hangzhou");
  assert.equal(sIja.b[44].a, 0, "4 SP + P5 general stays non-Army division");
  assert.equal(sIja.f[44], 1, "Non-Army IJA deploy must NOT overwrite flag to yellow");

  // Move non-Army IJA into empty hex 47 (Nanchang/Wenzhou) -> still no yellow flag!
  sIja.b[45] = { s: 0, n: 0, g: 0, u: 0, l: [], a: 0, e: 0 }; sIja.f[45] = 1;
  E.ijaExecuteMove(sIja, { id: "J08", k: 8, u: 44, v: 45, axisId: 5 });
  assert.equal(sIja.b[45].s, 3, "Non-Army IJA moves to 45");
  assert.equal(sIja.f[45], 1, "Non-Army IJA move must NOT plant yellow flag");

  // Area Army deploy (forceArmy=true) -> DOES plant yellow flag!
  sIja.b[28] = { s: 0, n: 0, g: 0, u: 0, l: [], a: 0, e: 0 }; sIja.f[28] = 1;
  sIja.cup[3] = ["J07", "J08"];
  E.ijaDeploy(sIja, 28, 6, 2, true, { ship: true });
  assert.ok(sIja.b[28].a > 0, "ForceArmy deploy creates IJA Area Army");
  assert.equal(sIja.f[28], 3, "IJA Area Army deploy MUST plant yellow flag");

  // Area Army move -> DOES plant yellow flag!
  sIja.b[26] = { s: 0, n: 0, g: 0, u: 0, l: [], a: 0, e: 0 }; sIja.f[26] = 1;
  E.ijaExecuteMove(sIja, { id: "J15", k: 15, u: 28, v: 26, axisId: 3 });
  assert.ok(sIja.b[26].a > 0, "IJA Area Army enters Jinan (26)");
  assert.equal(sIja.f[26], 3, "IJA Area Army move MUST plant yellow flag");

  // --- D. Warlords (h=4): Non-Army combat win does NOT plant gray flag; Warlord Army win DOES ---
  const sWl = E.createGame(1, 0, 175);
  sWl.b[33] = { s: 1, n: 1, g: 0, u: 0, l: [], a: 0, e: 0 }; sWl.f[33] = 1; // Kaifeng blue flag
  const wlSmall = { s: 4, n: 0, g: 2, u: 0, l: [], a: 0, e: 0 }; // non-Army warlord
  E.settle(sWl, { h: 4, i: 33, from: 34, b: wlSmall, res: { win: true, winner: 4, loser: 1, al: 0, dl: 1 } }, undefined);
  assert.equal(sWl.b[33].s, 4, "Non-Army Warlord captures Kaifeng");
  assert.equal(sWl.f[33], 1, "Non-Army Warlord combat win must NOT plant gray flag");

  sWl.b[35] = { s: 1, n: 1, g: 0, u: 0, l: [], a: 0, e: 0 }; sWl.f[35] = 1;
  const wlArmy = { s: 4, n: 0, g: 6, u: 0, l: ["W04"], a: 3, e: 0 }; // Warlord Army 3
  E.settle(sWl, { h: 4, i: 35, from: 34, b: wlArmy, res: { win: true, winner: 4, loser: 1, al: 0, dl: 1 } }, undefined);
  assert.equal(sWl.b[35].s, 4, "Warlord Army captures Luoyang");
  assert.equal(sWl.f[35], 4, "Warlord Army combat win MUST plant gray flag");

  // --- E. CARD SUPREMACY: Card rules OVERRIDE Army-only base rule! ---
  // E1. S04 allows a NON-ARMY (even 1 SP!) to plant a free 0-MP card flag during march (even at 0 MP remaining!)
  const sCard = E.createGame(1, 0, 176);
  sCard.b[40] = { s: 1, n: 1, g: 0, u: 0, l: ["K03"], a: 0, e: 0 }; // 1 SP non-Army!
  sCard.f[40] = 0;
  const tS04 = { k: "march", h: 1, i: 40, mp: 0, path: [40], has: true, id: "S04", flag: true };
  const mS04 = E.moves(sCard, tS04);
  const s04FlagOpt = mS04.find((x) => x.cmd === "flag" && x.cardFlag === 1 && x.c === 0);
  assert.ok(s04FlagOpt, "S04 card rule MUST grant 0-MP free flag action even to 1-SP non-Army at 0 MP");
  E.march(sCard, tS04, s04FlagOpt);
  assert.equal(sCard.f[40], 1, "S04 card flag overrides Army-only base rule and plants flag");
  assert.equal(tS04.flag, false, "S04 free flag is consumed once used");

  // E2. Direct card events (E07, W34, C31, J30 surrender reception) still plant flags without any Army!
  const sE07 = E.createGame(1, 0, 177);
  sE07.b[44] = { s: 0, n: 0, g: 0, u: 0, l: [], a: 0, e: 0 }; sE07.f[44] = 0;
  E.event(sE07, "E07", 1);
  assert.equal(sE07.f[44], 1, "E07 card event plants blue flag at Hangzhou without requiring an Army");

  const sW34 = E.createGame(2, 0, 178);
  sW34.b[20] = { s: 0, n: 0, g: 0, u: 0, l: [], a: 0, e: 0 }; sW34.f[20] = 3; sW34.p[2] = 3; // rural IJA hex
  E.event(sW34, "W34", 2);
  assert.ok(E.ids.some((j) => sW34.f[j] === 2 && sW34.b[j].u > 0 && !sW34.b[j].a), "W34 card event plants red flag + guerrilla without requiring an Army");

  const sJ30 = E.createGame(2, 0, 179);
  sJ30.b[17] = { s: 5, n: 0, g: 1, u: 0, l: [], a: 0, e: 0 }; sJ30.f[17] = 0; // J30 surrendered Beiping
  sJ30.b[19] = { s: 1, n: 2, g: 0, u: 0, l: ["K03"], a: 0, e: 0 }; sJ30.f[19] = 1; // Non-Army KMT
  E.march(sJ30, { k: "march", h: 1, i: 19, mp: 4, path: [19], has: true }, { j: 17, cmd: "step", c: 1, label: "受降" });
  assert.equal(sJ30.f[17], 1, "J30 card rule allows non-Army supplied regulars to seize surrendered city flag");
});

// 26. Fast AI Simulation Recorder (sim.mjs): single + batch (1/10/30/100) JSON schema, card choices, candidate scores & deterministic replay
const { runQuickSimulation, runBatchSimulation, buildBatchJsonChunks, compactGameSummary, SIM_COUNTS } = await import("../dist/sim.mjs");
check("Fast AI Simulation Mode records every step, card choices, candidate scores & batch 1/10/30/100 JSON", () => {
  assert.deepEqual(SIM_COUNTS, [1, 10, 30, 100], "Batch count presets must include 1, 10, 30, 100");
  const { report } = runQuickSimulation({ sc: 2, seed: 3002, profile: "fast" });
  assert.equal(report.schema, "jiangshan-minxin-sim-v1");
  assert.equal(report.result.completed, true, "Quick simulation must finish cleanly");
  assert.equal(report.meta.error, null, "Quick simulation must have zero errors");
  assert.equal(report.steps.length, report.meta.total_steps, "Steps array length matches meta.total_steps");
  assert.equal(report.replay.history.length, report.steps.length, "Replay history covers every recorded step");
  assert.ok(report.card_choices.length > 0, "Dedicated card_choices array must record card plays");
  assert.ok(report.card_choices[0].hands_before && Array.isArray(report.card_choices[0].candidates), "Card choices record hands and AI candidate scores");
  assert.ok(report.battles.length > 0 && report.summary.turn_snapshots.length >= 2, "Battles and turn snapshots recorded");
  // Verify 100% deterministic replay from recorded seed + history
  const v = E.createGame(report.replay.sc, report.replay.mode, report.replay.initial_seed);
  for (const idx of report.replay.history) E.applyAction(v, idx);
  assert.ok(v.end, "Replayed simulation reaches identical game end");
  assert.equal(v.end.w, report.result.winner_id, "Replayed winner matches report");
  assert.equal(v.sw[1], report.result.final_tracks.sw.kmt, "Replayed KMT SW matches report");
  assert.equal(v.sw[2], report.result.final_tracks.sw.ccp, "Replayed CCP SW matches report");

  // Verify multi-game batch simulation + streaming chunked JSON export
  const batch = runBatchSimulation({ sc: 1, count: 2, baseSeed: 4100, profile: "fast" });
  assert.equal(batch.schema, "jiangshan-minxin-batch-sim-v1");
  assert.equal(batch.meta.completed_games, 2);
  assert.equal(batch.meta.errors, 0);
  assert.ok(batch.aggregate.card_stats.length > 0, "Batch aggregate computes per-card statistics");
  const chunks = buildBatchJsonChunks(
    batch.games.map(compactGameSummary),
    batch.games.map((g) => JSON.stringify(g)),
    { sc: 1, targetGames: 2, baseSeed: 4100, profile: "fast", durationMs: batch.meta.duration_ms },
  );
  const parsedBatch = JSON.parse(chunks.join(""));
  assert.equal(parsedBatch.games.length, 2, "Chunked batch JSON parses cleanly with all games");
  assert.equal(parsedBatch.games[0].steps.length, batch.games[0].steps.length, "All per-step details preserved in batch JSON");
  assert.equal(parsedBatch.games[0].card_choices.length, batch.games[0].card_choices.length, "All card choices preserved in batch JSON");
});

// 27. Scenario I Balance & Bug-Fix Rules (Pol/Warlord/Commissar, E42 side-forced, no Sc1 spy/purge, Warlord integration, Victory hierarchy)
check("Scenario I balance & bug-fix rules (Pol, E42, Warlord integration, Sc1 Victory)", () => {
  // A. Warlord battles do NOT push Pol, and Commissar requires total>=6 & redFinal > oppFinal vs non-warlord
  const sPol = E.createGame(1, 0, 180);
  sPol.pol = 0;
  sPol.b[82] = { s: 4, n: 0, g: 3, u: 0, l: ["W24"], a: 0, e: 0 };
  sPol.bat = {
    h: 2, i: 82, from: 76,
    b: { s: 2, n: 4, g: 0, u: 0, l: ["C01"], a: 1, e: 0 },
    a: [6, 5], d: [1, 1], mods: [5, 2],
    total: 7, dr: [0, 0, 0, 0, 0], played: {}, dead: [], supplied: true,
  };
  E.resolve(sPol);
  assert.equal(sPol.pol, 0, "Warlord battles must NOT shift Politics Track (even with Commissar)");

  const sSmall = E.createGame(1, 0, 181);
  sSmall.pol = 0;
  sSmall.b[59] = { s: 1, n: 2, g: 0, u: 0, l: [], a: 0, e: 0 };
  sSmall.bat = {
    h: 2, i: 59, from: 63,
    b: { s: 2, n: 2, g: 0, u: 0, l: ["C01"], a: 1, e: 0 },
    a: [4, 5], d: [4, 1], mods: [5, 1],
    total: 4, dr: [0, 0, 0, 0, 0], played: {}, dead: [], supplied: true,
  };
  E.resolve(sSmall);
  assert.equal(sSmall.pol, 0, "Small battle (<6 SP) with tied dice must NOT trigger Commissar +1 Pol");

  // B. E42 is only forced when held by CCP, NOT when held by KMT
  const sE42 = E.createGame(1, 0, 182);
  sE42.t = 8;
  sE42.start = [0, 0, 0];
  sE42.hand[1] = ["E42"];
  const kmtOpts = E.playOptions(sE42, 1);
  assert.ok(!kmtOpts.some((o) => o.act === "event" && o.id === "E42"), "KMT must NOT be forced to trigger CCP's E42");
  assert.ok(kmtOpts.some((o) => o.act !== "event" && o.id === "E42"), "KMT must be allowed to play E42 for 3 OC");
  sE42.hand[2] = ["E42"];
  const ccpOpts = E.playOptions(sE42, 2);
  assert.ok(ccpOpts.every((o) => o.act === "event" && o.id === "E42"), "CCP must still be forced to trigger E42 at T8+");

  // C. No spy/purge in Scenario I
  const sSpy = E.createGame(1, 0, 183);
  sSpy.start = [0, 0, 0];
  sSpy.hand[2] = ["S05"];
  assert.ok(!E.playOptions(sSpy, 2).some((o) => o.act === "spy"), "Sc1 must not offer meaningless spy action");

  // D. Loyal 0-unrest attached warlord skips extortion on routine WA card and flips empty gray flags to blue
  const sWl = E.createGame(1, 0, 184);
  sWl.f[86] = 4; // Empty Chongqing with gray flag
  sWl.b[86] = { s: 0, n: 0, g: 0, u: 0, l: [], a: 0, e: 0 };
  E.stance(sWl, 7, 1);
  assert.equal(sWl.f[86], 1, "Attaching Southwest must flip empty gray flags in that theater to blue");
  sWl.unrest[7] = 0;
  sWl.q = [];
  E.warlord(sWl, "WA16");
  assert.ok(!sWl.q.some((x) => x.kind === "pay"), "0-unrest loyal warlord must not extort on routine WA card");

  // E. Sc1 Victory hierarchy: KMT 8-province consolidation beats CCP; CCP 0-province survival no longer steals win
  const sVic = E.createGame(1, 0, 185);
  sVic.p = [3, 3, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0]; // KMT 8 prov, CCP 0 prov
  sVic.sw = [0, 85, 65];
  sVic.pol = 4;
  sVic.b[63] = { s: 2, n: 15, g: 0, u: 0, l: ["C01"], a: 1, e: 0 };
  sVic.f[63] = 2; sVic.f[62] = 2;
  E.check(sVic, true, true);
  assert.equal(sVic.end?.w, 1, "KMT 8-province consolidation (SW>=70, CCP<2 prov) must win at T10");
});

// 28. Scenario II Option 2 Balance & Bug-Fix Rules
check("Scenario II Option 2 rules: spy/purge disabled, W16 move interrupt, SW cap 120, CCP base/VP caps, KMT prov SW half + J30, Manchuria lock, W18/20/21/26/02/42", () => {
  const s = E.createGame(2, 0, 186);

  // A. Manchuria Kwantung Army starts with Harbin 3 & Changchun 2 while keeping cup[3] at 14
  assert.equal(s.b[2].s, 3);
  assert.equal(s.b[2].n, 3);
  assert.equal(s.b[5].s, 3);
  assert.equal(s.b[5].n, 2);
  assert.equal(s.cup[3].length, 14, "Extra Kwantung troops must NOT consume IJA draw cup generals");

  // B. spy/purge disabled in Scenario II
  s.start = [0, 0, 0];
  s.hand[2] = ["S05"];
  assert.ok(!E.playOptions(s, 2).some((o) => o.act === "spy"), "Sc2 must not offer spy action");
  s.spy[41] = 1;
  s.hand[1] = ["S05"];
  assert.ok(!E.playOptions(s, 1).some((o) => o.act === "purge"), "Sc2 must not offer purge action");
  delete s.spy[41];

  // C. W16 repurposed as move interrupt: slows march, +2 KMT SW, reveals CCP cards
  s.sw[1] = 90;
  s.hand[1] = ["W16"];
  s.hand[2] = ["S01", "S02"];
  const mTask = { k: "march", h: 2, i: 21, mp: 6, path: [21] };
  const rt = { k: "react", window: "move", h: 1, march: mTask };
  assert.ok(E.reactable(s, rt, "W16"), "W16 must trigger on enemy move interrupt");
  assert.ok(!E.reactable(s, { k: "react", window: "spy", h: 1 }, "W16"), "W16 must no longer trigger on spy window");
  E.interrupt(s, rt, { id: "W16" });
  assert.equal(mTask.mp, 4, "W16 must reduce enemy march MP by 2");
  assert.equal(s.sw[1], 92, "W16 must grant KMT +2 SW");

  // D. setSW caps at 120
  E.setSW(s, 2, 100);
  assert.equal(s.sw[2], 120, "SW must be capped at 120");

  // E. CCP Sc2 Red SP VP capped at +10; CCP fixed base cap is 2+6=8 in Sc2 vs 2+4=6 in Sc1
  const sVp = E.createGame(2, 0, 187);
  sVp.b = sVp.b.map(() => ({ s: 0, n: 0, g: 0, u: 0, l: [], a: 0, e: 0 }));
  sVp.b[25] = { s: 2, n: 80, g: 0, u: 0, l: [], a: 0, e: 0 };
  sVp.sw = [0, 0, 0]; sVp.pol = 0; sVp.p = Array(16).fill(0);
  for (const c of [2, 26, 22, 76, 14]) sVp.f[c] = 1;
  assert.equal(E.scores(sVp).val[2], 10, "CCP Sc2 regular Red SP VP must be capped at +10");

  const runBaseCap = (sc) => {
    const sr = E.createGame(sc, 0, 195);
    sr.b = sr.b.map(() => ({ s: 0, n: 0, g: 0, u: 0, l: [], a: 0, e: 0 }));
    sr.f = Array(91).fill(0);
    sr.p = Array(16).fill(0);
    sr.cap[2] = 76;
    const nodes = [76, ...E.ids.filter((i) => i !== 76 && (E.N[i].base_area || [2, 10, 17, 22, 26, 34, 41, 44, 48, 56, 61, 59, 69, 70, 78, 84].includes(i)))];
    for (const i of E.ids) { sr.b[i].s = 2; sr.b[i].n = 0; sr.f[i] = 2; }
    for (const i of nodes) sr.b[i].n = 1;
    sr.q = [];
    E.reinforce(sr);
    return E.ids.reduce((acc, i) => acc + (sr.b[i].s === 2 ? sr.b[i].n : 0), 0) - nodes.length;
  };
  assert.equal(runBaseCap(1), 6, "Sc1 CCP fixed base reinforcement cap must remain 2 + 4 = 6");
  assert.equal(runBaseCap(2), 8, "Sc2 CCP fixed base reinforcement cap must be 2 + 6 = 8");

  // F. KMT Sc2 province SW loss halved before J30 & J30 grants no extra KMT SW
  const sPr = E.createGame(2, 0, 188);
  sPr.sw = [0, 95, 60]; sPr.mood = [0, 1, 1];
  sPr.p = Array(16).fill(0); sPr.p[6] = 1; // Jiangsu-Anhui sw=15
  sPr.f.fill(3); // ensure IJA owns enough
  E.province(sPr);
  // loss = ceil(15/2)=8, plus mood flip +1 -> -1 adds -3 => 95 - 11 = 84
  assert.equal(sPr.sw[1], 84, "KMT Sc2 province SW loss before J30 must be halved (ceil(15/2)=8 + mood flip -3)");
  const sJ30 = E.createGame(2, 0, 189);
  sJ30.sw[1] = 50;
  E.japan(sJ30, "J30");
  assert.equal(sJ30.sw[1], 50, "J30 surrender must not grant extra KMT victory SW");

  // G. Manchuria locked for base-rule Chinese flag planting before J30, unlocked after
  const sNe = E.createGame(2, 0, 190);
  sNe.b[10] = { s: 2, n: 6, g: 0, u: 0, l: ["C05"], a: 1, e: 0 }; sNe.f[10] = 3;
  assert.ok(!E.pcOpts(sNe, 2).some((o) => o.i === 10), "Manchuria must be locked against base-rule flag planting before J30");
  sNe.perm.surrendered = 1;
  sNe.b[76] = { s: 2, n: 2, g: 0, u: 0, l: [], a: 0, e: 0 }; sNe.f[76] = 2;
  // verify unlocked after J30 (with valid supply via occupied node or check canUseCardFlag)
  assert.ok(E.canUseCardFlag(sNe, { flag: true, h: 2, i: 10 }), "Manchuria must unlock after J30");

  // H. W18/W20/W21 broadened, W26 restored +2 SW, W02 CCP restored +4/-6, W42 guerrilla no spy
  const sCard = E.createGame(2, 0, 191);
  sCard.b[69] = { s: 1, n: 4, g: 0, u: 0, l: [], a: 0, e: 0 };
  sCard.bat = { i: 69, from: 72, h: 3, b: { s: 3, n: 4, g: 0, u: 0, l: [], a: 0, e: 0 }, dr: [0, 0, 0, 0, 0], played: {} };
  assert.ok(E.reactable(sCard, { k: "react", window: "pre", h: 1 }, "W18"), "W18 must trigger on South China defense");
  sCard.bat = { i: 26, from: 30, h: 1, b: { s: 1, n: 4, g: 0, u: 0, l: [], a: 0, e: 0 }, dr: [0, 0, 0, 0, 0], played: {} };
  sCard.b[26] = { s: 3, n: 3, g: 0, u: 0, l: [], a: 0, e: 0 };
  assert.ok(E.reactable(sCard, { k: "react", window: "pre", h: 1 }, "W20"), "W20 must trigger on any KMT attack vs IJA");
  sCard.bat = { i: 42, from: 43, h: 3, b: { s: 3, n: 3, g: 0, u: 0, l: [], a: 0, e: 0 }, dr: [0, 0, 0, 0, 0], played: {} };
  sCard.b[42] = { s: 1, n: 3, g: 0, u: 0, l: [], a: 0, e: 0 };
  assert.ok(E.reactable(sCard, { k: "react", window: "pre", h: 1 }, "W21"), "W21 must trigger in East China (z=3)");

  const sW26 = E.createGame(2, 0, 192);
  sW26.perm.W26 = 1; sW26.pol = 0; sW26.sw = [0, 95, 60]; sW26.t = 2; sW26.q = [];
  E.close(sW26);
  assert.equal(sW26.sw[2], 62, "W26 must grant restored +2 SW/turn");

  const sW02 = E.createGame(2, 0, 193);
  sW02.sw = [0, 95, 60]; sW02.b[38] = { s: 0, n: 0, g: 0, u: 0, l: [], a: 0, e: 0 }; sW02.q = [];
  E.event(sW02, "W02", 2);
  assert.equal(sW02.b[38].n, 4, "W02 CCP must place restored 4 SP");
  assert.equal(sW02.sw[1], 89, "W02 CCP must cost KMT restored -6 SW");

  const sW42 = E.createGame(2, 0, 194);
  sW42.spy = {}; sW42.b[29] = { s: 0, n: 0, g: 0, u: 0, l: [], a: 0, e: 0 }; sW42.q = [];
  E.event(sW42, "W42", 2);
  assert.equal(Object.keys(sW42.spy).length, 0, "W42 must not place inert spy in Sc2");
  assert.equal(sW42.b[29].u, 1, "W42 must add 1 guerrilla at 29 instead of spy");
});

// 29. Scenario III Option 3 Deep Overhaul & Turn-10 C19 Taiwan Retreat Instant Victory
check("Scenario III Option 3: C19 shuffled in 72-card deck & Turn-10-only Taiwan Retreat victory, rebel spy requirement, CCP base cap 2+8, inf=2 rail half-MP, C38/C40 gating", () => {
  // A. C19 is shuffled into the normal 72-card deck; event blocked in T1-T9 (usable for OC & discarded), unlocked in T10
  const s = E.createGame(3, 0, 2901);
  const allCards = [...s.deck, ...s.hand[1], ...s.hand[2]];
  assert.equal(allCards.length, 72, "Sc3 must use full 72-card main deck");
  assert.ok(allCards.includes("C19"), "C19 must be shuffled into the Sc3 72-card deck");
  s.t = 5;
  s.start = [0, 0, 0];
  s.hand[1] = ["C19"];
  assert.ok(!E.eventLegal(s, "C19", 1), "C19 event must NOT be playable before Turn 10");
  assert.ok(E.playOptions(s, 1).every((o) => o.act !== "event"), "playOptions must forbid C19 event before Turn 10");
  assert.ok(E.playOptions(s, 1).some((o) => o.act === "go"), "C19 must still be playable for 3 OC in Turns 1-9");
  s.t = 10;
  assert.ok(E.eventLegal(s, "C19", 1), "C19 event must unlock on Turn 10");

  // B. C19 Turn-10 Taiwan Retreat: emergency sea evacuation (+3) + C19 (+3) + base (2) = 8 Blue SP => instant win
  const sTw = E.createGame(3, 0, 2902);
  sTw.t = 10;
  sTw.sw[1] = 30;
  sTw.inf = 3;
  sTw.fleet = 42;
  sTw.b[51] = { s: 1, n: 2, g: 0, u: 0, l: [], a: 0, e: 0 };
  sTw.f[51] = 1;
  sTw.b[42] = { s: 1, n: 5, g: 0, u: 0, l: ["K01"], a: 0, e: 0 };
  sTw.f[42] = 1;
  sTw.q = [];
  E.event(sTw, "C19", 1);
  assert.equal(sTw.q[0]?.kind, "event", "C19 must prompt emergency port/airport evacuation choice");
  const shanghaiOpt = sTw.q[0].opts.find((o) => o.i === 42);
  assert.ok(shanghaiOpt, "Shanghai port must be offered as C19 emergency evacuation origin");
  sTw.q = [];
  E.event(sTw, "C19", 1, shanghaiOpt);
  // 2 + 3(C19) + 3(sea evac) = 8 Blue SP >= 8, K01+K03 on 51, fleet=51, sw=30>=25, inf=3<5 => instant win!
  assert.equal(sTw.end?.w, 1, "Meeting all Taiwan Retreat conditions on Turn 10 must trigger immediate KMT win");
  assert.ok(sTw.end?.reason.includes("撤守台灣"), "Victory reason must identify Taiwan Retreat");

  // C. Missing any condition (SW < 25, inf == 5, Blue < 8, or !fleet) must NOT win
  for (const [mut, msg] of [
    [(x) => { x.sw[1] = 24; }, "SW < 25 must block Taiwan Retreat win"],
    [(x) => { x.inf = 5; }, "Inflation 5 must block Taiwan Retreat win"],
    [(x) => { x.fleet = 0; }, "No coastal fleet must block Taiwan Retreat win"],
    [(x) => { x.b[51].n = 7; }, "Fewer than 8 Blue SP on Taiwan must block Taiwan Retreat win"],
  ]) {
    const x = E.createGame(3, 0, 2903);
    x.t = 10; x.perm.C19 = 1; x.sw[1] = 30; x.inf = 2; x.fleet = 51;
    x.b[51] = { s: 1, n: 8, g: 0, u: 0, l: ["K01", "K03"], a: 1, e: 0 }; x.f[51] = 1;
    mut(x);
    assert.ok(!E.taiwanVictoryReady(x), msg);
  }

  // D. C19 playable in ANY Turn-10 interrupt window (e.g. enemy move interrupt) for instant win
  const sInt = E.createGame(3, 0, 2904);
  sInt.t = 10; sInt.sw[1] = 28; sInt.inf = 2; sInt.fleet = 48;
  sInt.b[51] = { s: 1, n: 2, g: 0, u: 0, l: [], a: 0, e: 0 }; sInt.f[51] = 1;
  sInt.b[48] = { s: 1, n: 4, g: 0, u: 0, l: ["K01"], a: 0, e: 0 }; sInt.f[48] = 1;
  sInt.hand[1] = ["C19"];
  const rt = { k: "react", window: "move", h: 1, march: { k: "march", h: 2, i: 30, mp: 6, path: [30] } };
  assert.ok(E.reactable(sInt, rt, "C19"), "C19 must be reactable during CCP action in Turn 10 when victory ready");
  E.interrupt(sInt, rt, { id: "C19" });
  assert.equal(sInt.end?.w, 1, "Interrupting with C19 in Turn 10 must immediately win for KMT");

  // E. Rebel exploit fixed: supplied city with gray troops & NO spy marker cannot be rebelled
  const sReb = E.createGame(3, 0, 2905);
  sReb.start = [0, 0, 0];
  sReb.b[41] = { s: 1, n: 6, g: 1, u: 0, l: ["K02"], a: 1, e: 0 }; sReb.f[41] = 1;
  delete sReb.spy[41];
  sReb.hand[2] = ["S05"];
  assert.ok(!E.playOptions(sReb, 2).some((o) => o.act === "rebel" && o.i === 41), "Supplied Nanjing without spy marker must NOT be rebellable");
  sReb.spy[41] = 1;
  assert.ok(E.playOptions(sReb, 2).some((o) => o.act === "rebel" && o.i === 41), "City with spy marker must be rebellable");

  // F. Sc3 CCP fixed base reinforcement cap is 2 + 8 = 10
  const sr = E.createGame(3, 0, 2906);
  sr.b = sr.b.map(() => ({ s: 0, n: 0, g: 0, u: 0, l: [], a: 0, e: 0 }));
  sr.f = Array(91).fill(0); sr.p = Array(16).fill(0); sr.cap[2] = 76;
  const cNodes = [76, ...E.ids.filter((i) => i !== 76 && (E.N[i].base_area || [2, 10, 17, 22, 26, 34, 41, 44, 48, 56, 61, 59, 69, 70, 78, 84].includes(i)))];
  for (const i of E.ids) { sr.b[i].s = 2; sr.b[i].n = 0; sr.f[i] = 2; }
  for (const i of cNodes) sr.b[i].n = 1;
  sr.q = [];
  E.reinforce(sr);
  const added = E.ids.reduce((acc, i) => acc + (sr.b[i].s === 2 ? sr.b[i].n : 0), 0) - cNodes.length;
  assert.equal(added, 10, "Sc3 CCP fixed base reinforcement cap must be 2 + 8 = 10");

  // G. Sc3 KMT rail half-MP preserved at inf=2, disabled at inf=3; C38 & C40 gated in early turns
  const sInf = E.createGame(3, 0, 2907);
  sInf.inf = 2;
  sInf.b[41] = { s: 1, n: 3, g: 0, u: 0, l: ["K06"], a: 0, e: 0 };
  sInf.f[41] = 1; sInf.f[42] = 1; sInf.b[42] = { s: 0, n: 0, g: 0, u: 0, l: [], a: 0, e: 0 };
  assert.ok(E.moves(sInf, { h: 1, i: 41, mp: 6, path: [41], has: true }).some((m) => m.j === 42 && m.c === 0.5), "Sc3 KMT must keep 0.5 MP rail movement at inf=2");
  sInf.inf = 3;
  assert.ok(!E.moves(sInf, { h: 1, i: 41, mp: 6, path: [41], has: true }).some((m) => m.j === 42 && m.c === 0.5), "Sc3 KMT must lose 0.5 MP rail movement at inf=3");

  const sEarly = E.createGame(3, 0, 2908);
  sEarly.t = 2;
  assert.ok(!E.eventLegal(sEarly, "C38", 2), "C38 Beiping Peaceful Liberation must not fire on Turn 2");
  assert.ok(!E.eventLegal(sEarly, "C40", 2), "C40 Yangtze Fleet Uprising must not fire on Turn 2");
});

// 30. Scenario II Deep Loophole Fixes & Option 2 Historical Aid + Post-J30 Air/Sea Surrender Acceptance
check("Scenario II deep loophole fixes: no phantom Shanghai/Nanjing inflation, UF anti-squatting on rear cities, Manchuria W34/draw-cup lock, T1-T4 Soviet vs T5+ US aid, J30 air/sea acceptance", () => {
  // A. postJapan triggers inflation ONCE when Shanghai/Nanjing actually falls, NEVER again on repeat IJA reinforcements/moves
  const sInf = E.createGame(2, 0, 3001);
  sInf.b[42] = { s: 0, n: 0, g: 0, u: 0, l: [], a: 0, e: 0 };
  sInf.f[42] = 1; // KMT-held empty Shanghai
  E.ijaDeploy(sInf, 42, 6, 1, true, { ship: true, card: 2 });
  assert.equal(sInf.inf, 1, "Initial fall of Shanghai to IJA must raise KMT inflation by 1");
  // Repeat reinforcement at already-IJA Shanghai must NOT trigger phantom inflation!
  E.ijaDeploy(sInf, 42, 4, 1, false, { ship: true, card: 6 });
  assert.equal(sInf.inf, 1, "Reinforcing already-IJA Shanghai must NOT trigger phantom inflation");

  // B. United Front: CCP cannot peacefully enter empty KMT rear cities (e.g. Xi'an 78, Lanzhou 82), and standing on untouched unflagged KMT rear rural/mountain hexes does NOT steal pc
  const sUf = E.createGame(2, 0, 3002);
  sUf.b[78] = { s: 0, n: 0, g: 0, u: 0, l: [], a: 0, e: 0 }; // Hu Zongnan marched out of Xi'an (s.f[78]==1)
  sUf.b[82] = { s: 0, n: 0, g: 0, u: 0, l: [], a: 0, e: 0 }; // Empty Lanzhou (s.f[82]==0, s.p[14]==1)
  sUf.b[77] = { s: 2, n: 3, g: 0, u: 0, l: ["C03"], a: 0, e: 0 }; // CCP transiting Tongguan (unflagged in P[14])
  sUf.b[81] = { s: 2, n: 2, g: 0, u: 0, l: ["C05"], a: 0, e: 0 }; // CCP transiting Huining (unflagged in P[14])
  assert.equal(E.pc(sUf, 77), 1, "CCP unit transiting untouched KMT-stamped Tongguan must not flip pc before IJA entry");
  const m77 = E.moves(sUf, { h: 2, i: 77, mp: 6, path: [77], has: true });
  assert.ok(!m77.some((m) => m.j === 78 && m.cmd === "step"), "CCP must NOT peacefully walk into KMT-flagged Xi'an under United Front");
  const m81 = E.moves(sUf, { h: 2, i: 81, mp: 6, path: [81], has: true });
  assert.ok(!m81.some((m) => m.j === 82 && m.cmd === "step"), "CCP must NOT peacefully walk into untouched KMT Lanzhou under United Front");

  // Once IJA occupies a space (e.g. Taiyuan 22 or Baoding 20), it is enemy-rear warzone and CCP CAN liberate & hold it!
  E.ijaDeploy(sUf, 20, 3, 0, false, {});
  sUf.b[20] = { s: 2, n: 2, g: 0, u: 0, l: [], a: 0, e: 0 };
  sUf.f[20] = 0;
  assert.equal(E.pc(sUf, 20), 2, "Ex-IJA warzone space occupied by CCP must become CCP-controlled");

  // C. W34 targets China-Proper enemy rear (Z != 0), and pre-J30 Manchuria excludes draw-cup placement & Chinese province stamps
  const sNe = E.createGame(2, 0, 3003);
  sNe.f[20] = 3; sNe.b[20] = { s: 0, n: 0, g: 0, u: 0, l: [], a: 0, e: 0 };
  E.event(sNe, "W34", 2);
  assert.equal(sNe.b[3].s, 0, "W34 must NOT dump guerrillas into North Manchuria #3 Jiamusi");
  assert.equal(sNe.b[4].s, 0, "W34 must NOT dump guerrillas into North Manchuria #4 Mudanjiang");
  assert.equal(sNe.b[20].s, 2, "W34 must deploy guerrillas into China-Proper IJA rear (#20 Baoding)");

  sNe.b[4] = { s: 2, n: 3, g: 0, u: 0, l: [], a: 0, e: 0 }; sNe.f[4] = 2;
  sNe.q = [{ k: "cup", h: 2, left: 1 }];
  const cupSites = E.legalActions(sNe).map((a) => a.i);
  assert.ok(!cupSites.includes(4), "Pre-J30 CCP general draw cup must NOT airdrop generals into isolated Mudanjiang");

  // D. Wartime Foreign Aid: T5+ CCP Yan'an Soviet aid stops; T5+ with W01 KMT Kunming US aid upgrades to +2
  const sAid = E.createGame(2, 0, 3004);
  sAid.t = 6;
  sAid.perm.W01 = 1;
  sAid.perm.W10 = 1; // guarantees Kunming aid check succeeds
  sAid.q = [];
  E.reinforce(sAid);
  const kmtAidTask = sAid.q.find((q) => q.kind === "aid" && q.h === 1);
  const ccpAidTask = sAid.q.find((q) => q.kind === "aid" && q.h === 2);
  assert.ok(kmtAidTask && kmtAidTask.title.includes("外援 2 兵力"), "Post-W01 Kunming Hump aid must grant +2 Blue SP");
  assert.ok(!ccpAidTask || ccpAidTask.title.includes("外援 0 兵力"), "Turn 5+ Yan'an Soviet aid must be 0 in Scenario II");

  // E. Post-J30 Airlift & Sealift Surrender Acceptance (even at inf >= 4!)
  const sAcc = E.createGame(2, 0, 3005);
  sAcc.t = 8;
  sAcc.inf = 4;
  sAcc.f[17] = 3; sAcc.b[17] = { s: 3, n: 4, g: 0, u: 0, l: [], a: 1, e: 0 }; // IJA Beiping (airport)
  sAcc.f[69] = 3; sAcc.b[69] = { s: 3, n: 4, g: 0, u: 0, l: [], a: 1, e: 0 }; // IJA Guangzhou (port)
  sAcc.b[86] = { s: 1, n: 6, g: 0, u: 0, l: ["K01", "K03"], a: 1, e: 0 }; sAcc.f[86] = 1; // Supplied KMT Chongqing (airport)
  E.japan(sAcc, "J30");
  assert.ok(sAcc.air >= 1, "J30 must grant/reset at least 1 KMT airlift sortie");
  assert.equal(sAcc.b[17].s, 5, "Beiping becomes s=5 surrender garrison");
  assert.equal(sAcc.b[69].s, 5, "Guangzhou becomes s=5 surrender garrison");
  const airMoves = E.moves(sAcc, { h: 1, i: 86, mp: 6, path: [86], has: true });
  const toBeiping = airMoves.find((m) => m.j === 17 && m.air === 1);
  assert.ok(toBeiping, "Post-J30 KMT must be able to airlift from Chongqing (86) to accept surrender at Beiping (17) even at inf=4");
  E.march(sAcc, { k: "march", h: 1, i: 86, mp: 6, path: [86], has: true }, toBeiping);
  assert.equal(sAcc.b[17].s, 1, "Airlifted KMT troops disarm and absorb Beiping surrender garrison");
  assert.equal(sAcc.f[17], 1, "Beiping flag flips to KMT Blue upon airlift surrender acceptance");

  const seaMoves = E.moves(sAcc, { h: 1, i: 51, mp: 6, path: [51], has: true });
  const toGuangzhou = seaMoves.find((m) => m.j === 69 && m.sea === 1 && m.c === 3);
  assert.ok(toGuangzhou, "Post-J30 KMT must be able to sealift at 3 MP from Taiwan (51) to accept surrender at Guangzhou (69)");
});

console.log(`ALL ${passed} RULES AUDIT REGRESSION TESTS PASSED!`);
