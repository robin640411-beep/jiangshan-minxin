import {
  N,
  P,
  C,
  L,
  ids,
  Z,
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
} from "./engine.mjs";

const objective = [41, 42, 56, 69, 86, 17, 2, 76, 63, 10, 30, 78, 34, 26, 61, 22, 51],
  surrenderCities = [17, 19, 22, 26, 30, 41, 42, 56, 69, 61, 59],
  tier = (i) => (objective.includes(i) ? 4 : N[i].base_area ? 2 : N[i].rail_hub ? 1.5 : 0.4);

const isEnemyAt = (s, h, j) => {
  const f = s.b[j]?.s;
  return !!f && f != h && (f == 3 || f == 4 || (f == 3 - h && s.sc != 2));
};

const hasAdjEnemy = (s, h, i) => land[i].some((j) => isEnemyAt(s, h, j));

function worth(s, h, i) {
  let n = tier(i);
  if (s.sc == 1 && N[i].base_area) n += h == 2 ? 3.5 : 3;
  if (s.sc == 2 && [78, 86].includes(i)) n += 9;
  if (s.sc == 2 && s.t >= 7 && surrenderCities.includes(i)) n += 4;
  if (s.sc == 3 && [41, 42, 56].includes(i)) n += 6;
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
  return (
    value(h) -
    value(3 - h) -
    (s.sc == 2 ? [78, 86].filter((i) => pc(s, i) == 3).length * 50 + s.p.filter((x) => x == 3).length * 6 : 0)
  );
}

function cardOcTax(s, h, id, act, m) {
  const c = C[id];
  const ownSide = h == 1 ? "KMT" : "CCP";
  let tax = c.oc * 1.35;
  if (c.category.includes("campaign")) tax += 5.5;
  else if (c.category == "persistent") tax += 6.5;
  else if (c.category == "interrupt") tax += 2.2;
  else if (c.side == ownSide) tax += 2.0;
  // Prefer spending enemy cards as OC (classic CDG discipline)
  if (c.side != "NEUTRAL" && c.side != ownSide) tax -= 1.8;
  // Penalize burning high-OC card on small unled scatter division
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

function priority(s, a, t, h) {
  let { i, j, id, act, cmd } = a,
    b = s.b[i],
    opp = 3 - h;

  if (a.skip) {
    if (t.k == "march") return t.path.length <= 1 && t.mp >= 2 ? -8 : 1.5;
    if (t.k == "redeploy") return 2.5;
    if (t.k == "leader") return 3;
    if (t.k == "support") return t.kind == "scout" ? 4 : 3;
    if (t.k == "react") return 3;
    return (
      {
        evade: 3,
        bid: 3,
        fleet: 5,
        campaign: -2,
      }[t.k] ?? 0
    );
  }

  if (t.k == "play") {
    if (act == "event") {
      if (forced(s, id)) return 80;
      if (id == "C39" || id == "C38") return 35;
      if (id == "S23") return 11;
      if (C[id].category.includes("campaign")) return 15 + C[id].oc;
      let v = C[id].category == "persistent" ? 20 : 11;
      if (C[id].text.includes("意志")) v += 3;
      if (h == 1 && s.inf >= 3 && C[id].text.includes("通膨")) v += 4.5;
      if (id == "E32" || id == "E42" || id == "C32" || id == "W26") v += 6;
      if (id == "C02" && h == 2 && !s.b[61].g && !s.b[90].g) return 1;
      return v;
    }
    let tax = cardOcTax(s, h, id, act, a.m);
    if (act == "go") {
      let ownSp = a.m || Math.min(sp(s, i), b.a ? (s.sc == 3 ? 15 : h == 1 ? 12 : 10) : 6);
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
      return (
        (capThreat && bestOpp < 8 ? -16 : 0) +
        (h == 1 && s.sc == 1 && land[i].some((k) => s.b[k].s == 2) && ownSp >= 3 ? 4 : 0) +
        3 +
        Math.min(ownSp, 6) * 0.85 +
        rank(s, b).A +
        bestOpp -
        tax
      );
    }
    if (act == "rebel") return 2 + agitation(s, i) + worth(s, h, i) * 0.8 - tax;
    if (act == "build") return 13 - tax;
    if (act == "spy") return (b.g ? 6.5 : 1.5) + tier(i) - tax;
    if (act == "dip") return 11 + s.unrest[a.z] - tax;
    if (act == "purge") return 12 - tax;
    if (act == "lower") return s.inf * 7.5 - tax;
    if (act == "pc") return (h == 1 && s.sc == 1 ? 6 : 2.5) + C[id].oc * 2 - tax * 0.4;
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
        return (
          expectedWorth +
          edge -
          suicidePen -
          capRisk +
          (h == 1 && s.sc == 1 && s.b[j].s == 2 && f.win >= 45 ? 4 : 0) +
          (j == t.target && f.win >= 40 ? 6 : 0)
        );
      }
      if (s.b[j].s == 5) return 28;
      if (s.b[t.i].s == h && s.f[t.i] != h && t.path.length > 1 && pc(s, j) == h) return -2;
      let front = hasAdjEnemy(s, h, j);
      let unctrl = pc(s, j) != h ? 4.5 : 0;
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
        flag: a.commissar ? 14 : sp(s, i) >= 5 ? 8.5 : 3,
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
    // Strict asymmetric potential delta -> prevents A->B->A ping-pong!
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
    // Never relieve a boss unless necessary, prioritize filling leaderless frontline stacks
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
    // Evade only when significantly outnumbered or fragile light unit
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
    // CAS / intercept Japanese air
    return x && (x.planes > 0 || x.total >= 6 || important) ? 10 : 1;
  }

  if (t.k == "react") {
    if (s.sc == 2 && s.t == 8 && s.hand[h].length <= 7 - s.r) return -10;
    let x = s.bat;
    if (id == "S15" && x) {
      let isAtt = x.h == h,
        myB = isAtt ? x.b : s.b[x.i],
        myDice = isAtt ? x.a : x.d;
      if (a.cancel) {
        return h == 1 && s.sc != 2 && myB.g > 0 && myDice && myDice[0] <= (s.temp.blue2 ? 2 : 1) ? 12 : -15;
      }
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
  return legalActions(s)
    .map((a) => ({ a, v: priority(s, a, t, h) + noise * rand() }))
    .sort((a, b) => b.v - a.v);
}

function sample(view, h, random) {
  let s = structuredClone(view);
  s.seed = (random() * 4294967296) >>> 0;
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
    let n = 30 - s.ai.length;
    s.ai = [
      "J01",
      "J02",
      ...[
        [3, 10],
        [11, 16],
        [17, 25],
        [26, 28],
      ].flatMap(([a, b]) =>
        shuffle(Array.from({ length: b - a + 1 }, (_, i) => "J" + String(i + a).padStart(2, "0"))),
      ),
      "J29",
      "J30",
    ].slice(n);
  }
  if (s.sc == 1) s.ai = shuffle(Object.keys(C).filter((x) => x.startsWith("WA"))).slice(0, s.ai.length);
  return s;
}

export function chooseAIAction(s, ms = 0, progress) {
  let h = s.q[0].h,
    r = (s.serial * 521 + 101 * h + s.t * 659 + s.sc * 7) >>> 0,
    random = () => (r = (Math.imul(r, 1664525) + 1013904223) >>> 0) / 4294967296;
  let view = s.sim ? s : getPlayerView(s, h),
    rows = ranked(view, random, ms ? 0 : 0.4);
  if (!ms || rows.length == 1) return rows[0].a;
  let seen = new Set(),
    choices = rows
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
      .slice(0, 16);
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
  return best;
}
