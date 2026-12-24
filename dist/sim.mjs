// Fast AI-vs-AI simulation engine (single & 10/30/100-game batch) & detailed per-step JSON recorder.
// Pure ESM (zero DOM dependencies): runs inside sim_worker.mjs (browser) and Node.js (QA/CLI).
import {
  N,
  L,
  C,
  P,
  zones,
  side,
  scenes,
  years,
  ids,
  sp,
  pc,
  boss,
  name,
  scores,
  promptText,
  legalActions,
  applyAction,
  createGame,
} from "./engine.mjs";
import { chooseAIAction } from "./ai.mjs";

export const SIM_COUNTS = [1, 10, 30, 100];

export const SIM_PROFILES = {
  fast: {
    id: "fast",
    label: "極速（直覺＋CRN）",
    desc: "毫秒級單步推演：單局約 2 秒、10 局約 8 秒、30 局約 20 秒、100 局約 60 秒（多核並行）",
    ms: () => 0,
  },
  balanced: {
    id: "balanced",
    label: "平衡（輕量 MCTS）",
    desc: "出牌與戰役啟動輕度蒙地卡羅搜尋：單局約 30–50 秒（建議用於 1–10 局）",
    ms: (t) => (t.k === "play" ? 180 : t.k === "campaign" ? 80 : t.k === "march" ? 35 : 0),
  },
  deep: {
    id: "deep",
    label: "深思（MCTS）",
    desc: "深度蒙地卡羅搜尋，貼近單人對戰電腦棋力（建議用於單局深度復盤）",
    ms: (t) => (t.k === "play" ? 900 : t.k === "campaign" ? 260 : t.k === "march" ? 110 : 40),
  },
};

function stackSnap(b) {
  return {
    side: b.s,
    n: b.n,
    g: b.g,
    u: b.u,
    sp: b.n + b.g + b.u,
    army: b.a,
    elite: b.e,
    leaders: [...b.l],
  };
}

function sameStack(a, b) {
  if (
    a.side !== b.side ||
    a.n !== b.n ||
    a.g !== b.g ||
    a.u !== b.u ||
    a.army !== b.army ||
    a.elite !== b.elite ||
    a.leaders.length !== b.leaders.length
  )
    return false;
  for (let i = 0; i < a.leaders.length; i++) if (a.leaders[i] !== b.leaders[i]) return false;
  return true;
}

function takeBefore(s) {
  return {
    t: s.t,
    r: s.r,
    stage: s.stage,
    sw: [...s.sw],
    mood: [...s.mood],
    pol: s.pol,
    inf: s.inf,
    air: s.air,
    ja: s.ja,
    dare: s.dare,
    fleet: s.fleet,
    river: !!s.river,
    cap: [...s.cap],
    f: [...s.f],
    p: [...s.p],
    fort: { ...s.fort },
    cut: { ...s.cut },
    spy: { ...s.spy },
    stance: [...s.stance],
    unrest: [...s.unrest],
    stacks: ids.map((i) => stackSnap(s.b[i])),
    logLen: s.log.length,
    logHead: s.log[0] || "",
    reportSeq: s.report?.seq || 0,
    aiRevealSeq: s.aiReveal?.seq || 0,
  };
}

function buildDelta(s, before) {
  const tracks = {};
  const addTrack = (k, a, b) => {
    if (a !== b) tracks[k] = [a, b];
  };
  addTrack("sw_kmt", before.sw[1], s.sw[1]);
  addTrack("sw_ccp", before.sw[2], s.sw[2]);
  addTrack("mood_kmt", before.mood[1], s.mood[1]);
  addTrack("mood_ccp", before.mood[2], s.mood[2]);
  addTrack("pol", before.pol, s.pol);
  addTrack("inf", before.inf, s.inf);
  addTrack("air", before.air, s.air);
  addTrack("ja", before.ja, s.ja);
  addTrack("dare", before.dare, s.dare);
  addTrack("fleet", before.fleet, s.fleet);
  addTrack("river", before.river, !!s.river);
  addTrack("cap_kmt", before.cap[1], s.cap[1]);
  addTrack("cap_ccp", before.cap[2], s.cap[2]);

  const troops = [];
  const flags = [];
  const forts = [];
  const armies = [];
  const spies = [];
  for (let idx = 0; idx < ids.length; idx++) {
    const i = ids[idx];
    const prev = before.stacks[idx];
    const cur = stackSnap(s.b[i]);
    if (!sameStack(prev, cur)) {
      troops.push({ id: i, city: name(i), before: prev, after: cur });
    }
    if (prev.army !== cur.army || (prev.army > 0 && prev.side !== cur.side)) {
      armies.push({
        id: i,
        city: name(i),
        from_side: prev.side,
        from_army: prev.army,
        to_side: cur.side,
        to_army: cur.army,
      });
    }
    if (before.f[i] !== s.f[i]) {
      flags.push({
        id: i,
        city: name(i),
        from_id: before.f[i],
        from: side[before.f[i]],
        to_id: s.f[i],
        to: side[s.f[i]],
      });
    }
    const f0 = before.fort[i] || 0,
      f1 = s.fort[i] || 0;
    if (f0 !== f1) forts.push({ id: i, city: name(i), from: f0, to: f1 });
    const sp0 = !!before.spy[i],
      sp1 = !!s.spy[i];
    if (sp0 !== sp1) spies.push({ id: i, city: name(i), from: sp0, to: sp1 });
  }

  const provinces = [];
  for (let z = 0; z < P.length; z++) {
    if (before.p[z] !== s.p[z]) {
      provinces.push({
        id: z,
        code: P[z].code,
        sw_value: P[z].sw_value,
        from_id: before.p[z],
        from: side[before.p[z]],
        to_id: s.p[z],
        to: side[s.p[z]],
      });
    }
  }

  const cuts = [];
  const allCuts = new Set([...Object.keys(before.cut), ...Object.keys(s.cut)]);
  for (const e of allCuts) {
    const c0 = before.cut[e] || 0,
      c1 = s.cut[e] || 0;
    if (c0 !== c1) cuts.push({ edge: e, from: c0, to: c1 });
  }

  const stance = [];
  const unrest = [];
  for (let z = 0; z < zones.length; z++) {
    if (before.stance[z] !== s.stance[z]) {
      stance.push({ zone_id: z, zone: zones[z], from: before.stance[z], to: s.stance[z] });
    }
    if (before.unrest[z] !== s.unrest[z]) {
      unrest.push({ zone_id: z, zone: zones[z], from: before.unrest[z], to: s.unrest[z] });
    }
  }

  // Keep only non-empty keys for compact 100-game JSON while preserving full fidelity
  const out = {};
  if (Object.keys(tracks).length) out.tracks = tracks;
  if (troops.length) out.troops = troops;
  if (flags.length) out.flags = flags;
  if (provinces.length) out.provinces = provinces;
  if (forts.length) out.forts = forts;
  if (cuts.length) out.cuts = cuts;
  if (spies.length) out.spies = spies;
  if (stance.length) out.stance = stance;
  if (unrest.length) out.unrest = unrest;
  if (armies.length) out.armies = armies;
  return out;
}

function summarizeHandOptions(legal) {
  const byCard = new Map();
  for (const a of legal) {
    if (!a.id) continue;
    let rec = byCard.get(a.id);
    if (!rec) {
      rec = { card_id: a.id, title: C[a.id]?.title || a.id, oc: C[a.id]?.oc ?? null, acts: [] };
      byCard.set(a.id, rec);
    }
    const act = a.act || (a.cancel ? "cancel" : "react");
    if (!rec.acts.includes(act)) rec.acts.push(act);
  }
  return [...byCard.values()];
}

function formatBattle(r, battleNo, stepNo) {
  const scale = r.over ? "10:1 平原輾壓" : r.total >= 20 ? "大型會戰" : r.total >= 6 ? "中型戰鬥" : "小型戰鬥";
  return {
    battle_no: battleNo,
    step: stepNo,
    turn: r.turn,
    location_id: r.i,
    location: name(r.i),
    attacker_id: r.h,
    attacker: side[r.h],
    defender_id: r.v,
    defender: side[r.v],
    att_sp: r.attSp,
    def_sp: r.defSp,
    att_boss: r.attBoss ? { id: r.attBoss, name: L[r.attBoss]?.name || r.attBoss, flipped: !!r.attFlip } : null,
    def_boss: r.defBoss ? { id: r.defBoss, name: L[r.defBoss]?.name || r.defBoss, flipped: !!r.defFlip } : null,
    att_sub_count: r.attSub || 0,
    def_sub_count: r.defSub || 0,
    mods: { att: r.mods?.[0] ?? 0, def: r.mods?.[1] ?? 0 },
    dice: r.dice ? { att: [...r.dice[0]], def: [...r.dice[1]] } : null,
    totals: { att: r.A, def: r.B },
    total_sp: r.total,
    scale,
    overrun: !!r.over,
    winner_id: r.winner,
    winner: side[r.winner],
    losses: { att: r.al, def: r.dl },
    casualties: (r.casualties || []).map((c) => ({
      side_id: c.side,
      side: side[c.side],
      id: c.id,
      name: c.name,
      kind: c.kind,
    })),
  };
}

function makeTurnSnapshot(s, turn, label) {
  const sc = scores(s);
  const flags = { kmt: 0, ccp: 0, ija: 0, warlord: 0 };
  const total_sp = { kmt: 0, ccp: 0, ija: 0, warlord: 0 };
  const armies = { kmt: 0, ccp: 0, ija: 0, warlord: 0 };
  const mapKey = ["", "kmt", "ccp", "ija", "warlord"];
  for (const i of ids) {
    if (s.f[i] >= 1 && s.f[i] <= 4) flags[mapKey[s.f[i]]]++;
    const b = s.b[i];
    if (b.s >= 1 && b.s <= 4) {
      total_sp[mapKey[b.s]] += sp(s, i);
      if (b.a) armies[mapKey[b.s]]++;
    }
  }
  return {
    turn,
    label,
    sw: { kmt: s.sw[1], ccp: s.sw[2] },
    pol: s.pol,
    inf: s.inf,
    air: s.air,
    ja: s.ja,
    provinces: { kmt: sc.p[1], ccp: sc.p[2], ija: sc.p[3] },
    flags,
    total_sp,
    armies,
    scores: { kmt: sc.val[1], ccp: sc.val[2] },
  };
}

function collectArmies(s) {
  const out = { kmt: [], ccp: [], ija: [], warlord: [] };
  const keys = ["", "kmt", "ccp", "ija", "warlord"];
  for (const i of ids) {
    const b = s.b[i];
    if (b.s >= 1 && b.s <= 4 && b.a) {
      const bId = boss(s, b);
      out[keys[b.s]].push({
        army_id: b.a,
        at: i,
        city: name(i),
        sp: sp(s, i),
        n: b.n,
        g: b.g,
        u: b.u,
        boss: bId ? { id: bId, name: L[bId]?.name || bId } : null,
        leaders: b.l.map((id) => ({ id, name: L[id]?.name || id, flipped: !!s.flip[id] })),
      });
    }
  }
  for (const k of Object.keys(out)) out[k].sort((a, b) => a.army_id - b.army_id);
  return out;
}

function collectCasualties(s) {
  const killed = [];
  const wounded = [];
  for (const [id, ret] of Object.entries(s.back || {})) {
    const info = { id, name: L[id]?.name || id, side: L[id]?.side || "" };
    if (ret === 999) killed.push(info);
    else wounded.push({ ...info, return_turn: ret });
  }
  return { killed, wounded };
}

export class SimSession {
  constructor({ sc = 1, seed = null, profile = "fast", maxSteps = 5000, gameNo = 1 } = {}) {
    this.sc = sc;
    this.gameNo = gameNo;
    this.profile = SIM_PROFILES[profile] ? profile : "fast";
    this.maxSteps = maxSteps;
    this.seed = Number.isInteger(seed) ? seed >>> 0 : (Math.random() * 2 ** 31) >>> 0;
    this.s = createGame(this.sc, 3, this.seed);
    this.startedAt = performance.now();
    this.generatedAt = new Date().toISOString();
    this.stepCount = 0;
    this.steps = [];
    this.cardChoices = [];
    this.battles = [];
    this.thirdPartyFlips = [];
    this.turnSnapshots = [makeTurnSnapshot(this.s, this.s.t, "start_of_game")];
    this.stats = {
      actions_by_side: { kmt: 0, ccp: 0 },
      actions_by_type: {},
      card_plays: { kmt: {}, ccp: {} },
      flags_planted: { kmt: 0, ccp: 0, ija: 0, warlord: 0 },
      armies_built: { kmt: 0, ccp: 0 },
      battles: {
        total: 0,
        wins_by_side: { kmt: 0, ccp: 0, ija: 0, warlord: 0 },
        overruns: 0,
        casualties_sp: { kmt: 0, ccp: 0, ija: 0, warlord: 0 },
        generals_killed: 0,
        generals_wounded: 0,
      },
    };
    this.aborted = false;
    this.error = null;
  }

  get done() {
    return !!this.s.end || this.aborted || !!this.error || this.stepCount >= this.maxSteps;
  }

  stepOne() {
    if (this.done) return null;
    const s = this.s;
    const t = s.q[0];
    if (!t) {
      this.error = "任務佇列異常為空";
      return null;
    }
    const h = t.h;
    const sideKey = h === 1 ? "kmt" : "ccp";
    const legal = legalActions(s);
    const prompt = promptText(s);
    const before = takeBefore(s);
    const isCardChoice = t.k === "play" || t.k === "bid" || t.k === "react";
    const handsBefore = isCardChoice ? { kmt: [...s.hand[1]], ccp: [...s.hand[2]] } : null;
    const handOptions = isCardChoice ? summarizeHandOptions(legal) : null;
    const scBefore = isCardChoice ? scores(s) : null;

    const ms = SIM_PROFILES[this.profile].ms(t);
    let sims = 0;
    const audit = {};
    const t0 = performance.now();
    const chosen = chooseAIAction(
      s,
      ms,
      (_, n) => {
        sims = n;
      },
      audit,
    );
    const thinkMs = Math.round((performance.now() - t0) * 10) / 10;
    const a = legal[chosen.index];
    if (!a) {
      this.error = `非法行動索引 ${chosen.index}`;
      return null;
    }

    const fromId = t.k === "march" ? t.i : a.from || (t.k === "redeploy" ? a.i : 0);
    const toId = t.k === "march" ? a.j || t.i : t.k === "redeploy" ? a.j : a.i || a.j || 0;
    const cardId = a.id || (t.k === "campaign" || t.k === "march" ? t.id : "") || "";
    const mpCost = t.k === "march" && !a.skip ? a.c : null;
    const mpLeft = t.k === "march" && !a.skip ? Math.round((t.mp - a.c) * 10) / 10 : null;

    applyAction(s, a);
    this.stepCount++;

    let newLogCount = Math.max(0, s.log.length - before.logLen);
    while (newLogCount < s.log.length && before.logHead && s.log[newLogCount] !== before.logHead) {
      newLogCount++;
    }
    const logs = s.log
      .slice(0, newLogCount)
      .reverse()
      .map((l) => l.replace(/^第\d+回 · \d+輪　/, ""));

    const delta = buildDelta(s, before);

    // Track statistics
    this.stats.actions_by_side[sideKey] = (this.stats.actions_by_side[sideKey] || 0) + 1;
    this.stats.actions_by_type[t.k] = (this.stats.actions_by_type[t.k] || 0) + 1;
    if (t.k === "play" && a.act) {
      this.stats.card_plays[sideKey][a.act] = (this.stats.card_plays[sideKey][a.act] || 0) + 1;
      if (a.act === "build") this.stats.armies_built[sideKey]++;
    }
    const fKey = ["", "kmt", "ccp", "ija", "warlord"];
    for (const fl of delta.flags || []) {
      if (fl.to_id >= 1 && fl.to_id <= 4) this.stats.flags_planted[fKey[fl.to_id]]++;
    }

    let battleRec = null;
    if (s.report && s.report.seq !== before.reportSeq) {
      battleRec = formatBattle(s.report, this.battles.length + 1, this.stepCount);
      this.battles.push(battleRec);
      this.stats.battles.total++;
      if (battleRec.winner_id >= 1 && battleRec.winner_id <= 4) {
        this.stats.battles.wins_by_side[fKey[battleRec.winner_id]]++;
      }
      if (battleRec.overrun) this.stats.battles.overruns++;
      if (battleRec.attacker_id >= 1 && battleRec.attacker_id <= 4) {
        this.stats.battles.casualties_sp[fKey[battleRec.attacker_id]] += battleRec.losses.att;
      }
      if (battleRec.defender_id >= 1 && battleRec.defender_id <= 4) {
        this.stats.battles.casualties_sp[fKey[battleRec.defender_id]] += battleRec.losses.def;
      }
      for (const cas of battleRec.casualties) {
        if (cas.kind === "killed") this.stats.battles.generals_killed++;
        else this.stats.battles.generals_wounded++;
      }
    }

    let aiRevealRec = null;
    if (s.aiReveal && s.aiReveal.seq !== before.aiRevealSeq) {
      const r = s.aiReveal;
      aiRevealRec = {
        step: this.stepCount,
        turn: r.turn,
        round: r.round,
        side_id: r.h,
        side: side[r.h],
        card_id: r.id,
        title: C[r.id]?.title || r.id,
        at_id: r.at || 0,
        at: r.at ? name(r.at) : null,
        from_id: r.from || 0,
        from: r.from ? name(r.from) : null,
        army: r.army || 0,
        leaders: (r.leaders || []).map((id) => ({ id, name: L[id]?.name || id })),
        summary: r.summary,
      };
      this.thirdPartyFlips.push(aiRevealRec);
    }

    if (s.t > before.t) {
      this.turnSnapshots.push(makeTurnSnapshot(s, before.t, "end_of_turn"));
    } else if (s.end) {
      this.turnSnapshots.push(makeTurnSnapshot(s, s.t, "end_of_game"));
    }

    const scNow = scores(s);
    const stateAfter = {
      turn: s.t,
      round: s.r,
      sw: { kmt: s.sw[1], ccp: s.sw[2] },
      pol: s.pol,
      inf: s.inf,
      provinces: { kmt: scNow.p[1], ccp: scNow.p[2], ija: scNow.p[3] },
      scores: { kmt: scNow.val[1], ccp: scNow.val[2] },
    };

    const stepRec = {
      step: this.stepCount,
      turn: before.t,
      round: before.r,
      stage: before.stage,
      side_id: h,
      side: side[h],
      task_kind: t.k,
      prompt,
      legal_count: legal.length,
      chosen_index: a.index,
      action: {
        label: a.label,
        act: a.act || null,
        cmd: a.cmd || null,
        card_id: cardId || null,
        card_title: cardId && C[cardId] ? C[cardId].title : null,
        card_oc: cardId && C[cardId] ? C[cardId].oc ?? null : null,
        from_id: fromId || 0,
        from: fromId && N[fromId] ? name(fromId) : null,
        to_id: toId || 0,
        to: toId && N[toId] ? name(toId) : null,
        mp_cost: mpCost,
        mp_left: mpLeft,
        card_flag: !!a.cardFlag,
        skip: !!a.skip,
      },
      ai_method: audit.method || null,
      ai_reason: audit.reason || null,
      ai_candidates: isCardChoice || audit.candidates?.length > 1 ? audit.candidates || [] : undefined,
      hands_before: handsBefore,
      ai_think_ms: thinkMs,
      ai_simulations: sims,
      delta,
      battle: battleRec,
      ai_reveal: aiRevealRec,
      logs,
      state_after: stateAfter,
    };
    this.steps.push(stepRec);

    // Record dedicated card-play / interrupt / bid choice entry for direct card analysis!
    if (isCardChoice && (t.k === "play" || !a.skip)) {
      this.cardChoices.push({
        step: this.stepCount,
        turn: before.t,
        round: before.r,
        side_id: h,
        side: side[h],
        task_kind: t.k,
        window: t.window || null,
        card_id: cardId || null,
        card_title: cardId && C[cardId] ? C[cardId].title : null,
        card_oc: cardId && C[cardId] ? C[cardId].oc ?? null : null,
        card_side: cardId && C[cardId] ? C[cardId].side || null : null,
        act: a.act || (t.k === "bid" ? "bid" : a.cancel ? "cancel" : "react"),
        label: a.label,
        target_id: toId || 0,
        target: toId && N[toId] ? name(toId) : null,
        hands_before: handsBefore,
        hand_options: handOptions,
        candidates: audit.candidates || [],
        ai_method: audit.method || null,
        ai_reason: audit.reason || null,
        state_before: {
          sw: { kmt: before.sw[1], ccp: before.sw[2] },
          pol: before.pol,
          inf: before.inf,
          scores: { kmt: scBefore.val[1], ccp: scBefore.val[2] },
        },
        state_after: stateAfter,
      });
    }

    return stepRec;
  }

  briefProgress() {
    const s = this.s;
    const scNow = scores(s);
    const lastStep = this.steps[this.steps.length - 1] || null;
    const maxTurns = this.sc === 2 ? 8 : 10;
    return {
      step: this.stepCount,
      turn: s.t,
      maxTurns,
      round: s.r,
      elapsedMs: Math.round(performance.now() - this.startedAt),
      done: this.done,
      aborted: this.aborted,
      error: this.error,
      sw: { kmt: s.sw[1], ccp: s.sw[2] },
      pol: s.pol,
      inf: s.inf,
      provinces: { kmt: scNow.p[1], ccp: scNow.p[2], ija: scNow.p[3] },
      scores: { kmt: scNow.val[1], ccp: scNow.val[2] },
      stats: this.stats,
      cardChoiceCount: this.cardChoices.length,
      end: s.end,
      lastStep,
      recentSteps: this.steps.slice(-24).reverse(),
      recentBattles: this.battles.slice(-8).reverse(),
    };
  }

  buildReport() {
    const s = this.s;
    const scNow = scores(s);
    const byProvince = P.map((p, z) => ({
      id: z,
      code: p.code,
      sw_value: p.sw_value,
      threshold: p.control_threshold,
      owner_id: s.p[z],
      owner: side[s.p[z]],
      counts: {
        kmt: p.nodes.filter((i) => pc(s, i) === 1).length,
        ccp: p.nodes.filter((i) => pc(s, i) === 2).length,
        ija: p.nodes.filter((i) => pc(s, i) === 3).length,
        warlord: p.nodes.filter((i) => pc(s, i) === 4).length,
      },
    }));
    return {
      schema: "jiangshan-minxin-sim-v1",
      generated_at: this.generatedAt,
      game_no: this.gameNo,
      meta: {
        scenario: this.sc,
        scenario_name: scenes[this.sc],
        years: years[this.sc],
        seed: this.seed,
        ai_profile: this.profile,
        ai_profile_label: SIM_PROFILES[this.profile].label,
        duration_ms: Math.round(performance.now() - this.startedAt),
        total_steps: this.stepCount,
        total_card_choices: this.cardChoices.length,
        total_turns: s.t,
        aborted: this.aborted,
        error: this.error,
      },
      result: {
        completed: !!s.end,
        winner_id: s.end ? s.end.w : null,
        winner: s.end ? (s.end.w ? side[s.end.w] : "和局") : "未完成",
        reason: s.end ? s.end.reason : this.error || "使用者手動中止",
        scores: { kmt: scNow.val[1], ccp: scNow.val[2] },
        final_turn: s.t,
        final_round: s.r,
        final_tracks: {
          sw: { kmt: s.sw[1], ccp: s.sw[2] },
          mood: { kmt: s.mood[1], ccp: s.mood[2] },
          pol: s.pol,
          inf: s.inf,
          air: s.air,
          ja: s.ja,
          dare: s.dare,
          fleet: s.fleet,
          river: !!s.river,
          capitals: {
            kmt: { id: s.cap[1], name: s.cap[1] ? name(s.cap[1]) : null },
            ccp: { id: s.cap[2], name: s.cap[2] ? name(s.cap[2]) : null },
          },
          stance: zones.map((z, i) => ({
            zone_id: i,
            zone: z,
            stance: s.stance[i],
            unrest: s.unrest[i],
          })),
        },
        final_provinces: {
          counts: {
            neutral: scNow.p[0],
            kmt: scNow.p[1],
            ccp: scNow.p[2],
            ija: scNow.p[3],
          },
          by_province: byProvince,
        },
        final_armies: collectArmies(s),
        final_casualties: collectCasualties(s),
      },
      summary: {
        ...this.stats,
        third_party_cards_flipped: this.thirdPartyFlips,
        turn_snapshots: this.turnSnapshots,
      },
      card_choices: this.cardChoices,
      battles: this.battles,
      steps: this.steps,
      replay: {
        sc: this.sc,
        mode: 3,
        initial_seed: this.seed,
        history: [...s.history],
      },
    };
  }
}

export function compactGameSummary(report) {
  const r = report.result;
  const m = report.meta;
  const st = report.summary;
  // Compact per-card usage inside this single game for fast batch aggregation
  const cardUse = [];
  for (const cc of report.card_choices || []) {
    if (!cc.card_id) continue;
    cardUse.push({
      id: cc.card_id,
      side: cc.side_id,
      act: cc.act,
      event: cc.act === "event" || cc.task_kind === "react",
    });
  }
  return {
    game_no: report.game_no || 1,
    seed: m.seed,
    duration_ms: m.duration_ms,
    total_turns: m.total_turns,
    total_steps: m.total_steps,
    total_card_choices: m.total_card_choices,
    battles_total: st.battles.total,
    overruns: st.battles.overruns,
    generals_killed: st.battles.generals_killed,
    generals_wounded: st.battles.generals_wounded,
    completed: r.completed,
    error: m.error,
    winner_id: r.winner_id,
    winner: r.winner,
    reason: r.reason,
    scores: r.scores,
    final_sw: r.final_tracks.sw,
    final_pol: r.final_tracks.pol,
    final_inf: r.final_tracks.inf,
    final_provinces: r.final_provinces.counts,
    flags_planted: st.flags_planted,
    armies_built: st.armies_built,
    card_plays: st.card_plays,
    card_use: cardUse,
  };
}

export function aggregateBatch(summaries, meta = {}) {
  const n = summaries.length;
  const wins = { kmt: 0, ccp: 0, ija: 0, draw: 0 };
  const winReasons = {};
  let sumTurns = 0,
    sumSteps = 0,
    sumCardChoices = 0,
    sumBattles = 0,
    sumOverruns = 0,
    sumKilled = 0,
    sumWounded = 0,
    sumKmtScore = 0,
    sumCcpScore = 0,
    errors = 0;
  const sumFlags = { kmt: 0, ccp: 0, ija: 0, warlord: 0 };
  const sumArmies = { kmt: 0, ccp: 0 };
  const cardPlayTotals = { kmt: {}, ccp: {} };
  const cardMap = new Map();

  for (const g of summaries) {
    if (g.error || !g.completed) errors++;
    if (g.winner_id === 1) wins.kmt++;
    else if (g.winner_id === 2) wins.ccp++;
    else if (g.winner_id === 3) wins.ija++;
    else wins.draw++;

    const reasonKey = (g.reason || "未知").replace(/\s+\d+ 比 \d+.*$/, "");
    winReasons[reasonKey] = (winReasons[reasonKey] || 0) + 1;

    sumTurns += g.total_turns || 0;
    sumSteps += g.total_steps || 0;
    sumCardChoices += g.total_card_choices || 0;
    sumBattles += g.battles_total || 0;
    sumOverruns += g.overruns || 0;
    sumKilled += g.generals_killed || 0;
    sumWounded += g.generals_wounded || 0;
    sumKmtScore += g.scores?.kmt || 0;
    sumCcpScore += g.scores?.ccp || 0;
    for (const k of ["kmt", "ccp", "ija", "warlord"]) sumFlags[k] += g.flags_planted?.[k] || 0;
    for (const k of ["kmt", "ccp"]) {
      sumArmies[k] += g.armies_built?.[k] || 0;
      for (const [act, cnt] of Object.entries(g.card_plays?.[k] || {})) {
        cardPlayTotals[k][act] = (cardPlayTotals[k][act] || 0) + cnt;
      }
    }
    for (const u of g.card_use || []) {
      let c = cardMap.get(u.id);
      if (!c) {
        c = {
          card_id: u.id,
          title: C[u.id]?.title || u.id,
          plays: 0,
          as_event: 0,
          as_oc: 0,
          event_wins: 0,
          by_kmt: 0,
          by_ccp: 0,
        };
        cardMap.set(u.id, c);
      }
      c.plays++;
      if (u.side === 1) c.by_kmt++;
      else if (u.side === 2) c.by_ccp++;
      if (u.event) {
        c.as_event++;
        if (g.winner_id === u.side) c.event_wins++;
      } else {
        c.as_oc++;
      }
    }
  }

  const r1 = (v) => (n ? Math.round((v / n) * 10) / 10 : 0);
  const pct = (v) => (n ? Math.round((v / n) * 1000) / 10 : 0);
  const cardStats = [...cardMap.values()]
    .map((c) => ({
      ...c,
      event_win_rate: c.as_event ? Math.round((c.event_wins / c.as_event) * 1000) / 10 : null,
    }))
    .sort((a, b) => b.as_event - a.as_event || b.plays - a.plays);

  return {
    meta: {
      scenario: meta.sc,
      scenario_name: scenes[meta.sc],
      years: years[meta.sc],
      target_games: meta.targetGames || n,
      completed_games: n,
      base_seed: meta.baseSeed || null,
      ai_profile: meta.profile || "fast",
      ai_profile_label: SIM_PROFILES[meta.profile || "fast"].label,
      duration_ms: meta.durationMs || 0,
      aborted: !!meta.aborted,
      errors,
      total_steps_all_games: sumSteps,
      total_card_choices_all_games: sumCardChoices,
      total_battles_all_games: sumBattles,
    },
    aggregate: {
      wins,
      win_rates: {
        kmt: pct(wins.kmt),
        ccp: pct(wins.ccp),
        ija: pct(wins.ija),
        draw: pct(wins.draw),
      },
      win_reasons: winReasons,
      avg_turns: r1(sumTurns),
      avg_steps: r1(sumSteps),
      avg_card_choices: r1(sumCardChoices),
      avg_battles: r1(sumBattles),
      total_overruns: sumOverruns,
      total_generals_killed: sumKilled,
      total_generals_wounded: sumWounded,
      avg_scores: { kmt: r1(sumKmtScore), ccp: r1(sumCcpScore) },
      avg_flags_planted: {
        kmt: r1(sumFlags.kmt),
        ccp: r1(sumFlags.ccp),
        ija: r1(sumFlags.ija),
        warlord: r1(sumFlags.warlord),
      },
      avg_armies_built: { kmt: r1(sumArmies.kmt), ccp: r1(sumArmies.ccp) },
      card_play_totals: cardPlayTotals,
      card_stats: cardStats,
    },
  };
}

// Build streaming Blob chunks for 10/30/100 full games without allocating a single monolithic string.
export function buildBatchJsonChunks(summaries, gameJsonStrings, meta = {}) {
  const { meta: batchMeta, aggregate } = aggregateBatch(summaries, meta);
  const header = {
    schema: "jiangshan-minxin-batch-sim-v1",
    generated_at: new Date().toISOString(),
    meta: batchMeta,
    aggregate,
  };
  const headStr = JSON.stringify(header);
  const chunks = [headStr.slice(0, -1), ',"games":['];
  for (let i = 0; i < gameJsonStrings.length; i++) {
    if (i > 0) chunks.push(",");
    chunks.push(gameJsonStrings[i]);
  }
  chunks.push("]}");
  return chunks;
}

export function runQuickSimulation(opts = {}) {
  const sim = new SimSession(opts);
  while (!sim.done) sim.stepOne();
  return { report: sim.buildReport(), state: sim.s, progress: sim.briefProgress() };
}

export function runBatchSimulation({ sc = 1, count = 10, baseSeed = null, profile = "fast" } = {}) {
  const seed0 = Number.isInteger(baseSeed) ? baseSeed >>> 0 : (Math.random() * 2 ** 31) >>> 0;
  const t0 = performance.now();
  const games = [];
  const summaries = [];
  for (let i = 0; i < count; i++) {
    const { report } = runQuickSimulation({
      sc,
      seed: (seed0 + i) >>> 0,
      profile,
      gameNo: i + 1,
    });
    games.push(report);
    summaries.push(compactGameSummary(report));
  }
  const durationMs = Math.round(performance.now() - t0);
  const { meta, aggregate } = aggregateBatch(summaries, {
    sc,
    targetGames: count,
    baseSeed: seed0,
    profile,
    durationMs,
  });
  return {
    schema: "jiangshan-minxin-batch-sim-v1",
    generated_at: new Date().toISOString(),
    meta,
    aggregate,
    games,
  };
}
