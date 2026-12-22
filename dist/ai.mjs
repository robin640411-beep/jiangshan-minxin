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
  tier = (i) => (objective.includes(i) ? 4 : N[i].base_area ? 2 : N[i].rail_hub ? 1.5 : 0.4);
function worth(s, h, i) {
  let n = tier(i);
  if (s.sc == 1 && h == 2 && N[i].base_area) n += 3;
  if (s.sc == 2 && [78, 86].includes(i)) n += 9;
  if (s.sc == 3 && [41, 42, 56].includes(i)) n += 6;
  if (i == s.cap[h]) n += 9;
  if (i == s.cap[3 - h] && s.sc != 2) n += 10;
  return n;
}
function evaluate(s, h) {
  if (s.end) return s.end.w == h ? 1e5 : s.end.w ? -1e5 : 0;
  let { val } = scores(s);
  function value(v) {
    let a = supply(s, v),
      n =
        val[v] * (s.sc == 1 ? 0.4 : s.sc == 3 ? 13 : 2) +
        s.sw[v] +
        s.hand[v].length * 2 +
        (v == 2 ? 1 : -1) * s.pol * 2 -
        (v == 1 ? s.inf * 4 : 0);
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
      if (!a.has(i)) n -= sp(s, i) * 0.85;
      if (land[i].some((j) => s.b[j].s && s.b[j].s != v)) n += Math.min(sp(s, i), 6) * 0.28;
      if (v == 1 && b.g) n -= s.unrest[Z(i)] * 0.7;
    }
    return n;
  }
  return (
    value(h) -
    value(3 - h) -
    (s.sc == 2 ? [78, 86].filter((i) => pc(s, i) == 3).length * 50 + s.p.filter((x) => x == 3).length * 6 : 0)
  );
}
function priority(s, a, t, h) {
  let { i, j, id, act, cmd } = a,
    b = s.b[i],
    opp = 3 - h;
  if (a.skip)
    return (
      {
        redeploy: 3,
        march: 1,
        evade: 3,
        support: t.kind == "scout" ? 9 : 3,
        leader: 6,
        bid: 3,
        react: 2,
        fleet: 5,
        campaign: 0,
      }[t.k] ?? 0
    );
  if (t.k == "play") {
    if (act == "event") {
      if (forced(s, id)) return 80;
      if (id == "C39" || id == "C38") return 35;
      if (id == "S23") return 10;
      if (C[id].category.includes("campaign")) return 14 + C[id].oc;
      let v = C[id].category == "persistent" ? 19 : 10;
      if (C[id].text.includes("意志")) v += 3;
      if (h == 1 && s.inf >= 3 && C[id].text.includes("通膨")) v += 4;
      if (id == "E32" || id == "E42" || id == "C32" || id == "W26") v += 6;
      if (id == "C02" && h == 2 && !s.b[61].g && !s.b[90].g) return 1;
      return v;
    }
    let tax = C[id].oc * 0.5 + (C[id].category == "interrupt" ? 1 : 0);
    if (act == "go")
      return (
        (h == 1 && i == s.cap[1] && sp(s, i) <= 4 ? -5 : 0) +
        (h == 1 && s.sc == 1 && land[i].some((j) => s.b[j].s == 2) ? 4 : 0) +
        4 +
        Math.min(sp(s, i), 6) +
        rank(s, b).A +
        Math.max(
          0,
          ...land[i].map((j) =>
            (s.b[j].s == opp && s.sc != 2) || s.b[j].s == 3
              ? Math.min(10, sp(s, i) - sp(s, j) + worth(s, h, j))
              : pc(s, j) != h
                ? 2
                : 0,
          ),
        ) -
        tax
      );
    if (act == "rebel") return 2 + agitation(s, i) + worth(s, h, i) - tax;
    if (act == "build") return 12 - tax;
    if (act == "spy") return (b.g ? 6 : 1) + tier(i) - tax;
    if (act == "dip") return 10 + s.unrest[a.z] - tax;
    if (act == "purge") return 11 - tax;
    if (act == "lower") return s.inf * 7 - tax;
    if (act == "pc") return (h == 1 && s.sc == 1 ? 6 : 2) + C[id].oc * 2;
    return act == "discard" ? -5 : 0;
  }
  if (t.k == "march") {
    let src = s.b[t.i];
    if (cmd == "step") {
      let w = worth(s, h, j),
        n = sp(s, t.i);
      let risk = h == 1 && s.cap[h] == t.i && n <= 5 ? 10 : 0;
      if (a.en) {
        let f = forecast(s, a);
        return (
          w - risk + (h == 1 && s.sc == 1 && s.b[j].s == 2 ? 4 : 0) + (f.win - 45) * 0.28 + (f.dl - f.al) * 2
        );
      }
      if (s.b[j].s == 5) return 28;
      if (s.b[t.i].s == h && s.f[t.i] != h && t.path.length > 1 && pc(s, j) == h) return -1;
      let front = land[j].some((k) => s.b[k].s && (s.b[k].s == 3 || (s.b[k].s == opp && s.sc != 2)));
      return (
        -risk +
        (s.f[j] == h || s.p[+N[j].province_id.slice(1) - 1] == h ? 0 : 4) +
        w * 0.65 +
        (front ? 2 : 0) -
        (sp(s, j) > 5 ? 5 : 0) -
        a.c * 0.6 +
        (j == t.target ? 10 : 0) -
        (t.path.length > 3 ? 3 : 0)
      );
    }
    return (
      {
        drop: 0,
        pick: 6,
        flag: a.commissar ? 14 : sp(s, i) >= 5 ? 8 : 2,
        repair: 6,
        cut: pc(s, j) == h ? -2 : 4,
        fort: worth(s, h, i) * 0.6,
        train: 7,
      }[cmd] || 0
    );
  }
  if (t.k == "redeploy")
    return (
      (h == 1 && s.sc == 1 && land[j].some((i) => s.b[i].s == 2) ? 6 : 0) -
      (i == s.cap[h] ? 10 : 0) +
      worth(s, h, j) -
      worth(s, h, i) +
      Math.min(sp(s, i) - sp(s, j), 6) -
      Math.abs(2 - a.n)
    );
  if (t.k == "campaign")
    return sp(s, i) + rank(s, b).A + land[i].filter((j) => s.b[j].s && s.b[j].s != h).length * 2;
  if (t.k == "leader") return 1;
  if (t.k == "evade") {
    let x = s.bat;
    return x.b.n + x.b.g - sp(s, x.i) + tier(j);
  }
  if (t.k == "support") return t.kind == "hero" ? 2 : t.kind == "scout" ? 1 : 8;
  if (t.k == "react" && s.sc == 2 && s.t == 8 && s.hand[h].length <= 7 - s.r) return -10;
  if (t.k == "react") return id == "S18" ? 1 : id == "S15" && s.bat?.a?.[0] >= 5 ? 1 : 7;
  if (t.kind == "finance") return a.print ? (s.inf >= 3 ? 0 : 5) : 3;
  if (t.kind == "pay") return a.pay ? 6 : a.refuse ? (s.unrest[t.z] ? 1 : 4) : 2;
  if (t.kind == "intercept") return sp(s, a.x) - t.ctx.b.n - t.ctx.b.g;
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
    rows = ranked(view, random, ms ? 0 : 2.5);
  if (!ms || rows.length == 1) return rows[0].a;
  let seen = new Set(),
    choices = rows
      .filter(({ a }) => {
        let k = a.act == "go" ? a.i + "-" + a.act : a.act == "event" ? a.id : a.act || a.index;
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
      for (let step = 0; step < 16 && !trial.end; step++) {
        if (trial.paid[3 - h] > old && trial.q[0].k == "play") break;
        let a = ranked(trial, random, 3)[0]?.a;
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
