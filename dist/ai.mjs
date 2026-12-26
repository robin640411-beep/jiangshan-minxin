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
  adj,
  rail,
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
  canAir,
} from "./engine.mjs";

const objective = [41, 42, 56, 69, 86, 17, 2, 76, 63, 10, 30, 78, 34, 26, 61, 22, 51],
  coreCities = [41, 42, 56, 86, 69],
  capitals = [2, 10, 17, 22, 26, 34, 41, 44, 48, 56, 61, 59, 69, 70, 78, 84],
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

function liveProvinces(s) {
  const cnt1 = new Uint8Array(16),
    cnt2 = new Uint8Array(16),
    cnt3 = new Uint8Array(16);
  for (let i of ids) {
    const z = area(i),
      o = pc(s, i);
    if (o == 1 || (s.sc == 1 && o == 4 && s.stance[Z(i)] == 1)) cnt1[z]++;
    else if (o == 2) cnt2[z]++;
    else if (o == 3) cnt3[z]++;
  }
  let lp1 = 0,
    lp2 = 0,
    lp3 = 0,
    prog1 = 0,
    prog2 = 0,
    swPend1 = 0,
    swPend2 = 0;
  const kmtHalf = s.sc == 2 && !s.perm.surrendered;
  for (let z = 0; z < 16; z++) {
    const th = P[z].control_threshold,
      sw = P[z].sw_value,
      neLock = s.sc == 2 && !s.perm.surrendered && z <= 1;
    let own = cnt1[z] >= th ? 1 : cnt2[z] >= th ? 2 : cnt3[z] >= th ? 3 : 0;
    if (neLock && (own == 1 || own == 2)) own = 0;
    if (own == 1) lp1++;
    else if (own == 2) lp2++;
    else if (own == 3) lp3++;
    if (own != 1 && cnt1[z] > 0 && !neLock) prog1 += (cnt1[z] / th) * (sw * 0.45 + 4.5);
    if (own != 2 && cnt2[z] > 0 && !neLock) prog2 += (cnt2[z] / th) * (sw * 0.45 + 4.5);
    if (own != s.p[z]) {
      if (s.p[z] == 1) swPend1 -= kmtHalf ? Math.ceil(sw / 2) : sw;
      if (own == 1) swPend1 += kmtHalf ? Math.ceil(sw / 2) : sw;
      if (s.p[z] == 2) swPend2 -= sw;
      if (own == 2) swPend2 += sw;
    }
  }
  const sw1 = Math.max(0, Math.min(120, s.sw[1] + swPend1)),
    sw2 = Math.max(0, Math.min(120, s.sw[2] + swPend2));
  return { lp1, lp2, lp3, prog1, prog2, sw1, sw2 };
}

function isSc2UfProtected(s, h, x) {
  if (h > 2 || s.sc != 2 || s.perm.surrendered) return false;
  if (Z(x) == 0 || s.f[x] == 3 - h) return true;
  if (!s.f[x] && s.p[area(x)] == 3 - h) {
    if (s.perm["jp" + x]) return false;
    if (N[x].base_area && ![0, 6, 7].includes(Z(x)) && P[area(x)].nodes.some((k) => s.perm["jp" + k])) return false;
    return true;
  }
  return false;
}

function multiFlagPcValues(s, h, flippable, prov) {
  // Compute cumulative value for 1, 2, or 3 flags accounting for multi-flag single-card province completions!
  const cOwn = prov.map((pr) => (h == 1 ? pr.c1 : pr.c2));
  const curOwn = prov.map((pr) => pr.cur);
  const pool = [...flippable];
  const out = [0, 0, 0, 0];
  let total = 0;
  for (let step = 1; step <= 3 && pool.length; step++) {
    let bestIdx = 0,
      bestVal = -Infinity;
    for (let idx = 0; idx < pool.length; idx++) {
      const x = pool[idx],
        z = area(x),
        pr = prov[z],
        curNode = pc(s, x);
      let v = N[x].base_area ? (curNode == 3 - h ? 18 : 8) : 2;
      if (curOwn[z] != h) {
        const rem = pr.th - cOwn[z];
        if (rem <= 1) v += pr.sw * 2.5 + (s.sc == 1 ? 28 : s.sc == 2 ? 25 : 24);
        else if (rem == 2) v += pr.sw * 1.35 + (s.sc == 3 ? 12 : 9);
        else if (rem == 3) v += pr.sw * 0.8 + (s.sc == 3 ? 7 : 4);
      }
      if (curNode == 3 - h && curOwn[z] == 3 - h && (h == 1 ? pr.c2 : pr.c1) <= pr.th) {
        v += pr.sw * 2.2 + 18;
      }
      if (v > bestVal) {
        bestVal = v;
        bestIdx = idx;
      }
    }
    const chosen = pool.splice(bestIdx, 1)[0],
      cz = area(chosen);
    cOwn[cz]++;
    if (cOwn[cz] >= prov[cz].th) curOwn[cz] = h;
    total += bestVal;
    out[step] = total;
  }
  for (let step = 1; step <= 3; step++) if (!out[step]) out[step] = out[step - 1];
  return out;
}

function buildProvSummary(s) {
  return P.map((p, z) => {
    let c1 = 0,
      c2 = 0,
      c3 = 0;
    for (let i of p.nodes) {
      let own = pc(s, i);
      if (s.sc == 1 && own == 4 && s.stance[Z(i)] == 1) c1++;
      else if (own == 1) c1++;
      else if (own == 2) c2++;
      else if (own == 3) c3++;
    }
    return { c1, c2, c3, th: p.control_threshold, sw: p.sw_value, cur: s.p[z] };
  });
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

function cardOcTax(s, h, id, act, m) {
  const c = C[id];
  const ownSide = h == 1 ? "KMT" : "CCP";
  let tax = c.oc * 1.35;
  if (c.category.includes("campaign")) {
    tax += 6.0;
    if (s.sc == 2 && s.t == 8 && !s.perm.surrendered) {
      let campCnt = s.hand[h].filter((x) => C[x]?.category.includes("campaign")).length;
      if (campCnt <= 1) tax += 16;
    }
  } else if (c.category == "persistent") tax += 7.5;
  else if (c.category == "interrupt") tax += 2.2;
  else if (c.side == ownSide) tax += 2.2;
  if (c.side != "NEUTRAL" && c.side != ownSide) tax -= h == 1 ? 3.5 : 2.8;
  if (h == 1 && ["W06", "E02", "E05", "W02", "C07"].includes(id)) tax -= 5.5;
  if (h == 2 && ["E03", "E04", "W03"].includes(id) && act != "event") tax -= 2.0;
  if (h == 1 && id == "C19" && s.t >= 10) tax += 60;
  if (h == 1 && id == "S30" && act != "event") tax += 10;
  if (h == 1 && ["C14", "C09", "C21", "E07", "E08", "E19", "W10", "W12"].includes(id) && act != "event") tax += 8;
  if (act == "go" && m && c.oc > m) tax += (c.oc - m) * 3.5;
  return tax;
}

// ============================================================================
// FACTION 1: KMT STRATEGIC INTELLIGENCE (正面國防 · 空間換時間 · 控損耗 · 海空受降)
// ============================================================================

function kmtProvinceSwing(s, ctx, i) {
  const z = area(i),
    pr = ctx.prov[z],
    curNode = pc(s, i);
  if (curNode == 1) return 0;
  if (s.sc == 2 && !s.perm.surrendered && z <= 1) return 0;
  const lateSc2 = s.sc == 2 && s.t >= 6 ? 6 : 0;
  let val = 0;
  if (pr.cur != 1) {
    if (pr.c1 + 1 >= pr.th) val += pr.sw * 2.4 + (s.sc == 1 ? 26 : s.sc == 2 ? 22 + lateSc2 : 22);
    else if (pr.c1 + 2 == pr.th) val += pr.sw * 1.0 + (s.sc == 1 ? 10 : s.sc == 2 ? 7.5 + lateSc2 * 0.5 : 8);
    else if (pr.c1 + 3 == pr.th) val += pr.sw * 0.35 + (s.sc == 1 ? 3 : 0);
  }
  if (curNode == 2 && pr.cur == 2 && pr.c2 <= pr.th) {
    val += pr.sw * 2.4 + (s.sc == 1 ? 32 : s.sc == 2 ? 22 : 14);
  } else if (curNode == 2 && pr.cur != 2 && pr.c2 + 1 >= pr.th) {
    val += pr.sw * 1.3 + (s.sc == 1 ? 18 : 5);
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
  if (i == s.cap[1]) n += s.sc == 3 ? 36 : 22;
  if (i == s.cap[2] && s.sc != 2) n += 24;
  if (s.sc == 1) {
    if (N[i].base_area && pc(s, i) == 2) n += 26;
    else if (N[i].base_area) n += 5;
    if (s.b[i].s == 2) n += 14 + Math.min(sp(s, i), 5);
  } else if (s.sc == 2) {
    if ([78, 86].includes(i)) n += 28;
    if (i == 90) n += 16;
    if (kmtSc2VpCities.includes(i)) n += 26;
    if (s.perm.surrendered && ccpSc2VpCities.includes(i)) n += 18;
    if (s.t >= 7 && surrenderCities.includes(i)) n += 16;
    if (s.b[i].s == 5) n += 66;
  } else if (s.sc == 3) {
    if (yangtzeCore.includes(i)) n += 28;
    if ([30, 17, 10, 69, 86, 51].includes(i)) n += 10;
    if (s.spy[i]) n += 10;
  }
  if (pc(s, i) != 1) n += kmtProvinceSwing(s, ctx, i) * 0.6;
  return n;
}

function kmtContext(s, needTargets = true, isPlay = false) {
  const prov = buildProvSummary(s);
  const sup1 = supply(s, 1);
  const sup2 = s.sc == 1 && needTargets ? supply(s, 2) : null;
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
  const majorInHand = isPlay ? s.hand[1].filter((id) => C[id]?.category == "major_campaign").length : 0;
  const ctx = {
    prov,
    sup1,
    sup2,
    adjEnSp,
    nearEnSp,
    majorInHand,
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
    puppetAirTargets: [],
    puppetSeaTargets: [],
    puppetRiverTargets: [],
    pcValues: null,
  };

  if (isPlay) {
    let flippable = ids.filter(
      (x) =>
        s.f[x] != 1 &&
        !isSc2UfProtected(s, 1, x) &&
        ((s.b[x].s == 1 && s.b[x].a > 0 && sup1.has(x)) ||
          (!pc(s, x) && !s.b[x].s && land[x].some((y) => s.b[y].s == 1 && s.b[y].a > 0 && sup1.has(y)))),
    );
    ctx.pcValues = multiFlagPcValues(s, 1, flippable, prov);
  }

  if (!needTargets) return ctx;

  if (s.sc == 2 && s.perm.surrendered) {
    for (let x of ids) {
      if (s.b[x].s == 5) {
        if (N[x].airport && x != s.temp.closed) ctx.puppetAirTargets.push(x);
        if (N[x].port) ctx.puppetSeaTargets.push(x);
        if (N[x].yangtze_port) ctx.puppetRiverTargets.push(x);
      }
    }
  }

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
        const w = 38 + (isSupBase ? (s.t >= 6 ? 64 : 44) : N[x].base_area ? 30 : 0) + swing * 1.25;
        targets.push({ node: x, weight: w, needSp: 1, kind: "flip" });
      } else if (swing >= 7 && !isEnemyAt(s, 1, x)) {
        targets.push({ node: x, weight: 20 + swing * 1.2, needSp: 1, kind: "flip" });
      }
    } else if (s.sc == 2) {
      const isKmtVp = kmtSc2VpCities.includes(x);
      const isCcpVp = ccpSc2VpCities.includes(x);
      if (s.perm.surrendered) {
        if (b.s == 5) {
          const w = 96 + (isKmtVp ? 80 : isCcpVp ? 54 : 24) + swing * 1.9;
          targets.push({ node: x, weight: w, needSp: 1, kind: "surrender" });
        } else if (own != 1 && !b.s && (isKmtVp || isCcpVp || swing >= 5)) {
          targets.push({
            node: x,
            weight: 34 + (isKmtVp ? 56 : isCcpVp ? 36 : 0) + swing * 1.6,
            needSp: 1,
            kind: "flip",
          });
        }
      } else {
        if (Z(x) == 0) continue;
        // Frontline defense only where enemy actually threatens within 2 hexes!
        if (own == 1 && (x == s.cap[1] || [78, 86, 56, 61, 41, 69].includes(x)) && nearEnSp[x] > 0) {
          if (sp(s, x) < Math.min(9, Math.max(6, adjEnSp[x] + 1))) {
            targets.push({
              node: x,
              weight: [78, 86].includes(x) ? 58 : [56, 61].includes(x) ? 46 : 36,
              needSp: 1,
              kind: "defend",
            });
          }
        }
        if (b.s == 3) {
          const esp = sp(s, x);
          const lateBoost = s.t >= 6 ? 22 : s.t == 5 || s.perm.J28 ? 14 : 0;
          if (esp <= (s.t >= 6 ? 8 : s.t >= 4 ? 5 : 3)) {
            const w =
              18 +
              lateBoost +
              (isKmtVp ? 38 : 0) +
              (surrenderCities.includes(x) && s.t >= 6 ? 16 : 0) +
              swing * 1.25;
            targets.push({ node: x, weight: w, needSp: Math.max(5, Math.ceil(esp * (s.t <= 3 ? 1.6 : 1.35))), kind: "ija" });
          }
        }
        const ufBlocked = isSc2UfProtected(s, 1, x);
        if (!b.s && own != 1 && !ufBlocked && (isKmtVp || (isCcpVp && s.perm["jp" + x]) || swing >= 5)) {
          targets.push({
            node: x,
            weight: 18 + (isKmtVp ? 40 : isCcpVp ? 22 : 0) + swing * 1.4,
            needSp: 1,
            kind: "flip",
          });
        }
        if (s.t >= 7 && (surrenderCities.includes(x) || isKmtVp) && own == 3) {
          targets.push({
            node: x,
            weight: isKmtVp ? 48 : 20,
            needSp: 2,
            kind: "stage",
          });
        }
      }
    } else {
      if (own == 1 && (x == s.cap[1] || yangtzeCore.includes(x)) && nearEnSp[x] > 0 && sp(s, x) < 12) {
        targets.push({ node: x, weight: 64, needSp: 1, kind: "defend" });
      }
      // Sc3 Evacuation / Consolidation ports for cut-off northern KMT armies!
      if (own == 1 && N[x].port && [12, 19, 28, 42].includes(x) && sup1.has(x)) {
        targets.push({ node: x, weight: 28, needSp: 1, kind: "port_link" });
      }
      if (b.s == 2) {
        const esp = sp(s, x);
        const w =
          20 +
          (b.l.includes("C01") ? 24 : 0) +
          (yangtzeCore.includes(x) ? 62 : 0) +
          (x == s.cap[2] ? 18 : 0) +
          ([30, 17, 10, 69, 34, 26, 59, 61, 38, 39, 40].includes(x) ? 14 : 0) +
          swing * 1.05;
        targets.push({ node: x, weight: w, needSp: Math.max(4, Math.ceil(esp * 1.35)), kind: "hunt" });
      } else if (!b.s && own != 1 && (yangtzeCore.includes(x) || swing >= 6)) {
        targets.push({
          node: x,
          weight: 16 + (yangtzeCore.includes(x) ? 48 : 0) + swing * 1.25,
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

function isMustHoldGarrison(s, ctx, i) {
  const n = sp(s, i);
  if (s.sc == 3) {
    if (i == 51 && n <= 2) return true;
    if ((i == s.cap[1] || yangtzeCore.includes(i)) && ctx.adjEnSp[i] > 0 && n <= Math.max(7, ctx.adjEnSp[i] + 2))
      return true;
    if (i == 41 && ctx.nearEnSp[41] > 0 && n <= 5) return true;
    // Keep Xi'an (78), Xuzhou (30), Beiping (17), Shenyang (10) from walking out into encirclement traps when CCP is adjacent/nearby!
    if ([78, 30, 17, 10].includes(i) && ctx.nearEnSp[i] > 0 && n <= Math.max(6, ctx.adjEnSp[i] + 1)) return true;
  } else if (s.sc == 2 && !s.perm.surrendered) {
    if ((i == 78 || i == 86 || i == s.cap[1]) && (ctx.adjEnSp[i] > 0 ? n <= Math.max(6, ctx.adjEnSp[i] + 1) : ctx.nearEnSp[i] > 0 && n <= 4))
      return true;
    if ([56, 61, 41, 69].includes(i) && ctx.adjEnSp[i] > 0 && n <= Math.min(8, ctx.adjEnSp[i] + 1)) return true;
  } else if (s.sc == 1) {
    if (
      i == s.cap[1] &&
      (ctx.adjEnSp[i] > 0 ? n <= Math.max(5, ctx.adjEnSp[i] + 1) : ctx.nearEnSp[i] > 0 && n <= 4)
    )
      return true;
  }
  return false;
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
  if (s.sc == 2 && s.t == 8 && !s.perm.surrendered && c.category.includes("campaign")) {
    let campInHand = s.hand[1].filter((x) => C[x]?.category.includes("campaign")).length;
    if (campInHand <= 1 && s.paid[1] < 6) return -28;
  }
  if (s.sc == 2 && s.perm.surrendered && c.category == "major_campaign") return 135;
  if (s.sc == 2 && s.perm.surrendered && c.category == "minor_campaign") return 102;

  const sc1Power = {
    E08: 54, E07: 52, E12: 46, E10: 44, E19: 46, E18: 42, E15: 42, E13: 40,
    E16: 38, E20: 44, E23: 36, E21: 35, E09: 38, E11: 58, E03: 34, E04: 46, E17: 30, E22: 28,
  };
  const sc2Power = {
    W01: 66, W10: 64, W14: s.inf >= 1 ? 58 : 42, W24: 60, W12: 58, W11: 54,
    W17: 54, W23: s.perm.burma ? 58 : 48, W19: 38, W13: 38, W03: 36, W05: 38, W04: 22,
  };
  const swLow = s.sc == 3 && s.sw[1] < 55 ? 20 : 0;
  const sc3Power = {
    C19: canTaiwanEvacWin(s)
      ? ctx.p1 >= 8 && [41, 42, 56].every((x) => pc(s, x) == 1) ? 45 : 520
      : s.t >= 10 && s.r >= 5 ? 65 : 22,
    C14: s.inf >= 3 ? 78 : s.inf == 2 ? 56 : 30,
    C09: 60 + swLow,
    C22: Object.keys(s.spy).length ? 56 : 30,
    C02: 52 + swLow, C21: 52 + swLow,
    C06: Object.keys(s.spy).length ? 46 : 34,
    C13: 48, C08: 44, C05: 44 + swLow, C10: 42 + swLow, C11: 42 + swLow, C12: 44 + swLow,
    C15: 38, C03: 34, C04: 32, C24: 32, C23: 30, C18: s.sw[1] < 35 ? 32 : 8,
  };
  const map = s.sc == 1 ? sc1Power : s.sc == 2 ? sc2Power : sc3Power;
  if (map[id] !== undefined) return map[id];
  const polUrgent = s.pol >= 2 ? 10 : 0;
  if (id == "S30") return (s.sc == 2 ? 54 : 52) + swLow + polUrgent;
  if (id == "S19" || id == "S20") return 34;
  if (id == "S26") return (s.sc == 3 && Object.keys(s.spy).length ? 48 : s.sc == 2 ? 38 : 36) + polUrgent;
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
  const { red, town } = scores(s);
  const { lp1, lp2, lp3, prog1, prog2, sw1, sw2 } = liveProvinces(s);
  const p = [0, lp1, lp2];
  const pol1 = Math.max(0, -s.pol),
    pol2 = Math.max(0, s.pol);
  const val =
    s.sc == 1
      ? [0, sw1 + lp1 * 5 + pol1 * 3, sw2 + lp2 * 5 + pol2 * 3]
      : s.sc == 2
        ? [
            0,
            Math.floor(sw1 / 10) + pol1 * 2 + lp1 * 4 + town(kmtSc2VpCities, 1) * 3 - Math.max(s.inf - 3, 0) * 4,
            Math.floor(sw2 / 10) + pol2 * 2 + lp2 * 5 + town(ccpSc2VpCities, 2) * 3 + Math.min(10, Math.floor(red / 10) * 2),
          ]
        : [
            0,
            lp1 + Math.floor(Math.max(0, sw1 - sw2) / 20) + +(pol1 >= 3),
            lp2 + Math.floor(Math.max(0, sw2 - sw1) / 20) + +(pol2 >= 3),
          ];
  const sup1 = supply(s, 1),
    sup2 = supply(s, 2);
  let score = (prog1 - prog2 * 0.85);

  if (s.sc == 1) {
    score += (sw1 - sw2) * 1.25;
    score += p[1] * 22 - p[2] * 34;
    score += -s.pol * 16;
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
    score -= (ccpBases * 18 + ccpSupBases * 15 + red * 6.5 + ccpSpaces * 2.5) * lateMult;
    if (red < 14) score += (14 - red) * 18 + 90;
    if (p[2] < 2 && !(p[2] >= 1 && ccpSupBases >= 3)) score += 185;
    if (p[2] >= 2) score -= (p[2] - 1) * 85;
    if (p[1] < 8) score += p[1] * 16;
    if (p[1] >= 8 && sw1 >= 70 && p[2] < 2) score += 260;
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
    // Sc2 KMT Doctrine: Live VP alignment + Burma/Kunming lifeline + Attrition discipline + J30 air/sea staging!
    score += (val[1] - val[2]) * 12.5;
    score += sw1 * 1.1 - sw2 * 0.85;
    score += p[1] * 18 - p[2] * 17;
    score += -s.pol * 13.5;
    score -= s.inf * 9 + Math.max(0, s.inf - 2) * 32 + Math.max(0, s.inf - 3) * 88;
    if (pc(s, 90) == 1) score += 26;
    for (let c of kmtSc2VpCities) score += pc(s, c) == 1 ? 24 : pc(s, c) == 3 ? -5 : s.b[c].s == 5 ? -2 : -12;
    if (s.t >= 7 && !s.perm.surrendered) {
      for (let i of ids) {
        const b = s.b[i];
        if (b.s == 1 && (b.n + b.g) >= 2 && sup1.has(i)) {
          let nearVp = Math.min(...kmtSc2VpCities.map((c) => distance[i][c]));
          if (nearVp <= 2) score += 10 - nearVp * 3;
          if (N[i].airport || N[i].port) score += 5;
        }
      }
    }
    const ijaP = lp3;
    score -= ijaP * (ijaP >= 7 ? 50 : ijaP >= 5 ? 18 : 10);
    if (pc(s, 78) == 3) score -= 135;
    if (pc(s, 86) == 3) score -= 150;
    if (land[78].some((j) => s.b[j].s == 3 && sp(s, j) >= 3)) score -= 42;
    if (land[86].some((j) => s.b[j].s == 3 && sp(s, j) >= 3)) score -= 48;
    if (pc(s, 78) == 3 && pc(s, 86) == 3) score -= 900;
  } else {
    score += (val[1] - val[2]) * 18;
    score += sw1 * 3.2 - sw2 * 0.55;
    if (sw1 <= 0) score -= 2500;
    else if (sw1 < 45) score -= (45 - sw1) * 12.5;
    score += p[1] * 16 - p[2] * 14;
    if (p[1] >= 7 && town([41, 42, 56], 1) >= 2 && !town([41, 42], 2)) score += 95;
    score += -s.pol * 13.5;
    score -= Math.max(0, s.inf - 2) * 22 + Math.max(0, s.inf - 3) * 75;
    for (let c of yangtzeCore) score += pc(s, c) == 1 ? 42 : -54;
    if (town([41, 42], 2)) score -= 90;
    score -= Object.keys(s.spy).length * 14;
    if (s.t >= 10 && (s.hand[1].includes("C19") || s.perm.C19) && pc(s, 51) == 1 && s.fleet > 0) {
      let twBlue = (s.b[51].s == 1 ? s.b[51].n : 0) + (s.perm.C19 ? 0 : 3);
      let bestPortBlue = 0;
      for (let j of ids)
        if (j != 51 && s.b[j].s == 1) bestPortBlue = Math.max(bestPortBlue, Math.min(evacMaxBlue(s, j), s.b[j].n));
      let projTw = Math.min(8, twBlue + bestPortBlue);
      let urgency = town([41, 42], 2) || p[1] < 6 ? 2.2 : 1.0;
      score += projTw * 9 * urgency;
      if (sw1 >= 25 && s.inf < 5 && twBlue + bestPortBlue >= 8) score += 95 * urgency;
    }
  }

  score += s.air * 4.8 + s.dare * (s.sc == 2 ? 3.8 : 2.5) + s.hand[1].length * 2.5 - s.hand[2].length * 1.8;
  for (let i of ids) {
    const b = s.b[i];
    if (b.s == 1) {
      const stack = sp(s, i);
      let spVal =
        b.n * (s.sc == 2 ? 2.6 : 2.3) +
        b.g * 1.25 +
        (b.e > 0 ? 5.5 : 0) +
        (b.a ? 10 : 0) +
        b.l.length * 1.1 +
        (s.fort[i] || 0) * 5;
      if (s.sc != 2 && b.a && stack >= 8) spVal += Math.min(stack - 7, 6) * 1.8;
      // Sc2 Attrition Discipline: penalize unthreatened rear over-stacking (>=7 SP burns 2 SP/turn!)
      if (s.sc == 2 && !s.perm.surrendered) {
        const hasNearEn = hasAdjEnemy(s, 1, i) || land[i].some((j) => hasAdjEnemy(s, 1, j));
        if (!hasNearEn) {
          const zeroCap = coreCities.includes(i) ? 3 : 2;
          if (stack >= 7) spVal -= (stack - 6) * 5.2;
          else if (!b.a && stack > zeroCap) spVal -= (stack - zeroCap) * 1.6;
        }
      }
      score += spVal;
      if (!sup1.has(i)) score -= stack * (s.sc == 3 ? 5.5 : 3.0) + (b.a ? (s.sc == 3 ? 34 : 16) : 0);
      if (s.sc == 3 && b.a && stack <= 6) {
        const nearDanger = hasAdjEnemy(s, 1, i) || land[i].some((j) => hasAdjEnemy(s, 1, j));
        if (nearDanger) score -= (7 - stack) * 18;
      }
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
    s.sc == 3 ? [41, 42, 56, s.cap[1]] : s.sc == 2 ? [78, 86, 56, s.cap[1]] : [s.cap[1]];
  for (let c of new Set(criticalCities)) {
    if (!c || pc(s, c) != 1) continue;
    let threat = land[c].reduce((sum, j) => sum + (isEnemyAt(s, 1, j) ? sp(s, j) : 0), 0);
    let minGar = s.sc == 3 && yangtzeCore.includes(c) ? Math.max(6, threat + 2) : Math.min(9, Math.max(5, threat));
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
        let base = s.inf >= 4 ? 86 : s.inf == 3 ? 54 : s.inf == 2 ? (s.t <= 6 ? 22 : 10) : -18;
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
      if (ag <= 4 && !(yangtzeCore.includes(i) && (s.b[i].g || ag >= 3))) return -10;
      let spScore = 10 + ag * 3.8 + (s.b[i].g ? 7 : 0) + (yangtzeCore.includes(i) || i == s.cap[1] ? 9 : 0);
      return spScore - tax * 0.75;
    }

    if (act == "build") {
      let stackSp = sp(s, i);
      if (s.sc == 3 && stackSp < 6) return -18;
      if (stackSp < 4 && ctx.armyCount >= 2) return -14;
      if (s.sc == 1 && stackSp < 3) return -14;
      let myP = +rank(s, b).P || 0;
      let seniorPen = myP < ctx.maxUnarmiedP ? 26 : 0;
      let pull = bestPull(ctx, i, Math.max(stackSp, 8), s.sc == 1 ? 14 : 8);
      let sc1NeedArmy = s.sc == 1 && ctx.armyCount < 4 ? 12 : 0;
      let bScore = 24 + sc1NeedArmy + Math.min(stackSp, 12) * 1.7 + pull * 0.35 - seniorPen;
      return bScore - tax * 0.55;
    }

    if (act == "dip") {
      if (s.sc != 1) return -12;
      if (ctx.p2 >= 4 && s.pol >= 3) return 4 - tax;
      let zVal = [22, 24, 14, 6, 4, 16, 18, 16][a.z] || 8;
      let needEight = ctx.p1 < 8 ? 14 : 0;
      let stanceBonus = s.stance[a.z] == -1 ? 6 : 15;
      return 18 + needEight + zVal * 0.78 + stanceBonus - tax * 0.55;
    }

    if (act == "pc") {
      let sum = ctx.pcValues?.[C[id].oc] || 0;
      let scBoost = (s.sc == 1 && ctx.p1 < 8 ? 10 : s.sc == 3 ? 12 : 4) * +(sum > 6);
      return 5 + scBoost + sum * 1.0 - tax * 0.5;
    }

    if (act == "go") {
      let ownSp = a.m || Math.min(sp(s, i), b.a ? (s.sc == 3 ? 15 : 12) : 6);
      let mustHold = isMustHoldGarrison(s, ctx, i);
      let bestOpp = bestPull(ctx, i, ownSp, s.sc == 1 ? 14 : 8) * 0.85;
      let hasUseful = bestOpp >= 9;

      // Sc3 Rescue out-of-supply or encircled northern KMT Armies!
      if (s.sc == 3 && (!ctx.sup1.has(i) || (Z(i) <= 1 && ctx.nearEnSp[i] >= ownSp + 3)) && (b.a || ownSp >= 4)) {
        bestOpp = Math.max(bestOpp, 36 + (b.a ? 16 : 0));
        hasUseful = true;
      }

      // Post-J30 Airlift / Sealift / River-lift Surrender Acceptance Awareness!
      if (s.sc == 2 && s.perm.surrendered && (b.n + b.g) > 0 && ctx.sup1.has(i)) {
        const liftPuppets = [];
        if (N[i].airport && canAir(s, i)) liftPuppets.push(...ctx.puppetAirTargets);
        if (N[i].port && s.fleet && !s.temp.noSea) liftPuppets.push(...ctx.puppetSeaTargets);
        if (N[i].yangtze_port && s.river) liftPuppets.push(...ctx.puppetRiverTargets);
        for (let pk of liftPuppets) {
          let pv = 96 + (kmtSc2VpCities.includes(pk) ? 55 : ccpSc2VpCities.includes(pk) ? 35 : 16) + kmtProvinceSwing(s, ctx, pk);
          if (pv > bestOpp) {
            bestOpp = pv;
            hasUseful = true;
          }
        }
      }

      for (let k of land[i]) {
        if (s.b[k].s == 5 && (b.n + b.g) > 0 && ctx.sup1.has(i)) {
          bestOpp = Math.max(bestOpp, 92 + (kmtSc2VpCities.includes(k) ? 50 : 18) + kmtProvinceSwing(s, ctx, k));
          hasUseful = true;
        } else if (isEnemyAt(s, 1, k)) {
          let esp = sp(s, k);
          let ratio = s.sc == 1 && s.b[k].s == 2 && N[k].base_area ? 1.35 : s.sc == 2 && s.t <= 3 ? 1.4 : 1.15;
          if (ownSp >= esp * ratio || (ownSp >= esp && rank(s, b).A >= rank(s, s.b[k]).D + 1)) {
            let killVal =
              Math.min(36, (ownSp - esp) * 2.2 + kmtWorth(s, ctx, k) * 0.95) +
              (s.sc == 1 && s.b[k].s == 2 ? (N[k].base_area ? 26 : 16) : 0);
            bestOpp = Math.max(bestOpp, killVal);
            hasUseful = true;
          }
        } else {
          let swing = kmtProvinceSwing(s, ctx, k);
          if (swing >= 6 || (pc(s, k) == 2 && s.sc != 2)) {
            bestOpp = Math.max(bestOpp, 11 + swing * 0.95);
            hasUseful = true;
          } else if (s.b[k].s == 1 && s.b[k].a && !b.a && sp(s, k) < (s.sc == 3 ? 14 : s.sc == 2 && !ctx.nearEnSp[k] ? 6 : 11)) {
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
      return -holdPen - vipPen + 4 + (b.a ? 8 : 0) + Math.min(ownSp, 12) * 1.05 + rank(s, b).A * 1.5 + bestOpp - tax;
    }

    if (act == "leader") return (hasUsefulKmtLeaderSwap(s) ? 15 : -16) - tax;
    return act == "discard" ? -35 : -6;
  }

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
        const minOdds = isSc1Base && n >= 6 ? 48 : s.sc == 2 && s.t <= 3 ? 62 : 58;
        const winBonus = (f.win - minOdds) * 0.8 + (f.dl - f.al) * 4.4;
        const badOddsPen = f.win < 35 ? 85 : f.win < 46 ? 50 : f.win < minOdds && f.al >= f.dl ? 24 : 0;
        const vipPen = s.b[t.i].l.includes("K01") && (!s.b[t.i].a || s.b[t.i].l.length < 2) && f.win < 75 ? 30 : 0;
        const sc1Kill =
          s.sc == 1 && s.b[j].s == 2 && f.win >= minOdds
            ? 30 + (N[j].base_area ? 28 : 0) + (s.b[j].n > 0 ? 12 : 0)
            : 0;
        const c01Bonus = s.b[j].l.includes("C01") && f.win >= 55 ? 36 : 0;
        const fragileArmyPen =
          (s.sc == 1 && s.b[t.i].a && n <= 4 && f.win < 68 ? 45 : 0) +
          (s.sc == 3 && s.b[t.i].a && n <= 6 && f.win < 72 ? 55 : 0);
        const majorRiskPen = s.sc == 3 && n + sp(s, j) >= 18 && f.win < 64 ? 36 : 0;
        const deepNeTrapPen = s.sc == 3 && j <= 9 && (n < 10 || s.sw[1] < 65) ? 45 : 0;
        return (
          w * (f.win / 100) +
          swing * (f.win / 100) * 0.9 +
          winBonus -
          badOddsPen -
          fragileArmyPen -
          majorRiskPen -
          deepNeTrapPen -
          leaveCapRisk -
          vipPen +
          sc1Kill +
          c01Bonus +
          (j == t.target && f.win >= 45 ? 16 : 0)
        );
      }
      if (s.b[j].s == 5)
        return (
          115 +
          (kmtSc2VpCities.includes(j) ? 68 : ccpSc2VpCities.includes(j) ? 40 : 20) +
          kmtProvinceSwing(s, ctx, j) * 1.25 -
          (t.i == 51 && n <= 1 ? 30 : 0)
        );

      if (t.path.includes(j)) return -60;
      const maxD = s.sc == 1 ? 14 : 8;
      if ((a.air || a.sea || a.label == "河運") && pc(s, j) == 1 && ctx.adjEnSp[j] == 0 && !s.b[j].a && !s.perm.surrendered) {
        let rescuingSc3 = s.sc == 3 && (!ctx.sup1.has(t.i) || (Z(t.i) <= 1 && ctx.nearEnSp[t.i] >= n + 2)) && Z(j) >= 2;
        if (rescuingSc3) return 38 + (yangtzeCore.includes(j) || j == 30 ? 18 : 0);
        if (bestPull(ctx, j, n, maxD) <= bestPull(ctx, t.i, n, maxD) + 8) return -25;
      }

      let swing = kmtProvinceSwing(s, ctx, j);
      let w = kmtWorth(s, ctx, j);
      let unctrl = pc(s, j) != 1 ? (pc(s, j) == 2 && s.sc != 2 ? 16 : 8) : 0;
      let reinforceCap =
        (j == s.cap[1] || (s.sc == 3 && yangtzeCore.includes(j)) || (s.sc == 2 && [78, 86, 56, 61].includes(j))) &&
        ctx.adjEnSp[j] > 0 &&
        sp(s, j) < 9
          ? 28
          : 0;
      let mergeCap = s.sc == 3 ? 14 : s.sc == 2 && !ctx.nearEnSp[j] ? 6 : 10;
      let mergeArmy =
        s.b[j].s == 1 && s.b[j].a && !s.b[t.i].a && sp(s, j) < mergeCap
          ? s.sc == 1 && j == ctx.hammerNode ? 24 : 13
          : 0;
      let overstackPen =
        s.b[j].s == 1 && ((s.sc == 2 && !ctx.nearEnSp[j] && sp(s, j) >= 6) || (!s.b[j].a && sp(s, j) >= 6)) ? 12 : 0;
      let pullGain = (bestPull(ctx, j, n, maxD) - bestPull(ctx, t.i, n, maxD)) * 1.55;
      let stayUnflaggedPen =
        s.b[t.i].s == 1 && s.b[t.i].a > 0 && s.f[t.i] != 1 && (pc(s, t.i) == 2 || kmtProvinceSwing(s, ctx, t.i) >= 8) ? 12 : 0;
      let trapPen =
        (ctx.adjEnSp[j] > n * 1.35 && !(s.b[j].s == 1 && s.b[j].a) ? 14 : 0) +
        (s.sc == 3 && s.b[t.i].a && (j <= 9 || [75, 15, 16].includes(j)) && n <= 8 ? 38 : 0) +
        (s.sc == 3 && s.b[t.i].a && n <= 6 && ctx.adjEnSp[j] >= n ? 36 : 0);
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
      let key = i == s.cap[1] || yangtzeCore.includes(i) || kmtSc2VpCities.includes(i) || [78, 86, 30, 61].includes(i);
      let urgent = s.sc == 3 && yangtzeCore.includes(i) ? 14 : 0;
      return (key ? 18 : 2) + urgent + (ctx.adjEnSp[i] > 0 ? 12 : ctx.nearEnSp[i] > 0 ? 5 : -6) - (s.fort[i] || 0) * 6;
    }
    if (cmd == "repair") return ctx.sup1.has(i) ? 8 : 16;
    if (cmd == "pick") return t.mp >= 2 && a.amount > (t.limit || 0) ? 8 : -8;
    if (cmd == "drop") return -8;
    if (cmd == "cut") return pc(s, j) == 1 ? -14 : 6;
    return 0;
  }

  if (t.k == "leader") {
    let fromB = s.b[a.from],
      toB = s.b[i];
    if (fromB.a && (isBossOf(s, fromB, id) || t.bosses?.[a.from] == id)) return -95;
    let score = 0;
    let isGuard = leaderFace(s, id)?.tag == "監軍";
    if (s.sc == 3 && isGuard) {
      if ((toB.g > 0 || yangtzeCore.includes(i) || i == s.cap[1]) && !hasTag(s, toB, "監軍")) score += 32;
      if (
        (fromB.g > 0 || yangtzeCore.includes(a.from) || a.from == s.cap[1]) &&
        fromB.l.filter((x) => leaderFace(s, x)?.tag == "監軍").length <= 1
      )
        score -= 28;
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
    const z = area(i),
      pr = ctx.prov[z],
      canFinish = pr.cur != 1 && pr.c1 + (t.left || 1) >= pr.th ? pr.sw * 1.8 + 18 : 0;
    return (
      14 +
      canFinish +
      kmtProvinceSwing(s, ctx, i) * 1.4 +
      (N[i].base_area && pc(s, i) == 2 ? 26 : 0) +
      kmtWorth(s, ctx, i) * 0.4
    );
  }

  if (t.k == "redeploy") {
    if (s.sc == 3 && i == 51 && sp(s, i) - a.n < 2) return -40;
    if ((i == s.cap[1] || (s.sc == 3 && yangtzeCore.includes(i))) && sp(s, i) - a.n < (ctx.nearEnSp[i] > 0 ? 7 : 3))
      return -35;
    if (ctx.adjEnSp[i] > 0 && sp(s, i) - a.n < 3 && !(s.sc == 1 && j == ctx.hammerNode)) return -18;
    if (s.sc == 1 && i == ctx.hammerNode) return -30;

    let maxD = s.sc == 1 ? 14 : 8;
    let sc2Cap = ctx.nearEnSp[j] > 0 ? 9 : coreCities.includes(j) ? 3 : 2;
    let dstScore =
      (s.sc == 1 && j == ctx.hammerNode && sp(s, j) < 11 ? 38 : 0) +
      (s.sc == 3 && s.b[j].a && sp(s, j) <= 7 ? 42 : 0) +
      (s.sc == 3 && (j == s.cap[1] || yangtzeCore.includes(j)) && sp(s, j) < (ctx.nearEnSp[j] > 0 ? 11 : 7) ? 36 : 0) +
      (s.sc == 2 && [78, 86, 56, 61, 41].includes(j) && ctx.nearEnSp[j] > 0 && sp(s, j) < sc2Cap ? 34 : 0) +
      (s.sc == 2 && !ctx.nearEnSp[j] && sp(s, j) + a.n > (s.b[j].a ? 6 : sc2Cap) ? -22 : 0) +
      (s.b[j].a && sp(s, j) < (s.sc == 3 ? 14 : s.sc == 2 && !ctx.nearEnSp[j] ? 6 : 10) ? 18 : 0) +
      bestPull(ctx, j, sp(s, j) + a.n, maxD) * 0.55 +
      (ctx.adjEnSp[j] > 0 ? 10 : ctx.nearEnSp[j] > 0 ? 5 : 0) -
      sp(s, j) * 0.25;
    let srcScore =
      (s.b[i].a && !(s.sc == 1 && j == ctx.hammerNode && sp(s, i) <= 4 && ctx.adjEnSp[i] == 0) ? 14 : 0) +
      bestPull(ctx, i, sp(s, i), maxD) * 0.45 +
      (ctx.adjEnSp[i] > 0 ? 10 : ctx.nearEnSp[i] > 0 ? 4 : 0) -
      (s.sc == 2 && !ctx.nearEnSp[i] && sp(s, i) >= 7 ? 14 : sp(s, i) * 0.2);
    return dstScore - srcScore;
  }

  if (t.k == "campaign") {
    let ownSp = sp(s, i);
    let pull = bestPull(ctx, i, ownSp, s.sc == 1 ? 14 : 8);
    let goodTargets = land[i].filter(
      (k) => s.b[k].s == 5 || (isEnemyAt(s, 1, k) && ownSp >= sp(s, k) * 0.95),
    ).length;
    let liftBonus = 0;
    if (s.sc == 2 && s.perm.surrendered && (b.n + b.g) > 0 && ctx.sup1.has(i)) {
      if (N[i].airport && canAir(s, i) && ctx.puppetAirTargets.length) liftBonus = 48;
      else if (N[i].port && s.fleet && ctx.puppetSeaTargets.length) liftBonus = 44;
      else if (N[i].yangtze_port && s.river && ctx.puppetRiverTargets.length) liftBonus = 36;
    }
    return ownSp * 1.3 + (b.a ? 9 : 0) + rank(s, b).A * 2 + pull * 0.75 + goodTargets * 10 + liftBonus + (b.l.length ? 3 : 0);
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
    // Sc2 Elastic Defense (以空間換時間): hold Chongqing/Xi'an to the death, but withdraw outmatched coastal/plain garrisons!
    if (s.sc == 2) {
      if ([78, 86].includes(x.i)) return defSp * 1.8 >= attSp ? -24 : 8;
      if (x.i == s.cap[1] && defSp >= attSp * 0.85) return -14;
      if (s.t <= 4 && attSp >= defSp * 1.25) return 18 + (ctx.sup1.has(j) ? 6 : -6) + kmtWorth(s, ctx, j) * 0.3;
    } else if (x.i == s.cap[1] || (s.sc == 3 && yangtzeCore.includes(x.i))) {
      return defSp * 1.6 >= attSp ? -20 : 9;
    }
    if (s.b[x.i].l.includes("K01") && (!s.b[x.i].a || s.b[x.i].l.length < 2) && attSp > defSp) return 28;
    if (s.sc == 3 && s.b[x.i].a && defSp <= 5 && attSp >= defSp && ![41, 42].includes(x.i))
      return 38 + (ctx.sup1.has(j) ? 10 : -4);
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
        (s.sc == 2 && [78, 86, 56].includes(x.i)) ||
        (s.sc == 3 && yangtzeCore.includes(x.i)));
    if (t.kind == "hero") return x && (x.i == s.cap[1] || [78, 86].includes(x.i) || x.total >= 16) ? 16 : -14;
    if (t.kind == "dare") {
      if (!x) return -12;
      if (x.card == 23 && x.h == 3) return 18;
      let mySp = x.h == 1 ? x.b.n + x.b.g + x.b.u : sp(s, x.i),
        enSp = x.h == 1 ? sp(s, x.i) : x.b.n + x.b.g + x.b.u;
      if ([78, 86].includes(x.i) && mySp >= 3 && (enSp >= mySp * 0.75 || x.planes > 0)) return 24;
      if (mySp < 3 || enSp > mySp * 1.9 || (mySp > enSp * 1.6 && !x.planes)) return -12;
      if (x.total >= 6 && (enSp >= mySp * 0.75 || x.planes > 0 || x.i == s.cap[1] || kmtSc2VpCities.includes(x.i)))
        return 16;
      return -10;
    }
    if (t.kind == "scout") return x && !s.b[x.i].n && !s.b[x.i].g && s.air >= 2 ? 9 : -2;
    if (s.sc == 3 && !crucial && x && x.total < 14 && !(s.b[x.i]?.a && sp(s, x.i) <= 6)) return -6;
    if (s.sc == 2 && s.air <= 1 && !crucial) return -4;
    return x && (x.planes > 0 || x.total >= (s.sc == 3 ? 14 : 8) || crucial) ? 18 : 1;
  }

  if (t.k == "react") {
    if (id == "C19") return canTaiwanEvacWin(s, s.bat?.i || 0) ? 550 : -30;
    // Exact Turn-8 Round-7 Surrender Card Preservation!
    if (s.sc == 2 && s.t == 8 && !s.perm.surrendered && s.hand[1].length <= 7 - s.paid[1]) {
      let dualCollapse = s.bat && [78, 86].includes(s.bat.i) && pc(s, 164 - s.bat.i) == 3;
      if (!dualCollapse) return -120;
    }
    let x = s.bat;
    if (["W07", "W18", "W20", "W21", "W22", "W15", "W08"].includes(id) && x && (x.h == 1 ? s.b[x.i].s == 3 : x.b.s == 3))
      return 34;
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
        ? t.march && sp(s, t.march.i) >= 4 ? 18 : 6
        : t.march && sp(s, t.march.i) >= 4 ? 12 : 0;
    if (x) {
      let armyDanger = s.sc == 3 && ((x.h == 1 ? x.b.a : s.b[x.i]?.a) && x.total >= 10);
      if (x.i == s.cap[1] || x.total >= 15 || armyDanger) return 20;
      if (s.sc == 3) return -6;
      if (x.total >= 7) return 12;
      return 0;
    }
    return 8;
  }

  if (t.kind == "warMoney") return s.inf >= 1 ? (a.print ? -22 : 22) : a.print ? 4 : 8;
  if (t.kind == "finance") {
    let hasAntiInf = s.hand[1].some((c) => ["C14", "C21", "C05", "C09"].includes(c));
    let wantAustere = s.inf >= 4 || (s.inf == 3 && !hasAntiInf) || (s.t >= 9 && s.inf >= 3);
    return wantAustere ? (a.austere ? 20 : -16) : a.print ? 14 : 2;
  }
  if (t.kind == "pay") {
    if (a.discard) {
      let c = C[a.discard];
      return c.side == "CCP" ? 22 : c.oc == 1 && !c.category.includes("campaign") ? 16 : 2;
    }
    if (a.refuse) return s.unrest[t.z] == 0 && !["WA06", "WA12", "WA02", "WA03", "WA24"].includes(t.id) ? 14 : -10;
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
    let overPen = s.sc == 2 && !ctx.nearEnSp[i] && sp(s, i) >= 6 ? 18 : 0;
    return (
      -overPen +
      (s.sc == 1 && i == ctx.hammerNode && sp(s, i) < 11 ? 34 : 0) +
      ((i == s.cap[1] || (s.sc == 3 && yangtzeCore.includes(i)) || (s.sc == 2 && [78, 86, 56].includes(i) && ctx.nearEnSp[i] > 0)) &&
      sp(s, i) < 10
        ? 30
        : 0) +
      (s.b[i].a && sp(s, i) < (s.sc == 3 ? 14 : s.sc == 2 && !ctx.nearEnSp[i] ? 6 : 10) ? 18 : 0) +
      bestPull(ctx, i, sp(s, i) + 3, maxD) * 0.45 +
      (ctx.adjEnSp[i] > 0 ? 10 : 0) +
      kmtWorth(s, ctx, i) * 0.45
    );
  }
  if (t.kind == "return") {
    return (
      (s.b[i].a && s.b[i].l.length < 3 ? 20 : 0) +
      (s.sc == 3 && (s.b[i].g > 0 || yangtzeCore.includes(i)) && !hasTag(s, s.b[i], "監軍") && leaderFace(s, t.id)?.tag == "監軍"
        ? 28
        : 0) +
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

// ============================================================================
// FACTION 2: CCP STRATEGIC INTELLIGENCE (農村割據 · 敵後游擊破襲 · 避實擊虛 · 運動奪城)
// ============================================================================

function ccpProvinceSwing(s, ctx, i) {
  const z = area(i),
    pr = ctx.prov[z],
    curNode = pc(s, i);
  if (curNode == 2) return 0;
  if (s.sc == 2 && !s.perm.surrendered && z <= 1) return 0;
  let val = 0;
  if (pr.cur != 2) {
    if (pr.c2 + 1 >= pr.th) val += pr.sw * 2.3 + (s.sc == 1 ? 26 : s.sc == 2 ? 25 : 14);
    else if (pr.c2 + 2 == pr.th) val += pr.sw * 0.9 + (s.sc == 2 ? 8.5 : 3.5);
    else if (pr.c2 + 3 == pr.th) val += pr.sw * 0.3;
  }
  if (curNode == 1 && pr.cur == 1 && pr.c1 <= pr.th) {
    val += pr.sw * 2.0 + (s.sc == 1 ? 18 : s.sc == 2 ? 16 : 13);
  }
  if (s.sc == 2 && curNode == 3 && pr.cur == 3 && pr.c3 <= pr.th) {
    val += pr.sw * 1.4 + 10;
  }
  return val;
}

function ccpWorth(s, ctx, i) {
  let n = tier(i);
  if (i == s.cap[2]) n += 26;
  if (i == s.cap[1] && s.sc != 2) n += 26;
  if (s.sc == 1) {
    if (N[i].base_area) n += 18;
    if (["mountain", "forest", "rural"].includes(N[i].terrain)) n += 5;
  } else if (s.sc == 2) {
    if (!s.perm.surrendered && Z(i) == 0) return 0.5;
    if (ccpSc2VpCities.includes(i)) n += 26;
    if (N[i].base_area) n += 14;
    if (["rural", "forest", "mountain"].includes(N[i].terrain)) n += 4;
    if (s.perm.surrendered && kmtSc2VpCities.includes(i)) n += 18;
    if (s.t >= 7 && surrenderCities.includes(i)) n += 15;
    if (s.b[i].s == 5) n += 66;
  } else {
    if ([41, 42].includes(i)) n += 34;
    else if (i == 56) n += 22;
    else if ([17, 10, 30, 26, 69, 86].includes(i)) n += 14;
  }
  if (pc(s, i) != 2) n += ccpProvinceSwing(s, ctx, i) * 0.6;
  return n;
}

function ccpContext(s, needTargets = true, isPlay = false) {
  const prov = buildProvSummary(s);
  const sup2 = supply(s, 2);
  const supEn = needTargets || isPlay ? supply(s, s.sc == 2 ? 3 : 1) : null;
  const adjEnSp = new Int16Array(91);
  const nearEnSp = new Int16Array(91);
  const activeTheaters = new Set();
  let maxUnarmiedP = -1,
    armyCount = 0,
    p1 = 0,
    p2 = 0,
    p3 = 0,
    supBases = 0,
    redReg = 0,
    guerTotal = 0;

  for (let pr of prov) {
    if (pr.cur == 1) p1++;
    else if (pr.cur == 2) p2++;
    else if (pr.cur == 3) p3++;
  }

  for (let i of ids) {
    let sum = 0;
    for (let j of land[i]) if (isEnemyAt(s, 2, j)) sum += sp(s, j);
    adjEnSp[i] = sum;
    const b = s.b[i];
    const own = pc(s, i);
    if (own == 2) {
      if (N[i].terrain == "rural" || N[i].base_area) activeTheaters.add(Z(i));
      if (N[i].base_area && sup2.has(i) && !(s.sc == 2 && !s.perm.surrendered && Z(i) == 0)) supBases++;
    }
    if (b.s == 2) {
      redReg += b.n;
      guerTotal += b.u;
      if (b.a) armyCount++;
      else if (b.l.length && !["游", "騎"].includes(rank(s, b).P)) {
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

  const ctx = {
    prov,
    sup2,
    supEn,
    adjEnSp,
    nearEnSp,
    activeTheaters,
    maxUnarmiedP,
    armyCount,
    p1,
    p2,
    p3,
    supBases,
    redReg,
    guerTotal,
    targets: [],
    pcValues: null,
  };

  if (isPlay) {
    // CCP uses guerrilla base-area / liberated-zone rooting rather than KMT's administrative province-rush PC spam
    let flippable = ids.filter(
      (x) =>
        s.f[x] != 2 &&
        !isSc2UfProtected(s, 2, x) &&
        ((s.b[x].s == 2 && s.b[x].a > 0 && sup2.has(x)) ||
          (!pc(s, x) && !s.b[x].s && land[x].some((y) => s.b[y].s == 2 && s.b[y].a > 0 && sup2.has(y)))),
    );
    let topBase = flippable
      .map((x) => (N[x].base_area ? 16 : 3) + ccpProvinceSwing(s, ctx, x) * 0.55)
      .sort((a1, a2) => a2 - a1);
    ctx.pcValues = [
      0,
      topBase[0] || 0,
      (topBase[0] || 0) + (topBase[1] || 0),
      (topBase[0] || 0) + (topBase[1] || 0) + (topBase[2] || 0),
    ];
  }

  if (!needTargets) return ctx;

  const targets = [];
  for (let x of ids) {
    const b = s.b[x];
    const own = pc(s, x);
    const swing = ccpProvinceSwing(s, ctx, x);

    if (s.sc == 1) {
      // Revolutionary Base Doctrine: defend Red capital, expand mountain/rural bases, ambush weak/OOS enemies, evade KMT hammers!
      if (own == 2 && x == s.cap[2] && nearEnSp[x] > 0 && sp(s, x) < 6) {
        targets.push({ node: x, weight: 66, needSp: 1, kind: "defend" });
      }
      if ((b.s == 1 || b.s == 4) && sp(s, x) <= 4) {
        const esp = sp(s, x);
        const oos = b.s == 1 && !supEn.has(x);
        const w =
          28 +
          (oos ? 22 : 0) +
          (N[x].base_area ? 26 : 0) +
          (esp <= 2 ? 16 : 0) +
          (b.l.includes("K01") && esp <= 3 ? 28 : 0) +
          swing * 1.1;
        targets.push({ node: x, weight: w, needSp: Math.max(2, Math.ceil(esp * 1.35)), kind: "ambush" });
      } else if (!b.s && own != 2 && (N[x].base_area || swing >= 6 || (!activeTheaters.has(Z(x)) && N[x].terrain == "rural"))) {
        const w =
          20 +
          (N[x].base_area ? 32 : 0) +
          (!activeTheaters.has(Z(x)) && (N[x].terrain == "rural" || N[x].base_area) ? 16 : 0) +
          swing * 1.25;
        targets.push({ node: x, weight: w, needSp: 1, kind: "base" });
      }
    } else if (s.sc == 2) {
      const isCcpVp = ccpSc2VpCities.includes(x);
      const isKmtVp = kmtSc2VpCities.includes(x);
      if (s.perm.surrendered) {
        if (b.s == 5) {
          const w = 96 + (isCcpVp ? 76 : isKmtVp ? 50 : 24) + swing * 1.85;
          targets.push({ node: x, weight: w, needSp: 1, kind: "surrender" });
        } else if (!b.s && own != 2 && (isCcpVp || isKmtVp || swing >= 5 || Z(x) == 0)) {
          targets.push({
            node: x,
            weight: 32 + (isCcpVp ? 56 : isKmtVp ? 30 : 0) + swing * 1.65,
            needSp: 1,
            kind: "flip",
          });
        }
      } else {
        if (Z(x) == 0) continue;
        // Guerrilla Enemy-Rear Expansion: target war-torn / non-UF-locked rural/mountain bases & cut-off IJA detachments!
        const ufBlocked = isSc2UfProtected(s, 2, x);
        if (b.s == 3) {
          const esp = sp(s, x);
          const oos = !supEn.has(x);
          const maxPick = s.t >= 6 ? 6 : oos ? 5 : 3;
          if (esp <= maxPick) {
            const w =
              22 +
              (oos ? 24 : 0) +
              (s.t >= 6 ? 14 : 0) +
              (isCcpVp ? 38 : 0) +
              (N[x].base_area ? 18 : 0) +
              swing * 1.25;
            targets.push({ node: x, weight: w, needSp: Math.max(3, Math.ceil(esp * (s.t <= 3 ? 1.5 : 1.25))), kind: "ambush_ija" });
          }
        } else if (!b.s && own != 2 && !ufBlocked) {
          const newTheater = !activeTheaters.has(Z(x)) && (N[x].terrain == "rural" || N[x].base_area);
          if (N[x].base_area || isCcpVp || newTheater || swing >= 5) {
            const w =
              18 +
              (N[x].base_area && supBases < 6 ? 26 : N[x].base_area ? 12 : 0) +
              (newTheater ? 18 : 0) +
              (isCcpVp ? 34 : 0) +
              swing * 1.45;
            targets.push({ node: x, weight: w, needSp: 1, kind: "guerrilla_base" });
          }
        }
        if (s.t >= 7 && (surrenderCities.includes(x) || isCcpVp) && own == 3) {
          targets.push({
            node: x,
            weight: isCcpVp ? 48 : 22,
            needSp: 2,
            kind: "stage",
          });
        }
      }
    } else {
      // Scenario 3 Mobile Annihilation & Yangtze Crossing Doctrine!
      if (own == 2 && x == s.cap[2] && nearEnSp[x] > 0 && sp(s, x) < 6) {
        targets.push({ node: x, weight: 56, needSp: 1, kind: "defend" });
      }
      if (b.s == 1) {
        const esp = sp(s, x);
        const oos = !supEn.has(x);
        const isYangtze = [41, 42].includes(x);
        const w =
          24 +
          (oos ? 26 : 0) +
          (b.l.includes("K01") ? 26 : 0) +
          (isYangtze ? 56 : x == 56 ? 32 : [17, 10, 30, 26, 69].includes(x) ? 20 : 0) +
          (esp <= 3 ? 12 : 0) +
          swing * 1.1;
        targets.push({ node: x, weight: w, needSp: Math.max(3, Math.ceil(esp * (oos ? 1.05 : 1.25))), kind: "mobile_war" });
      } else if (!b.s && own != 2 && ([41, 42, 56, 17, 10, 30, 26, 69].includes(x) || swing >= 6)) {
        targets.push({
          node: x,
          weight: 18 + ([41, 42].includes(x) ? 54 : x == 56 ? 28 : 10) + swing * 1.25,
          needSp: 1,
          kind: "seize",
        });
      }
    }
  }
  targets.sort((a, b) => b.weight - a.weight);
  ctx.targets = targets.slice(0, 30);
  return ctx;
}

function ccpEventScore(s, ctx, id) {
  if (forced(s, id, 2)) return 150;
  const c = C[id];
  if (s.sc == 2 && s.t == 8 && !s.perm.surrendered && c.category.includes("campaign")) {
    let campInHand = s.hand[2].filter((x) => C[x]?.category.includes("campaign")).length;
    if (campInHand <= 1 && s.paid[2] < 6) return -26;
  }
  if (s.sc == 2 && s.perm.surrendered && c.category == "major_campaign") return 132;
  if (s.sc == 2 && s.perm.surrendered && c.category == "minor_campaign") return 98;

  const sc1Power = {
    E42: 86, E32: 66, E26: 60, E36: 56, E25: 52, E28: 48, E30: 48, E39: 46,
    E33: 44, E40: 44, E35: 42, E29: 40, E31: 36, E34: 38, E37: 36, E38: 38,
    E04: 38, E03: 32, E05: 36,
  };
  const sc2Power = {
    W26: 68, W27: 60, W41: 60, W29: 58, W42: 58, W28: 56, W37: 55, W31: 52,
    W02: 54, W34: 50, W30: 46, W36: 46, W32: 44, W06: 46, W03: 42, W05: 44, W33: 36, W04: 26,
  };
  const sc3Power = {
    C25: 130, C38: 74, C39: 72, C26: 62, C32: 60, C31: 56, C36: 54, C37: 54,
    C27: 50, C28: 50, C40: 48, C41: 46, C34: 46, C35: 44, C33: 42,
    C02: s.b[61].g || s.b[90].g ? 54 : 6, C03: 36, C04: 36, C05: 30, C06: 40,
  };
  const map = s.sc == 1 ? sc1Power : s.sc == 2 ? sc2Power : sc3Power;
  if (map[id] !== undefined) return map[id];
  if (id == "S30") return 46;
  if (id == "S26") return 38;
  if (id == "S19" || id == "S20") return 34;
  if (id == "S23") return 26;
  if (id == "S24") return s.sc == 2 ? 16 : 24;
  if (id == "S25") return s.sc == 1 ? 30 : 22;
  if (id == "S21" || id == "S22") return 20;
  if (c.category == "major_campaign") return 45;
  if (c.category == "minor_campaign") return 33 + (id == "S08" && s.sc == 2 ? 6 : 0);
  if (c.category == "persistent") return 36;
  return 12;
}

function ccpEvaluate(s) {
  if (s.end) return s.end.w == 2 ? 1e5 : s.end.w ? -1e5 : 0;
  const { val, p, red, town } = scores(s);
  const sup2 = supply(s, 2),
    sup1 = supply(s, 1),
    sup3 = s.sc == 2 ? supply(s, 3) : null;
  let score = 0;

  let supBases = 0,
    allBases = 0,
    guerTotal = 0;
  const theaters = new Set();
  for (let i of ids) {
    if (pc(s, i) == 2) {
      if (N[i].terrain == "rural" || N[i].base_area) theaters.add(Z(i));
      if (N[i].base_area) {
        allBases++;
        if (sup2.has(i) && !(s.sc == 2 && !s.perm.surrendered && Z(i) == 0)) supBases++;
      }
    }
    if (s.b[i].s == 2) guerTotal += s.b[i].u;
  }

  if (s.sc == 1) {
    // Sc1 CCP Revolutionary Base & Long March Doctrine (focus on base survival, Red Army preservation & Shaanbei root, NOT administrative flag spam!)
    score += (s.sw[2] - s.sw[1]) * 1.05;
    score += p[2] * 24 - p[1] * 18;
    score += s.pol * 13;
    score += Math.min(supBases, 4) * 20 + allBases * 8 + theaters.size * 6;
    score += Math.min(red, 16) * 6.5 + Math.max(0, red - 16) * 1.5 + guerTotal * 2.0;
    if (red < 14) score -= (14 - red) * 15;
    if ((p[2] >= 2 || (p[2] >= 1 && supBases >= 3)) && red >= 14 && s.sw[2] >= 60 && s.pol >= 3) score += 145;
    if (p[1] >= 8 && s.sw[1] >= 70 && p[2] < 2) score -= 175;
    for (let z = 0; z < 8; z++)
      score += s.stance[z] == -1 ? 9 : s.stance[z] == 1 ? -10 + s.unrest[z] * 2 : s.unrest[z] * 1.8;
  } else if (s.sc == 2) {
    // Sc2 CCP Guerrilla & Enemy-Rear Base Web Doctrine (dispersed rural bases, rail sabotage, guerrilla training, post-J30 VP cities!)
    const { lp1, lp2, lp3 } = liveProvinces(s);
    const liveTownDiff =
      town(ccpSc2VpCities, 2) * 3 + Math.min(10, Math.floor(red / 10) * 2) - town(kmtSc2VpCities, 1) * 3;
    score += (val[2] - val[1]) * 4.8 + ((lp2 * 5 - lp1 * 4) + liveTownDiff) * 6.8;
    score += s.sw[2] * 0.9 - s.sw[1] * 0.75;
    score += s.pol * 10.5 + s.inf * 6;
    score += Math.min(supBases, 6) * 13.0 + theaters.size * 7.5;
    score += Math.min(red, 50) * 1.45 + Math.max(0, red - 50) * 0.25 + guerTotal * 1.2;
    for (let c of ccpSc2VpCities) score += pc(s, c) == 2 ? 22 : pc(s, c) == 1 ? -10 : -3;
    let cutIjaRails = Object.keys(s.cut).length;
    score += Math.min(cutIjaRails, 8) * 3.5;
    if (s.t >= 7 && !s.perm.surrendered) {
      for (let i of ids) {
        const b = s.b[i];
        if (b.s == 2 && b.n >= 2 && sup2.has(i)) {
          let nearTarget = Math.min(...[...ccpSc2VpCities, ...surrenderCities].map((c) => distance[i][c]));
          if (nearTarget <= 2) score += 8 - nearTarget * 2.5;
        }
      }
    }
    score -= lp3 * (lp3 >= 7 ? 38 : 6);
    if (pc(s, 78) == 3 && pc(s, 86) == 3) score -= 750;
  } else {
    // Sc3 CCP Field-Army Mobile Campaign & Yangtze Crossing Doctrine (decisive Field Army battles & key cities -> Yangtze crossing!)
    score += (val[2] - val[1]) * 16;
    score += s.sw[2] * 0.7 - s.sw[1] * 1.05;
    score += p[2] * 15 - p[1] * 13;
    score += s.pol * 9.5 + s.inf * 4.5;
    for (let c of [10, 17, 26, 22, 30]) if (pc(s, c) == 2) score += 18;
    for (let c of yangtzeCore) score += pc(s, c) == 2 ? 52 : -24;
    if (town([41, 42], 2)) score += val[2] >= 10 ? 150 : 95;
    score += Object.keys(s.spy).length * 8;
    if (s.t >= 10 && pc(s, 51) == 1 && s.fleet > 0 && s.sw[1] >= 25 && s.inf < 5) {
      score -= Math.max(0, s.b[51].s == 1 ? s.b[51].n : 0) * 7;
    }
  }

  score += s.hand[2].length * 2.4 - s.hand[1].length * 2.0 - s.air * 3.5;
  for (let i of ids) {
    const b = s.b[i];
    if (b.s == 2) {
      const stack = sp(s, i);
      let spVal =
        b.n * (s.sc == 2 ? 1.15 : 2.35) +
        b.u * 1.15 +
        (b.e > 0 ? 5 : 0) +
        (b.a ? 9.5 : 0) +
        b.l.length * 1.0 +
        (s.fort[i] || 0) * (s.sc == 2 ? 2.0 : 3.5);
      // Guerrilla Anti-Attrition Law in Sc1/Sc2: disperse unthreatened rural/base troops to <=2 SP (0 attrition)!
      if (s.sc != 3) {
        const hasNearEn = hasAdjEnemy(s, 2, i) || land[i].some((j) => hasAdjEnemy(s, 2, j));
        if (!hasNearEn && !(s.perm.W31 && [75, 76].includes(i))) {
          if (b.n >= 7) spVal -= (b.n - 6) * 5.0;
          else if (!b.a && b.n >= 3) spVal -= (b.n - 2) * 2.0;
        }
      }
      score += spVal;
      if (!sup2.has(i) && !(b.a && hasTag(s, b, "政委")) && b.n > 0) score -= b.n * 2.8;
      if (b.l.includes("C01") && hasAdjEnemy(s, 2, i) && (!b.a || b.l.length < 2)) score -= 35;
    } else if (b.s == 1) {
      score -= b.n * 2.3 + b.g * 1.2 + (b.a ? 8.5 : 0) + (s.fort[i] || 0) * 3.5;
      if (!sup1.has(i)) score += sp(s, i) * (s.sc == 3 ? 3.5 : 2.0);
    } else if (b.s == 3 && s.sc == 2) {
      if (!sup3.has(i)) score += sp(s, i) * 1.6;
      else score -= b.n * 0.4;
    }
  }

  if (s.cap[2] && pc(s, s.cap[2]) == 2 && hasAdjEnemy(s, 2, s.cap[2]) && sp(s, s.cap[2]) < 5) {
    score -= (5 - sp(s, s.cap[2])) * 10;
  }
  if (s.back.C01 == 999) score -= 50000;
  if (s.back.K01 == 999) score += 50000;
  return score;
}

function hasUsefulCcpLeaderSwap(s) {
  let needy = false,
    spare = false;
  for (let i of ids) {
    let b = s.b[i];
    if (b.s != 2) continue;
    if (!b.l.length && b.n >= 3) needy = true;
    if (b.l.length >= 2 || (b.l.length == 1 && sp(s, i) <= 2 && !hasAdjEnemy(s, 2, i))) spare = true;
  }
  return needy && spare;
}

function ccpPriority(s, a, t, ctx) {
  const { i, j, id, act, cmd } = a,
    b = s.b[i];

  if (a.skip) {
    if (t.k == "march") return t.path.length <= 1 && t.mp >= 2 ? -10 : t.mp >= 3 ? -2 : 2;
    if (t.k == "redeploy") return 2.0;
    if (t.k == "leader") return 5;
    if (t.k == "support") return 3.5;
    if (t.k == "react") return 4.5;
    if (t.kind == "intercept") return 5;
    return { evade: 4.0, bid: 3.5, campaign: -5 }[t.k] ?? 0;
  }

  if (t.k == "play") {
    if (act == "event") return ccpEventScore(s, ctx, id);
    const tax = cardOcTax(s, 2, id, act, a.m);

    if (act == "build") {
      let regSp = b.n;
      if (regSp < 5) return -14;
      let myP = +rank(s, b).P || 0;
      let seniorPen = myP < ctx.maxUnarmiedP ? 18 : 0;
      let hasCommissar = hasTag(s, b, "政委") ? 10 : 0;
      let pull = bestPull(ctx, i, Math.max(regSp, 7), 10);
      return 24 + Math.min(regSp, 12) * 1.5 + hasCommissar + pull * 0.35 - seniorPen - tax * 0.55;
    }

    if (act == "spy") {
      if (s.sc != 3) return -999;
      let spyCnt = Object.keys(s.spy).length;
      if (
        spyCnt >= 2 ||
        (spyCnt >= 1 && s.t < 6) ||
        s.t < 3 ||
        (!b.g && supply(s, 1).has(i) && s.unrest[Z(i)] < 2 && s.sw[1] >= 48)
      )
        return -12;
      return 4.5 + (b.g ? 4.5 : 0) + s.unrest[Z(i)] * 1.5 + (yangtzeCore.includes(i) ? 4 : tier(i) * 0.5) - spyCnt * 4 - tax;
    }

    if (act == "rebel") {
      if (s.sc != 3) return -999;
      let ag = agitation(s, i);
      let diff = 7 + ag - (14 - C[id].oc);
      if (diff < 0) return -6 - tax;
      return 12 + diff * 4.2 + (yangtzeCore.includes(i) ? 16 : ccpWorth(s, ctx, i) * 0.8) - tax * 0.6;
    }

    if (act == "dip") {
      if (s.sc != 1) return -12;
      return 9 + s.unrest[a.z] * 1.8 + (s.stance[a.z] == 1 ? 4 : 2) - tax * 0.85;
    }

    if (act == "pc") {
      let sum = ctx.pcValues?.[C[id].oc] || 0;
      return 3 + sum * 0.85 - tax * 0.65;
    }

    if (act == "go") {
      let ownSp = a.m || Math.min(sp(s, i), b.a ? (s.sc == 3 ? 15 : 10) : 6);
      let capThreat = i == s.cap[2] && ctx.adjEnSp[i] > 0 && sp(s, i) <= 5;
      let bestOpp = bestPull(ctx, i, ownSp, 9) * 0.85;
      let hasUseful = bestOpp >= 9;

      // Guerrilla train / rail sabotage local opportunities!
      if (b.u > 0 && b.n > 0 && N[i].base_area && (s.sc != 2 || ctx.redReg < 52)) {
        bestOpp = Math.max(bestOpp, 18 + Math.min(3, b.u) * 4);
        hasUseful = true;
      }
      for (let k of land[i]) {
        if (s.sc == 2 && !s.perm.surrendered && rail(s, i, k) && (pc(s, k) == 3 || s.b[k].s == 3)) {
          bestOpp = Math.max(bestOpp, ! b.n ? 24 : 17);
          hasUseful = true;
        }
        if (s.b[k].s == 5 && b.n > 0 && ctx.sup2.has(i)) {
          bestOpp = Math.max(bestOpp, 92 + (ccpSc2VpCities.includes(k) ? 52 : 20) + ccpProvinceSwing(s, ctx, k));
          hasUseful = true;
        } else if (isEnemyAt(s, 2, k)) {
          let esp = sp(s, k);
          let oos = !ctx.supEn.has(k);
          let needRatio = s.sc == 2 && s.b[k].s == 3 ? (s.t <= 3 ? 1.45 : 1.15) : oos ? 1.0 : 1.15;
          if (ownSp >= esp * needRatio || (ownSp >= esp && rank(s, b).A > rank(s, s.b[k]).D)) {
            let killVal = Math.min(36, (ownSp - esp) * 2.2 + (oos ? 14 : 0) + ccpWorth(s, ctx, k) * 0.9);
            bestOpp = Math.max(bestOpp, killVal);
            hasUseful = true;
          }
        } else {
          let swing = ccpProvinceSwing(s, ctx, k);
          if (swing >= 6 || (N[k].base_area && pc(s, k) != 2)) {
            bestOpp = Math.max(bestOpp, 12 + swing * 0.95 + (N[k].base_area ? 10 : 0));
            hasUseful = true;
          }
        }
      }
      if (!hasUseful && s.f[i] == 2) bestOpp -= 12;
      let vipPen = b.l.includes("C01") && (!b.a || b.l.length < 2) && ctx.adjEnSp[i] > 0 ? 18 : 0;
      return (capThreat && bestOpp < 26 ? -28 : 0) - vipPen + 4 + (b.a ? 7 : 0) + Math.min(ownSp, 10) * 0.95 + rank(s, b).A * 1.4 + bestOpp - tax;
    }

    if (act == "leader") return (hasUsefulCcpLeaderSwap(s) ? 13 : -14) - tax;
    return act == "discard" ? -35 : -6;
  }

  if (t.k == "march") {
    const n = sp(s, t.i);
    const capRisk = s.cap[2] == t.i && n <= 5 && ctx.adjEnSp[t.i] > 0 ? 32 : 0;

    if (cmd == "step") {
      if (a.en) {
        const f = forecast(s, a);
        const w = ccpWorth(s, ctx, j);
        const swing = ccpProvinceSwing(s, ctx, j);
        // CCP Guerrilla Rule: never suicide small forces into fortified/Area-Army strongholds ("避實擊虛")!
        const minOdds = s.sc == 3 ? 52 : 56;
        const edge = (f.win - minOdds) * 0.75 + (f.dl - f.al) * 4.2;
        const suicidePen = f.win < 30 ? 90 : f.win < 45 ? 52 : f.win < minOdds && f.al >= f.dl ? 24 : 0;
        const vipPen = s.b[t.i].l.includes("C01") && (!s.b[t.i].a || s.b[t.i].l.length < 2) && f.win < 75 ? 32 : 0;
        const k01Bonus = s.b[j].l.includes("K01") && f.win >= 55 ? 36 : 0;
        return (
          w * (f.win / 100) +
          swing * (f.win / 100) * 0.9 +
          edge -
          suicidePen -
          capRisk -
          vipPen +
          k01Bonus +
          (j == t.target && f.win >= 45 ? 16 : 0)
        );
      }
      if (s.b[j].s == 5)
        return 112 + (ccpSc2VpCities.includes(j) ? 68 : kmtSc2VpCities.includes(j) ? 44 : 20) + ccpProvinceSwing(s, ctx, j) * 1.25;
      if (t.path.includes(j)) return -60;

      const swing = ccpProvinceSwing(s, ctx, j);
      const w = ccpWorth(s, ctx, j);
      const neLock = s.sc == 2 && !s.perm.surrendered && Z(j) == 0;
      const unctrl = pc(s, j) != 2 && !neLock ? 9 : 0;
      const newBase = N[j].base_area && pc(s, j) != 2 && !neLock ? 16 : 0;
      // Dispersion discipline in Sc1/Sc2: avoid merging into >2 SP unarmied or >=6 SP rear stacks!
      const overstackPen =
        s.sc != 3 && s.b[j].s == 2 && !ctx.nearEnSp[j] && (sp(s, j) >= 6 || (!s.b[j].a && sp(s, j) >= 2)) ? 11 : 0;
      const pullGain = (bestPull(ctx, j, n, 9) - bestPull(ctx, t.i, n, 9)) * 1.5;
      const stayToFlagPen =
        s.b[t.i].s == 2 && s.b[t.i].a > 0 && s.f[t.i] != 2 && !neLock && ccpProvinceSwing(s, ctx, t.i) >= 8 ? 12 : 0;
      const dangerPen = s.sc != 3 && ctx.adjEnSp[j] > n * 1.3 ? 15 : 0;
      return (
        -capRisk -
        overstackPen -
        stayToFlagPen -
        dangerPen +
        unctrl +
        newBase +
        pullGain +
        swing * 1.1 +
        w * 0.45 -
        a.c * 0.55 +
        (j == t.target ? 18 : 0) -
        (t.path.length > 4 ? 3 : 0)
      );
    }

    if (cmd == "flag") {
      let swing = ccpProvinceSwing(s, ctx, i);
      return 16 + (a.cardFlag ? 16 : a.commissar ? 14 : 0) + (N[i].base_area ? 14 : 0) + swing * 1.25;
    }
    if (cmd == "train") {
      let gain = Math.min(3, b.u);
      if (s.sc == 2 && ctx.redReg >= 52) return 4;
      return 14 + gain * 5.5;
    }
    if (cmd == "cut") {
      if (pc(s, j) == 2) return -16;
      if (s.sc == 2 && (pc(s, j) == 3 || s.b[j].s == 3)) return 22 + (!b.n ? 6 : 0);
      return 10;
    }
    if (cmd == "fort") {
      if (s.sc == 2) return i == s.cap[2] && ctx.nearEnSp[i] > 0 ? 12 : -4;
      return (i == s.cap[2] || [2, 17, 30, 41].includes(i) ? 14 : 3) + (ctx.adjEnSp[i] > 0 ? 8 : -4);
    }
    if (cmd == "pick") return s.sc == 3 && a.amount > (t.limit || 0) ? 9 : -4;
    if (cmd == "drop") {
      // In Sc1/Sc2, dropping 1 troop on an uncontrolled base/rural hex to spread the guerrilla web without over-stacking!
      if (s.sc != 3 && a.amount >= 1 && sp(s, i) - a.amount >= 1 && sp(s, i) - a.amount <= 2 && N[i].base_area) return 5;
      return -6;
    }
    if (cmd == "repair") return s.sc == 3 ? 8 : 2;
    return 0;
  }

  if (t.k == "flags") {
    const z = area(i),
      pr = ctx.prov[z],
      canFinish = pr.cur != 2 && pr.c2 + (t.left || 1) >= pr.th ? pr.sw * 1.6 + 16 : 0;
    return 14 + canFinish + ccpProvinceSwing(s, ctx, i) * 1.45 + (N[i].base_area ? 18 : 0) + ccpWorth(s, ctx, i) * 0.4;
  }

  if (t.k == "redeploy") {
    if (i == s.cap[2] && sp(s, i) - a.n < 3) return -25;
    if (ctx.adjEnSp[i] > 0 && sp(s, i) - a.n < 2) return -14;
    let dstOver = s.sc != 3 && !ctx.nearEnSp[j] && sp(s, j) + a.n > (s.b[j].a ? 6 : 2) ? -18 : 0;
    let srcOver = s.sc != 3 && !ctx.nearEnSp[i] && sp(s, i) >= (s.b[i].a ? 7 : 3) ? 12 : 0;
    let dstScore =
      dstOver +
      (s.sc == 3 && s.b[j].a && sp(s, j) < 14 ? 22 : 0) +
      bestPull(ctx, j, sp(s, j) + a.n, 9) * 0.55 +
      (ctx.adjEnSp[j] > 0 ? 9 : 0) -
      sp(s, j) * 0.25;
    let srcScore =
      -srcOver +
      (s.sc == 3 && s.b[i].a ? 14 : 0) +
      bestPull(ctx, i, sp(s, i), 9) * 0.45 +
      (ctx.adjEnSp[i] > 0 ? 9 : 0);
    return dstScore - srcScore;
  }

  if (t.k == "campaign") {
    let ownSp = sp(s, i);
    let pull = bestPull(ctx, i, ownSp, 9);
    let goodTargets = land[i].filter(
      (k) => s.b[k].s == 5 || (isEnemyAt(s, 2, k) && ownSp >= sp(s, k) * 0.95),
    ).length;
    return ownSp * 1.2 + (b.a ? 8 : 0) + rank(s, b).A * 2 + pull * 0.75 + goodTargets * 10 + (b.l.length ? 3 : 0);
  }

  if (t.k == "cup") {
    let toB = s.b[i],
      score = sp(s, i) * 1.5 + tier(i) * 1.3;
    if (toB.a && !toB.l.length) score += 36;
    else if (toB.a && toB.l.includes("C01") && toB.l.length < 2) score += 26;
    else if (!toB.l.length && toB.n >= 2) score += 18;
    else if (toB.a && toB.l.length < 3) score += 10 - toB.l.length * 2;
    else score -= toB.l.length * 4;
    if (ctx.adjEnSp[i] > 0) score += 6;
    return score;
  }

  if (t.k == "leader") {
    let fromB = s.b[a.from],
      toB = s.b[i];
    if (fromB.a && (isBossOf(s, fromB, id) || t.bosses?.[a.from] == id)) return -90;
    let score = 0;
    if (!toB.l.length && toB.n >= 3) score += 14;
    else if (toB.a && toB.l.includes("C01") && toB.l.length < 2) score += 22;
    else if (toB.a && toB.l.length < 2 && sp(s, i) >= 6) score += 8;
    else score -= 6;
    if (fromB.l.length >= 2) score += 4;
    else if (hasAdjEnemy(s, 2, a.from) && sp(s, a.from) >= 4) score -= 12;
    return score;
  }

  if (t.k == "evade") {
    let x = s.bat;
    let attSp = x.b.n + x.b.g + x.b.u,
      defSp = sp(s, x.i);
    // Guerrilla Doctrine ("敵進我退"): always evade with pure guerrillas or outnumbered forces (except Yan'an/Ruijin capital at reasonable odds)!
    if (x.i == s.cap[2] && defSp >= attSp * 0.85) return -16;
    if (s.b[x.i].l.includes("C01") && (!s.b[x.i].a || s.b[x.i].l.length < 2) && attSp >= defSp) return 30;
    if (!s.b[x.i].n && s.b[x.i].u > 0) return 26 + ccpWorth(s, ctx, j) * 0.3;
    if (s.sc != 3 && attSp >= defSp * 1.15) return 18 + (ctx.sup2.has(j) ? 6 : -4) + ccpWorth(s, ctx, j) * 0.3;
    if (defSp >= attSp * 0.95) return -8;
    return (attSp - defSp) * 1.8 + ccpWorth(s, ctx, j) * 0.3;
  }

  if (t.k == "support") {
    let x = s.bat;
    if (t.kind == "hero") return x && (x.i == s.cap[2] || x.total >= 14) ? 14 : -10;
    return x && x.total >= 8 ? 10 : 1;
  }

  if (t.k == "react") {
    // Exact Turn-8 Round-7 Surrender Card Preservation!
    if (s.sc == 2 && s.t == 8 && !s.perm.surrendered && s.hand[2].length <= 7 - s.paid[2]) {
      if (!(s.bat && s.bat.i == s.cap[2])) return -120;
    }
    let x = s.bat;
    if (t.window == "ai") {
      if (id == "W40" || id == "W38") return 34;
      if (id == "W39") return 28;
      return 12;
    }
    if (id == "S15" && x) {
      let isAtt = x.h == 2,
        myDice = isAtt ? x.a : x.d;
      if (!myDice) return -10;
      let sum = myDice[0] + myDice[1];
      if (sum <= 5) return 16;
      if (sum == 6 && x.total >= 10) return 8;
      return -10;
    }
    if (id == "S18" || id == "C30") {
      if (!x) return -8;
      let attSp = x.b.n + x.b.g + x.b.u,
        defSp = sp(s, x.i);
      return defSp < attSp * 0.75 || (id == "C30" && attSp >= defSp) ? 18 : -8;
    }
    if (id == "W25" || id == "W35") return x && x.total >= 4 ? 26 : 10;
    if (id == "C29") return 34;
    if (t.window == "move") {
      let mSp = t.march ? sp(s, t.march.i) : 0;
      return mSp >= 5 ? 11 : 1;
    }
    if (x) {
      if (x.total >= 16 || x.i == s.cap[2]) return 18;
      if (x.total >= 7) return 10;
      return 0;
    }
    return 6;
  }

  if (t.kind == "aid") {
    if (a.fix) return 22;
    let overPen = s.sc != 3 && !ctx.nearEnSp[i] && sp(s, i) >= (s.b[i].a ? 6 : 3) && !(s.perm.W31 && [75, 76].includes(i)) ? 14 : 0;
    return (
      -overPen +
      (s.sc == 3 && s.b[i].a && sp(s, i) < 14 ? 24 : 0) +
      (!s.b[i].a && s.b[i].l.length && sp(s, i) < 5 && ctx.armyCount < [0, 3, 2, 5][s.sc] ? 18 : 0) +
      bestPull(ctx, i, sp(s, i) + 3, 9) * 0.45 +
      (ctx.adjEnSp[i] > 0 ? 10 : 0) +
      ccpWorth(s, ctx, i) * 0.4
    );
  }
  if (t.kind == "return") {
    return (s.b[i].a && s.b[i].l.length < 3 ? 20 : 0) + (!s.b[i].l.length ? 16 : 0) + sp(s, i) * 1.4;
  }
  if (t.kind == "recover") return a.skip ? -10 : ccpEventScore(s, ctx, a.get);
  if (t.kind == "intercept") {
    let mySp = sp(s, a.x),
      attSp = t.ctx.b.n + t.ctx.b.g + t.ctx.b.u;
    return mySp >= attSp * 1.2 ? 12 + (mySp - attSp) : -12;
  }
  if (t.kind == "retreat")
    return ccpWorth(s, ctx, j) + (ctx.sup2.has(j) ? 14 : -12) - ctx.adjEnSp[j] * 0.5;
  if (t.kind == "bid") return s.pol < 0 || (s.sc == 2 && s.t == 8) ? 14 : 6;
  if (t.kind == "first") return a.first == 2 ? 12 : 0;
  if (t.kind == "promote") return 14;
  return i ? ccpWorth(s, ctx, i) - sp(s, i) * 0.18 : a.id ? 6 : 1;
}

// ============================================================================
// SYMMETRIC PAIRED CRN-MCTS SEARCH ENGINE (DISPATCHING DISTINCT FACTION BRAINS)
// ============================================================================

function evaluateFaction(s, h) {
  return h == 1 ? kmtEvaluate(s) : ccpEvaluate(s);
}

function buildContext(s, h, needTargets = true, isPlay = false) {
  return h == 1 ? kmtContext(s, needTargets, isPlay) : ccpContext(s, needTargets, isPlay);
}

function ranked(s, rand, noise = 0) {
  let t = s.q[0],
    h = t.h,
    needTargets =
      t.k == "play" ||
      t.k == "march" ||
      t.k == "redeploy" ||
      t.k == "campaign" ||
      (t.k == "choice" && t.kind == "aid"),
    ctx = buildContext(s, h, needTargets, t.k == "play");
  return legalActions(s)
    .map((a) => ({ a, v: (h == 1 ? kmtPriority(s, a, t, ctx) : ccpPriority(s, a, t, ctx)) + noise * rand() }))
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

function dedupeChoices(rows, limit = 14) {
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

function rolloutSide(world, h, act, maxSteps, includeReply = false) {
  let trial = structuredClone(world),
    opp = 3 - h,
    oldOpp = trial.paid[opp],
    turn0 = trial.t,
    r = (trial.seed ^ 0x9e3779b9) >>> 0,
    rand = () => (r = (Math.imul(r, 1664525) + 1013904223) >>> 0) / 4294967296;
  applyAction(trial, act, true);
  let vAfterOwn = null;
  for (let step = 0; step < maxSteps && !trial.end; step++) {
    let nq = trial.q[0];
    if (trial.t != turn0) break;
    if (!includeReply) {
      if (trial.paid[opp] > oldOpp) break;
      if (nq.h != h && (nq.k == "play" || nq.k == "redeploy" || nq.k == "bid" || nq.k == "cup")) break;
    } else {
      if (vAfterOwn === null && nq.h != h && (nq.k == "play" || nq.k == "redeploy" || nq.k == "bid" || nq.k == "cup")) {
        vAfterOwn = evaluateFaction(trial, h);
      }
      if (trial.paid[opp] > oldOpp && nq.k == "play" && nq.h == h) break;
    }
    let nextA = ranked(trial, rand, 0)[0]?.a;
    if (!nextA) break;
    applyAction(trial, nextA, true);
  }
  let vEnd = evaluateFaction(trial, h);
  return includeReply && vAfterOwn !== null ? vAfterOwn * 0.65 + vEnd * 0.35 : vEnd;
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
    rows = ranked(view, random, ms ? 0 : 0.04);
  if (rows.length == 1) {
    recordAudit(audit, rows, rows[0].a, "forced", "v");
    return rows[0].a;
  }

  // Hard Horizon Guard: Never let short-horizon battle MCTS burn the Turn-8 Round-7 surrender card!
  if (
    view.sc == 2 &&
    view.t == 8 &&
    !view.perm.surrendered &&
    view.q[0].k == "react" &&
    view.hand[h].length <= 7 - view.paid[h]
  ) {
    let emergency =
      h == 1
        ? view.bat && [78, 86].includes(view.bat.i) && pc(view, 164 - view.bat.i) == 3
        : view.bat && view.bat.i == view.cap[2] && sp(view, view.cap[2]) <= 3;
    if (!emergency) {
      let skipRow = rows.find((x) => x.a.skip);
      if (skipRow) {
        recordAudit(audit, rows, skipRow.a, "保留受降手牌", "v");
        return skipRow.a;
      }
    }
  }

  // Fast Mode (ms == 0): Symmetric 1-world CRN lookahead for BOTH factions (evaluating with their distinct strategic brains!)
  if (!ms) {
    if (!s.sim && (h == 1 || h == 2)) {
      let qk = view.q[0].k;
      if (qk == "play" || qk == "campaign") {
        let limit = view.sc == 2 && view.perm.surrendered ? 10 : 7;
        let cands = dedupeChoices(rows, limit);
        const keyTypes =
          h == 1
            ? ["lower", "purge", "dip", "event", "pc", "build"]
            : ["rebel", "event", "build"];
        for (let actType of keyTypes) {
          let found = rows.find((x) => x.a.act == actType && x.v > 10);
          if (found && !cands.includes(found)) cands.push(found);
        }
        let base = evaluateFaction(view, h);
        let maxSteps = view.sc == 2 && view.perm.surrendered ? 20 : 15;
        let world = sample(view, h, random);
        let checkReply = view.sc == 3 && qk == "play";
        let bestA = cands[0].a,
          bestV = -Infinity;
        for (let ci = 0; ci < cands.length; ci++) {
          let row = cands[ci];
          let sum = rolloutSide(world, h, row.a, checkReply && ci < 3 ? 20 : maxSteps, checkReply && ci < 3) - base;
          let scVal = sum + row.v * 0.28;
          row.score = scVal;
          if (scVal > bestV) {
            bestV = scVal;
            bestA = row.a;
          }
        }
        recordAudit(audit, cands, bestA, "CRN前瞻", "score");
        return bestA;
      }
    }
    recordAudit(audit, rows, rows[0].a, "直覺評分", "v");
    return rows[0].a;
  }

  // Deep / Lite / Balanced MCTS (ms > 0): Paired Common-Random-Numbers Dual-Horizon MCTS for BOTH Factions!
  let qk = view.q[0].k;
  let limit = qk == "play" || qk == "campaign" ? 11 : qk == "march" ? 6 : 8;
  let choices = dedupeChoices(rows, limit);
  if (qk == "play") {
    const keyTypes =
      h == 1
        ? ["lower", "purge", "dip", "event", "pc", "build"]
        : ["rebel", "event", "build"];
    for (let actType of keyTypes) {
      let found = rows.find((x) => x.a.act == actType && x.v > 10);
      if (found && !choices.includes(found)) choices.push(found);
    }
  }
  let best = choices[0].a,
    bestScore = -Infinity,
    deadline = performance.now() + ms,
    n = 0,
    base = evaluateFaction(view, h),
    maxSteps = qk == "play" || qk == "campaign" ? 26 : 16,
    includeReply = qk == "play" || qk == "campaign";
  do {
    let world = sample(view, h, random);
    for (let row of choices) {
      let v = rolloutSide(world, h, row.a, maxSteps, includeReply) - base;
      row.total = (row.total || 0) + v;
      row.n = (row.n || 0) + 1;
      row.score = row.total / row.n + row.v * 0.25;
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
