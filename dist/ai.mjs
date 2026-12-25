import {
  N,
  P,
  C,
  L,
  ids,
  Z,
  area,
  pc,
  sp,
  land,
  distance,
  rank,
  legalActions,
  applyAction,
  supply,
  scores,
  forced,
  agitation,
  getPlayerView,
  forecast,
  taiwanVictoryReady,
  canTaiwanEvacWin,
  evacMaxBlue,
} from "./engine.mjs";

const objective = [41, 42, 56, 69, 86, 17, 2, 76, 63, 10, 30, 78, 34, 26, 61, 22, 51],
  surrenderCities = [17, 19, 22, 26, 30, 41, 42, 56, 69, 61, 59],
  kmtSc2VpCities = [41, 42, 17, 56, 69, 10],
  ccpSc2VpCities = [2, 26, 22, 76, 14],
  yangtzeCore = [41, 42, 56],
  tier = (i) => (objective.includes(i) ? 4 : N[i].base_area ? 2 : N[i].rail_hub ? 1.5 : 0.4);

const isEnemyAt = (s, h, j) => {
  const f = s.b[j]?.s;
  return !!f && f != h && (f == 3 || f == 4 || (f == 3 - h && s.sc != 2));
};

const hasAdjEnemy = (s, h, i) => land[i].some((j) => isEnemyAt(s, h, j));

const leaderFace = (s, id) => (L[id] ? (s.flip[id] ? L[id].back : L[id].front) : null);
const hasTag = (s, b, tg) => b.l.some((id) => leaderFace(s, id)?.tag == tg);
const isBossOf = (s, b, id) => {
  if (!b.a || !b.l.length) return false;
  let best = b.l[0],
    bestP = +(leaderFace(s, best)?.P || 0);
  for (let x of b.l) {
    let p = +(leaderFace(s, x)?.P || 0);
    if (p > bestP) {
      bestP = p;
      best = x;
    }
  }
  return best == id;
};

// ==================== KMT GRANDMASTER STRATEGIC INTELLIGENCE (v6) ====================

function kmtContext(s) {
  const prov = P.map((p, z) => {
    let c1 = 0,
      c2 = 0,
      c3 = 0;
    for (let i of p.nodes) {
      let own = pc(s, i);
      if (own == 1) c1++;
      else if (own == 2) c2++;
      else if (own == 3) c3++;
    }
    return { c1, c2, c3, th: p.control_threshold, sw: p.sw_value, cur: s.p[z] };
  });
  const sup1 = supply(s, 1);
  const sup2 = s.sc == 1 ? supply(s, 2) : null;
  const adjEnSp = new Int16Array(91);
  const nearEnSp = new Int16Array(91);
  let maxUnarmiedP = -1,
    armyCount = 0,
    p1 = 0,
    p2 = 0,
    p3 = 0,
    ccpBases = 0,
    ccpReg = 0;
  for (let pr of prov) {
    if (pr.cur == 1) p1++;
    else if (pr.cur == 2) p2++;
    else if (pr.cur == 3) p3++;
  }
  const kmtArmies = [];
  for (let i of ids) {
    let sum = 0;
    for (let j of land[i]) if (isEnemyAt(s, 1, j)) sum += sp(s, j);
    adjEnSp[i] = sum;
    const b = s.b[i];
    if (N[i].base_area && pc(s, i) == 2) ccpBases++;
    if (b.s == 2) ccpReg += b.n;
    if (b.s == 1) {
      if (b.a) {
        armyCount++;
        kmtArmies.push(i);
      } else if (b.l.length) {
        let rp = +rank(s, b).P || 0;
        if (rp > maxUnarmiedP) maxUnarmiedP = rp;
      }
    }
  }
  for (let i of ids) {
    let best = adjEnSp[i];
    for (let j of land[i]) if (adjEnSp[j] > best) best = adjEnSp[j];
    nearEnSp[i] = best;
  }
  const majorInHand = s.hand[1].filter((id) => C[id]?.category == "major_campaign").length;
  const highOcInHand = s.hand[1].filter((id) => C[id]?.oc >= 3).length;
  const ctx = {
    prov,
    sup1,
    sup2,
    adjEnSp,
    nearEnSp,
    majorInHand,
    highOcInHand,
    maxUnarmiedP,
    armyCount,
    kmtArmies,
    p1,
    p2,
    p3,
    ccpBases,
    ccpReg,
    targets: [],
    hammerNode: 0,
  };

  if (s.sc == 1 && kmtArmies.length) {
    let bestH = kmtArmies[0],
      bestScore = -Infinity;
    for (let aNode of kmtArmies) {
      let dMin = 99;
      for (let x of ids) {
        if ((N[x].base_area && pc(s, x) == 2) || s.b[x].s == 2) {
          if (distance[aNode][x] < dMin) dMin = distance[aNode][x];
        }
      }
      let scH = sp(s, aNode) * 2.2 - dMin * 4 + (aNode == 56 || aNode == 59 ? 6 : 0);
      if (scH > bestScore) {
        bestScore = scH;
        bestH = aNode;
      }
    }
    ctx.hammerNode = bestH;
  }

  const targets = [];
  for (let x of ids) {
    const b = s.b[x];
    const own = pc(s, x);
    const swing = kmtProvinceSwing(s, ctx, x);
    if (s.sc == 1) {
      if (own == 1 && x == s.cap[1] && nearEnSp[x] > 0 && sp(s, x) < 5) {
        targets.push({ node: x, weight: 64, needSp: 1, kind: "defend" });
      }
      const isSupBase = N[x].base_area && own == 2 && sup2.has(x);
      if (b.s == 2) {
        const esp = sp(s, x);
        const lateHunt = s.t >= 5 ? 24 : 0;
        const c01Hunt = b.l.includes("C01") ? 28 : 0;
        const w =
          42 +
          lateHunt +
          c01Hunt +
          (isSupBase ? 48 : N[x].base_area ? 32 : 0) +
          (b.n > 0 ? 24 : 10) +
          (x == s.cap[2] ? 24 : 0) +
          (prov[area(x)].cur == 2 ? 24 : 0) +
          (esp <= 2 ? 18 : 0) +
          swing * 0.9 -
          Math.max(0, esp - 5) * 1.4;
        const terBonus = ["mountain", "forest"].includes(N[x].terrain) ? 2 : 0;
        const need = Math.max(2, Math.ceil(esp * 1.25) + terBonus);
        targets.push({ node: x, weight: w, needSp: need, kind: "hunt" });
      } else if (own == 2 && (N[x].base_area || swing >= 6)) {
        const w = 36 + (isSupBase ? (s.t >= 6 ? 62 : 42) : N[x].base_area ? 28 : 0) + swing * 1.2;
        targets.push({ node: x, weight: w, needSp: 1, kind: "flip" });
      } else if (swing >= 9 && !isEnemyAt(s, 1, x)) {
        targets.push({ node: x, weight: 12 + swing * 1.0, needSp: 1, kind: "flip" });
      }
    } else if (s.sc == 2) {
      const isKmtVp = kmtSc2VpCities.includes(x);
      const isCcpVp = ccpSc2VpCities.includes(x);
      if (s.perm.surrendered) {
        if (b.s == 5) {
          const w = 90 + (isKmtVp ? 75 : isCcpVp ? 52 : 24) + swing * 1.9;
          targets.push({ node: x, weight: w, needSp: 1, kind: "surrender" });
        } else if (own != 1 && !b.s && (isKmtVp || isCcpVp || swing >= 5)) {
          targets.push({
            node: x,
            weight: 32 + (isKmtVp ? 52 : isCcpVp ? 36 : 0) + swing * 1.6,
            needSp: 1,
            kind: "flip",
          });
        }
      } else {
        // Laser focus on KMT's 6 VP cities + Xi'an/Chongqing (v4's winning formula!)
        if (own == 1 && (x == s.cap[1] || [78, 86, 41, 42, 56, 69, 17].includes(x)) && nearEnSp[x] > 0) {
          if (sp(s, x) < Math.max(8, adjEnSp[x] + 2)) {
            targets.push({
              node: x,
              weight: [78, 86].includes(x) ? 54 : [41, 42, 56].includes(x) ? 46 : 38,
              needSp: 1,
              kind: "defend",
            });
          }
        }
        if (b.s == 3) {
          const esp = sp(s, x);
          const lateBoost = s.t >= 5 || s.perm.J28 ? 18 : 0;
          if (esp <= (s.t >= 5 ? 8 : 4)) {
            const w =
              20 +
              lateBoost +
              (isKmtVp ? 36 : 0) +
              (surrenderCities.includes(x) && s.t >= 6 ? 14 : 0) +
              swing * 1.25;
            targets.push({ node: x, weight: w, needSp: Math.max(5, Math.ceil(esp * 1.45)), kind: "ija" });
          }
        }
        // Reclaim empty neutral / IJA spaces — also grab empty CCP VP cities (22/26/14) for free!
        const ufBlocked = s.f[x] == 2 || (!s.f[x] && s.p[area(x)] == 2);
        if (!b.s && own != 1 && !ufBlocked && (isKmtVp || isCcpVp || swing >= 5)) {
          targets.push({
            node: x,
            weight: 18 + (isKmtVp ? 38 : isCcpVp ? 22 : 0) + swing * 1.4,
            needSp: 1,
            kind: "flip",
          });
        }
        if (s.t >= 7 && (surrenderCities.includes(x) || isKmtVp) && own == 3) {
          targets.push({
            node: x,
            weight: isKmtVp ? 44 : 18,
            needSp: 2,
            kind: "stage",
          });
        }
      }
    } else {
      // Scenario 3: Active northern/central defense + Yangtze fortress!
      if (own == 1 && (x == s.cap[1] || yangtzeCore.includes(x)) && nearEnSp[x] > 0 && sp(s, x) < 11) {
        targets.push({ node: x, weight: 58, needSp: 1, kind: "defend" });
      }
      if (b.s == 2) {
        const esp = sp(s, x);
        const w =
          22 +
          (b.l.includes("C01") ? 24 : 0) +
          (yangtzeCore.includes(x) ? 58 : 0) +
          (x == s.cap[2] ? 18 : 0) +
          ([30, 17, 10, 69, 34, 26, 59, 61, 38, 39, 40].includes(x) ? 14 : 0) +
          swing * 1.05;
        targets.push({ node: x, weight: w, needSp: Math.max(4, Math.ceil(esp * 1.3)), kind: "hunt" });
      } else if (!b.s && own != 1 && (yangtzeCore.includes(x) || swing >= 7)) {
        targets.push({
          node: x,
          weight: 15 + (yangtzeCore.includes(x) ? 45 : 0) + swing * 1.2,
          needSp: 1,
          kind: "flip",
        });
      }
    }
  }
  targets.sort((a, b) => b.weight - a.weight);
  ctx.targets = targets.slice(0, 30);
  return ctx;
}

function bestPull(ctx, i, ownSp, maxDist = 8) {
  let best = 0;
  for (let tgt of ctx.targets) {
    if (ownSp < tgt.needSp) continue;
    let d = distance[i][tgt.node];
    if (d > maxDist) continue;
    let v = tgt.weight / (1 + d * 0.6);
    if (v > best) best = v;
  }
  return best;
}

function isMustHoldGarrison(s, ctx, i) {
  const n = sp(s, i);
  if (s.sc == 3) {
    if (i == 51 && n <= 2) return true; // Never abandon Taiwan (C19 floor!)
    if ((i == s.cap[1] || yangtzeCore.includes(i)) && ctx.adjEnSp[i] > 0 && n <= Math.max(7, ctx.adjEnSp[i] + 2))
      return true;
    // Also never leave Nanjing (41) completely empty when CCP is 2 hexes away!
    if (i == 41 && ctx.nearEnSp[41] > 0 && n <= 5) return true;
  } else if (s.sc == 2 && !s.perm.surrendered) {
    if ((i == 78 || i == 86 || i == s.cap[1]) && ctx.adjEnSp[i] > 0 && n <= Math.max(7, ctx.adjEnSp[i] + 2))
      return true;
    if ([41, 42, 56, 69].includes(i) && ctx.adjEnSp[i] > 0 && n <= Math.max(6, ctx.adjEnSp[i] + 1)) return true;
  } else if (s.sc == 1) {
    if (
      i == s.cap[1] &&
      (ctx.adjEnSp[i] > 0 ? n <= Math.max(5, ctx.adjEnSp[i] + 1) : ctx.nearEnSp[i] > 0 && n <= 4)
    )
      return true;
  }
  return false;
}

function kmtProvinceSwing(s, ctx, i) {
  const z = area(i),
    pr = ctx.prov[z],
    curNode = pc(s, i);
  if (curNode == 1) return 0;
  let val = 0;
  if (pr.cur != 1) {
    if (pr.c1 + 1 >= pr.th) val += pr.sw * 2.2 + (s.sc == 2 ? 20 : 9);
    else if (pr.c1 + 2 == pr.th) val += pr.sw * 0.8 + (s.sc == 2 ? 6.5 : 2.5);
    else if (pr.c1 + 3 == pr.th) val += pr.sw * 0.25;
  }
  if (curNode == 2 && pr.cur == 2 && pr.c2 <= pr.th) {
    val += pr.sw * 2.3 + (s.sc == 1 ? 26 : s.sc == 2 ? 22 : 12);
  } else if (curNode == 2 && pr.cur != 2 && pr.c2 + 1 >= pr.th) {
    val += pr.sw * 1.1 + (s.sc == 1 ? 12 : 4);
  }
  if (s.sc == 2 && curNode == 3 && pr.cur == 3 && pr.c3 <= pr.th) {
    val += pr.sw * 1.8 + 14;
  }
  return val;
}

function kmtProvinceHoldRisk(s, ctx, i) {
  const z = area(i),
    pr = ctx.prov[z];
  if (pr.cur == 1 && pc(s, i) == 1 && pr.c1 <= pr.th) return pr.sw * 1.5;
  return 0;
}

function kmtWorth(s, ctx, i) {
  let n = tier(i);
  if (i == s.cap[1]) n += s.sc == 3 ? 36 : s.sc == 2 ? 22 : 22;
  if (i == s.cap[2] && s.sc != 2) n += 24;
  if (s.sc == 1) {
    if (N[i].base_area && pc(s, i) == 2) n += 26;
    else if (N[i].base_area) n += 5;
    if (s.b[i].s == 2) n += 14 + Math.min(sp(s, i), 5);
  } else if (s.sc == 2) {
    if ([78, 86].includes(i)) n += 28;
    if (kmtSc2VpCities.includes(i)) n += 24;
    if (s.perm.surrendered && ccpSc2VpCities.includes(i)) n += 18;
    if (s.t >= 7 && surrenderCities.includes(i)) n += 16;
    if (s.b[i].s == 5) n += 62;
  } else if (s.sc == 3) {
    if (yangtzeCore.includes(i)) n += 28;
    if ([30, 17, 10, 69, 86, 51].includes(i)) n += 10;
    if (s.spy[i]) n += 10;
  }
  if (pc(s, i) != 1) n += kmtProvinceSwing(s, ctx, i) * 0.6;
  return n;
}

function hasUsefulKmtLeaderSwap(s) {
  let spareNormal = false,
    spareGuard = false,
    needNormal = false,
    needGuard = false;
  for (let i of ids) {
    let b = s.b[i];
    if (b.s != 1) continue;
    let totalSp = sp(s, i);
    let guarded = hasTag(s, b, "監軍");
    if (!b.l.length && totalSp >= 4) needNormal = true;
    if (s.sc == 3 && (b.g >= 2 || yangtzeCore.includes(i) || i == s.cap[1]) && !guarded && totalSp >= 3)
      needGuard = true;
    for (let id of b.l) {
      if (isBossOf(s, b, id)) continue;
      let isGuard = leaderFace(s, id)?.tag == "監軍";
      if (isGuard && !b.g && !yangtzeCore.includes(i) && i != s.cap[1]) spareGuard = true;
      if (b.l.length >= 2 || (b.l.length == 1 && totalSp <= 2 && !hasAdjEnemy(s, 1, i))) spareNormal = true;
    }
  }
  return (spareGuard && needGuard) || (spareNormal && needNormal);
}

function kmtEventScore(s, ctx, id) {
  if (forced(s, id, 1)) return 150;
  const c = C[id];
  if (["W06", "E02", "E05", "W02", "C07"].includes(id)) return -50;
  if (id == "C01") return s.t == 1 && s.inf > 0 ? 44 : -10;
  // Reserve 1 Major Campaign on Sc2 T8 for post-J30 Round 7 surrender blitz!
  if (s.sc == 2 && s.t == 8 && !s.perm.surrendered && c.category == "major_campaign") {
    if (ctx.majorInHand <= 1 && s.r <= 6) return -25;
  }
  if (s.sc == 2 && s.perm.surrendered && c.category == "major_campaign") return 120;
  if (s.sc == 2 && s.perm.surrendered && c.category == "minor_campaign") return 92;

  const sc1Power = {
    E08: 54,
    E07: 52,
    E12: 46,
    E10: 44,
    E19: 46,
    E18: 42,
    E15: 42,
    E13: 40,
    E16: 38,
    E20: 44,
    E23: 36,
    E21: 35,
    E09: 38,
    E11: 58,
    E03: 34,
    E04: 46,
    E17: 30,
    E22: 28,
  };
  const sc2Power = {
    W01: 62,
    W10: 58,
    W14: 56,
    W24: 56,
    W12: 54,
    W11: 48,
    W17: 50,
    W23: 44,
    W19: 38,
    W13: 34,
    W03: 32,
    W05: 34,
    W04: 20,
  };
  const swLow = s.sc == 3 && s.sw[1] < 45 ? 18 : 0;
  const sc3Power = {
    C19: canTaiwanEvacWin(s)
      ? ctx.p1 >= 8 && [41, 42, 56].every((c) => pc(s, c) == 1)
        ? 45
        : 520
      : s.t >= 10 && s.r >= 5
        ? 65
        : 22,
    C14: s.inf >= 3 ? 78 : s.inf == 2 ? 56 : 30,
    C09: 60 + swLow,
    C22: Object.keys(s.spy).length ? 56 : 30,
    C02: 52 + swLow,
    C21: 52 + swLow + (s.t >= 7 && s.b[51].n < 3 ? 12 : 0),
    C06: Object.keys(s.spy).length ? 46 : 34,
    C13: 48,
    C08: 44,
    C05: 44 + swLow,
    C10: 42 + swLow,
    C11: 42 + swLow,
    C12: 44 + swLow,
    C15: 38,
    C03: 34,
    C04: 32,
    C24: 32,
    C23: 30,
    C18: (s.t >= 8 || s.sw[1] < 45) && s.b[51].n < 6 ? 54 : s.sw[1] < 35 ? 32 : 8,
  };
  const map = s.sc == 1 ? sc1Power : s.sc == 2 ? sc2Power : sc3Power;
  if (map[id] !== undefined) return map[id];
  if (id == "S30") return 46 + swLow;
  if (id == "S19" || id == "S20") return 34;
  if (id == "S26") return s.sc == 3 && Object.keys(s.spy).length ? 46 : 28;
  if (id == "S24") return 28;
  if (id == "S25") return s.sc == 1 ? 28 : 24;
  if (id == "S23") return 24;
  if (id == "S21" || id == "S22") return 20;
  if (c.category == "major_campaign") return 44;
  if (c.category == "minor_campaign") return 32 + (id == "S09" ? 4 : 0);
  if (c.category == "persistent") return 32;
  return 12;
}

function kmtEvaluate(s) {
  if (s.end) return s.end.w == 1 ? 1e5 : s.end.w ? -1e5 : 0;
  const { val, p, red, town } = scores(s);
  const sup1 = supply(s, 1),
    sup2 = supply(s, 2);
  let score = 0;

  if (s.sc == 1) {
    score += (s.sw[1] - s.sw[2]) * 1.25;
    score += p[1] * 20 - p[2] * 32;
    score += -s.pol * 15;
    if (p[2] >= 4 && s.pol >= 3) score -= 75;
    if (p[2] >= 4 && s.pol >= 4) score -= 170;
    if (p[2] >= 5 && s.pol >= 4) score -= 300;
    let ccpBases = 0,
      ccpSupBases = 0,
      ccpSpaces = 0;
    const supBaseNodes = [];
    for (let i of ids) {
      if (pc(s, i) == 2) {
        ccpSpaces++;
        if (N[i].base_area) {
          ccpBases++;
          if (sup2.has(i)) {
            ccpSupBases++;
            supBaseNodes.push(i);
          }
        }
      }
    }
    const lateMult = s.t >= 6 ? 1.55 : 1.0;
    score -= (ccpBases * 18 + ccpSupBases * 14 + red * 6.5 + ccpSpaces * 2.5) * lateMult;
    if (red < 14) score += (14 - red) * 18 + 90;
    if (p[2] < 2 && !(p[2] >= 1 && ccpSupBases >= 3)) score += 160;
    if (p[1] >= 8 && s.sw[1] >= 70 && p[2] < 2) score += 160;
    if (supBaseNodes.length) {
      for (let i of ids) {
        if (s.b[i].s == 1 && (s.b[i].a || sp(s, i) >= 5)) {
          let dMin = 14;
          for (let bn of supBaseNodes) if (distance[i][bn] < dMin) dMin = distance[i][bn];
          score -= dMin * 1.6;
        }
      }
    }
    for (let z = 0; z < 8; z++)
      score += s.stance[z] == 1 ? 14 - s.unrest[z] * 3 : s.stance[z] == -1 ? -8 : 0;
    if (s.perm.E11) score += 48;
    if (s.cap[1] && pc(s, s.cap[1]) == 1) {
      const capSp = sp(s, s.cap[1]);
      if (capSp == 0) score -= 42;
      else if (capSp < 3 && land[s.cap[1]].some((j) => land[j].some((k) => isEnemyAt(s, 1, k)))) score -= 22;
    }
  } else if (s.sc == 2) {
    // Sc2 Option 2 balanced weights: accurate VP + IJA defense + realistic inf/SW valuation + J30 staging
    score += (val[1] - val[2]) * 11;
    score += s.sw[1] * 1.15 - s.sw[2] * 0.85;
    score += p[1] * 20 - p[2] * 18;
    score += -s.pol * 12;
    score -= s.inf * 10 + Math.max(0, s.inf - 2) * 35 + Math.max(0, s.inf - 3) * 90;
    for (let c of kmtSc2VpCities) score += pc(s, c) == 1 ? 22 : pc(s, c) == 3 ? -6 : -10;
    if (s.t >= 7 && !s.perm.surrendered) {
      for (let i of ids)
        if (s.b[i].s == 1 && s.b[i].a > 0) {
          let nearVp = Math.min(...kmtSc2VpCities.map((c) => distance[i][c]));
          if (nearVp <= 2) score += 10 - nearVp * 3;
        }
    }
    const ijaP = s.p.filter((x) => x == 3).length;
    score -= ijaP * (ijaP >= 7 ? 45 : ijaP >= 5 ? 18 : 10);
    if (pc(s, 78) == 3) score -= 95;
    if (pc(s, 86) == 3) score -= 110;
    if (land[78].some((j) => s.b[j].s == 3 && sp(s, j) >= 4)) score -= 28;
    if (land[86].some((j) => s.b[j].s == 3 && sp(s, j) >= 4)) score -= 32;
    if (pc(s, 78) == 3 && pc(s, 86) == 3) score -= 750;
  } else {
    // Sc3: Active empire + Yangtze defense + SW survival + Turn 8-10 Taiwan Retreat readiness!
    score += (val[1] - val[2]) * 18;
    score += s.sw[1] * 2.8 - s.sw[2] * 0.55;
    if (s.sw[1] < 35) score -= (35 - s.sw[1]) * 11.0;
    score += p[1] * 15 - p[2] * 13;
    if (p[1] >= 7 && town([41, 42, 56], 1) >= 2 && !town([41, 42], 2)) score += 85;
    score += -s.pol * 11;
    score -= Math.max(0, s.inf - 2) * 22 + Math.max(0, s.inf - 3) * 75;
    for (let c of yangtzeCore) score += pc(s, c) == 1 ? 42 : -54;
    if (town([41, 42], 2)) score -= 90;
    score -= Object.keys(s.spy).length * 28;
    if (s.t >= 8 && pc(s, 51) == 1 && s.fleet > 0) {
      let twBlue = (s.b[51].s == 1 ? s.b[51].n : 0) + (s.perm.C19 ? 0 : 3);
      let bestPortBlue = 0;
      for (let j of ids)
        if (j != 51 && s.b[j].s == 1) bestPortBlue = Math.max(bestPortBlue, Math.min(evacMaxBlue(s, j), s.b[j].n));
      let projTw = Math.min(8, twBlue + bestPortBlue);
      let urgency = town([41, 42], 2) || p[1] < 6 ? 2.2 : 1.0;
      score += projTw * 9 * urgency;
      if (s.sw[1] >= 25 && s.inf < 5 && twBlue + bestPortBlue >= 8) score += 95 * urgency;
    }
  }

  score += s.air * 4.5 + s.dare * 2.5 + s.hand[1].length * 2.2 - s.hand[2].length * 1.8;
  for (let i of ids) {
    const b = s.b[i];
    if (b.s == 1) {
      let spVal =
        b.n * 2.3 + b.g * 1.25 + (b.e > 0 ? 5 : 0) + (b.a ? 10 : 0) + b.l.length * 1.1 + (s.fort[i] || 0) * 5;
      if (b.a && sp(s, i) >= 8) spVal += Math.min(sp(s, i) - 7, 6) * 1.8;
      score += spVal;
      if (!sup1.has(i)) score -= sp(s, i) * (s.sc == 3 ? 4.2 : 3.0) + (b.a ? 16 : 0);
      if (b.l.includes("K01") && hasAdjEnemy(s, 1, i) && (!b.a || b.l.length < 2)) score -= 35;
      if (s.sc == 3 && b.g > 0) {
        if (hasTag(s, b, "監軍")) score += 12;
        else score -= s.unrest[Z(i)] * 2.0 + (s.spy[i] ? 18 : 0) + (!sup1.has(i) ? 14 : 0);
      }
    } else if (b.s == 2) {
      score -= b.n * 2.5 + b.u * 1.5 + (b.a ? 8 : 0) + (s.fort[i] || 0) * 2.2;
      if (!sup2.has(i)) score += sp(s, i) * 2.0;
    } else if (b.s == 3 && s.sc == 2) {
      score -= b.n * 0.9 + (b.a ? 4 : 0);
    }
  }
  const criticalCities =
    s.sc == 3 ? [41, 42, 56, s.cap[1]] : s.sc == 2 ? [78, 86, 41, 42, 56, s.cap[1]] : [s.cap[1]];
  for (let c of new Set(criticalCities)) {
    if (!c || pc(s, c) != 1) continue;
    let threat = land[c].reduce((sum, j) => sum + (isEnemyAt(s, 1, j) ? sp(s, j) : 0), 0);
    let minGar = s.sc == 3 && yangtzeCore.includes(c) ? Math.max(6, threat + 2) : Math.max(6, threat + 1);
    if (threat > 0 && sp(s, c) < minGar) score -= (minGar - sp(s, c)) * 12;
  }
  if (s.sc == 3 && pc(s, 51) == 1 && sp(s, 51) < 2) score -= 45;
  if (s.back.K01 == 999) score -= 50000;
  if (s.back.C01 == 999) score += 50000;
  return score;
}

function kmtPriority(s, a, t, ctx) {
  const { i, j, id, act, cmd } = a,
    b = s.b[i];

  if (a.skip) {
    if (t.k == "march") {
      if (isMustHoldGarrison(s, ctx, t.i)) return 6;
      return t.path.length <= 1 && t.mp >= 2 ? -12 : t.mp >= 3 ? -3 : 2;
    }
    if (t.k == "redeploy") return 1.5;
    if (t.k == "leader") return 6;
    if (t.k == "support") return t.kind == "scout" ? 5 : 4;
    if (t.k == "react") return 4.5;
    if (t.kind == "intercept") return 5;
    return { evade: 4.5, bid: 4, fleet: 5, campaign: -6 }[t.k] ?? 0;
  }

  if (t.k == "play") {
    if (act == "event") return kmtEventScore(s, ctx, id);
    const tax = cardOcTax(s, 1, id, act, a.m);

    if (act == "lower") {
      if (s.sc == 2) {
        let base = s.inf >= 4 ? 84 : s.inf == 3 ? 52 : s.inf == 2 ? 12 : -14;
        return base - tax * 0.4;
      }
      if (s.inf <= 1) return -15;
      if (s.inf == 2) return (s.t >= 8 && s.sw[1] >= 25 ? 14 : 6) - tax * 0.45;
      let base = s.inf >= 4 ? 86 : s.t >= 6 && !s.removed.includes("C07") ? 58 : 42;
      return base - tax * 0.45;
    }

    if (act == "purge") {
      if (s.sc != 3) return -999;
      let ag = agitation(s, i);
      if (ag <= 3 && !(yangtzeCore.includes(i) && s.b[i].g)) return -4;
      let spScore = 18 + ag * 4.5 + (s.b[i].g ? 8 : 0) + (yangtzeCore.includes(i) || i == s.cap[1] ? 8 : 0);
      return spScore - tax * 0.65;
    }

    if (act == "build") {
      let stackSp = sp(s, i);
      if (stackSp < 4 && ctx.armyCount >= 2) return -14;
      if (s.sc == 1 && stackSp < 3) return -14;
      let myP = +rank(s, b).P || 0;
      let seniorPen = myP < ctx.maxUnarmiedP ? 26 : 0;
      let pull = bestPull(ctx, i, Math.max(stackSp, 8), s.sc == 1 ? 14 : 8);
      let bScore = 24 + Math.min(stackSp, 12) * 1.7 + pull * 0.35 - seniorPen;
      return bScore - tax * 0.55;
    }

    if (act == "dip") {
      if (s.sc != 1) return -12;
      if (s.t <= 2 && ctx.ccpBases >= 5) return 2 - tax;
      if (ctx.p2 >= 4 && s.pol >= 3) return 4 - tax;
      // On T3+, flipping North China (z=1), Northeast (z=0), Northwest (z=6) gives Armies right next to northern CCP bases + free provinces toward 整合九省!
      let zVal = [20, 22, 12, 6, 4, 14, 16, 14][a.z] || 8;
      let proCount = s.stance.filter((v) => v == 1).length;
      if (proCount >= 5 && s.stance[a.z] == 0) return 6 - tax;
      let stanceBonus = s.stance[a.z] == -1 ? 5 : 12;
      return 12 + zVal * 0.65 + stanceBonus - tax * 0.65;
    }

    if (act == "pc") {
      let flippable = ids.filter(
        (x) =>
          s.f[x] != 1 &&
          !(s.sc == 2 && !s.perm.surrendered && (s.f[x] == 2 || (!s.f[x] && s.p[area(x)] == 2))) &&
          ((s.b[x].s == 1 && s.b[x].a > 0 && ctx.sup1.has(x)) ||
            (!pc(s, x) && !s.b[x].s && land[x].some((y) => s.b[y].s == 1 && s.b[y].a > 0 && ctx.sup1.has(y)))),
      );
      let topSwings = flippable
        .map((x) => kmtProvinceSwing(s, ctx, x) + (N[x].base_area && pc(s, x) == 2 ? 22 : 2))
        .sort((x, y) => y - x)
        .slice(0, C[id].oc);
      let sum = topSwings.reduce((acc, v) => acc + v, 0);
      return 5 + sum * 0.95 - tax * 0.5;
    }

    if (act == "go") {
      let ownSp = a.m || Math.min(sp(s, i), b.a ? (s.sc == 3 ? 15 : 12) : 6);
      let mustHold = isMustHoldGarrison(s, ctx, i);
      let bestOpp = bestPull(ctx, i, ownSp, s.sc == 1 ? 14 : 8) * 0.85;
      let hasUseful = bestOpp >= 9;

      for (let k of land[i]) {
        if (s.b[k].s == 5) {
          bestOpp = Math.max(bestOpp, 76 + (kmtSc2VpCities.includes(k) ? 40 : 12) + kmtProvinceSwing(s, ctx, k));
          hasUseful = true;
        } else if (isEnemyAt(s, 1, k)) {
          let esp = sp(s, k);
          let ratio = s.sc == 1 && s.b[k].s == 2 && N[k].base_area ? 1.35 : 1.15;
          if (ownSp >= esp * ratio || (ownSp >= esp && rank(s, b).A >= rank(s, s.b[k]).D + 1)) {
            let killVal =
              Math.min(34, (ownSp - esp) * 2.2 + kmtWorth(s, ctx, k) * 0.95) +
              (s.sc == 1 && s.b[k].s == 2 ? (N[k].base_area ? 26 : 16) : 0);
            bestOpp = Math.max(bestOpp, killVal);
            hasUseful = true;
          }
        } else {
          let swing = kmtProvinceSwing(s, ctx, k);
          if (swing >= 6 || (pc(s, k) == 2 && s.sc != 2)) {
            bestOpp = Math.max(bestOpp, 11 + swing * 0.95);
            hasUseful = true;
          } else if (s.b[k].s == 1 && s.b[k].a && !b.a && sp(s, k) < (s.sc == 3 ? 14 : 11)) {
            bestOpp = Math.max(bestOpp, s.sc == 1 && k == ctx.hammerNode ? 22 : 12);
            hasUseful = true;
          }
        }
      }
      let canFortKey =
        (i == s.cap[1] || yangtzeCore.includes(i) || kmtSc2VpCities.includes(i) || [78, 86].includes(i)) &&
        ctx.nearEnSp[i] > 0 &&
        (s.fort[i] || 0) < 2;
      if (canFortKey) {
        bestOpp = Math.max(bestOpp, s.sc == 3 && yangtzeCore.includes(i) ? 26 : 20);
        hasUseful = true;
      }
      if (!hasUseful && s.f[i] == 1) bestOpp -= 14;
      let vipPen = b.l.includes("K01") && (!b.a || b.l.length < 2) && ctx.adjEnSp[i] > 0 ? 15 : 0;
      let holdPen = mustHold && !canFortKey && bestOpp < 30 ? 32 : 0;
      return (
        -holdPen -
        vipPen +
        4 +
        (b.a ? 8 : 0) +
        Math.min(ownSp, 12) * 1.05 +
        rank(s, b).A * 1.5 +
        bestOpp -
        tax
      );
    }

    if (act == "leader") return (hasUsefulKmtLeaderSwap(s) ? 15 : -16) - tax;
    return act == "discard" ? -35 : -6;
  }

  // ==================== TACTICAL MARCH EXECUTION ====================
  if (t.k == "march") {
    const n = sp(s, t.i);
    const leaveCapRisk = isMustHoldGarrison(s, ctx, t.i) ? 46 : 0;
    const holdProvRisk = ctx.adjEnSp[t.i] > 0 ? kmtProvinceHoldRisk(s, ctx, t.i) * 0.65 : 0;

    if (cmd == "step") {
      if (a.en) {
        const f = forecast(s, a);
        const w = kmtWorth(s, ctx, j);
        const swing = kmtProvinceSwing(s, ctx, j);
        const isSc1Base = s.sc == 1 && s.b[j].s == 2 && N[j].base_area;
        const minOdds = isSc1Base && n >= 6 ? 48 : s.sc == 3 ? 58 : 58;
        const winBonus = (f.win - minOdds) * 0.8 + (f.dl - f.al) * 4.4;
        const badOddsPen =
          f.win < 35 ? 85 : f.win < 46 ? 50 : f.win < minOdds && f.al >= f.dl ? 24 : 0;
        const vipPen =
          s.b[t.i].l.includes("K01") && (!s.b[t.i].a || s.b[t.i].l.length < 2) && f.win < 75 ? 30 : 0;
        const sc1Kill =
          s.sc == 1 && s.b[j].s == 2 && f.win >= minOdds
            ? 30 + (N[j].base_area ? 28 : 0) + (s.b[j].n > 0 ? 12 : 0)
            : 0;
        const c01Bonus = s.b[j].l.includes("C01") && f.win >= 55 ? 36 : 0;
        const fragileArmyPen = s.sc == 1 && s.b[t.i].a && n <= 4 && f.win < 68 ? 45 : 0;
        const majorRiskPen = s.sc == 3 && n + sp(s, j) >= 18 && f.win < 64 ? 36 : 0;
        return (
          w * (f.win / 100) +
          swing * (f.win / 100) * 0.9 +
          winBonus -
          badOddsPen -
          fragileArmyPen -
          majorRiskPen -
          leaveCapRisk -
          vipPen +
          sc1Kill +
          c01Bonus +
          (j == t.target && f.win >= 45 ? 16 : 0)
        );
      }
      if (s.b[j].s == 5)
        return 98 + (kmtSc2VpCities.includes(j) ? 60 : ccpSc2VpCities.includes(j) ? 35 : 18) + kmtProvinceSwing(s, ctx, j);

      if (t.path.includes(j)) return -60;
      const maxD = s.sc == 1 ? 14 : 8;
      if ((a.air || a.sea || a.river) && pc(s, j) == 1 && ctx.adjEnSp[j] == 0 && !s.b[j].a && !s.perm.surrendered) {
        if (bestPull(ctx, j, n, maxD) <= bestPull(ctx, t.i, n, maxD) + 8) return -25;
      }

      let swing = kmtProvinceSwing(s, ctx, j);
      let w = kmtWorth(s, ctx, j);
      let unctrl = pc(s, j) != 1 ? (pc(s, j) == 2 && s.sc != 2 ? 16 : 8) : 0;
      let reinforceCap =
        (j == s.cap[1] || (s.sc == 3 && yangtzeCore.includes(j)) || (s.sc == 2 && [78, 86, 41, 42, 56].includes(j))) &&
        ctx.adjEnSp[j] > 0 &&
        sp(s, j) < 10
          ? 28
          : 0;
      let mergeArmy =
        s.b[j].s == 1 && s.b[j].a && !s.b[t.i].a && sp(s, j) < (s.sc == 3 ? 14 : 11)
          ? s.sc == 1 && j == ctx.hammerNode
            ? 24
            : 14
          : 0;
      let overstackPen = s.b[j].s == 1 && !s.b[j].a && sp(s, j) >= 6 ? 9 : 0;
      let pullGain = (bestPull(ctx, j, n, maxD) - bestPull(ctx, t.i, n, maxD)) * 1.55;
      let stayUnflaggedPen =
        s.b[t.i].s == 1 && s.b[t.i].a > 0 && s.f[t.i] != 1 && (pc(s, t.i) == 2 || kmtProvinceSwing(s, ctx, t.i) >= 8) ? 12 : 0;
      let trapPen = ctx.adjEnSp[j] > n * 1.35 && !(s.b[j].s == 1 && s.b[j].a) ? 12 : 0;
      return (
        -leaveCapRisk -
        holdProvRisk -
        overstackPen -
        stayUnflaggedPen -
        trapPen +
        reinforceCap +
        mergeArmy +
        unctrl +
        pullGain +
        swing * 1.05 +
        w * 0.45 -
        a.c * 0.5 +
        (j == t.target ? 20 : 0) -
        (t.path.length > 5 ? 3 : 0)
      );
    }
    if (cmd == "flag") {
      let swing = kmtProvinceSwing(s, ctx, i);
      let ccpBase = s.sc == 1 && N[i].base_area && pc(s, i) == 2 ? 36 : 0;
      let thinPen = s.sc == 1 && a.garrison && n <= 3 && ctx.adjEnSp[i] > 0 ? 28 : 0;
      return 14 + (a.cardFlag ? 12 : 0) + ccpBase + swing * 1.2 + (sp(s, i) >= 4 ? 4 : 0) - thinPen;
    }
    if (cmd == "fort") {
      let key =
        i == s.cap[1] || yangtzeCore.includes(i) || kmtSc2VpCities.includes(i) || [78, 86, 30].includes(i);
      let urgent = s.sc == 3 && yangtzeCore.includes(i) ? 14 : 0;
      return (key ? 18 : 2) + urgent + (ctx.adjEnSp[i] > 0 ? 12 : ctx.nearEnSp[i] > 0 ? 5 : -6) - (s.fort[i] || 0) * 6;
    }
    if (cmd == "repair") return ctx.sup1.has(i) ? 8 : 16;
    if (cmd == "pick") return t.mp >= 2 && a.n > (t.limit || 0) ? 10 : -8;
    if (cmd == "drop") return -8;
    if (cmd == "cut") return pc(s, j) == 1 ? -14 : 6;
    return 0;
  }

  // ==================== LEADER REASSIGNMENT ====================
  if (t.k == "leader") {
    let fromB = s.b[a.from],
      toB = s.b[i];
    if (fromB.a && (isBossOf(s, fromB, id) || t.bosses?.[a.from] == id)) return -95;
    let score = 0;
    let isGuard = leaderFace(s, id)?.tag == "監軍";
    if (s.sc == 3 && isGuard) {
      if ((toB.g > 0 || yangtzeCore.includes(i) || i == s.cap[1]) && !hasTag(s, toB, "監軍")) score += 32;
      if ((fromB.g > 0 || yangtzeCore.includes(a.from) || a.from == s.cap[1]) &&
          fromB.l.filter((x) => leaderFace(s, x)?.tag == "監軍").length <= 1) score -= 28;
    }
    if (!toB.l.length && sp(s, i) >= 4) score += 14 + sp(s, i) * 0.5;
    else if (toB.a && toB.l.includes("K01") && toB.l.length < 2) score += 22;
    else if (toB.a && toB.l.length < 2 && sp(s, i) >= 6) score += 9;
    else score -= 6;
    if (fromB.l.length >= 2) score += 4;
    else if (hasAdjEnemy(s, 1, a.from) && sp(s, a.from) >= 4) score -= 12;
    return score;
  }

  if (t.k == "flags") {
    return (
      14 +
      kmtProvinceSwing(s, ctx, i) * 1.5 +
      (N[i].base_area && pc(s, i) == 2 ? 26 : 0) +
      kmtWorth(s, ctx, i) * 0.4
    );
  }

  if (t.k == "redeploy") {
    if (s.sc == 3 && i == 51 && sp(s, i) - a.n < 2) return -40;
    if ((i == s.cap[1] || (s.sc == 3 && yangtzeCore.includes(i))) && sp(s, i) - a.n < (ctx.nearEnSp[i] > 0 ? 8 : 4))
      return -35;
    if (ctx.adjEnSp[i] > 0 && sp(s, i) - a.n < 3 && !(s.sc == 1 && j == ctx.hammerNode)) return -18;
    if (s.sc == 1 && i == ctx.hammerNode) return -30;

    let maxD = s.sc == 1 ? 14 : 8;
    let dstScore =
      (s.sc == 1 && j == ctx.hammerNode && sp(s, j) < 11 ? 38 : 0) +
      ((j == s.cap[1] || (s.sc == 3 && yangtzeCore.includes(j)) || (s.sc == 2 && [78, 86, 41, 42, 56].includes(j))) &&
      sp(s, j) < (ctx.nearEnSp[j] > 0 ? 11 : 7)
        ? 36
        : 0) +
      (s.b[j].a && sp(s, j) < (s.sc == 3 ? 14 : 11) ? 20 : 0) +
      bestPull(ctx, j, sp(s, j) + a.n, maxD) * 0.55 +
      (ctx.adjEnSp[j] > 0 ? 10 : ctx.nearEnSp[j] > 0 ? 5 : 0) -
      sp(s, j) * 0.2;
    let srcScore =
      (s.b[i].a && !(s.sc == 1 && j == ctx.hammerNode && sp(s, i) <= 4 && ctx.adjEnSp[i] == 0) ? 14 : 0) +
      bestPull(ctx, i, sp(s, i), maxD) * 0.45 +
      (ctx.adjEnSp[i] > 0 ? 10 : ctx.nearEnSp[i] > 0 ? 4 : 0) -
      sp(s, i) * 0.2;
    return dstScore - srcScore;
  }

  if (t.k == "campaign") {
    let ownSp = sp(s, i);
    let pull = bestPull(ctx, i, ownSp, s.sc == 1 ? 14 : 8);
    let goodTargets = land[i].filter(
      (k) => s.b[k].s == 5 || (isEnemyAt(s, 1, k) && ownSp >= sp(s, k) * 0.95),
    ).length;
    return ownSp * 1.4 + (b.a ? 9 : 0) + rank(s, b).A * 2 + pull * 0.75 + goodTargets * 9 + (b.l.length ? 3 : 0);
  }

  if (t.k == "cup") {
    let toB = s.b[i],
      score = sp(s, i) * 1.6 + tier(i) * 1.5;
    if (toB.a && !toB.l.length) score += 38;
    else if (toB.a && toB.l.includes("K01") && toB.l.length < 2) score += 28;
    else if (s.sc == 3 && (toB.g > 0 || yangtzeCore.includes(i)) && !hasTag(s, toB, "監軍")) score += 24;
    else if (!toB.l.length && sp(s, i) >= 3) score += 20;
    else if (toB.a && toB.l.length < 3) score += 12 - toB.l.length * 2;
    else score -= toB.l.length * 4;
    if (ctx.adjEnSp[i] > 0) score += 7;
    return score;
  }

  if (t.k == "evade") {
    let x = s.bat;
    let attSp = x.b.n + x.b.g + x.b.u,
      defSp = sp(s, x.i);
    if (x.i == s.cap[1] || (s.sc == 3 && yangtzeCore.includes(x.i)) || (s.sc == 2 && [78, 86, 42, 41, 56].includes(x.i))) {
      return defSp * 1.6 >= attSp ? -20 : 9;
    }
    if (s.b[x.i].l.includes("K01") && (!s.b[x.i].a || s.b[x.i].l.length < 2) && attSp > defSp) return 28;
    if (s.sc == 3 && attSp > defSp * 1.1) return 24 + (ctx.sup1.has(j) ? 8 : -8);
    if (defSp >= attSp * 0.85) return -10;
    return (attSp - defSp) * 2.0 + (ctx.sup1.has(j) ? 6 : -8) + kmtWorth(s, ctx, j) * 0.4;
  }

  if (t.k == "support") {
    let x = s.bat;
    let crucial =
      x &&
      (x.total >= 12 ||
        x.i == s.cap[1] ||
        (s.sc == 2 && [78, 86, 41, 42, 56, 69].includes(x.i)) ||
        (s.sc == 3 && yangtzeCore.includes(x.i)));
    if (t.kind == "hero") return x && (x.i == s.cap[1] || x.total >= 16) ? 16 : -14;
    if (t.kind == "dare") {
      if (!x) return -10;
      let mySp = x.h == 1 ? x.b.n + x.b.g + x.b.u : sp(s, x.i),
        enSp = x.h == 1 ? sp(s, x.i) : x.b.n + x.b.g + x.b.u;
      let highRisk =
        x.i == s.cap[1] ||
        [78, 86].includes(x.i) ||
        (crucial && (enSp * 1.15 >= mySp || x.planes > 0));
      return mySp >= 3 && highRisk ? 18 : -10;
    }
    if (t.kind == "scout") return x && !s.b[x.i].n && !s.b[x.i].g && s.air >= 2 ? 9 : -2;
    if (s.sc == 2 && s.air <= 1 && !crucial) return -4;
    return x && (x.planes > 0 || x.total >= 7 || crucial) ? 18 : 1;
  }

  if (t.k == "react") {
    if (id == "C19") return canTaiwanEvacWin(s, s.bat?.i || 0) ? 550 : -30;
    if (s.sc == 2 && s.t == 8 && s.hand[1].length <= 7 - s.r) return -18;
    let x = s.bat;
    if (id == "W07" && x && (x.h == 1 ? s.b[x.i].s == 3 : x.b.s == 3)) return 36;
    if (id == "W09") return t.march && [34, 56, 41, 30].includes(t.march.target) ? 14 : -14;
    if (id == "S15" && x) {
      let isAtt = x.h == 1,
        myB = isAtt ? x.b : s.b[x.i],
        myDice = isAtt ? x.a : x.d;
      if (a.cancel) return s.sc != 2 && myB.g > 0 && myDice && myDice[0] <= (s.temp.blue2 ? 2 : 1) ? 20 : -20;
      if (!myDice) return -10;
      let sum = myDice[0] + myDice[1];
      if (sum <= 5) return 18;
      if (sum <= 7 && (x.total >= 10 || x.i == s.cap[1])) return 12;
      return -12;
    }
    if (id == "S18") {
      if (!x) return -8;
      let attSp = x.b.n + x.b.g + x.b.u,
        defSp = sp(s, x.i);
      return defSp < attSp * 0.65 && x.i != s.cap[1] ? 16 : -12;
    }
    if (t.window == "spy") return 30;
    if (t.window == "ai") return id == "E06" ? 20 : 15;
    if (t.window == "move")
      return id == "W16"
        ? t.march && sp(s, t.march.i) >= 4
          ? 18
          : 6
        : t.march && sp(s, t.march.i) >= 4
          ? 12
          : 0;
    if (x) {
      if (x.i == s.cap[1] || x.total >= 14) return 20;
      if (x.total >= 7) return 12;
      return 0;
    }
    return 8;
  }

  if (t.kind == "warMoney") return s.inf >= 1 ? (a.print ? -22 : 22) : a.print ? 4 : 8;
  if (t.kind == "finance") {
    let hasAntiInf = s.hand[1].some((c) => ["C14", "C21", "C05", "C09"].includes(c));
    let wantAustere = s.inf >= 4 || (s.inf == 3 && !hasAntiInf) || (s.t >= 9 && s.inf >= 3);
    return wantAustere ? (a.austere ? 18 : -14) : a.print ? 12 : 3;
  }
  if (t.kind == "pay") {
    if (a.discard) {
      let c = C[a.discard];
      return c.side == "CCP" ? 22 : c.oc == 1 && !c.category.includes("campaign") ? 16 : 2;
    }
    if (a.refuse) {
      return s.unrest[t.z] == 0 && !["WA06", "WA12", "WA02", "WA03", "WA24"].includes(t.id) ? 14 : -10;
    }
    if (a.pay) return s.sw[1] > 25 ? 10 : 3;
    return 0;
  }
  if (t.kind == "dip") {
    let highZ = [0, 1, 5, 6, 7].includes(t.z);
    return a.gold && s.sw[1] >= 48 && highZ ? 14 : a.gold ? -6 : 8;
  }
  if (t.kind == "loss") {
    let maxSafe = Math.floor((s.bat.h == 1 ? s.bat.res.al : s.bat.res.dl) / 2);
    return a.g <= maxSafe ? 12 - Math.abs(a.g - maxSafe) : -8 - a.g;
  }
  if (t.kind == "aid") {
    if (a.fix) return 24;
    let maxD = s.sc == 1 ? 14 : 8;
    return (
      (s.sc == 1 && i == ctx.hammerNode && sp(s, i) < 11 ? 34 : 0) +
      ((i == s.cap[1] || (s.sc == 3 && yangtzeCore.includes(i)) || (s.sc == 2 && [78, 86, 41, 42, 56].includes(i))) &&
      sp(s, i) < 11
        ? 30
        : 0) +
      (s.sc == 3 && i == 51 && s.t >= 7 && s.b[51].n < 3 && (ctx.p1 <= 7 || s.sw[1] < 52) ? 38 : 0) +
      (s.b[i].a && sp(s, i) < (s.sc == 3 ? 14 : 11) ? 20 : 0) +
      bestPull(ctx, i, sp(s, i) + 3, maxD) * 0.45 +
      (ctx.adjEnSp[i] > 0 ? 10 : 0) +
      kmtWorth(s, ctx, i) * 0.45
    );
  }
  if (t.kind == "return") {
    return (
      (s.b[i].a && s.b[i].l.length < 3 ? 20 : 0) +
      (s.sc == 3 && (s.b[i].g > 0 || yangtzeCore.includes(i)) && !hasTag(s, s.b[i], "監軍") && leaderFace(s, t.id)?.tag == "監軍" ? 28 : 0) +
      (!s.b[i].l.length ? 16 : 0) +
      sp(s, i) * 1.5
    );
  }
  if (t.kind == "bid") return s.pol > 0 || (s.sc == 2 && s.t == 8) ? 14 : 6;
  if (t.kind == "first") return a.first == 1 ? 12 : 0;
  if (t.kind == "retreat")
    return (
      kmtWorth(s, ctx, j) +
      (ctx.sup1.has(j) ? 16 : -20) +
      (s.b[j].s == 1 && s.b[j].a ? 10 : 0) -
      ctx.adjEnSp[j] * 0.6
    );
  if (t.kind == "intercept") {
    let mySp = sp(s, a.x),
      attSp = t.ctx.b.n + t.ctx.b.g + t.ctx.b.u;
    let keyDef = t.ctx.i == s.cap[1] || (s.sc == 3 && yangtzeCore.includes(t.ctx.i));
    if (mySp >= attSp * 1.25 || (keyDef && mySp >= attSp * 0.95)) return 14 + (mySp - attSp);
    return -14;
  }
  if (t.kind == "promote") return 14;
  if (t.kind == "event" && t.id == "C19") {
    if (a.stay) return s.b[51].n >= 8 && (s.b[51].l.includes("K01") || s.b[51].l.includes("K03")) ? 80 : 5;
    let gain = Math.min(evacMaxBlue(s, i), s.b[i].n);
    let hasK01 = s.b[i].l.includes("K01") ? 18 : 0;
    let winsNow = s.b[51].n + gain >= 8 && s.sw[1] >= 25 && s.inf < 5 && s.fleet > 0 ? 200 : 0;
    let stripYangtze = yangtzeCore.includes(i) && !winsNow ? -25 : 0;
    return winsNow + gain * 12 + hasK01 + stripYangtze;
  }
  return i ? kmtWorth(s, ctx, i) - sp(s, i) * 0.15 : a.id ? 6 : 1;
}

// ==================== STANDARD SHARED / CCP AI ====================

function worth(s, h, i) {
  let n = tier(i);
  if (s.sc == 1 && N[i].base_area) n += h == 2 ? 3.5 : 3;
  if (s.sc == 2 && !s.perm.surrendered && Z(i) == 0 && h <= 2) n *= 0.25;
  if (s.sc == 2 && [78, 86].includes(i)) n += 9;
  if (s.sc == 2 && s.t >= 7 && surrenderCities.includes(i)) n += 4;
  if (s.sc == 3 && [41, 42, 56].includes(i)) n += h == 2 && [41, 42].includes(i) ? 10 : 6;
  if (i == s.cap[h]) n += 9;
  if (i == s.cap[3 - h] && s.sc != 2) n += 10;
  return n;
}

function frontScore(s, h, i) {
  let score = worth(s, h, i) * 0.55 - sp(s, i) * 0.35;
  const adjEn = hasAdjEnemy(s, h, i);
  if (adjEn) {
    score += 8;
    if (i == s.cap[h] && sp(s, i) < 6) score += 10;
  } else if (land[i].some((k) => hasAdjEnemy(s, h, k))) {
    score += 3.5;
  }
  if (s.sc == 1 && h == 1 && land[i].some((k) => s.b[k].s == 2)) score += 4;
  if (s.sc == 2 && s.t >= 7 && land[i].some((k) => surrenderCities.includes(k) && pc(s, k) == 3)) score += 5;
  return score;
}

function evaluate(s, h) {
  if (h == 1) return kmtEvaluate(s);
  if (s.end) return s.end.w == h ? 1e5 : s.end.w ? -1e5 : 0;
  let { val } = scores(s);
  function value(v) {
    let a = supply(s, v),
      n =
        val[v] * (s.sc == 1 ? 0.5 : s.sc == 3 ? 13 : 2.2) +
        s.sw[v] +
        s.hand[v].length * 2 +
        (v == 2 ? 1 : -1) * s.pol * 2 -
        (v == 1 ? s.inf * 4 : 0) +
        (v == 1 ? s.air * 0.8 + s.dare * 1.2 : 0);
    for (let i of ids) {
      let b = s.b[i];
      if (pc(s, i) == v) n += worth(s, v, i) * 0.6;
      if (b.s != v) continue;
      n +=
        b.n * 1.36 +
        b.u * 0.8 +
        b.g * 0.9 +
        (b.e > 0 ? 2 : 0) +
        b.l.length * 0.5 +
        (b.a ? 3 : 0) +
        (s.fort[i] || 0);
      if (!a.has(i)) n -= sp(s, i) * 0.9;
      if (hasAdjEnemy(s, v, i)) n += Math.min(sp(s, i), 6) * 0.3;
      if (v == 1 && b.g) n -= s.unrest[Z(i)] * 0.7;
    }
    const vip = v == 1 ? "K01" : "C01";
    for (let i of ids) {
      let b = s.b[i];
      if (b.s == v && b.l.includes(vip) && hasAdjEnemy(s, v, i)) {
        if (!b.a || b.l.length < 2) n -= 10;
        else n += 3;
      }
    }
    const cap = s.cap[v];
    if (cap && pc(s, cap) == v && hasAdjEnemy(s, v, cap) && sp(s, cap) < 4) n -= (4 - sp(s, cap)) * 3;
    for (let [id, bt] of Object.entries(s.back || {}))
      if (bt == 999 && (id[0] == "C" ? 2 : id[0] == "J" ? 3 : 1) == v) n -= id == vip ? 5000 : 4.5;
    return n;
  }
  let twDanger =
    s.sc == 3 && s.t >= 8 && pc(s, 51) == 1 && s.fleet > 0 && s.sw[1] >= 25 && s.inf < 5
      ? Math.max(0, (s.b[51].s == 1 ? s.b[51].n : 0)) * 5
      : 0;
  let yangtzeBonus = s.sc == 3 && (pc(s, 41) == 2 || pc(s, 42) == 2) ? (h == 2 ? 42 : -42) : 0;
  return (
    value(h) -
    value(3 - h) +
    yangtzeBonus -
    twDanger -
    (s.sc == 2 ? [78, 86].filter((i) => pc(s, i) == 3).length * 50 + s.p.filter((x) => x == 3).length * 6 : 0)
  );
}

function cardOcTax(s, h, id, act, m) {
  const c = C[id];
  const ownSide = h == 1 ? "KMT" : "CCP";
  let tax = c.oc * 1.35;
  if (c.category.includes("campaign")) tax += 6.0;
  else if (c.category == "persistent") tax += 7.5;
  else if (c.category == "interrupt") tax += 2.2;
  else if (c.side == ownSide) tax += 2.2;
  if (c.side != "NEUTRAL" && c.side != ownSide) tax -= h == 1 ? 3.5 : 1.8;
  if (h == 1 && ["W06", "E02", "E05", "W02", "C07"].includes(id)) tax -= 5.5;
  if (h == 1 && id == "C19") tax += 60;
  if (act == "go" && m && c.oc > m) tax += (c.oc - m) * 3.5;
  return tax;
}

function hasUsefulLeaderSwap(s, h) {
  let needy = false,
    spare = false;
  for (let i of ids) {
    let b = s.b[i];
    if (b.s != h) continue;
    if (!b.l.length && sp(s, i) >= 4) needy = true;
    if (b.l.length >= 2 || (b.l.length == 1 && sp(s, i) <= 2 && !hasAdjEnemy(s, h, i))) spare = true;
  }
  return needy && spare;
}

function priority(s, a, t, h, ctx) {
  if (h == 1) return kmtPriority(s, a, t, ctx);
  let { i, j, id, act, cmd } = a,
    b = s.b[i];

  if (a.skip) {
    if (t.k == "march") return t.path.length <= 1 && t.mp >= 2 ? -8 : 1.5;
    if (t.k == "redeploy") return 2.5;
    if (t.k == "leader") return 3;
    if (t.k == "support") return t.kind == "scout" ? 4 : 3;
    if (t.k == "react") return 3;
    return { evade: 3, bid: 3, fleet: 5, campaign: -2 }[t.k] ?? 0;
  }

  if (t.k == "play") {
    if (act == "event") {
      if (forced(s, id, h)) return 80;
      if (id == "C39" || id == "C38") return 35;
      if (id == "S23") return 11;
      if (C[id].category.includes("campaign")) return 15 + C[id].oc;
      let v = C[id].category == "persistent" ? 20 : 11;
      if (C[id].text.includes("意志")) v += 3;
      if (id == "E32" || id == "E42" || id == "C32" || id == "W26") v += 6;
      if (id == "C02" && h == 2 && !s.b[61].g && !s.b[90].g) return 1;
      return v;
    }
    let tax = cardOcTax(s, h, id, act, a.m);
    if (act == "go") {
      let ownSp = a.m || Math.min(sp(s, i), b.a ? (s.sc == 3 ? 15 : 10) : 6);
      let adjEn = hasAdjEnemy(s, h, i);
      let capThreat = i == s.cap[h] && adjEn && sp(s, i) <= 5;
      let bestOpp = -Infinity;
      let hasUsefulStep = false;
      for (let k of land[i]) {
        if (s.b[k].s == 5) {
          bestOpp = Math.max(bestOpp, 22);
          hasUsefulStep = true;
        } else if (isEnemyAt(s, h, k)) {
          let esp = sp(s, k);
          if (ownSp >= esp * 1.15) {
            bestOpp = Math.max(bestOpp, Math.min(12, (ownSp - esp) * 1.2 + worth(s, h, k) * 0.7));
            hasUsefulStep = true;
          } else if (ownSp >= esp * 0.85 && rank(s, b).A > rank(s, s.b[k]).D) {
            bestOpp = Math.max(bestOpp, 4);
            hasUsefulStep = true;
          }
        } else if (pc(s, k) != h || hasAdjEnemy(s, h, k)) {
          bestOpp = Math.max(bestOpp, pc(s, k) != h ? 3.5 : 2.5);
          hasUsefulStep = true;
        }
      }
      if (bestOpp === -Infinity) bestOpp = 0;
      if (!hasUsefulStep && s.f[i] == h && !N[i].port && !N[i].airport && !N[i].yangtze_port) bestOpp -= 10;
      return (capThreat && bestOpp < 8 ? -16 : 0) + 3 + Math.min(ownSp, 6) * 0.85 + rank(s, b).A + bestOpp - tax;
    }
    if (act == "rebel") return 4 + agitation(s, i) * 1.55 + worth(s, h, i) * 0.85 - tax;
    if (act == "build") return 16 - tax;
    if (act == "spy") {
      if (s.sc != 3) return -999;
      let spyCnt = Object.keys(s.spy).length;
      if (spyCnt >= 2 || (spyCnt >= 1 && s.t < 5) || (!b.g && supply(s, 1).has(i) && s.unrest[Z(i)] < 2 && s.sw[1] >= 45))
        return -8;
      return 5.5 + (b.g ? 4.0 : 0) + s.unrest[Z(i)] * 1.5 + tier(i) * 0.5 - spyCnt * 3 - tax;
    }
    if (act == "dip") return 11 + s.unrest[a.z] - tax;
    if (act == "purge") return 12 - tax;
    if (act == "lower") return s.inf * 7.5 - tax;
    if (act == "pc") return 2.5 + C[id].oc * 2 - tax * 0.4;
    if (act == "leader") return (hasUsefulLeaderSwap(s, h) ? 7 : -4) - tax;
    return act == "discard" ? -20 : -2;
  }

  if (t.k == "march") {
    let n = sp(s, t.i);
    let capRisk = s.cap[h] == t.i && n <= 5 && hasAdjEnemy(s, h, t.i) ? 16 : 0;
    if (cmd == "step") {
      let w = worth(s, h, j);
      if (a.en) {
        let f = forecast(s, a);
        let expectedWorth = w * (f.win / 100);
        let edge = (f.win - 50) * 0.35 + (f.dl - f.al) * 2.5;
        let suicidePen = f.win < 20 ? 40 : f.win < 35 && f.al >= f.dl ? 25 + (35 - f.win) * 0.5 : 0;
        return expectedWorth + edge - suicidePen - capRisk + (j == t.target && f.win >= 40 ? 6 : 0);
      }
      if (s.b[j].s == 5) return 28;
      if (s.b[t.i].s == h && s.b[t.i].a > 0 && s.f[t.i] != h && t.path.length > 1 && pc(s, j) == h) return -2;
      let front = hasAdjEnemy(s, h, j);
      let neLock = s.sc == 2 && !s.perm.surrendered && h <= 2 && Z(j) == 0;
      let unctrl = pc(s, j) != h && !neLock ? 4.5 : 0;
      let towardEnemy =
        !front && land[j].some((k) => hasAdjEnemy(s, h, k)) && !hasAdjEnemy(s, h, t.i) ? 2.5 : 0;
      return (
        -capRisk +
        unctrl +
        w * 0.55 +
        (front ? 3.5 : towardEnemy) -
        (sp(s, j) > 6 ? 4.5 : 0) -
        a.c * 0.6 +
        (j == t.target ? 10 : 0) -
        (t.path.length > 3 ? 3 : 0)
      );
    }
    return (
      {
        drop: -1,
        pick: 6.5,
        flag: a.cardFlag ? 18 : a.commissar ? 14 : sp(s, i) >= 5 ? 8.5 : 3,
        repair: 6.5,
        cut: pc(s, j) == h ? -4 : 4.5,
        fort: worth(s, h, i) * 0.65 + (hasAdjEnemy(s, h, i) ? 3 : 0),
        train: 7.5,
      }[cmd] || 0
    );
  }

  if (t.k == "redeploy") {
    if (i == s.cap[h] && sp(s, i) - a.n < 3) return -12;
    if (hasAdjEnemy(s, h, i) && sp(s, i) - a.n < 2) return -8;
    return frontScore(s, h, j) - frontScore(s, h, i) - Math.abs(2 - a.n) * 0.3;
  }

  if (t.k == "campaign")
    return (
      sp(s, i) +
      rank(s, b).A +
      land[i].filter((k) => isEnemyAt(s, h, k) && sp(s, i) >= sp(s, k) * 0.9).length * 3 +
      (s.b[i].l.length ? 2 : 0)
    );

  if (t.k == "cup") {
    let toB = s.b[i],
      score = sp(s, i) * 1.5 + tier(i) * 1.2;
    if (toB.a && !toB.l.length) score += 25;
    else if (!toB.l.length) score += 12;
    else if (toB.a && toB.l.length < 3) score += 8 - toB.l.length * 2;
    else score -= toB.l.length * 3;
    if (hasAdjEnemy(s, h, i)) score += 4;
    return score;
  }

  if (t.k == "leader") {
    let fromB = s.b[a.from],
      toB = s.b[i];
    let score = 0;
    if (!toB.l.length && sp(s, i) >= 4) score += 9;
    else if (toB.a && toB.l.length == 1 && sp(s, i) >= 6) score += 5;
    else score -= 4;
    if (fromB.l.length >= 2) score += 2;
    else if (fromB.a) score -= 12;
    else if (hasAdjEnemy(s, h, a.from) && sp(s, a.from) >= 4) score -= 8;
    return score;
  }

  if (t.k == "evade") {
    let x = s.bat;
    let attSp = x.b.n + x.b.g + x.b.u,
      defSp = sp(s, x.i);
    if (defSp >= attSp * 0.9 && s.b[x.i].n + s.b[x.i].g > 0) return -4;
    return (attSp - defSp) * 1.2 + tier(j);
  }

  if (t.k == "support") {
    let x = s.bat;
    let important =
      x && (x.total >= 12 || (x.total >= 6 && (x.i == s.cap[h] || [41, 42, 56, 61, 78, 86].includes(x.i))));
    if (t.kind == "hero") return important ? 12 : -6;
    if (t.kind == "dare") return x && (x.total >= 8 || important) ? 11 : -5;
    if (t.kind == "scout") return x && !s.b[x.i].n && !s.b[x.i].g && s.air >= 2 ? 6 : 1;
    return x && (x.planes > 0 || x.total >= 6 || important) ? 10 : 1;
  }

  if (t.k == "react") {
    if (s.sc == 2 && s.t == 8 && s.hand[h].length <= 7 - s.r) return -10;
    let x = s.bat;
    if (id == "S15" && x) {
      let isAtt = x.h == h,
        myDice = isAtt ? x.a : x.d;
      if (!myDice) return -10;
      let sum = myDice[0] + myDice[1];
      if (sum <= 5) return 11;
      if (sum == 6 && x.total >= 10) return 6;
      return -10;
    }
    if (id == "S18" || id == "C30") {
      if (!x) return -6;
      let attSp = x.b.n + x.b.g + x.b.u,
        defSp = sp(s, x.i);
      return defSp < attSp * 0.75 || (x.total >= 10 && defSp < attSp) ? 10 : -6;
    }
    if (t.window == "move") {
      let mSp = t.march ? sp(s, t.march.i) : 0;
      return mSp >= 4 ? 6.5 : 1;
    }
    if (x) {
      if (x.total >= 20 || x.i == s.cap[h]) return 14;
      if (x.total >= 6) return 6.5;
      return 1;
    }
    return 7;
  }

  if (t.kind == "finance") return a.print ? (s.inf >= 3 ? 0 : 5) : 3;
  if (t.kind == "pay") return a.pay ? 6 : a.refuse ? (s.unrest[t.z] ? 1 : 4) : 2;
  if (t.kind == "intercept") return sp(s, a.x) - (t.ctx.b.n + t.ctx.b.g + t.ctx.b.u);
  if (t.kind == "retreat") return worth(s, h, j) - sp(s, j) * 0.3;
  if (t.kind == "loss") return -Math.abs(a.g - 1);
  if (t.kind == "dip") return a.gold && s.sw[1] > 15 ? 5 : 1;
  if (t.kind == "first") return a.first == h ? 5 : 0;
  return i ? worth(s, h, i) - sp(s, i) * 0.18 : a.id ? 5 : 1;
}

function ranked(s, rand, noise = 0) {
  let t = s.q[0],
    h = t.h;
  let ctx = h == 1 ? kmtContext(s) : null;
  return legalActions(s)
    .map((a) => ({ a, v: priority(s, a, t, h, ctx) + noise * rand() }))
    .sort((a, b) => b.v - a.v);
}

function sample(view, h, random) {
  let s = structuredClone(view);
  s.seed = (random() * 4294967296) >>> 0;
  if (s.cup?.[4]) s.cup[4] = s.cup[4].filter((x) => x && x != "?" && L[x.slice(0, 3)]);
  let shown = new Set([...s.hand[h], ...s.removed, ...s.discard, ...s.active]);
  let cards = Object.keys(C).filter(
      (id) => C[id].oc && ["S", " EWC"[s.sc]].includes(id[0]) && !shown.has(id),
    ),
    shuffle = (a) => {
      for (let i = a.length - 1; i > 0; i--) {
        let j = Math.floor(random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    };
  shuffle(cards);
  let announced = s.start?.[3 - h];
  if (announced && cards.includes(announced)) {
    cards.splice(cards.indexOf(announced), 1);
    cards.unshift(announced);
  }
  s.hand[3 - h] = cards.splice(0, s.hand[3 - h].length);
  s.deck = cards;
  if (s.sc == 2) {
    let pool = shuffle(Array.from({ length: 29 }, (_, i) => "J" + String(i + 1).padStart(2, "0")));
    s.ai = pool.slice(0, s.ai.length);
  }
  if (s.sc == 1) s.ai = shuffle(Object.keys(C).filter((x) => x.startsWith("WA"))).slice(0, s.ai.length);
  return s;
}

function dedupeChoices(rows, limit = 16) {
  let seen = new Set();
  return rows
    .filter(({ a }) => {
      let k =
        a.act == "go"
          ? `go-${a.i}-${a.m || 0}`
          : a.act == "event"
            ? `ev-${a.id}`
            : a.act == "dip"
              ? `dip-${a.z}`
              : ["rebel", "spy", "purge", "build"].includes(a.act)
                ? `${a.act}-${a.i}`
                : a.act
                  ? `${a.act}-${C[a.id]?.oc || 0}`
                  : a.index;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .slice(0, limit);
}

// Helper: roll out one KMT action on a SHARED determinized world (Common Random Numbers!)
function rolloutKmt(world, act, maxSteps, includeReply = false) {
  let trial = structuredClone(world),
    old2 = trial.paid[2],
    turn0 = trial.t,
    r = (trial.seed ^ 0x9e3779b9) >>> 0,
    rand = () => (r = (Math.imul(r, 1664525) + 1013904223) >>> 0) / 4294967296;
  applyAction(trial, act, true);
  let vAfterKmt = null;
  for (let step = 0; step < maxSteps && !trial.end; step++) {
    let nq = trial.q[0];
    if (trial.t != turn0) break;
    if (!includeReply) {
      if (trial.paid[2] > old2) break;
      if (nq.h != 1 && (nq.k == "play" || nq.k == "redeploy" || nq.k == "bid" || nq.k == "cup")) break;
    } else {
      if (vAfterKmt === null && nq.h != 1 && (nq.k == "play" || nq.k == "redeploy" || nq.k == "bid" || nq.k == "cup")) {
        vAfterKmt = kmtEvaluate(trial);
      }
      if (trial.paid[2] > old2 && nq.k == "play" && nq.h == 1) break;
    }
    let nextA = ranked(trial, rand, 0)[0]?.a;
    if (!nextA) break;
    applyAction(trial, nextA, true);
  }
  let vEnd = kmtEvaluate(trial);
  return includeReply && vAfterKmt !== null ? vAfterKmt * 0.65 + vEnd * 0.35 : vEnd;
}

function recordAudit(audit, list, chosen, method, scoreKey = "v") {
  if (!audit) return;
  const sorted = [...list].sort((a, b) => (b[scoreKey] ?? b.v ?? -Infinity) - (a[scoreKey] ?? a.v ?? -Infinity));
  const round2 = (x) => (Number.isFinite(x) ? Math.round(x * 100) / 100 : null);
  audit.method = method;
  audit.candidates = sorted.slice(0, 8).map((row) => ({
    index: row.a.index,
    label: row.a.label,
    act: row.a.act || null,
    cmd: row.a.cmd || null,
    card_id: row.a.id || null,
    target: row.a.j || row.a.i || 0,
    raw: round2(row.v),
    score: round2(row[scoreKey] ?? row.v),
    selected: row.a.index === chosen.index,
  }));
  if (sorted.length <= 1) audit.reason = "唯一合法選項";
  else {
    const top = sorted.find((r) => r.a.index === chosen.index) || sorted[0];
    const runner = sorted.find((r) => r.a.index !== chosen.index);
    const s0 = top[scoreKey] ?? top.v;
    const s1 = runner ? runner[scoreKey] ?? runner.v : NaN;
    const margin = Number.isFinite(s0) && Number.isFinite(s1) ? (s0 - s1).toFixed(2) : null;
    audit.reason = method + (margin !== null ? " 評分最高（領先次選 " + margin + "）" : " 評分最高");
  }
}

export function chooseAIAction(s, ms = 0, progress, audit = null) {
  let h = s.q[0].h,
    r = (s.serial * 521 + 101 * h + s.t * 659 + s.sc * 7) >>> 0,
    random = () => (r = (Math.imul(r, 1664525) + 1013904223) >>> 0) / 4294967296;
  if (s.q[0]?.kind == "ijaFork") {
    let opts = legalActions(s);
    let picked = opts[Math.floor(random() * opts.length)];
    if (audit) {
      audit.method = "random_fork";
      audit.candidates = opts.map((a) => ({
        index: a.index,
        label: a.label,
        act: null,
        cmd: null,
        card_id: null,
        target: a.v || a.i || 0,
        raw: null,
        score: null,
        selected: a.index === picked.index,
      }));
      audit.reason = "日軍交錯分叉路口依規則隨機擇路";
    }
    return picked;
  }
  let view = s.sim ? s : getPlayerView(s, h),
    rows = ranked(view, random, ms ? 0 : h == 1 ? 0.02 : 0.4);
  if (rows.length == 1) {
    recordAudit(audit, rows, rows[0].a, "forced", "v");
    return rows[0].a;
  }

  // Common-Random-Numbers (CRN) full-battle-resolving lookahead for KMT even in ms == 0 mode!
  if (!ms) {
    if (h == 1 && !s.sim) {
      let qk = view.q[0].k;
      if (qk == "play" || qk == "campaign") {
        let limit = view.sc == 2 && view.perm.surrendered ? 12 : 9;
        let cands = dedupeChoices(rows, limit);
        for (let actType of ["lower", "purge", "event", "pc", "build"]) {
          let found = rows.find((x) => x.a.act == actType && x.v > 10);
          if (found && !cands.includes(found)) cands.push(found);
        }
        let base = kmtEvaluate(view);
        let maxSteps = view.sc == 2 && view.perm.surrendered ? 22 : 18;
        // Generate 2 SHARED worlds so every candidate faces identical dice & cards (CRN variance reduction!)
        let worlds = [sample(view, 1, random), sample(view, 1, random)];
        // In Sc3, evaluate 1-ply + opponent counter-attack (2-ply CRN!) so KMT anticipates CCP traps & Yangtze threats!
        let checkReply = view.sc == 3 && qk == "play";
        let bestA = cands[0].a,
          bestV = -Infinity;
        for (let ci = 0; ci < cands.length; ci++) {
          let row = cands[ci];
          let reps = row.a.act == "go" || row.a.act == "event" || qk == "campaign" ? 2 : 1;
          let sum = 0;
          for (let rep = 0; rep < reps; rep++) {
            sum += rolloutKmt(worlds[rep], row.a, checkReply && ci < 4 ? 22 : maxSteps, checkReply && ci < 4) - base;
          }
          let scVal = sum / reps + row.v * 0.28;
          row.score = scVal;
          if (scVal > bestV) {
            bestV = scVal;
            bestA = row.a;
          }
        }
        recordAudit(audit, cands, bestA, "CRN前瞻", "score");
        return bestA;
      }
      if (qk == "march" && view.q[0].mp >= 1) {
        let cands = rows.slice(0, 4);
        let base = kmtEvaluate(view);
        let worlds = [sample(view, 1, random), sample(view, 1, random)];
        let bestA = cands[0].a,
          bestV = -Infinity;
        for (let row of cands) {
          let reps = row.a.en ? 2 : 1;
          let sum = 0;
          for (let rep = 0; rep < reps; rep++) sum += rolloutKmt(worlds[rep], row.a, 12, false) - base;
          let scVal = sum / reps + row.v * 0.25;
          row.score = scVal;
          if (scVal > bestV) {
            bestV = scVal;
            bestA = row.a;
          }
        }
        recordAudit(audit, cands, bestA, "CRN行軍", "score");
        return bestA;
      }
    }
    recordAudit(audit, rows, rows[0].a, "直覺評分", "v");
    return rows[0].a;
  }

  // ==================== DEEP THINKING MCTS (ms > 0) ====================
  // For KMT (h == 1): Paired Common-Random-Numbers (CRN) Dual-Horizon MCTS!
  if (h == 1) {
    let qk = view.q[0].k;
    let limit = qk == "play" || qk == "campaign" ? 11 : qk == "march" ? 6 : 8;
    let choices = dedupeChoices(rows, limit);
    if (qk == "play") {
      for (let actType of ["lower", "purge", "event", "pc", "build"]) {
        let found = rows.find((x) => x.a.act == actType && x.v > 10);
        if (found && !choices.includes(found)) choices.push(found);
      }
    }
    let best = choices[0].a,
      bestScore = -Infinity,
      deadline = performance.now() + ms,
      n = 0,
      base = kmtEvaluate(view),
      maxSteps = qk == "play" || qk == "campaign" ? 26 : 16,
      includeReply = qk == "play" || qk == "campaign";
    do {
      // One SHARED determinized world per iteration eliminates hidden-card & IJA-flip variance across choices!
      let world = sample(view, 1, random);
      for (let row of choices) {
        let v = rolloutKmt(world, row.a, maxSteps, includeReply) - base;
        row.total = (row.total || 0) + v;
        row.n = (row.n || 0) + 1;
        row.score = row.total / row.n + row.v * 0.24;
        n++;
        if (performance.now() >= deadline) break;
      }
      choices.sort((a, b) => (b.score ?? -Infinity) - (a.score ?? -Infinity));
      best = choices[0].a;
      bestScore = choices[0].score;
      if (choices.length > 4 && n >= choices.length * 3)
        choices = choices.slice(0, Math.max(4, Math.ceil(choices.length * 0.7)));
      progress?.(best.index, n);
    } while (performance.now() < deadline && bestScore < 99000);
    recordAudit(audit, choices, best, "CRN-MCTS", "score");
    return best;
  }

  // Standard MCTS for CCP (h == 2)
  let choices = dedupeChoices(rows, 16);
  for (let row of rows.slice(0, 10)) if (!choices.includes(row)) choices.push(row);
  let best = rows[0].a,
    bestScore = -Infinity,
    deadline = performance.now() + ms,
    n = 0,
    base = evaluate(view, h);
  do {
    for (let row of choices) {
      let trial = sample(view, h, random),
        old = trial.paid[3 - h];
      applyAction(trial, row.a, true);
      for (let step = 0; step < 24 && !trial.end; step++) {
        if (trial.paid[3 - h] > old && trial.q[0].k == "play") break;
        let a = ranked(trial, random, 0.8)[0]?.a;
        if (!a) break;
        applyAction(trial, a, true);
      }
      let v = evaluate(trial, h) - base;
      row.total = (row.total || 0) + v;
      row.n = (row.n || 0) + 1;
      row.score = row.total / row.n + row.v * 0.36;
      n++;
      if (performance.now() >= deadline) break;
    }
    choices.sort((a, b) => (b.score ?? -Infinity) - (a.score ?? -Infinity));
    best = choices[0].a;
    bestScore = choices[0].score;
    if (choices.length > 5 && n > choices.length * 4)
      choices = choices.slice(0, Math.max(5, Math.ceil(choices.length * 0.75)));
    progress?.(best.index, n);
  } while (performance.now() < deadline && bestScore < 99000);
  recordAudit(audit, choices, best, "MCTS", "score");
  return best;
}
