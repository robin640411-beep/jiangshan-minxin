import os from "node:os";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { createGame, applyAction, scores, C, L, N, M } from "../dist/engine.mjs";
import { chooseAIAction } from "../dist/ai.mjs";

const GAMES_PER_SCENARIO = 100;

if (!isMainThread) {
  const { sc, seeds } = workerData;
  const rows = [];
  for (const seed of seeds) {
    const s = createGame(sc, 3, seed);
    let battles = 0,
      majorBattles = 0,
      lastRep = 0,
      peakIjaProv = 0,
      peakIjaTurn = 0,
      ijaAdvances = 0,
      forks = 0,
      err = "";
    const cityBattles = {};
    const cityAttWins = {};
    const cardEvent = {};
    const cardOc = {};
    const cardInterrupt = {};
    const genWounded = {};
    const genKilled = {};
    let totalWounded = 0,
      totalKilled = 0;

    for (let step = 0; step < 3500 && !s.end; step++) {
      const t = s.q[0];
      if (!t) break;
      const prevLog = s.log.length;
      let a;
      try {
        a = chooseAIAction(s, 0);
        if (t.k === "play" && a.id) {
          if (a.act === "event") cardEvent[a.id] = (cardEvent[a.id] || 0) + 1;
          else cardOc[a.id] = (cardOc[a.id] || 0) + 1;
        } else if (t.k === "react" && !a.skip && a.id) {
          cardInterrupt[a.id] = (cardInterrupt[a.id] || 0) + 1;
        }
        applyAction(s, a);
      } catch (e) {
        err = `T${s.t}R${s.r} ${t?.k}: ${e.message}`;
        break;
      }
      if (s.report && s.report.seq !== lastRep) {
        lastRep = s.report.seq;
        const r = s.report;
        battles++;
        if (r.total >= 20) majorBattles++;
        cityBattles[r.i] = (cityBattles[r.i] || 0) + 1;
        if (r.win) cityAttWins[r.i] = (cityAttWins[r.i] || 0) + 1;
        if (r.casualties?.length) {
          for (const cas of r.casualties) {
            if (cas.kind === "killed") {
              genKilled[cas.id] = (genKilled[cas.id] || 0) + 1;
              totalKilled++;
            } else {
              genWounded[cas.id] = (genWounded[cas.id] || 0) + 1;
              totalWounded++;
            }
          }
        }
      }
      if (sc === 2) {
        const p3 = s.p.filter((v) => v === 3).length;
        if (p3 > peakIjaProv) {
          peakIjaProv = p3;
          peakIjaTurn = s.t;
        }
        for (let i = s.log.length - prevLog - 1; i >= 0; i--) {
          const msg = s.log[i];
          if (msg.includes("推進至")) ijaAdvances++;
          if (msg.includes("分叉路口")) forks++;
        }
      }
    }
    const scInfo = scores(s);
    rows.push({
      sc,
      seed,
      winner: s.end ? s.end.w : -1,
      reason: s.end ? s.end.reason : err || "未結束",
      turn: s.t,
      sw1: s.sw[1],
      sw2: s.sw[2],
      pol: s.pol,
      inf: s.inf,
      p1: scInfo.p[1],
      p2: scInfo.p[2],
      p3: s.p.filter((v) => v === 3).length,
      peakIjaProv,
      peakIjaTurn,
      ijaAdvances,
      forks,
      xianFall: s.f[78] === 3 || s.b[78].s === 3 ? 1 : 0,
      cqFall: s.f[86] === 3 || s.b[86].s === 3 ? 1 : 0,
      score1: scInfo.val[1],
      score2: scInfo.val[2],
      battles,
      majorBattles,
      totalWounded,
      totalKilled,
      k01Dead: s.back.K01 === 999 ? 1 : 0,
      c01Dead: s.back.C01 === 999 ? 1 : 0,
      cityBattles,
      cityAttWins,
      cardEvent,
      cardOc,
      cardInterrupt,
      genWounded,
      genKilled,
      err,
    });
  }
  parentPort.postMessage(rows);
} else {
  const cpus = Math.max(2, Math.min(os.cpus().length, 8));
  const t0 = Date.now();
  const allBySc = { 1: [], 2: [], 3: [] };

  async function runScenario(sc) {
    const seeds = Array.from({ length: GAMES_PER_SCENARIO }, (_, i) => sc * 10000 + i + 1);
    const chunkSize = Math.ceil(seeds.length / cpus);
    const promises = [];
    for (let i = 0; i < seeds.length; i += chunkSize) {
      const slice = seeds.slice(i, i + chunkSize);
      promises.push(
        new Promise((resolve, reject) => {
          const w = new Worker(new URL(import.meta.url), { workerData: { sc, seeds: slice } });
          w.on("message", resolve);
          w.on("error", reject);
        }),
      );
    }
    const parts = await Promise.all(promises);
    allBySc[sc] = parts.flat();
    console.log(`Scenario ${sc} done: ${allBySc[sc].length} games (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
  }

  for (const sc of [1, 2, 3]) {
    await runScenario(sc);
  }

  // Write raw CSV
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
  const csvPath = path.join(root, "data/balance_300games_raw.csv");
  const header = [
    "劇本",
    "種子碼",
    "勝方",
    "終局原因",
    "結束回合",
    "國府意志",
    "中共意志",
    "政治軌",
    "通膨級數",
    "國府控省",
    "中共控省",
    "日軍終局控省",
    "日軍最高控省",
    "日軍推進次數",
    "分叉次數",
    "國府總分",
    "中共總分",
    "總戰鬥數",
    "大型會戰數",
    "將領負傷數",
    "將領陣亡數",
    "蔣中正陣亡",
    "毛澤東陣亡",
  ];
  const sideMap = { "-1": "異常", 0: "和局", 1: "國府", 2: "中共", 3: "日軍（共同亡國）" };
  const csvLines = ["\uFEFF" + header.join(",")];
  for (const sc of [1, 2, 3]) {
    for (const r of allBySc[sc]) {
      csvLines.push(
        [
          sc,
          r.seed,
          sideMap[r.winner],
          `"${String(r.reason).replace(/"/g, '""')}"`,
          r.turn,
          r.sw1,
          r.sw2,
          r.pol,
          r.inf,
          r.p1,
          r.p2,
          r.p3,
          r.peakIjaProv,
          r.ijaAdvances,
          r.forks,
          r.score1,
          r.score2,
          r.battles,
          r.majorBattles,
          r.totalWounded,
          r.totalKilled,
          r.k01Dead,
          r.c01Dead,
        ].join(","),
      );
    }
  }
  fs.writeFileSync(csvPath, csvLines.join("\n"), "utf8");

  // Aggregate summary JSON
  const summary = {};
  for (const sc of [1, 2, 3]) {
    const rows = allBySc[sc];
    const n = rows.length;
    const avg = (fn) => +(rows.reduce((a, r) => a + fn(r), 0) / n).toFixed(2);
    const wins = { kmt: 0, ccp: 0, ija: 0, draw: 0, err: 0 };
    const reasons = {};
    const cities = {};
    const cityAttW = {};
    const evCards = {};
    const ocCards = {};
    const intCards = {};
    const gKilled = {};
    const gWounded = {};

    for (const r of rows) {
      if (r.winner === 1) wins.kmt++;
      else if (r.winner === 2) wins.ccp++;
      else if (r.winner === 3) wins.ija++;
      else if (r.winner === 0) wins.draw++;
      else wins.err++;
      const rKey = r.reason.startsWith("戰後主導權")
        ? r.reason.includes("決定性大勝")
          ? `戰後主導權·決定性大勝(${sideMap[r.winner]})`
          : `戰後主導權·小勝(${sideMap[r.winner]})`
        : r.reason.startsWith("戰略總分")
          ? `戰略總分(${sideMap[r.winner]})`
          : r.reason;
      reasons[rKey] = (reasons[rKey] || 0) + 1;
      for (const [k, v] of Object.entries(r.cityBattles)) cities[k] = (cities[k] || 0) + v;
      for (const [k, v] of Object.entries(r.cityAttWins)) cityAttW[k] = (cityAttW[k] || 0) + v;
      for (const [k, v] of Object.entries(r.cardEvent)) evCards[k] = (evCards[k] || 0) + v;
      for (const [k, v] of Object.entries(r.cardOc)) ocCards[k] = (ocCards[k] || 0) + v;
      for (const [k, v] of Object.entries(r.cardInterrupt)) intCards[k] = (intCards[k] || 0) + v;
      for (const [k, v] of Object.entries(r.genKilled)) gKilled[k] = (gKilled[k] || 0) + v;
      for (const [k, v] of Object.entries(r.genWounded)) gWounded[k] = (gWounded[k] || 0) + v;
    }

    const topMap = (obj, k, fmt) =>
      Object.entries(obj)
        .sort((a, b) => b[1] - a[1])
        .slice(0, k)
        .map(([id, cnt]) => fmt(id, cnt));

    summary[sc] = {
      games: n,
      wins,
      reasons: Object.entries(reasons).sort((a, b) => b[1] - a[1]),
      avgTurn: avg((r) => r.turn),
      avgSw1: avg((r) => r.sw1),
      avgSw2: avg((r) => r.sw2),
      avgPol: avg((r) => r.pol),
      avgInf: avg((r) => r.inf),
      avgP1: avg((r) => r.p1),
      avgP2: avg((r) => r.p2),
      avgPeakIjaProv: avg((r) => r.peakIjaProv),
      avgIjaAdv: avg((r) => r.ijaAdvances),
      avgForks: avg((r) => r.forks),
      avgScore1: avg((r) => r.score1),
      avgScore2: avg((r) => r.score2),
      avgBattles: avg((r) => r.battles),
      avgMajorBattles: avg((r) => r.majorBattles),
      avgWounded: avg((r) => r.totalWounded),
      avgKilled: avg((r) => r.totalKilled),
      k01DeadCount: rows.filter((r) => r.k01Dead).length,
      c01DeadCount: rows.filter((r) => r.c01Dead).length,
      errors: rows.filter((r) => r.err).map((r) => `${r.seed}: ${r.err}`).slice(0, 5),
      topCities: topMap(cities, 8, (id, cnt) => ({
        name: N[+id]?.name || id,
        battles: cnt,
        attWinPct: Math.round(((cityAttW[id] || 0) / cnt) * 100),
      })),
      topEvents: topMap(evCards, 8, (id, cnt) => ({ id, title: C[id]?.title || id, count: cnt })),
      topInterrupts: topMap(intCards, 6, (id, cnt) => ({ id, title: C[id]?.title || id, count: cnt })),
      topKilledGens: topMap(gKilled, 6, (id, cnt) => ({ id, name: L[id]?.name || id, count: cnt })),
    };
  }

  const jsonPath = path.join(root, "data/balance_300games_summary.json");
  fs.writeFileSync(jsonPath, JSON.stringify(summary, null, 2), "utf8");
  console.log(`ALL 300 GAMES FINISHED in ${((Date.now() - t0) / 1000).toFixed(1)}s!`);
  console.log("Wrote:", csvPath, "and", jsonPath);
  for (const sc of [1, 2, 3]) {
    const s = summary[sc];
    console.log(`\n=== SCENARIO ${sc} (${s.games} games) ===`);
    console.log("Wins:", s.wins, "Errors:", s.errors);
    console.log("Reasons:", s.reasons);
    console.log(
      `Avg Turn=${s.avgTurn}, SW=[${s.avgSw1}, ${s.avgSw2}], Pol=${s.avgPol}, Inf=${s.avgInf}, Prov=[${s.avgP1}, ${s.avgP2}], PeakIJA=${s.avgPeakIjaProv}, Battles=${s.avgBattles} (Major=${s.avgMajorBattles}), Killed=${s.avgKilled} (K01=${s.k01DeadCount}, C01=${s.c01DeadCount})`,
    );
  }
}
