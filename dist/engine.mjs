import D from "./data.mjs";
export const { cards: C, leaders: L, map: M } = D,
  N = [null, ...M.nodes],
  ids = M.nodes.map((n) => n.id),
  P = M.provinces,
  side = ["中立", "國府", "中共", "日軍", "軍閥", "受降軍"],
  scenes = ["", "十年內戰", "全面抗戰", "國共決戰"],
  years = ["", "1927 — 1936", "1937 — 1945", "1945 — 1949"];
const all = Object.keys(C),
  main = all.slice(0, 156),
  K = 1,
  R = 2,
  J = 3,
  G = 4,
  city = [41, 42, 56, 86, 69],
  capitals = [2, 10, 17, 22, 26, 34, 41, 44, 48, 56, 61, 59, 69, 70, 78, 84],
  ca = [...city, 17];
export const area = (i) => +N[i].province_id.slice(1) - 1,
  zones = [...new Set(P.map((p) => p.theater))],
  Z = (i) => zones.indexOf(N[i].theater),
  name = (i) => N[i]?.short_name || "後方",
  adj = N.map(() => []),
  land = N.map(() => []),
  edge = (i, j) => Math.min(i, j) * 100 + Math.max(i, j),
  roads = {};
for (let e of M.edges) {
  let { from: i, to: j, type: t } = e;
  roads[edge(i, j)] = t;
  for (let a of [
    [i, j],
    [j, i],
  ]) {
    adj[a[0]].push(a[1]);
    if (t != "sea") land[a[0]].push(a[1]);
  }
}
const clamp = (x, l, h) => Math.min(h, Math.max(l, x)),
  by = (a, f) => a.reduce((x, y) => (x == null || f(y) > f(x) ? y : x), null),
  rng = (s) => (s.seed = (Math.imul(1664525, s.seed) + 1013904223) >>> 0) / 4294967296,
  die = (s) => 1 + Math.floor(6 * rng(s)),
  roll = (s) => die(s) + die(s),
  pick = (s, a) => a[Math.floor(rng(s) * a.length)];
function shuffle(s, a) {
  for (let i = a.length; i > 1; i--) {
    let j = Math.floor(rng(s) * i);
    [a[i - 1], a[j]] = [a[j], a[i - 1]];
  }
  return a;
}
export const distance = N.map((_, i) => {
  let d = Array(91).fill(100),
    q = [i];
  d[i] = 0;
  for (let a of q)
    for (let b of adj[a])
      if (d[b] > d[a] + 1) {
        d[b] = d[a] + 1;
        q.push(b);
      }
  return d;
});
export function log(s, t) {
  if (!s.sim) {
    s.log.unshift("第" + s.t + "回 · " + s.r + "輪　" + t);
    s.log.length = Math.min(s.log.length, 500);
  }
}
const blank = (s = 0, n = 0, g = 0, u = 0) => ({ s, n, g, u, l: [], a: 0, e: 0 }),
  num = (b) => b.n + b.g + b.u,
  reg = (b) => b.n + b.g,
  mine = (s, h) => ids.filter((i) => s.b[i].s == h),
  enemy = (s, h, v) => v && v != h && v != 5 && !(s.sc == 2 && h + v == 3),
  toId = (pre, n) => pre + ("0" + n).slice(-2);
const provInvaded = (s, z) => P[z].nodes.some((k) => s.perm["jp" + k]);
function ufProtected(s, h, i) {
  if (h > 2 || s.sc != 2 || s.perm.surrendered) return false;
  if (s.f[i] == 3 - h) return true;
  if (!s.f[i] && s.p[area(i)] == 3 - h) {
    if (s.perm["jp" + i]) return false;
    if (N[i].base_area && ![0, 6, 7].includes(Z(i)) && provInvaded(s, area(i))) return false;
    return true;
  }
  return false;
}
export const sp = (s, i) => num(s.b[i]),
  pc = (s, i) => {
    const bs = s.b[i].s,
      fi = s.f[i],
      pa = s.p[area(i)] || 0;
    if (bs > 0 && bs <= 2 && !s.perm["jp" + i] && ufProtected(s, bs, i)) return fi || pa;
    return bs || fi || pa;
  },
  face = (s, id) => L[id]?.[s.flip[id] ? "back" : "front"] || { S: 1, A: 0, D: 0, P: 0 },
  boss = (s, b) => by(b.l, (x) => +face(s, x).P || 0),
  tag = (s, b, k) => b.l.some((x) => face(s, x).tag == k),
  rank = (s, b) => face(s, boss(s, b)),
  loc = (s, id) => ids.find((i) => s.b[i].l.includes(id)),
  rail = (s, i, j) => roads[edge(i, j)]?.includes("rail") && !s.cut[edge(i, j)],
  size = (s, h) => (h == 3 ? 12 : h == 4 ? 10 : s.sc == 3 ? 15 : h == 1 ? 12 : 10);
export const warlordArmyZones = [0, 1, 2, 5];
export const warlordArmyNames = ["", "奉系東北軍", "晉綏軍", "西北軍", "新桂系聯軍"];
export const cupSchedule = [
  null,
  { 1: { 2: 2, 3: 2, 4: 1 }, 2: { 2: 4, 3: 4, 4: 4, 5: 3 }, 4: { 2: 2, 3: 1, 4: 1 } },
  { 1: { 2: 6, 3: 5, 4: 5, 5: 4, 6: 2, 7: 2 }, 2: { 2: 3, 3: 2, 4: 2, 5: 1 } },
  { 1: { 2: 4, 3: 3, 4: 2, 5: 2 }, 2: { 2: 1 } },
];
const cupPools = [
  null,
  {
    1: ["K09", "K10", "K12", "K15", "K16"],
    2: ["C04", "C07", "C08", "C10", "C14", "C15", "C16", "C17", "C19", "C20", "C21", "C22", "C23", "C24", "C26"],
    4: ["W14", "W16", "W17", "W07"],
  },
  {
    1: [
      "K13", "K14", "K15", "K16", "K18", "K19", "K20", "K21", "K22", "K23", "K11", "K17",
      "W01-", "W10", "W11-", "W17", "W18", "W19", "W20", "W21", "W22", "W23-", "W24", "W25",
    ],
    2: ["C11", "C13-", "C15", "C22", "C23", "C24", "C25", "C26"],
    3: ["J01", "J02", "J03", "J05", "J06", "J07", "J08", "J09", "J10", "J11", "J12", "J13", "J14", "J15"],
  },
  {
    1: ["K02-", "W04-", "K15-", "W18", "K22-", "K23-", "W09-", "W11-", "W12-", "W14-", "W22"],
    2: ["C02-"],
  },
];
const setup = [
  [],
  [
    [41, 1, 4, 0, 0, "K01 K02", 1, 1],
    [42, 1, 2],
    [56, 1, 4, 0, 0, "K03 K05", 2],
    [59, 1, 3, 0, 0, "K04 K06"],
    [30, 1, 2, 0, 0, "K07"],
    [44, 1, 1],
    [48, 1, 0, 2, 0, "W13"],
    [61, 1, 0, 2, 0, "W21"],
    [63, 2, 4, 0, 0, "C01 C02 C03", 1],
    [62, 2, 2, 0, 1, "C05 C06"],
    [53, 2, 2, 0, 1, "C11 C12"],
    [57, 2, 1, 0, 1, "C13"],
    [49, 2, 0, 0, 1],
    [73, 2, 0, 0, 1, "C09"],
    [75, 2, 0, 0, 1, "C18"],
    [10, 4, 0, 4, 0, "W03", 1],
    [1, 4, 0, 2, 0, "W23"],
    [22, 4, 0, 4, 0, "W02 W06", 2, 1],
    [17, 4, 0, 2, 0, "W08"],
    [34, 4, 0, 4, 0, "W01 W09", 3],
    [26, 4, 0, 2, 0, "W10"],
    [70, 4, 0, 4, 0, "W04 W05", 4],
    [69, 4, 0, 3, 0, "W11 W12"],
    [84, 4, 0, 3, 0, "W15"],
    [90, 4, 0, 2, 0, "W18"],
    [82, 4, 0, 2, 0, "W24"],
  ],
  [
    [18, 3, 7, 0, 0, "J04", 1],
    [10, 3, 5, 0, 0, "J16"],
    [12, 3, 3],
    [2, 3, 3],
    [5, 3, 2],
    [41, 1, 4, 0, 0, "K01 K02-", 0, 1],
    [42, 1, 5, 0, 0, "K03 K04 W12- K12", 1, 0, 1],
    [17, 1, 0, 3, 0, "W08- W07"],
    [22, 1, 2, 4, 0, "W02- W06 K07", 2, 1],
    [30, 1, 2, 4, 0, "W04- W05- K10 W09", 3],
    [56, 1, 4, 0, 0, "K06 K08", 4],
    [61, 1, 0, 2],
    [69, 1, 0, 2, 0, "W14-"],
    [78, 1, 3, 0, 0, "K09-"],
    [86, 1, 0, 3, 0, "W15- W16"],
    [76, 2, 3, 0, 0, "C01- C03"],
    [21, 2, 4, 0, 1, "C02 C05 C06 C14", 1],
    [25, 2, 2, 0, 1, "C08 C09 C21"],
    [43, 2, 2, 0, 1, "C16 C17 C10 C07", 2],
    [8, 2, 0, 0, 1, "C20"],
  ],
  [
    [41, 1, 4, 0, 0, "K01- K03- K04-"],
    [42, 1, 1],
    [10, 1, 6, 2, 0, "K08- K11- K07- K17-", 1, 0, 1],
    [5, 1, 0, 1, 0, "W20"],
    [30, 1, 7, 2, 0, "K05- K14 K18- K19- K13", 2, 0, 1],
    [17, 1, 2, 4, 0, "W06", 3],
    [19, 1, 0, 1],
    [56, 1, 4, 3, 0, "W05- K16-", 4],
    [78, 1, 5, 0, 0, "K09-", 5],
    [26, 1, 2, 2, 0, "K12- W25"],
    [51, 1, 2],
    [22, 1, 0, 3, 0, "W02-", 0, 1],
    [61, 1, 0, 2, 0, "W21"],
    [84, 1, 0, 2, 0, "W17"],
    [90, 1, 0, 2, 0, "W19"],
    [82, 1, 0, 2, 0, "W24-"],
    [76, 2, 5, 0, 0, "C01- C03- C05- C13-", 1],
    [25, 2, 6, 0, 1, "C08- C09- C23-", 2],
    [29, 2, 6, 0, 0, "C10- C07- C24-", 3],
    [38, 2, 0, 0, 1],
    [2, 2, 6, 0, 0, "C06- C15- C26- C25-", 4, 0, 1],
    [3, 2, 1],
    [14, 2, 5, 0, 0, "C14- C11-", 5],
    [21, 2, 0, 0, 1],
  ],
];
export function createGame(sc = 1, mode = 1, seed = Date.now() >>> 0) {
  let s = {
    v: 1,
    sc,
    mode,
    seed,
    initial: seed,
    t: 1,
    r: 1,
    sw: [0, ...[[], [85, 55], [95, 60], [90, 75]][sc]],
    mood: [0, 1, sc == 1 ? -1 : 1],
    pol: [0, -2, 0, -1][sc],
    inf: +(sc == 3),
    f: Array(91).fill(0),
    b: N.map(() => blank()),
    p: P.map((_, i) =>
      sc == 2
        ? i < 2
          ? 3
          : 1
        : sc == 3
          ? i == 0
            ? 2
            : i >= 6 && i != 14
              ? 1
              : 0
          : [6, 7, 9].includes(i)
            ? 1
            : 0,
    ),
    fort: {},
    cut: {},
    spy: {},
    flip: {},
    back: {},
    cap: [0, 41, sc == 1 ? 63 : 76],
    stance: zones.map((z, i) => (sc != 1 || [3, 4].includes(i) ? 1 : 0)),
    unrest: zones.map(() => 0),
    fleet: sc == 2 ? 0 : 42,
    river: sc != 2,
    air: 0,
    ja: 3,
    dare: 0,
    q: [],
    log: [],
    hand: [[], [], []],
    discard: [],
    removed: [],
    active: [],
    ai: [],
    used: [],
    cup: [[], [], [], [], []],
    temp: {},
    perm: {},
    round: {},
    serial: 0,
    history: [],
    last: null,
  };
  for (let [i, h, n, g, u, ls = "", a = 0, f = 0, e = 0] of setup[sc]) {
    let b = (s.b[i] = blank(h, n, g, u));
    b.a = a;
    b.e = e;
    if (ls)
      b.l = ls.split(" ").map((x) => {
        if (x.endsWith("-")) s.flip[x.slice(0, 3)] = 1;
        return x.slice(0, 3);
      });
    if (f) s.fort[i] = f;
    s.f[i] = h;
  }
  if (sc == 2) {
    s.f[51] = 3;
    for (let i of ids) if (s.b[i].s == 3 || s.f[i] == 3 || s.p[area(i)] == 3) s.perm["jp" + i] = 1;
  }
  s.deck = shuffle(
    s,
    main.filter((x) => x[0] == "S" || x[0] == " EWC"[sc]),
  );
  if (sc == 1) {
    let a = shuffle(
        s,
        all.filter((x) => C[x].phase == "全期"),
      ),
      b = shuffle(
        s,
        all.filter((x) => C[x].phase == "中後期"),
      );
    s.ai = [
      ...shuffle(s, ["WA01", "WA05", "WA09", "WA12", ...a.splice(0, 2)]),
      ...shuffle(s, ["WA04", "WA07", "WA10", ...a, b.pop()]),
      ...shuffle(s, [...b, "WA11"]),
    ];
  }
  for (let h of [1, 2, 3, 4]) {
    if (cupPools[sc]?.[h]) s.cup[h] = shuffle(s, [...cupPools[sc][h]]);
  }
  if (sc == 2)
    s.ai = shuffle(
      s,
      Array.from({ length: 29 }, (_, k) => toId("J", k + 1)),
    );
  s.q = [{ k: "begin" }];
  run(s);
  return s;
}
function setSW(s, h, n, big = false) {
  if (h > 2 || !h || !n) return;
  if (big && Math.sign(n) != s.mood[h] && !(n < 0 && s.temp.noDown && h == 1)) {
    s.mood[h] = Math.sign(n);
    n += n > 0 ? 2 : -3;
    log(s, side[h] + "氣勢翻轉");
  }
  s.sw[h] = Math.min(120, Math.max(0, s.sw[h] + n));
  log(s, side[h] + "意志 " + (n > 0 ? "+" : "") + n);
}
function politics(s, n) {
  s.pol = clamp(s.pol + n, -6, 6);
}
function inflation(s, n) {
  s.inf = s.sc == 1 ? 0 : clamp(s.inf + n, 0, 5);
  if (s.inf >= 3) s.flip.K01 = 1;
  s.air = Math.min(s.air, airMax(s));
}
const airMax = (s) =>
  s.sc == 1 ? 1 : s.sc == 2 ? (s.perm.W01 ? 2 : 1) + +!!s.perm.W10 : [3, 3, 2, 2, 1, 1][s.inf];
function stance(s, z, v) {
  if (s.stance[z] == 2) return;
  s.stance[z] = v;
  log(s, zones[z] + " · " + ["反蔣", "割據", "附蔣", "起義"][v + 1]);
  for (let i of ids.filter((i) => Z(i) == z)) {
    let b = s.b[i];
    if (v == 1 && s.f[i] == 4) s.f[i] = 1;
    if (v == 1 && !b.s && !pc(s, i) && capitals.includes(i)) s.f[i] = 1;
    if (b.s == 4 && v == 1) {
      b.s = 1;
      if (s.f[i] == 4) s.f[i] = 1;
      b.a = 0; // Release Warlord Army slot upon joining KMT
    } else if (v <= 0 && b.s == 1 && b.g && !tag(s, b, "監軍")) {
      if (!b.n) {
        b.s = 4;
        if (s.f[i] == 1) s.f[i] = 4;
        b.a = 0;
        ensureWarlordArmy(s, i);
      } else {
        let dest =
          land[i].find((j) => Z(j) == z && [0, 4].includes(s.b[j].s)) ||
          ids.find((j) => j != i && Z(j) == z && [0, 4].includes(s.b[j].s));
        if (dest) {
          put(s, dest, 4, b.g, true);
          let wl = b.l.filter((x) => x[0] == "W");
          b.l = b.l.filter((x) => x[0] != "W");
          s.b[dest].l.push(...wl);
          ensureWarlordArmy(s, dest);
          cleanArmy(s, b);
        }
        b.g = 0;
      }
    } else if (v == 2 && (b.s == 4 || (b.s == 1 && b.g))) rebel(s, i, false);
  }
}
function unrest(s, z, n) {
  s.unrest[z] = clamp(s.unrest[z] + n, 0, 3);
  if (s.sc == 1 && s.unrest[z] >= 3 && s.stance[z] == 1) stance(s, z, 0);
}
function ensureWarlordArmy(s, i) {
  if (s.sc != 1) return;
  let b = s.b[i];
  if (!b || b.s != 4) return;
  let aid = warlordArmyZones.indexOf(Z(i)) + 1;
  if (!aid) return;
  if (b.a) {
    if (num(b) < 3 || !b.l.some((x) => !["游", "騎"].includes(face(s, x).P))) b.a = 0;
    return;
  }
  if (
    num(b) >= 4 &&
    b.l.some((x) => !["游", "騎"].includes(face(s, x).P)) &&
    !mine(s, 4).some((j) => s.b[j].a == aid)
  ) {
    b.a = aid;
    log(s, name(i) + "組建地方軍閥第 " + aid + " 軍團（" + warlordArmyNames[aid] + "）");
  }
}
function put(s, i, h, n = 1, gray = false, gu = false) {
  if (!i || !h || n <= 0) return;
  let b = s.b[i];
  if (b.s && b.s != h) return;
  b.s = h;
  b[gu ? "u" : gray || h == 4 ? "g" : "n"] += n;
  if (h == 4) ensureWarlordArmy(s, i);
}
function cleanArmy(s, b) {
  if (
    b.a &&
    (!b.l.some((x) => !["游", "騎"].includes(face(s, x).P)) ||
      (b.s == 3 && num(b) < 4) ||
      (b.s == 4 && num(b) < 3))
  )
    b.a = 0;
}
function returnIjaToCup(s, id) {
  if (!id || id[0] != "J" || s.back[id] == 999 || loc(s, id)) return;
  if (!s.cup[3].includes(id)) s.cup[3].push(id);
  shuffle(s, s.cup[3]);
}
function discharge(s, id, gone = false) {
  let i = loc(s, id);
  if (i) {
    s.b[i].l = s.b[i].l.filter((x) => x != id);
    cleanArmy(s, s.b[i]);
  }
  if (gone) s.back[id] = 999;
  else if (id[0] == "J") returnIjaToCup(s, id);
  else s.back[id] = s.t + 2;
}
function place(s, id, i) {
  if (!i || !sp(s, i) || s.back[id] == 999) return;
  let old = loc(s, id);
  if (old) {
    s.b[old].l = s.b[old].l.filter((x) => x != id);
    cleanArmy(s, s.b[old]);
  }
  delete s.back[id];
  if (!s.b[i].l.includes(id)) s.b[i].l.push(id);
  if (s.b[i].s == 4) ensureWarlordArmy(s, i);
}
function destroy(s, b, permanent = false) {
  if (b.a && b.s <= 2) setSW(s, b.s, b.s == 1 ? -10 : -6, true);
  let ls = [...b.l];
  Object.assign(b, blank());
  for (let x of ls) {
    if (permanent) s.back[x] = 999;
    else if (x[0] == "J") returnIjaToCup(s, x);
    else s.back[x] = s.t + 2;
  }
}
function hurt(s, b, n, gray = 0) {
  if (n <= 0) return;
  let g = Math.min(b.g, n, gray);
  b.g -= g;
  n -= g;
  for (let k of ["n", "g", "u"]) {
    let l = Math.min(n, b[k]);
    b[k] -= l;
    n -= l;
  }
  if (!num(b)) destroy(s, b);
  else cleanArmy(s, b);
}
function occupy(s, i, h, n = 0, gray = false) {
  let b = s.b[i];
  if (b.s && b.s != h) {
    destroy(s, b);
    delete s.fort[i];
  }
  s.f[i] = h;
  put(s, i, h, n, gray);
}
function rebel(s, i, fullCity = true) {
  let b = s.b[i],
    l = b.l.filter((x) => L[x].back.tag == "起義"),
    n = Math.ceil(b.g / 2);
  b.l = b.l.filter((x) => !l.includes(x));
  if (!fullCity && b.s == 1 && b.n > 0) {
    b.g = 0;
    cleanArmy(s, b);
    let dest =
      land[i].find((j) => s.b[j].s == 2) ||
      land[i].find((j) => !s.b[j].s) ||
      mine(s, 2)[0];
    if (dest) {
      put(s, dest, 2, Math.max(n, 1));
      for (let x of l) {
        s.flip[x] = 1;
        place(s, x, dest);
      }
    }
    return;
  }
  if (fullCity && b.s == 1 && b.n > 0 && b.g > 0) {
    let esc = land[i].find((j) => (!s.b[j].s || s.b[j].s == 1) && pc(s, j) == 1);
    if (esc) {
      let blueStack = blank(1, b.n, 0, 0);
      blueStack.a = s.b[esc].a ? 0 : b.a;
      blueStack.e = b.e;
      blueStack.l = b.l;
      b.n = 0;
      b.a = b.e = 0;
      b.l = [];
      join(s, esc, blueStack);
    }
  }
  let conv = b.g ? Math.max(n, 1) : Math.max(Math.ceil(b.n / 2), 1);
  occupy(s, i, 2, conv);
  for (let x of l) {
    s.flip[x] = 1;
    place(s, x, i);
  }
  delete s.spy[i];
  delete s.fort[i];
}
function join(s, i, b) {
  let v = s.b[i];
  if (v.s && v.s != b.s) throw Error("異軍疊放 " + i);
  if (b.a && v.a) setSW(s, b.s, b.s == 1 ? -10 : -6, true);
  v.s = b.s;
  v.a = v.a || b.a;
  v.e = v.e == 1 || b.e == 1 ? 1 : v.e || b.e;
  v.n += b.n;
  v.u += b.u;
  v.g += b.g;
  v.l.push(...b.l);
}
export function supply(s, h) {
  let a = new Set(),
    q = [];
  for (let i of ids) {
    if (pc(s, i) != h) continue;
    if (
      h == 1
        ? city.includes(i) || (N[i].port && s.fleet) || (i == 90 && !s.perm.burma)
        : h == 2
          ? i == s.cap[2] || capitals.includes(i) || s.perm.field == i
          : h == 3
            ? N[i].port || i == 44 || i == 72
            : true
    ) {
      a.add(i);
      q.push(i);
    }
  }
  for (let i of q)
    for (let j of land[i]) {
      if (a.has(j) || (pc(s, j) && pc(s, j) != h) || s.cut[edge(i, j)] || (s.fort[j] && pc(s, j) != h))
        continue;
      a.add(j);
      q.push(j);
    }
  for (let i of ids) {
    if (
      h == 2 &&
      ((sp(s, i) <= (s.perm.E26 ? 5 : 4) && [i, ...land[i]].some((j) => N[j].base_area && pc(s, j) == 2)) ||
        (s.b[i].u && !reg(s.b[i])))
    )
      a.add(i);
    if (s.temp["aid" + i]) a.add(i);
    if (s.temp["oos" + i] || (h == 1 && ((s.temp.swCut && Z(i) == 7) || (s.temp.neCut && Z(i) == 0))))
      a.delete(i);
  }
  return a;
}

const ask = (h, title, opts, extra = {}) => ({ k: "choice", h, title, opts, ...extra }),
  op = (label, x = {}) => ({ label, ...x }),
  skip = () => op("略過", { skip: 1 }),
  push = (s, ...q) => s.q.unshift(...q.filter(Boolean)),
  site = (i, label, x = {}) => op(name(i) + " · " + label, { i, ...x }),
  zoneOpts = (s, fn) => zones.flatMap((z, i) => (fn(i) ? [op(z + "　動搖 " + s.unrest[i], { z: i })] : []));
function draw(s, h) {
  if (!s.deck.length) s.deck = shuffle(s, s.discard.splice(0));
  if (s.deck.length) s.hand[h].push(s.deck.shift());
}
export const forced = (s, id, h = 0) =>
  ({
    E01: s.t >= 5,
    E42: h != 1 && (s.t >= 8 || s.unrest[0] >= 2),
    W01: s.t >= 5,
    C07: s.t >= 7 && s.inf >= 4,
    C25: true,
  })[id] || false;
function spend(s, h, id, event = false) {
  let i = s.hand[h].indexOf(id);
  if (i < 0) throw Error("手牌不存在 " + id);
  s.hand[h].splice(i, 1);
  let c = C[id];
  if (event && c.category == "persistent") s.active.push(id);
  else if (event && c.remove_after_event) s.removed.push(id);
  else s.discard.push(id);
  s.last = id;
  log(s, side[h] + (event ? "觸發 " : "使用 ") + id + " " + c.title + (event ? "" : "（" + c.oc + " 行動點）"));
}
const usable = (s, h) => s.hand[h].filter((x) => !forced(s, x, h)),
  major = (x) => C[x].category == "major_campaign";
function begin(s) {
  s.r = 1;
  s.temp = {};
  s.round = {};
  s.air = airMax(s);
  s.dare = s.sc == 2 ? 2 : 0;
  s.ja = 3;
  s.stage = 1;
  s.paid = [0, 0, 0];
  if (s.fleet && pc(s, s.fleet) != 1) s.fleet = ids.find((i) => N[i].port && pc(s, i) == 1) || 0;
  log(s, scenes[s.sc] + " · 增援與整備");
  if (s.sc == 2) {
    s.river = false;
    if (s.t == 3) s.flip.J04 = s.flip.J09 = s.flip.J08 = 1;
    if (s.t == 4) s.flip.J10 = 1;
    if (s.t == 5) s.flip.K10 = 1;
  }
  push(
    s,
    s.t > 1 &&
      s.sc == 3 &&
      ask(
        1,
        "財政決策",
        [op("全額印鈔 · 通膨 +1", { print: 1 }), op("緊縮開支 · 藍軍減半", { austere: 1 })],
        { kind: "finance" },
      ),
    s.t > 1 && { k: "reinforce" },
    s.fleet && { k: "fleet", h: 1 },
    { k: "redeploy", h: 1, left: 4 },
    { k: "redeploy", h: 2, left: 4 },
    { k: "arrive" },
    { k: "deal" },
  );
}
function reinforce(s) {
  let sup1 = supply(s, 1),
    sup2 = supply(s, 2),
    pool = [0, 0, 0],
    blue = Object.entries(M.meta.kmt_fixed_reinforcements)
      .filter(([i]) => pc(s, +i) == 1 && (!s.b[+i].s || s.b[+i].s == 1) && sup1.has(+i))
      .flatMap(([i, n]) => Array(n).fill(+i)),
    count = Math.max(0, blue.length - [0, 1, 2, 3, 5, 10][s.inf] - (s.perm.bomb || 0));
  if (s.temp.austere) count = Math.ceil(count / 2);
  let gray = s.inf == 3 ? 2 : s.inf == 4 ? Math.ceil(count / 2) : 0;
  blue = blue.slice(0, count);
  for (let i of blue) put(s, i, 1, 1, gray-- > 0);
  for (let i of Object.keys(M.meta.kmt_warlord_reinforcements).map(Number))
    if (pc(s, i) == 1 && s.stance[Z(i)] == 1 && sup1.has(i)) put(s, i, 1, 1, true);
  let ccpFixed = [];
  let ccpNodes = ids.filter(
    (i) =>
      pc(s, i) == 2 &&
      sup2.has(i) &&
      !(s.sc == 2 && !s.perm.surrendered && Z(i) == 0) &&
      (i == s.cap[2] || capitals.includes(i) || N[i].base_area),
  );
  {
    let capNode = ccpNodes.filter((i) => i == s.cap[2]);
    let others = ccpNodes
      .filter((i) => i != s.cap[2])
      .sort((a, b) => sp(s, b) - sp(s, a) || +!!s.b[b].l.length - +!!s.b[a].l.length)
      .slice(0, s.sc == 1 ? 4 : s.sc == 2 ? 6 : 8);
    ccpNodes = [...capNode, ...others];
  }
  for (let i of ccpNodes) {
    let amt = i == s.cap[2] ? 2 : 1;
    put(s, i, 2, amt);
    for (let q = 0; q < amt; q++) ccpFixed.push(i);
  }
  pool[2] = s.p.filter((x) => x == 2).length + (s.perm.C25 ? 3 : 0);
  for (let z in zones) {
    if (s.sc == 2 && !s.perm.surrendered && +z == 0) continue;
    let i =
      ids.find((i) => N[i].terrain == "rural" && Z(i) == z && pc(s, i) == 2) ||
      ids.find((i) => N[i].base_area && Z(i) == z && pc(s, i) == 2);
    if (
      i &&
      mine(s, 2).reduce((a, i) => a + s.b[i].u, 0) <
        6 - (s.perm.salt ? 2 : 0) + (s.perm.W26 ? 2 : 0) + +(s.pol > 0)
    )
      put(s, i, 2, 1, false, true);
  }
  let aid = [0, 0, 0];
  for (let ok of [s.fleet && ids.some((i) => pc(s, i) == 1 && N[i].port), pc(s, 90) == 1])
    if (ok && !s.perm.noAid && (roll(s) + +(s.pol <= -5) - (s.perm.burma ? 2 : 0) >= 6 || s.perm.W10))
      aid[1] += s.sc == 2 && s.perm.W01 ? 2 : 1;
  if (
    (s.sc != 2 || s.t <= 4) &&
    ((s.sc == 3 && pc(s, 2) == 2) || pc(s, 76) == 2) &&
    roll(s) >= 6
  )
    aid[2] = s.sc == 1 ? (s.t >= 5 ? 2 : 0) : 2;
  s.perm.salt = s.perm.noAid = s.perm.bomb = 0;
  for (let h of [2, 1]) {
    let sup = supply(s, h),
      targets = mine(s, h).filter((i) => sup.has(i));
    if (!targets.length) continue;
    let opts = targets.map((i) => site(i, "增援 +" + (pool[h] + aid[h]) + " 兵力", { add: pool[h] + aid[h] }));
    let fixedList = h == 1 ? blue : ccpFixed;
    for (let i of targets)
      if (s.b[i].e < 0 && (aid[h] || pool[h] >= 2 || fixedList.length >= 2))
        opts.push(
          site(i, "修復精銳", {
            fix: 1,
            tax: aid[h] ? 0 : 2,
            remAid: Math.max(0, aid[h] - (h == 1 ? 1 : 2)),
            fixed: fixedList,
          }),
        );
    if (opts.length > targets.length || pool[h] + aid[h])
      push(s, ask(h, "增援配置 · 外援 " + aid[h] + " 兵力", opts, { kind: "aid", pool: pool[h] }));
  }
  log(s, "固定增援完成 · 國府大城 " + count + " 兵力，共軍省控與土改 " + pool[2] + " 兵力");
}
function arrive(s) {
  let q = [];
  // 1. Returning generals (+2 T recovery, KMT/CCP/Warlord; IJA always returns to draw cup!)
  for (let [id, t] of Object.entries(s.back))
    if (t <= s.t) {
      if (id[0] == "J") {
        delete s.back[id];
        returnIjaToCup(s, id);
        continue;
      }
      let wz = id[0] == "W" ? zones.indexOf(L[id].region_theater) : -1;
      let h =
        id[0] == "C" || face(s, id).tag == "起義"
          ? 2
          : id[0] == "W" && s.sc == 1 && wz >= 0 && s.stance[wz] != 1
            ? 4
            : 1;
      let rawPool = mine(s, h).filter((i) => (h == 4 ? Z(i) == wz : supply(s, h).has(i)));
      let nonNe = s.sc == 2 && !s.perm.surrendered && h <= 2 ? rawPool.filter((i) => Z(i) != 0) : rawPool;
      let a = nonNe.length ? nonNe : rawPool;
      if (a.length && h < 3)
        q.push(
          ask(
            h,
            L[id].name + "歸隊",
            a.map((i) => site(i, "接任")),
            { kind: "return", id },
          ),
        );
      else if (a.length) place(s, id, a[0]);
    }
  // 2. Scenario I Warlord Draw Cup (auto-placed into home theater)
  let wCount = cupSchedule[s.sc]?.[4]?.[s.t] || 0;
  for (let k = 0; k < wCount && s.cup[4].length; k++) {
    let tok = s.cup[4].shift(),
      id = tok.slice(0, 3);
    if (loc(s, id) || s.back[id]) continue;
    let wz = zones.indexOf(L[id].region_theater);
    let h = wz >= 0 && s.stance[wz] == 1 ? 1 : 4;
    let pool = mine(s, h).filter((i) => (wz >= 0 ? Z(i) == wz : supply(s, h).has(i)));
    if (pool.length) {
      if (tok.endsWith("-")) s.flip[id] = 1;
      place(s, id, pool[0]);
      log(s, "地方軍閥登場：" + L[id].name + " 駐防" + name(pool[0]));
    }
  }
  // 3. KMT & CCP FTP §10.61 Draw Cup (player designates supplied city first, then draws randomly & flips to correct face!)
  for (let h of [1, 2]) {
    let cnt = cupSchedule[s.sc]?.[h]?.[s.t] || 0;
    if (cnt > 0 && s.cup[h].length) q.push({ k: "cup", h, left: Math.min(cnt, s.cup[h].length) });
  }
  if (q.length) push(s, ...q);
}
function deal(s) {
  s.stage = 2;
  let n = 7;
  for (let i = 0; i < n; i++) for (let h of [1, 2]) if (s.hand[h].length < n) draw(s, h);
  s.start = [0, 0, 0];
  s.stage = 3;
  push(s, ...(s.t == 1 ? [] : [1, 2].map((h) => ({ k: "bid", h }))), { k: "initiative" });
}
function nextRound(s) {
  s.round = {};
  if (s.perm.noAirNext) {
    s.round.noAir = true;
    s.perm.noAirNext = 0;
  }
  s.r++;
  push(s, { k: "round" });
}
function round(s) {
  if (!s.hand[1].length && !s.hand[2].length) {
    if (s.sc == 2 && s.t == 8 && !s.perm.surrendered) {
      check(s, false, true);
      if (s.end) return;
      s.perm.surrendered = 1;
      s.last = "J30";
      log(s, "翻開 J30 " + C.J30.title);
      return push(s, { k: "auto", id: "J30" }, { k: "close" });
    }
    return push(s, { k: "close" });
  }
  if (s.sc == 2 && s.t == 8 && s.r > 7) return push(s, { k: "close" });
  let first = s.first;
  push(s, ...[first, 3 - first].map((h) => ({ k: "play", h })), { k: "after" });
}
function after(s) {
  let flip =
    (s.sc == 1 && ((s.t >= 3 && s.t <= 5) || s.r % 2 == 0)) ||
    (s.sc == 2 && !(s.t == 8 && s.r >= 7));
  push(s, { k: "advance" });
  if (!flip) return;
  if (s.sc == 2 && s.t == 8 && s.r == 6) {
    check(s, false, true);
    if (s.end) return;
    s.perm.surrendered = 1;
    s.last = "J30";
    log(s, "翻開 J30 " + C.J30.title);
    push(s, { k: "auto", id: "J30" });
    return;
  }
  if (!s.ai.length) {
    s.ai = shuffle(s, s.used.splice(0));
    if (s.ai.length) log(s, (s.sc == 1 ? "軍閥" : "日軍") + "牌庫抽空，重新洗牌循環");
  }
  let id = s.ai.shift();
  if (!id) return;
  s.last = id;
  log(s, "翻開 " + id + " " + C[id].title);
  if (!C[id].remove_after_event && !C[id].remove) s.used.push(id);
  push(s, ...[1, 2].map((h) => ({ k: "react", h, window: "ai", id })), { k: "auto", id });
}
export function scores(s) {
  let p = [0, 1, 2].map((h) => s.p.filter((j) => j == h).length),
    sw = s.sw,
    red = mine(s, 2).reduce((a, i) => a + s.b[i].n, 0),
    town = (a, h) => a.filter((i) => pc(s, i) == h).length,
    pol = (h) => Math.max(0, h == 1 ? -s.pol : s.pol);
  let val = [
    0,
    ...[1, 2].map((h) =>
      s.sc == 1
        ? sw[h] + p[h] * 5 + pol(h) * 3
        : s.sc == 2
          ? Math.floor(sw[h] / 10) +
            pol(h) * 2 +
            (h == 1
              ? p[1] * 4 + town([41, 42, 17, 56, 69, 10], 1) * 3 - Math.max(s.inf - 3, 0) * 4
              : p[2] * 5 + town([2, 26, 22, 76, 14], 2) * 3 + Math.min(10, Math.floor(red / 10) * 2))
          : p[h] + Math.floor(Math.max(0, sw[h] - sw[3 - h]) / 20) + +(pol(h) >= 3),
    ),
  ];
  return { p, red, val, town };
}
function finish(s, w, reason) {
  s.end = { w, reason, score: scores(s).val };
  s.q = [];
  s.stage = 6;
  log(s, reason);
}
export function evacMaxBlue(s, j) {
  if (!j || j == 51 || s.b[j].s != 1) return 0;
  if (N[j].port && s.fleet > 0) return 3;
  if (N[j].airport && s.air > 0 && s.inf <= 2) return 2;
  return 0;
}
function evacToTaiwan(s, j) {
  let maxB = evacMaxBlue(s, j);
  if (!maxB && !s.b[j]?.l.includes("K01")) return;
  let src = s.b[j];
  let takeBlue = Math.min(maxB, src.n);
  let moving = blank(1, takeBlue, 0, 0);
  src.n -= takeBlue;
  let moveLs = src.l.filter((x) => x == "K01" || x[0] == "K");
  if (!moveLs.length && !num(src)) moveLs = [...src.l];
  moving.l = moveLs;
  src.l = src.l.filter((x) => !moveLs.includes(x));
  if (!num(src)) {
    if (!s.b[51].a && src.a) moving.a = src.a;
    if (src.e > 0) moving.e = 1;
    Object.assign(src, blank());
  } else {
    cleanArmy(s, src);
  }
  join(s, 51, moving);
  log(s, name(j) + "緊急海空撤運 " + takeBlue + " 藍軍赴台");
}
export function taiwanVictoryReady(s) {
  return (
    s.sc == 3 &&
    s.t >= 10 &&
    pc(s, 51) == 1 &&
    s.b[51].s == 1 &&
    s.b[51].n >= 8 &&
    (s.b[51].l.includes("K01") || s.b[51].l.includes("K03")) &&
    s.back.K01 != 999 &&
    s.fleet > 0 &&
    s.sw[1] >= 25 &&
    s.inf < 5
  );
}
export function canTaiwanEvacWin(s, excludeId = 0) {
  if (
    s.sc != 3 ||
    s.t < 10 ||
    pc(s, 51) != 1 ||
    s.b[51].s == 2 ||
    s.back.K01 == 999 ||
    !s.fleet ||
    s.sw[1] < 25 ||
    s.inf >= 5
  )
    return false;
  let baseBlue = (s.b[51].s == 1 ? s.b[51].n : 0) + (s.perm.C19 ? 0 : 3);
  let baseLeader = s.b[51].l.includes("K01") || s.b[51].l.includes("K03") || s.back.K03 != 999;
  if (baseBlue >= 8 && baseLeader) return true;
  for (let j of mine(s, 1)) {
    if (j == 51 || j == excludeId) continue;
    let mb = evacMaxBlue(s, j);
    if (!mb && !s.b[j].l.includes("K01")) continue;
    let addB = Math.min(mb, s.b[j].n);
    let hasL = baseLeader || s.b[j].l.includes("K01");
    if (baseBlue + addB >= 8 && hasL) return true;
  }
  return false;
}
function check(s, final = false, atEnd = false) {
  if (s.end) return;
  let { p, red, val, town } = scores(s),
    [_, a, b] = s.sw,
    win = (w, r) => finish(s, w, r);
  if (s.back.K01 == 999 && s.back.C01 == 999) return win(0, "蔣中正與毛澤東雙雙陣亡 · 和局");
  if (s.back.K01 == 999) return win(2, "蔣中正陣亡 · 中共直接獲勝");
  if (s.back.C01 == 999) return win(1, "毛澤東陣亡 · 國府直接獲勝");
  if (s.sc == 2) {
    if (atEnd && ((pc(s, 78) == 3 && pc(s, 86) == 3) || s.p.filter((v) => v == 3).length >= 9 || (!a && !b)))
      return win(3, "抗戰崩潰，國共共同亡國");
  } else if (!a || !b) return win(a ? 1 : b ? 2 : 0, "戰略意志耗盡");
  if (s.sc == 1) {
    if (!red && !ids.some((i) => N[i].base_area && pc(s, i) == 2) && p[1] >= 8) return win(1, "圍剿成功");
    if (p[2] >= 5 && s.pol >= 5) return win(2, "革命形勢成熟");
  }
  if (s.sc == 3) {
    if (s.t >= 10 && s.perm.C19 && taiwanVictoryReady(s)) return win(1, "撤守台灣 · 保全海峽防線");
    if (town(ca, 2) >= 5 && p[2] >= 11) return win(2, "攻克五大城並控制十一省");
    if (town([...ca, 76, 2], 1) == 8 && p[1] >= 12) return win(1, "統一全國");
  }
  if (!final) return;
  if (s.sc == 1) {
    let supBases = ids.filter((i) => N[i].base_area && pc(s, i) == 2 && supply(s, 2).has(i)).length;
    if (p[1] >= 8 && a >= 70 && p[2] < 2) return win(1, "整合八省成功");
    if ((p[2] >= 2 || (p[2] >= 1 && supBases >= 3)) && red >= 14 && b >= 60 && s.pol >= 3)
      return win(2, "突圍立根成功");
  }
  if (s.sc == 3) {
    if (s.perm.C19 && taiwanVictoryReady(s)) return win(1, "撤守台灣 · 保全海峽防線");
    if (val[2] >= 10 && town([41, 42], 2)) return win(2, "渡江決勝");
    if ((town([41, 42, 56], 1) >= 2 && p[1] >= 7) || val[1] >= val[2]) return win(1, "守住長江防線");
    return win(a == b ? 0 : a > b ? 1 : 2, "南北對峙，意志決勝");
  }
  win(
    val[1] == val[2] ? 0 : val[1] > val[2] ? 1 : 2,
    (s.sc == 2 ? "戰後主導權" : "戰略總分") +
      "　" +
      val[1] +
      " 比 " +
      val[2] +
      (s.sc == 2 && Math.abs(val[1] - val[2]) >= 15 ? " · 決定性大勝" : ""),
  );
}
function capital(s) {
  for (let h of [1, 2])
    if (s.cap[h] && pc(s, s.cap[h]) != h) {
      let old = s.cap[h];
      s.cap[h] =
        (h == 1 ? [56, 86, 41, 69, 51] : [76, 63, ...ids.filter((i) => N[i].base_area)]).find(
          (i) => pc(s, i) == h,
        ) ||
        mine(s, h)[0] ||
        0;
      setSW(s, h, h == 2 ? (s.temp.shaanxi ? -4 : -8) : s.sc == 2 ? -8 : s.sc == 1 ? -12 : -20, true);
      s.temp["lost" + h] = 1;
      log(s, name(old) + "失守 · 遷往" + name(s.cap[h]));
    }
}
function province(s) {
  let own = P.map((p, z) => {
    let found =
      [1, 2, 3].find(
        (h) =>
          p.nodes.filter((i) => {
            let o = pc(s, i);
            if (s.sc == 1 && h == 1 && o == 4 && s.stance[Z(i)] == 1) return true;
            return o == h;
          }).length >= p.control_threshold,
      ) || 0;
    if (s.sc == 2 && !s.perm.surrendered && z <= 1 && (found == 1 || found == 2)) return 0;
    return found;
  });
  const kmtHalf = s.sc == 2 && !s.perm.surrendered;
  for (let [z, h] of own.entries())
    if (h != s.p[z]) {
      let old = s.p[z];
      s.p[z] = h;
      log(s, P[z].code + "省控 · " + side[old] + " → " + side[h]);
      setSW(s, old, -(kmtHalf && old == 1 ? Math.ceil(P[z].sw_value / 2) : P[z].sw_value), true);
      setSW(s, h, kmtHalf && h == 1 ? Math.ceil(P[z].sw_value / 2) : P[z].sw_value, true);
    }
}
function close(s) {
  s.stage = 4;
  capital(s);
  for (let h of [1, 2, 3, 4]) {
    let a = supply(s, h);
    for (let i of mine(s, h))
      if (a.has(i)) {
        let b = s.b[i];
        // In Scenario II before J30 surrender, United Front prohibits flipping the other Chinese faction's controlled space, and Kwantung Army locks Manchuria!
        if (
          h <= 2 &&
          s.sc == 2 &&
          !s.perm.surrendered &&
          (Z(i) == 0 || ufProtected(s, h, i))
        )
          continue;
        // Base rule: ONLY Armies (KMT/CCP/IJA/Warlord Armies, b.a > 0) can plant control flags
        if (b.a) s.f[i] = h;
      }
  }
  province(s);
  if (s.sc == 2 && s.t == 8) return check(s, true, true);
  if (s.perm.C25) setSW(s, 1, -4);
  if (s.perm.W26) setSW(s, 2, 2);
  let d = Math.abs(s.pol),
    v = d >= 5 ? 4 : d >= 3 ? 2 : d ? 1 : 0;
  setSW(s, s.pol > 0 ? 2 : 1, v);
  if (s.sc != 2) {
    if (d >= 3) setSW(s, s.pol > 0 ? 1 : 2, -Math.ceil(v / 2));
  } else if (s.pol >= 3) setSW(s, 1, -v);
  if (
    s.sc == 3 &&
    s.t >= 6 &&
    s.river &&
    (s.sw[1] < 40 || s.inf >= 4 || s.pol >= 5) &&
    roll(s) + +(s.inf == 5) + +(s.pol >= 5) >= 10
  ) {
    s.river = false;
    setSW(s, 1, -5);
    log(s, "長江艦隊起義");
  }
  s.stage = 5;
  s.oosTurn ??= {};
  let loss = (n) => (n < 3 ? 0 : n < 7 ? 1 : 2);
  for (let h of [1, 2, 3, 4]) {
    let a = supply(s, h);
    for (let i of mine(s, h)) {
      let b = s.b[i];
      if (!a.has(i)) s.oosTurn[i] = (s.oosTurn[i] || 0) + 1;
      else delete s.oosTurn[i];
      if ((s.perm.W31 && [75, 76].includes(i) && h == 2) || s.temp.noAttr == i || s.temp.noAttr === true)
        continue;
      let f = (n) => (city.includes(i) && n <= 3 ? 0 : loss(n)),
        n = h == 3 ? 0 : f(reg(b)),
        maCav = b.l.includes("W24") && face(s, "W24").P == "騎";
      if (!a.has(i) && !(b.a && tag(s, b, "政委")) && !maCav) n += f(reg(b) - n) + (s.temp.salt && h == 2 ? 1 : 0);
      if (n && h == 1 && !a.has(i) && canAir(s, i)) {
        s.air--;
        if (s.oosTurn[i] < 2 || roll(s) - (s.inf >= 3 ? 1 : 0) >= 7) {
          n--;
          log(s, name(i) + " · 空投減免損耗");
        } else log(s, name(i) + " · 連圍空投受阻");
      }
      if (n) {
        hurt(s, b, n);
        log(s, name(i) + "損耗 " + n + " 兵力");
      }
    }
  }
  if (s.sc == 2 && s.t == 1 && loc(s, "W15")) {
    discharge(s, "W15", true);
    setSW(s, 1, 3);
  }
  for (let e in s.cut) if (s.cut[e] == 2) delete s.cut[e];
  s.stage = 6;
  check(s, s.t >= (s.sc == 2 ? 8 : 10), true);
  if (!s.end) {
    s.t++;
    push(s, { k: "begin" });
  }
}

export const canAir = (s, i) =>
  s.air > 0 &&
  !s.round.noAir &&
  ids.some(
    (j) =>
      N[j].airport &&
      pc(s, j) == 1 &&
      j != s.temp.closed &&
      distance[i][j] <= 3 &&
      (s.inf < 4 || j == 51 || (s.sc == 2 && s.perm.surrendered)),
  );
const light = (s, b) => ["游", "騎"].includes(rank(s, b).P) || !reg(b),
  threshold = (s, b) => Math.max(1, rank(s, b).S + +(b.s == 1 && s.inf >= 4) - +!!s.temp["fast" + b.s]),
  armies = (s, h) =>
    mine(s, h)
      .map((i) => s.b[i].a)
      .filter(Boolean);
function build(s, i, a) {
  let b = s.b[i],
    used = armies(s, b.s),
    x = a || [1, 2, 3, 4, 5, 6].find((n) => !used.includes(n));
  if (b.a || !x || used.includes(x) || used.length >= [[], [0, 4, 3], [0, 6, 2], [0, 5, 5]][s.sc][b.s])
    return;
  b.a = x;
  log(s, name(i) + "組建第 " + x + " 兵團");
}
const pm = (s) => Math.sign(s.pol) * (Math.abs(s.pol) >= 5 ? 2 : Math.abs(s.pol) >= 3 ? 1 : 0);
export function agitation(s, i) {
  let b = s.b[i];
  return (
    (b.g ? 2 : 0) +
    s.unrest[Z(i)] +
    (!supply(s, 1).has(i) ? 2 : 0) +
    (s.sw[1] < 40 ? 2 : s.sw[1] < 60 ? 1 : 0) +
    Math.max(0, s.inf - 3) +
    pm(s) +
    (s.spy[i] ? 2 : 0) -
    (tag(s, b, "監軍") ? 2 : 0) -
    +!!s.temp.purge +
    +b.l.includes("W25") +
    (i == 17 ? s.temp.beiping || 0 : 0)
  );
}
function dip(s, h, z, gold = 0, bonus = 0) {
  if (gold) setSW(s, 1, -2);
  let n =
    roll(s) +
    pm(s) * (h == 1 ? -1 : 1) +
    (h == 2 ? s.unrest[z] : gold * 2) +
    (z == 0 && h == 1 && s.perm.WA09 ? 2 : 0) +
    bonus +
    +mine(s, h).some((i) => sp(s, i) >= 6 && Z(i) != z && land[i].some((j) => Z(j) == z)) +
    (h == 2 && s.temp.E39 ? 2 : 0);
  log(s, zones[z] + "外交 " + n + " / 9");
  if (n < 9) return;
  if (h == 1) {
    stance(s, z, Math.min(1, n >= 12 ? 1 : s.stance[z] + 1));
    s.unrest[z] = 0;
  } else if (s.stance[z] == 1 && n < 12) unrest(s, z, 2);
  else stance(s, z, -1);
}
function take(s, b, n, moveLeaders = true, grayFirst = false, maxLeaders = Infinity) {
  let a = blank(b.s);
  for (let k of grayFirst ? ["g", "u", "n"] : ["n", "g", "u"]) {
    a[k] = Math.min(n, b[k]);
    b[k] -= a[k];
    n -= a[k];
  }
  if (!num(b)) {
    a.a = b.a;
    a.e = b.e;
    a.l = b.l;
    b.a = b.e = 0;
    b.l = [];
    b.s = 0;
  } else if (moveLeaders) {
    if (maxLeaders < b.l.length) {
      let pickL = b.a
        ? b.l.filter((x) => x != boss(s, b)).slice(0, maxLeaders)
        : b.l.slice(0, maxLeaders);
      a.l = pickL;
      b.l = b.l.filter((x) => !pickL.includes(x));
      cleanArmy(s, b);
    } else if (maxLeaders == Infinity) {
      a.a = b.a;
      a.e = b.e;
      a.l = b.l;
      b.a = b.e = 0;
      b.l = [];
    } else {
      a.l = b.l.slice(0, maxLeaders);
      b.l = b.l.slice(maxLeaders);
      cleanArmy(s, b);
    }
  }
  return a;
}
function leaderReach(s, h, start) {
  let seen = new Set([start]),
    q = [[start, 0]];
  while (q.length) {
    let [u, d] = q.shift();
    if (d >= 10) continue;
    for (let v of land[u]) {
      if (seen.has(v)) continue;
      if (s.b[v].s && s.b[v].s != h) continue;
      seen.add(v);
      q.push([v, d + 1]);
    }
  }
  seen.delete(start);
  return seen;
}
function railReach(s, h, i) {
  let a = new Set([i]);
  for (let j of a)
    for (let d of land[j]) if (rail(s, j, d) && pc(s, d) == h && (!s.b[d].s || s.b[d].s == h)) a.add(d);
  a.delete(i);
  return [...a];
}
function redeploy(s, t) {
  let { h, left } = t,
    a = [];
  for (let i of mine(s, h)) {
    let b = s.b[i];
    if (b.a || !reg(b)) continue;
    let targets = railReach(s, h, i);
    if (s.fleet && h == 1 && N[i].port && !s.temp.noSea)
      targets.push(...ids.filter((j) => j != i && N[j].port && pc(s, j) == h && (!s.b[j].s || s.b[j].s == h)));
    for (let j of new Set(targets)) {
      if (s.b[j].s && s.b[j].s != h) continue;
      let cap = s.b[j].a ? Math.max(0, size(s, h) - num(s.b[j])) : left;
      for (let n = 1; n <= Math.min(reg(b), left, cap); n++)
        a.push(site(i, "調往" + name(j) + "　" + n + " 兵力", { j, n }));
    }
  }
  return a;
}
function pcOpts(s, h, cardFlag = false) {
  if (s.temp["lost" + h]) return [];
  let a = supply(s, h);
  const ownedByOtherChina = (i) => ufProtected(s, h, i);
  // Base rule: ONLY supplied Armies (b.a > 0) can anchor political flag-planting; card rules override when cardFlag is true
  const canAnchor = (j) => s.b[j].s == h && a.has(j) && (cardFlag ? reg(s.b[j]) : s.b[j].a > 0);
  return ids
    .filter(
      (i) =>
        s.f[i] != h &&
        !ownedByOtherChina(i) &&
        !manchuriaLocked(s, h, i) &&
        (canAnchor(i) || (!pc(s, i) && !s.b[i].s && land[i].some(canAnchor))),
    )
    .map((i) => site(i, "設立控制旗"));
}
const activate = (s, h, i, params = {}) => ({
  k: "march",
  h,
  i,
  has: !!(s.b[i].l.length || s.b[i].a),
  mp:
    params.mp ||
    (!s.b[i].l.length
      ? !reg(s.b[i])
        ? 10
        : 5
      : s.b[i].a
        ? 6
        : light(s, s.b[i]) || tag(s, s.b[i], "穿插")
          ? 10
          : 8),
  path: [i],
  ...params,
});
function playOptions(s, h) {
  let out = [],
    own = mine(s, h),
    enemyBlue = mine(s, 1),
    locs = supply(s, h),
    cache = {},
    cap = [[], [0, 4, 3], [0, 6, 2], [0, 5, 5]][s.sc][h],
    hasRoom = armies(s, h).length < cap,
    spy = Object.keys(s.spy).map(Number);
  for (let id of s.hand[h]) {
    if (s.start[h] && s.start[h] != id) continue;
    let c = C[id],
      n = c.oc,
      must = forced(s, id, h) || s.start[h] == id;
    if (
      must ||
      ((c.side == "NEUTRAL" || c.side == ["", "KMT", "CCP"][h]) &&
        c.category != "interrupt" &&
        (c.category != "special" || forced(s, id, h)) &&
        eventLegal(s, id, h))
    )
      out.push(op("發動事件", { id, act: "event" }));
    if (must) continue;
    if (!cache[n]) {
      let a = (cache[n] = []);
      for (let i of own) {
        let b = s.b[i];
        if (b.l.length && threshold(s, b) <= n) a.push(site(i, "啟動 " + L[boss(s, b)].name, { act: "go" }));
        if (!b.l.length && !b.a)
          for (let m = 1; m <= Math.min(n, num(b), 3); m++)
            a.push(site(i, "散兵 " + m + " 兵力", { act: "go", m }));
        if (n >= 2 && hasRoom && !b.a && b.l.length && !light(s, b) && reg(b) >= 5 && locs.has(i))
          a.push(site(i, "組建兵團", { act: "build" }));
      }
      if (own.some((j) => s.b[j].l.length)) a.push(op("調動或撤換將領", { act: "leader" }));
      if (pcOpts(s, h).length) a.push(op("政治插旗 × " + n, { act: "pc" }));
      if (s.sc == 1 && n >= 2)
        for (let z in zones) {
          z = +z;
          let v = s.stance[z];
          if (!v || (n == 3 && v == (h == 1 ? -1 : 1)))
            a.push(op(zones[z] + " · " + (h == 1 ? "收買" : "挑撥"), { z, act: "dip" }));
        }
      if (n >= 2 && h == 2 && s.sc == 3 && spy.length < 4)
        for (let i of ids)
          if (pc(s, i) == 1 && N[i].terrain == "city" && !s.spy[i] && !s.temp["purged" + i] && !tag(s, s.b[i], "監軍"))
            a.push(site(i, "地下黨滲透", { act: "spy" }));
      if (n >= 2 && h == 1 && s.sc == 3) for (let i of spy) a.push(site(i, "清剿地下黨", { act: "purge" }));
      if (n >= 2 && h == 2 && s.sc == 3)
        for (let i of enemyBlue)
          if (
            (s.spy[i] || (s.b[i].g && !supply(s, 1).has(i) && (s.sw[1] < 50 || s.pol >= 4))) &&
            !s.temp["reb" + i] &&
            !tag(s, s.b[i], "監軍") &&
            !(i == 51 && (s.perm.C19 || !s.spy[i]))
          )
            a.push(site(i, "策反　+" + agitation(s, i) + " / " + (14 - n), { act: "rebel" }));
      if (h == 1 && s.inf && !s.temp.lower && n >= (s.pol <= -3 ? 2 : 3))
        a.push(op("財政穩定 · 通膨 −1", { act: "lower" }));
    }
    out.push(...cache[n].map((x) => ({ ...x, id })));
    if ((s.hand[h].length == 1 && c.category == "interrupt") || !cache[n].length)
      out.push(op("棄牌", { id, act: "discard" }));
  }
  return out;
}
function doPlay(s, h, a) {
  let { i, id, act, z, m } = a,
    b = s.b[i],
    n = C[id].oc;
  s.start[h] = 0;
  spend(s, h, id, act == "event");
  s.paid[h]++;
  switch (act) {
    case "event":
      return event(s, id, h);
    case "go":
      return push(s, { k: "startMarch", m: activate(s, h, i, { limit: m, oc: n }) });
    case "build":
      if (mine(s, h).some((j) => !s.b[j].a && +rank(s, s.b[j]).P > +rank(s, b).P)) setSW(s, h, -2);
      return build(s, i);
    case "leader":
      return push(s, {
        k: "leader",
        h,
        i,
        done: [],
        bosses: Object.fromEntries(mine(s, h).filter((j) => s.b[j].a).map((j) => [j, boss(s, s.b[j])])),
      });
    case "pc":
      return push(s, { k: "flags", h, left: n });
    case "dip":
      return h == 1
        ? push(
            s,
            ask(h, "是否支付銀彈？", [op("支付 2 意志 · 檢定 +2", { gold: 1 }), op("直接檢定")], {
              kind: "dip",
              z,
            }),
          )
        : dip(s, h, z);
    case "spy":
      s.spy[i] = 1;
      push(s, { k: "react", window: "spy", i, h: 1 });
      break;
    case "purge":
      delete s.spy[i];
      s.temp["purged" + i] = 1;
      if (b.s == 1 && (b.a || tag(s, b, "監軍"))) unrest(s, Z(i), -1);
      break;
    case "lower":
      inflation(s, -1);
      s.temp.lower = 1;
      break;
    case "rebel": {
      let d = roll(s) + agitation(s, i) - (14 - n);
      delete s.spy[i];
      s.temp["reb" + i] = 1;
      log(s, name(i) + "策反差值 " + d);
      if (d < 0) setSW(s, 1, 2);
      else if (d >= 2 && (b.g >= b.n || b.n < 3)) {
        rebel(s, i);
        setSW(s, 1, -5, true);
        setSW(s, 2, 4, true);
        politics(s, 1);
      } else if (d >= 2) {
        rebel(s, i, false);
        openGate(s, i);
        setSW(s, 1, -3);
        setSW(s, 2, 2);
      } else openGate(s, i);
      break;
    }
  }
  log(s, a.label);
}
function openGate(s, i) {
  let b = s.b[i],
    a = land[i].filter((j) => s.b[j].s == 2);
  delete s.fort[i];
  if (b.s == 2) return;
  if (!a.length) a = mine(s, 2).filter((j) => distance[i][j] <= 2);
  if (!a.length) {
    s.temp["gate" + i] = 1;
    unrest(s, Z(i), 1);
    return;
  }
  for (let id of [...b.l])
    if (L[id].back.tag == "起義") {
      s.flip[id] = 1;
      place(s, id, a[0]);
    }
  if (b.g) {
    b.g -= Math.min(2, b.g);
    put(s, a[0], 2);
    if (!num(b)) destroy(s, b);
  }
  push(s, { k: "campaign", h: 2, left: 1, from: a, target: i, bonus: 2 });
}
function moves(s, t) {
  let { h, i, mp } = t,
    b = s.b[i],
    a = [],
    n = t.limit || Math.min(num(b), b.a ? size(s, h) : light(s, b) ? 3 : 6),
    u = !reg(b),
    locs = supply(s, h),
    has = t.has !== undefined ? t.has : !!(b.l.length || b.a),
    add = (j, c, k = "step", label = "行軍", extra = {}) => {
      if (c > mp || !j || (j == i && k == "step")) return;
      let v = s.b[j],
        en = enemy(s, h, v.s);
      if ((extra.air || extra.sea) && t.noTransport) return;
      if (k == "step") {
        const ufStepBlocked =
          s.sc == 2 &&
          !s.perm.surrendered &&
          h <= 2 &&
          !v.s &&
          (s.f[j] == 3 - h ||
            (!s.perm["jp" + j] &&
              !s.f[j] &&
              s.p[area(j)] == 3 - h &&
              (N[j].terrain == "city" || capitals.includes(j))));
        if (
          ufStepBlocked ||
          (v.s && v.s != h && !en && v.s != 5) ||
          (v.s == 5 && (u || !locs.has(i))) ||
          (!has && !u && pc(s, j) && pc(s, j) != h && s.p[area(j)] && s.p[area(j)] != h) ||
          (u && en && reg(v) && city.includes(j)) ||
          (u && !en && s.fort[j] >= 2 && pc(s, j) && pc(s, j) != h) ||
          (v.a && b.a && v.s == h) ||
          (s.perm.frozen && Z(j) == 0) ||
          (s.round.peace?.includes(Z(j)) && en) ||
          (s.temp.noCity && h == 2 && en && N[j].terrain == "city") ||
          (s.temp.xian && j == 78) ||
          (s.temp.E30 && h == 1 && area(i) == 8 && j == 63)
        )
          return;
        if (
          s.temp.flood &&
          [41, 56].some((q) => distance[q][j] <= 1) &&
          n + num(v) >= 20 &&
          en &&
          s.round.flood
        )
          return;
        if (s.sc == 3 && h == 2 && s.river && s.t < 8 && roads[edge(i, j)]?.startsWith("yangtze") && !u)
          return;
        if (
          h == 1 &&
          s.sc != 2 &&
          b.l.some((x) => face(s, x).tag == "鎖省" && L[x].region_theater && L[x].region_theater != N[j].theater) &&
          en &&
          t.oc &&
          t.oc < threshold(s, b) + 1
        )
          return;
        if (t.path.includes(j) && !en) return;
      }
      a.push(
        site(j, (en && k == "step" ? "進攻" : label) + "　" + c + " 移動力", {
          j,
          c,
          cmd: k,
          en: !!en,
          ...extra,
        }),
      );
    };
  for (let j of land[i]) {
    let type = roads[edge(i, j)],
      ter = N[j].terrain;
    let c =
      (["forest", "mountain"].includes(ter) && h != 2 && !light(s, b) && !t.ignore ? 2 : 1) +
      (type == "yellow_road" && !t.ignore ? 1 : 0) +
      (s.temp.flood && ter == "plain" && [3, 4].includes(Z(j)) ? 1 : 0) +
      (s.temp.mud && [33, 34].includes(j) ? 1 : 0);
    if (
      !b.a &&
      !u &&
      rail(s, i, j) &&
      pc(s, j) == h &&
      pc(s, i) == h &&
      (h != 1 || s.inf < (s.sc == 3 ? 3 : 2)) &&
      !t.rain &&
      !(h == 1 && s.temp.noRail)
    )
      c = 0.5;
    add(j, c);
    if (type.includes("rail")) {
      if (rail(s, i, j)) add(j, u || t.cheap ? 1 : 2, "cut", "破軌");
      else if (!u && locs.has(i) && s.cut[edge(i, j)] == 1)
        add(j, h == 1 && s.inf >= 3 ? 4 : 3, "repair", "搶修");
    }
  }
  const fortCost = t.fort ? 2 : 3,
    fortCount = Object.values(s.fort).filter((v) => v > 0).length;
  if (
    !u &&
    locs.has(i) &&
    pc(s, i) == h &&
    (h != 1 || s.inf < 5) &&
    (s.fort[i] || 0) < 2 &&
    (s.fort[i] > 0 || fortCount < 14) &&
    !t.built?.includes(i) &&
    mp >= fortCost
  )
    add(i, fortCost, "fort", "修築工事");
  const unitedFrontBlocked =
    s.sc == 2 && !s.perm.surrendered && (Z(i) == 0 || ufProtected(s, h, i));
  const commissarRoot =
    h == 2 &&
    !u &&
    b.a > 0 &&
    locs.has(i) &&
    !t.commissarFlagged &&
    tag(s, b, "政委") &&
    ["rural", "forest", "mountain"].includes(N[i].terrain) &&
    !s.temp["lost" + h];
  if (s.f[i] != h && !unitedFrontBlocked && !s.temp["lost" + h]) {
    if (t.flag && !t.s04Flagged) add(i, 0, "flag", "卡牌免費插旗（S04）", { cardFlag: 1 });
    else if (commissarRoot) add(i, 2, "flag", "軍團政委紮根插旗", { commissar: 1 });
    else if (!u && b.a > 0 && locs.has(i) && n >= 2 && reg(b) >= 2)
      add(i, 1, "flag", "軍團留兵插旗（留 1 兵）", { garrison: 1 });
  }
  if (h == 2 && b.u && reg(b) && N[i].base_area) add(i, 2, "train", "整編游擊");
  if (has && t.path.length < 16 && mp > 0 && !t.adjusted) {
    for (let m = 1; m <= Math.min(num(b), b.a ? size(s, h) : light(s, b) ? 3 : 6); m++)
      if (m != n) add(i, 0, m < n ? "drop" : "pick", "帶領 " + m + " 兵力 · 留 " + (num(b) - m), { amount: m });
  }
  const postWarLift = s.sc == 2 && s.perm.surrendered;
  if (h == 1 && s.river && N[i].yangtze_port)
    for (let j of ids)
      if (N[j].yangtze_port && (pc(s, j) == h || (postWarLift && s.b[j].s == 5 && reg(b) > 0 && locs.has(i))))
        add(j, 2, "step", "河運", { carry: 3 });
  if (
    h == 1 &&
    N[i].airport &&
    (s.inf <= 2 || postWarLift) &&
    canAir(s, i) &&
    !t.noAir &&
    (s.sc != 2 || s.perm.W01 || postWarLift)
  )
    for (let j of ids)
      if (
        N[j].airport &&
        (pc(s, j) == h || (postWarLift && s.b[j].s == 5 && reg(b) > 0 && locs.has(i))) &&
        j != s.temp.closed
      )
        add(j, 3, "step", s.b[j].s == 5 ? "空運受降" : "空運", { air: 1, carry: 3 });
  if (N[i].port && ((h == 1 && s.fleet && !s.temp.noSea) || (h == 2 && s.perm.C04)))
    for (let j of ids)
      if (N[j].port && (h == 1 || adj[i].includes(j))) {
        let accept = postWarLift && h == 1 && s.b[j].s == 5 && reg(b) > 0 && locs.has(i);
        let friendlyPort = pc(s, j) == h || accept;
        add(
          j,
          friendlyPort ? (h == 1 && s.inf >= 3 && !accept ? 4 : 3) : 4,
          "step",
          accept ? "海運受降" : pc(s, j) == h ? "海運" : "登陸",
          {
            sea: 1,
            carry: t.major ? 6 : 3,
          },
        );
      }
  if (t.transport && [17, 19, 28, 10].some((j) => pc(s, j) == 1))
    for (let d of [17, 19, 28, 10]) if (pc(s, d) == 1) add(d, mp, "step", "戰略接運", { carry: 4 });
  if (
    t.target &&
    i != t.target &&
    mp >= 1 &&
    distance[i][t.target] <= 2 &&
    !a.some((x) => x.j == t.target && x.cmd == "step")
  )
    add(t.target, mp, "step", "事件突進");
  return a;
}
export function marchStrength(s, t, a = {}) {
  const b = s.b[t.i];
  return Math.min(
    num(b),
    t.limit || 100,
    a.carry || 100,
    b.a ? size(s, t.h) : !b.l.length || light(s, b) ? 3 : 6,
  );
}
const manchuriaLocked = (s, h, i) => h <= 2 && s.sc == 2 && !s.perm.surrendered && Z(i) == 0;
function ufBlocked(s, h, i) {
  return ufProtected(s, h, i);
}
function consumeCardFlag(s, t) {
  if (!t) return;
  t.flag = false;
  t.s04Flagged = 1;
  let next = s.q.find((q) => q.k == "campaign" && q.id == t.id);
  if (next) next.flag = false;
}
function canUseCardFlag(s, t) {
  if (!t?.flag || t.s04Flagged || s.temp["lost" + t.h]) return false;
  let i = t.i,
    h = t.h;
  if (s.b[i].s != h || s.f[i] == h) return false;
  if (ufBlocked(s, h, i) || manchuriaLocked(s, h, i)) return false;
  return true;
}
function march(s, t, a) {
  let { i, h } = t,
    { j, cmd, c } = a,
    b = s.b[i];
  t.mp -= c;
  log(s, name(i) + " · " + a.label);
  if (cmd != "step") {
    if (cmd == "fort") {
      s.fort[i] = (s.fort[i] || 0) + 1;
      (t.built ??= []).push(i);
      if (t.fort) {
        t.fort = false;
        let next = s.q.find((q) => q.k == "campaign" && q.id == "S09");
        if (next) next.fort = false;
      }
    }
    if (cmd == "flag") {
      s.f[i] = h;
      if (a.cardFlag) consumeCardFlag(s, t);
      if (a.commissar) t.commissarFlagged = 1;
      if (a.garrison) {
        t.limit = Math.max(1, marchStrength(s, t) - 1);
        t.adjusted = 1;
      }
      if (h == 1 && num(b) >= 4 && s.stance[Z(i)] != 1) s.perm["trespass" + Z(i)] = 1;
    }
    if (cmd == "train") {
      let n = Math.min(3, b.u);
      b.u -= n;
      b.n += n;
      for (let id of b.l)
        if (id != "C01" && face(s, id).P == "游" && L[id].back.tag != "忠烈") s.flip[id] = 1;
    }
    if (cmd == "cut") s.cut[edge(i, j)] = 1;
    if (cmd == "repair") {
      s.cut[edge(i, j)] = 2;
      let k = land[i].find((k) => s.cut[edge(i, k)] == 1);
      if (k) s.cut[edge(i, k)] = 2;
    }
    if (cmd == "drop" || cmd == "pick") {
      t.adjusted = 1;
      t.limit = a.amount;
    }
    if (t.mp > 0) push(s, t);
    return;
  }
  if (a.air) s.air--;
  if ((a.air || a.sea) && ["S01", "S04"].includes(t.id)) {
    t.noTransport = true;
    let next = s.q.find((q) => q.k == "campaign" && q.id == t.id);
    if (next) next.noTransport = true;
  }
  let fromSupplied = h == 4 || supply(s, h).has(i),
    isLift = !!(a.carry && (a.sea || a.air || a.label == "河運")),
    moving = take(s, b, marchStrength(s, t, a), t.has !== false, false, isLift ? 1 : Infinity);
  t.i = j;
  t.adjusted = 0;
  t.path.push(j);
  t.limit = num(moving);
  if (j == 88 && moving.l.includes("C01")) s.flip.C01 = 1;
  if ([87, 88].includes(j) && moving.l.includes("C04")) s.flip.C04 = 1;
  if (s.b[j].s == 5 && reg(moving) > 0 && fromSupplied) {
    moving.n++;
    s.b[j] = blank();
    s.f[j] = h;
  }
  let ctx = {
    from: i,
    i: j,
    b: moving,
    h,
    t,
    sea: a.sea,
    supplied: fromSupplied,
    bonus: (t.bonus || 0) + (s.temp["gate" + j] ? 2 : 0),
  };
  if (enemy(s, h, s.b[j].s)) {
    if (t.id == "S03") {
      t.bonus = 0;
      let q = s.q.find((q) => q.id == "S03");
      if (q) q.bonus = 0;
    }
    return battle(s, ctx);
  }
  if (s.fort[j] && pc(s, j) && pc(s, j) != h) {
    delete s.fort[j];
    t.halt = 1;
    log(s, name(j) + " · 攻克敵方空工事停步");
  }
  if (a.sea && moving.a) s.f[j] = h;
  let targets = land[j].filter(
    (x) =>
      !s.b[j].s &&
      s.b[x].s == 3 - h &&
      s.b[x].l.length &&
      !s.fort[j] &&
      s.sc != 2 &&
      !t.safe &&
      !t.intercept &&
      !s.temp["safe" + Z(j)] &&
      !(s.temp.noIntercept && Z(j) == 7),
  );
  if (targets.length)
    push(
      s,
      { k: "react", window: "move", h: 3 - h, march: t, inter: true },
      ask(
        3 - h,
        "攔截進入" + name(j) + "的部隊",
        [...targets.map((x) => site(x, "嘗試攔截", { x })), skip()],
        { kind: "intercept", ctx },
      ),
    );
  else arriveMove(s, ctx);
}
function arriveMove(s, x) {
  join(s, x.i, x.b);
  if (x.t && ((x.t.mp > 0 && !x.t.halt && x.t.path.length < 18) || canUseCardFlag(s, x.t))) push(s, x.t);
}

export const CRT = [
  [1, 1, 1, 0, 0, 0],
  [2, 2, 1, 1, 1, 0],
  [3, 2, 1, 1, 1, 0],
  [3, 2, 1, 1, 1, 1],
  [3, 3, 1, 1, 1, 1],
  [4, 3, 1, 2, 1, 1],
  [4, 3, 2, 2, 1, 1],
  [4, 4, 2, 2, 1, 1],
  [4, 4, 3, 2, 1, 1],
  [5, 4, 3, 2, 1, 1],
  [5, 5, 3, 3, 1, 1],
  [5, 5, 3, 3, 2, 1],
  [6, 5, 3, 3, 2, 1],
];
export function combatResult(n, a, b, core = false) {
  let k = n >= 20 ? 0 : n >= 6 ? 2 : 4,
    al = CRT[clamp(b - 4, 0, 12)][k],
    dl = CRT[clamp(a - 4, 0, 12)][k + 1];
  return { al, dl, win: al < dl || (al == dl && a >= 11 && !core) };
}
function mods(s, x) {
  let { i, b: a, from, h } = x,
    d = s.b[i],
    ter = N[i].terrain,
    aa = rank(s, a).A,
    dd = rank(s, d).D,
    ratio = (v, w) =>
      Math.max(0, Math.min(4, Math.floor(num(v) / Math.max(1, num(w))) - 1)) * (num(v) >= 3 * num(w) ? 1 : 0),
    ass = (v, m) => (v.a ? Math.min(m ? 2 : 1, Math.max(0, v.l.length - 1)) : 0);
  let rawTer = clamp(({ city: 1, mountain: 2, island: 2, forest: 1 }[ter] || 0) + (s.fort[i] || 0), 0, 3),
    canBreach = ter == "city" || capitals.includes(i) || (s.fort[i] || 0) > 0,
    terrain = Math.max(
      0,
      rawTer -
        +!!((tag(s, a, "攻堅") && canBreach) || (h == 1 && s.perm.E11 && N[i].base_area)) -
        (x.breach || 0),
    );
  let naval = (v) =>
    v.s == 1 &&
    !s.temp.noSea &&
    ((s.fleet && (s.fleet == i || (x.sea && N[i].port && h == 1))) || (s.river && N[i].yangtze_port))
      ? s.perm.guns
        ? 2
        : 1
      : 0;
  let mod = (v) =>
    +(v.e == 1) +
    (s.perm.E26 && tag(s, v, "政委") ? 1 : 0) +
    naval(v) +
    (v.s == 3 && s.sc == 2 ? (s.t <= 3 ? 2 : s.t <= 5 ? 1 : 0) : 0) +
    (v.s == 3 && v == d && s.perm.J28 ? -1 : 0) +
    (x.dr?.[v.s] || 0);
  let ad =
    aa +
    ass(a, aa >= dd) +
    ratio(a, d) +
    mod(a) +
    (x.bonus || 0) +
    (x.ship || 0) +
    (h == 1 && d.s == 3 && i == 72 && (a.l.includes("K08") || a.l.includes("K21")) ? 2 : 0) +
    (x.planes || 0) * (["city", "plain", "island"].includes(ter) ? 2 : 1) +
    (!supply(s, d.s).has(i) && d.s <= 3 ? 2 : 0) -
    (h == 1 && !a.n && Z(from) != Z(i) && s.sc != 2 ? 1 : 0) +
    (s.perm.C32 && a.a && h == 2 && num(a) >= 2 * num(d) ? 1 : 0) -
    (x.sea && h == 2 && !s.perm.freeSea ? 2 : 0) -
    (s.temp.E05 && h == 1 && a.g ? 1 : 0);
  let ironWall = ter == "city" || ter == "mountain" || (s.fort[i] || 0) > 0,
    lockHome = d.l.some(
      (id) => face(s, id).tag == "鎖省" && (!L[id].region_theater || L[id].region_theater == N[i].theater),
    );
  let def =
    dd +
    ass(d, dd >= aa) +
    ratio(d, a) +
    mod(d) +
    terrain +
    +(tag(s, d, "鐵壁") && ironWall) +
    +(lockHome && s.stance[Z(i)] != 2) +
    +(d.u > 0 && ["mountain", "forest"].includes(ter)) +
    (x.inter ? 2 : 0) +
    (x.def || 0) +
    (i == 22 && d.s == 1 ? s.temp.taiyuan || 0 : 0) +
    (s.river && d.s == 1 && h != 1 && roads[edge(from, i)]?.startsWith("yangtze") ? 2 : 0) +
    (s.perm.C19 && d.s == 1 && i == 51 ? 3 : 0) +
    +!!(s.perm.W30 && d.s == 2 && [1, 2].includes(Z(i)) && N[i].base_area) +
    (!x.supplied && h <= 3 ? 2 : 0);
  return [ad, def];
}
function retreat(s, x, att = false) {
  let { i, from, b } = x,
    h = att ? b.s : s.b[i].s;
  if (att && from && (!s.b[from].s || s.b[from].s == h)) return [from];
  let pool = land[i].filter(
      (j) => j != from && (!s.b[j].s || s.b[j].s == h) && (!s.fort[j] || pc(s, j) == h),
    ),
    a = supply(s, h);
  for (let arr of [
    pool.filter((j) => pc(s, j) == h && a.has(j)),
    pool.filter((j) => !pc(s, j) || pc(s, j) == h),
    pool,
  ])
    if (arr.length) return arr;
  if (h == 1 && s.fleet && !s.temp.noSea && !(i == 19 && s.temp.noSea19) && N[i].port)
    return ids.filter((j) => j != i && N[j].port && pc(s, j) == 1 && (!s.b[j].s || s.b[j].s == 1));
  return [];
}
function battle(s, x) {
  let { i, h, b, from } = x,
    d = s.b[i];
  if (h == 2 && x.sea && s.perm.freeSea) {
    x.bonus = (x.bonus || 0) + 2;
    s.perm.freeSea = 0;
  }
  if (!d.s) {
    join(s, i, b);
    if (h == 3) ensureIjaArmy(s, s.b[i], false);
    if (h == 4) ensureWarlordArmy(s, i);
    const ufLock = h <= 2 && ufProtected(s, h, i);
    if (!ufLock) {
      if (h >= 3 && s.b[i].a) s.f[i] = h;
      else if (x.t?.flag && !x.t.s04Flagged) {
        s.f[i] = h;
        consumeCardFlag(s, x.t);
      }
    }
    return;
  }
  s.bat = x;
  x.dr = [0, 0, 0, 0, 0];
  x.played = {};
  x.supplied =
    x.supplied !== undefined
      ? x.supplied
      : h == 4 || (h == 3 && (!from || N[i].port)) || supply(s, h).has(from);
  x.total = num(b) + num(d);
  x.double = num(b) >= 2 * num(d);
  x.dead = [];
  log(s, name(i) + "交戰 · " + side[h] + " " + num(b) + " 對 " + side[d.s] + " " + num(d));
  let a = retreat(s, x),
    q = [],
    ter = N[i].terrain;
  if (
    h == 2 &&
    s.sc == 3 &&
    s.t >= 5 &&
    x.double &&
    d.g &&
    !supply(s, 1).has(i) &&
    !tag(s, d, "監軍") &&
    s.sw[1] < 50 &&
    roll(s) + s.unrest[Z(i)] >= 6
  ) {
    if (!d.n) {
      rebel(s, i);
      join(s, i, b);
      s.bat = null;
      log(s, "戰前勸降成功");
      if (x.t && x.t.mp > 0 && b.l.length) {
        x.t.limit = num(s.b[i]);
        push(s, x.t);
      }
      return;
    }
    let defectors = Math.ceil(d.g / 2);
    d.g = 0;
    b.n += defectors;
    let ql = d.l.filter((id) => L[id].back.tag == "起義");
    d.l = d.l.filter((id) => !ql.includes(id));
    for (let id of ql) {
      s.flip[id] = 1;
      b.l.push(id);
    }
    cleanArmy(s, d);
    x.total = num(b) + num(d);
    x.double = num(b) >= 2 * num(d);
    log(s, "戰前勸降：灰軍陣前起義轉紅 +" + defectors + " 兵力，中央軍繼續迎戰");
  }
  if (num(b) >= num(d) * 10 && ter == "plain" && !s.fort[i] && !d.u && !light(s, d)) {
    let attSp = num(b),
      defSp = num(d),
      attBoss = boss(s, b) || "",
      defBoss = boss(s, d) || "";
    s.report = {
      i,
      h,
      v: d.s,
      A: 0,
      B: 0,
      al: 0,
      dl: defSp,
      win: true,
      winner: h,
      loser: d.s,
      loserBoss: defBoss,
      attSp,
      defSp,
      attBoss,
      defBoss,
      attFlip: attBoss ? !!s.flip[attBoss] : false,
      defFlip: defBoss ? !!s.flip[defBoss] : false,
      attSub: Math.max(0, b.l.length - 1),
      defSub: Math.max(0, d.l.length - 1),
      attGuerrilla: !!(b.u && !reg(b)),
      defGuerrilla: !!(d.u && !reg(d)),
      attGray: !!(b.g && !b.n),
      defGray: !!(d.g && !d.n),
      mods: [0, 0],
      dice: null,
      total: attSp + defSp,
      over: true,
      seq: s.serial,
      turn: s.t,
    };
    let prevDefSide = d.s;
    destroy(s, d);
    s.b[i] = b;
    if (h == 3) {
      s.perm["jp" + i] = 1;
      ensureIjaArmy(s, b, false);
      let cap = b.a ? 12 : 6;
      if (b.n > cap) {
        let dest = mine(s, 3).find((k) => k != i);
        if (dest) put(s, dest, 3, b.n - cap);
        b.n = cap;
      }
    } else if (h == 4) {
      ensureWarlordArmy(s, i);
    } else if (s.sc == 2 && h <= 2 && prevDefSide == 3 && s.f[i] == 3 - h) {
      s.f[i] = 0;
    }
    if (h >= 3 && b.a) s.f[i] = h;
    else if (x.t?.flag && !x.t.s04Flagged && !ufBlocked(s, h, i)) {
      s.f[i] = h;
      consumeCardFlag(s, x.t);
    }
    if (x.card) postJapan(s, x, true);
    s.bat = null;
    log(s, name(i) + " · 10:1 平原輾壓全殲！");
    capital(s);
    if (x.t && x.t.mp > 0 && b.l.length && num(b)) {
      x.t.limit = num(b);
      push(s, x.t);
    }
    return;
  }
  if (h == 1 && canAir(s, i) && ter != "forest" && light(s, d)) q.push({ k: "support", h: 1, kind: "scout" });
  if (d.s <= 2 && !x.inter && a.length && !x.t?.safe && (d.l.length || !reg(d)))
    q.push({ k: "evade", h: d.s });
  if (
    (d.s == 1 && h == 3 && (s.dare || x.card == 23) && num(d) >= 2) ||
    (h == 1 && d.s == 3 && s.dare && num(b) >= 2)
  )
    q.push({ k: "support", h: 1, kind: "dare" });
  for (let v of [b, d])
    if (v.s <= 2 && (s.sc != 1 || x.total >= 6) && v.l.some((id) => !s.flip[id] && L[id].back.tag == "忠烈"))
      q.push({ k: "support", h: v.s, kind: "hero" });
  for (let w of ["pre", "post", "result"]) {
    for (let v of [b, d]) if (v.s <= 2) q.push({ k: "react", h: v.s, window: w });
    if (w == "pre") {
      if ([h, d.s].includes(1) && canAir(s, i)) q.push({ k: "support", h: 1, kind: "air" });
      q.push({ k: "dice" });
    }
    if (w == "post") q.push({ k: "resolve" });
  }
  push(s, ...q, { k: "cleanup" });
}
function escape(s, x, j) {
  let d = s.b[x.i];
  for (let id of x.dead || []) delete s.flip[id];
  x.dead = [];
  if (x.dare) {
    if (!x.freeDare) s.dare++;
    let target = x.h == 1 ? x.b : d;
    if (target.s == 1) target.n++;
    s.temp.noDown = 0;
  }
  let ci = s.q.findIndex((q) => q.k == "cleanup");
  if (ci >= 0) s.q.splice(0, ci + 1);
  if (pc(s, j) && pc(s, j) != d.s && !tag(s, d, "鐵壁")) hurt(s, d, 1);
  if (!land[x.i].includes(j) && num(d) > 6) hurt(s, d, num(d) - 6);
  let prevDefSide = d.s;
  if (num(d)) join(s, j, d);
  s.b[x.i] = blank();
  s.bat = null;
  log(s, "戰前撤往" + name(j));
  if (num(x.b)) {
    if (x.h == 3) {
      mergeIja(s, x.i, x.b);
      if (s.b[x.i].a) s.f[x.i] = 3;
      if (x.card) postJapan(s, { ...x, captured: prevDefSide != 3 }, true);
      capital(s);
    } else if (x.h == 4) {
      join(s, x.i, x.b);
      ensureWarlordArmy(s, x.i);
      if (s.b[x.i].a) s.f[x.i] = 4;
    } else {
      if (s.sc == 2 && x.h <= 2 && prevDefSide == 3 && s.f[x.i] == 3 - x.h) s.f[x.i] = 0;
      if (x.t?.flag && !x.t.s04Flagged && !ufBlocked(s, x.h, x.i)) {
        s.f[x.i] = x.h;
        consumeCardFlag(s, x.t);
      }
      arriveMove(s, x);
    }
  }
}
function dice(s) {
  let x = s.bat;
  if (!x) return;
  x.a = [die(s), die(s)];
  x.d = [die(s), die(s)];
  x.mods = mods(s, x);
  log(
    s,
    name(x.i) +
      "　攻 " +
      x.a.join(" + ") +
      "（修正 " +
      x.mods[0] +
      "）　守 " +
      x.d.join(" + ") +
      "（修正 " +
      x.mods[1] +
      "）",
  );
}
function resolve(s) {
  let x = s.bat;
  if (!x) return;
  let { i, h, b: a, total } = x,
    d = s.b[i],
    v = d.s,
    [ad, df] = x.mods,
    A = x.a[0] + x.a[1] + ad,
    B = x.d[0] + x.d[1] + df;
  let { al, dl, win } = combatResult(total, A, B, city.includes(i));
  al = Math.min(al, num(d) * 2);
  dl = Math.min(dl, num(a) * 2);
  let over = num(a) >= num(d) * 10 && N[i].terrain == "plain" && !s.fort[i] && !d.u && !light(s, d);
  if (over) {
    al = 0;
    dl = num(d);
    win = true;
  }
  let da = x.a[0],
    db = x.d[0],
    blue = h == 1 ? da : db,
    red = h == 2 ? da : db,
    bl = h == 1 ? a : d,
    re = h == 2 ? a : d;
  if ([h, v].includes(2) && re.u && red >= (x.ambush ? 5 : 6) && !x.noAmbush) {
    if (h == 2) dl++;
    else al++;
  }
  if (x.dare) {
    if (h == 1) da = Math.min(6, da + 2);
    else db = Math.min(6, db + 2);
  }
  if (total >= 20) {
    let diff = (+rank(s, a).P || 0) - (+rank(s, d).P || 0);
    if (diff > 0) da++;
    if (diff < 0) db++;
  }
  if (x.redBoost) {
    if (h == 2) da++;
    else db++;
  }
  let delta = Math.abs(da - db),
    p = da == db ? 0 : total >= 20 ? (delta >= 3 ? 3 : 2) : total >= 6 ? 1 : delta >= 3 && num(a) > 1 ? 1 : 0;
  let winner = win ? h : v,
    loser = win ? v : h;
  if (h != 4 && v != 4)
    politics(s, p * ([1, 2].includes(h) ? (h == 1 ? -1 : 1) : v == 1 ? 1 : -1) * Math.sign(da - db));
  let redFinal = h == 2 ? da : db,
    oppFinal = h == 2 ? db : da;
  if (winner == 2 && h != 4 && v != 4 && total >= 6 && tag(s, re, "政委") && redFinal > oppFinal) politics(s, 1);
  if (total >= 20) {
    setSW(s, winner, 3, true);
    setSW(s, loser, -5, true);
  }
  if (win && al >= num(a) && s.fort[i] != 2) al = Math.max(0, num(a) - 1);
  if (!win && dl >= num(d) && s.fort[i] != 2) dl = Math.max(0, num(d) - 1);
  let attBoss = boss(s, a) || "",
    defBoss = boss(s, d) || "";
  x.res = {
    i,
    h,
    v,
    A,
    B,
    al,
    dl,
    win,
    winner,
    loser,
    loserBoss: boss(s, win ? d : a),
    attSp: num(a),
    defSp: num(d),
    attBoss,
    defBoss,
    attFlip: attBoss ? !!s.flip[attBoss] : false,
    defFlip: defBoss ? !!s.flip[defBoss] : false,
    attSub: Math.max(0, a.l.length - 1),
    defSub: Math.max(0, d.l.length - 1),
    attGuerrilla: !!(a.u && !reg(a)),
    defGuerrilla: !!(d.u && !reg(d)),
    attGray: !!(a.g && !a.n),
    defGray: !!(d.g && !d.n),
    mods: x.mods,
    dice: [x.a, x.d],
    total,
    over,
  };
  s.report = { ...x.res, seq: s.serial, turn: s.t };
  log(s, name(i) + " · " + side[winner] + "勝　攻損 " + al + "，守損 " + dl);
  let casualties = [];
  if (A >= 15 || B >= 15) {
    let defSup = supply(s, v).has(i) || v > 3,
      attSup = x.supplied || h > 3,
      attCanHitDef = attSup && num(a) * 3 > num(d),
      defCanHitAtt = defSup && num(d) * 3 > num(a);
    for (let [b, dpair, eligible] of [
      [a, x.a, defCanHitAtt],
      [d, x.d, attCanHitDef],
    ]) {
      let [cDie, wDie] = dpair;
      if (!eligible || !b.l.length || cDie !== 6) continue;
      let subs = b.a && b.l.length > 1 ? b.l.filter((y) => y != boss(s, b)) : [];
      let pool = subs.length ? subs : b.l;
      let id = pick(s, pool);
      b.l = b.l.filter((y) => y != id);
      cleanArmy(s, b);
      let killed = wDie === 6;
      if (killed) {
        s.back[id] = 999;
        casualties.push({ side: b.s, id, name: L[id].name, kind: "killed" });
        log(s, "激戰陣亡：" + L[id].name + "（雙6永久移出）");
      } else {
        if (id[0] == "J") returnIjaToCup(s, id);
        else s.back[id] = s.t + 2;
        casualties.push({ side: b.s, id, name: L[id].name, kind: "wounded" });
        log(s, "激戰負傷：" + L[id].name + (id[0] == "J" ? "（退回日軍抽取杯）" : "（2回合後歸隊）"));
      }
    }
  }
  x.res.casualties = casualties;
  s.report.casualties = casualties;
  let mix = [h, v].includes(1) && bl.g && bl.n && s.sc != 2 && !tag(s, bl, "監軍"),
    loss = h == 1 ? al : dl;
  x.bad = !!(
    [h, v].includes(1) &&
    bl.g &&
    blue <= (s.temp.blue2 ? 2 : 1) &&
    s.sc != 2 &&
    !x.cancel &&
    !s.temp.guard &&
    !tag(s, bl, "監軍")
  );
  if (mix && loss) {
    let opts = [];
    for (let g = Math.max(0, loss - bl.n); g <= Math.min(bl.g, loss - +x.bad); g++)
      opts.push(op("中央軍 −" + (loss - g) + "　地方軍 −" + g, { g }));
    if (opts.length > 1) return push(s, ask(1, "分配戰損", opts, { kind: "loss" }));
    applyLoss(s, x, opts[0]?.g || 0);
  } else applyLoss(s, x, 0);
}
function applyLoss(s, x, g) {
  let { i, b: a, h, res: r } = x,
    d = s.b[i],
    { win, al, dl, v, winner, loser } = r;
  if (g > (h == 1 ? al : dl) - g) unrest(s, Z(i), 1);
  for (let [b, n] of [
    [a, al],
    [d, dl],
  ]) {
    if (n >= 2 && b.e) b.e = -1;
    if (b.s == 3 && loser == 3 && x.total >= 6)
      for (let id of b.l) if (["頓兵", "空殼"].includes(L[id].back.tag)) s.flip[id] = 1;
    hurt(s, b, n, b.s == 1 ? g : 0);
  }
  for (let id of x.dead) {
    for (let b of [a, d])
      if (b.l.includes(id)) {
        b.l.splice(b.l.indexOf(id), 1);
        cleanArmy(s, b);
      }
    discharge(s, id, true);
    setSW(s, id[0] == "C" ? 2 : 1, s.sc == 1 ? 2 : 3);
  }
  let l = win ? d : a,
    w = win ? a : d,
    exits = retreat(s, x, !win);
  if (x.sea && !win && !tag(s, l, "鐵壁")) hurt(s, l, 1);
  if (x.bad && winner == 1 && w.g) {
    let j =
      land[i].find((j) => pc(s, j) == 1 && Z(j) == Z(i) && (!s.b[j].s || s.b[j].s == 1)) ||
      land[i].find((j) => pc(s, j) == 1 && (!s.b[j].s || s.b[j].s == 1));
    if (j) {
      if (!w.n) {
        join(s, j, w);
        Object.assign(w, blank());
      } else {
        put(s, j, 1, w.g, true);
        w.g = 0;
      }
    } else hurt(s, w, 1, 1);
  }
  if (num(l) && exits.length > 1 && loser <= 2)
    return push(
      s,
      ask(
        loser,
        "選擇敗退方向",
        exits.map((j) => site(j, "撤退", { j })),
        { kind: "retreat" },
      ),
    );
  settle(s, x, exits[0]);
}
function settle(s, x, j) {
  let { i, h, b: a, res: r } = x,
    d = s.b[i],
    { win, winner, loser } = r,
    l = win ? d : a,
    w = win ? a : d;
  if (num(l)) {
    if (!win && x.landing && loser == 3) {
      // IJA Amphibious Landing Failure: remaining SP retreat to sea (removed), Area Army not formed, surviving generals return to IJA cup!
      let ls = [...l.l];
      Object.assign(l, blank());
      for (let gid of ls) returnIjaToCup(s, gid);
      log(s, "日軍登陸" + name(i) + "失敗！殘部退回海上，將領退回日軍抽取杯");
    } else {
      if (!j && x.dare && loser == 1) {
        j = mine(s, 1).find((k) => k != i);
        if (j) {
          let drop = Math.floor(num(l) / 2);
          if (drop) hurt(s, l, drop);
        }
      }
      if (j && (!s.b[j].s || s.b[j].s == loser)) {
        if (pc(s, j) && pc(s, j) != loser && !tag(s, l, "鐵壁")) hurt(s, l, 1);
        if (!land[i].includes(j) && num(l) > 6) hurt(s, l, num(l) - 6);
        if (num(l)) join(s, j, l);
      } else {
        if (winner == 2 && s.sc == 3) w.n += Math.floor(num(l) / (s.perm.C32 ? 2 : 3));
        destroy(s, l);
      }
    }
  }
  if (win) {
    let prevDefSide = r.v;
    s.b[i] = a;
    delete s.fort[i];
    if (h == 3) {
      s.perm["jp" + i] = 1;
      ensureIjaArmy(s, a, false);
      let cap = a.a ? 12 : 6;
      if (a.n > cap) {
        let j2 = mine(s, 3).find((k) => k != i);
        if (j2) put(s, j2, 3, a.n - cap);
        a.n = cap;
      }
    } else if (h == 4) {
      ensureWarlordArmy(s, i);
    } else if (s.sc == 2 && h <= 2 && prevDefSide == 3 && s.f[i] == 3 - h) {
      s.f[i] = 0;
    }
    if (h >= 3 && a.a) s.f[i] = h;
    else if (x.t?.flag && !x.t.s04Flagged && !ufBlocked(s, h, i)) {
      s.f[i] = h;
      consumeCardFlag(s, x.t);
    }
    if (x.t && x.t.mp > 0 && x.double && !x.stop && a.l.length && num(a)) {
      x.t.limit = num(a);
      x.continueMarch = x.t;
    }
  }
  if (winner <= 2 && x.total >= 6 && num(w)) {
    let ids = w.l.filter(
      (id) =>
        !s.flip[id] &&
        /升官|升任|打贏|守勝/.test(L[id].flip_trigger) &&
        !["起義", "忠烈"].includes(L[id].back.tag),
    );
    if (ids.length)
      push(
        s,
        ask(
          winner,
          "是否升任並獲得 2 意志？",
          [...ids.map((id) => op(L[id].name + " · " + L[id].back.AD, { id })), skip()],
          { kind: "promote" },
        ),
      );
  }
  if (x.t?.id == "E22" && win && [48, 69].includes(i)) stance(s, Z(i), 1);
  if (x.t?.id == "W24" && win) inflation(s, -1);
  if (x.t?.id == "E38" && win) {
    put(s, i, 2, 2);
    unrest(s, 0, 1);
  }
  if (x.t?.onWin && win && (!x.t.winTarget || x.t.winTarget == i)) {
    let [n, m] = x.t.onWin;
    setSW(s, h, n);
    politics(s, m || 0);
  }
  if (s.back.K01 == 999 || s.back.C01 == 999) check(s);
  if (x.card) postJapan(s, x, win);
  if (x.counter && winner == 1) x.counterMove = { k: "campaign", h: 1, left: 1, from: [i], mp: 1 };
  if (x.morale && winner == 1) s.mood[1] = 1;
  if (x.promote && winner == 1) {
    s.flip.K06 = s.flip.J12 = s.flip.J13 = 1;
  }
  if (x.trap && winner == 2) setSW(s, 1, -5);
  if (x.reward && winner == x.reward.h) {
    setSW(s, winner, x.reward.sw || 0);
    politics(s, x.reward.pol || 0);
    if (x.reward.men) put(s, i, winner, x.reward.men);
    if (x.reward.kill) hurt(s, s.b[j] || blank(), x.reward.kill);
  }
  if (x.destroyElite && winner == 2) {
    discharge(s, "K13", true);
    let kb = h == 1 ? a : d;
    if (kb.e) kb.e = 0;
    setSW(s, 1, -8);
    politics(s, 1);
  }
  if (x.stop && winner == 1 && x.coast) {
    setSW(s, 1, 8);
    politics(s, -2);
  }
  if (x.t?.id == "C34" && win && i == 11) {
    s.temp.neCut = 1;
    setSW(s, 1, -10);
    politics(s, 2);
  }
  if (x.t?.id == "S10" && win && [...city, ...capitals].includes(i)) setSW(s, h, 2);
  capital(s);
}

function reactable(s, t, id) {
  let { window: w, h } = t,
    c = C[id];
  if (id == "C19")
    return (
      h == 1 &&
      s.sc == 3 &&
      s.t >= 10 &&
      ["move", "pre", "post", "result"].includes(w) &&
      canTaiwanEvacWin(s, s.bat?.i || 0)
    );
  if (c.category != "interrupt" || (c.side != "NEUTRAL" && c.side != (h == 1 ? "KMT" : "CCP"))) return false;
  let x = s.bat,
    i = x?.i || 0,
    atk = x?.h == h,
    jp = x && (x.h == 3 || s.b[i].s == 3),
    z = i ? Z(i) : -1;
  if (w == "ai")
    return (
      (id == "E06" && t.id.startsWith("WA")) ||
      (id == "W09" && /[①③]/.test(C[t.id].axis)) ||
      (["W38", "W40"].includes(id) && C[t.id].text.includes("掃蕩")) ||
      (id == "W39" && [1, 20].includes(+t.id.slice(1)))
    );
  if (w == "move" && t.inter) return id == "S13";
  if (w == "move")
    return (["S27", "S28", "S29", "E24", "W16"].includes(id) && t.march.h != h) || (id == "S13" && t.inter);
  if (w == "spy") return false;
  if (!x || x.played[h]) return false;
  if (w == "post")
    return (
      id == "S15" ||
      (id == "E24" &&
        ((x.h == 2 && x.a[0] >= (x.ambush ? 5 : 6)) || (s.b[i].s == 2 && x.d[0] >= (x.ambush ? 5 : 6))))
    );
  if (w == "result") return id == "S17" && !!x.res;
  if (w != "pre") return false;
  return !!{
    S11: atk,
    S12: !atk,
    S14: atk && (s.fort[i] || N[i].terrain == "mountain"),
    S16: true,
    S18: !atk && !x.inter && retreat(s, x).length,
    E14: true,
    E27: !atk && [4, 5].includes(z),
    E41: true,
    W07: jp,
    W08: jp && !atk && N[i].terrain == "city",
    W15: jp && !atk && N[i].terrain == "city",
    W18: jp && !atk && [4, 5].includes(z),
    W20: jp && atk,
    W21: jp && [2, 3, 4].includes(z),
    W22: jp,
    W25: jp && z == 1,
    W35: jp && z == 1,
    C16: !atk && (roads[edge(i, x.from)]?.includes("yangtze") || [2, 3, 4].includes(z)),
    C17: canAir(s, i),
    C20: x.sea && [51, 74].includes(i),
    C29: [2, 3].includes(z) && [x.b, s.b[i]].some((b) => b.e || b.l.includes("K13")),
    C30: !atk && i == 76 && [0, 2].includes(s.b[75].s),
  }[id];
}
function reveal(s, h, list) {
  if (list.length) push(s, ask(h, "情報 · 對手手牌", [op("確認情報")], { kind: "intel", list }));
}
function interrupt(s, t, a) {
  let { id } = a,
    h = t.h,
    x = s.bat;
  spend(s, h, id, true);
  if (id == "C19") {
    s.perm.C19 = 1;
    occupy(s, 51, 1, 3);
    if (s.back.K03 != 999) place(s, "K03", 51);
    if (s.fleet) s.fleet = 51;
    s.air = Math.max(1, s.air);
    let bestPort = by(
      mine(s, 1).filter(
        (j) => j != 51 && j != (s.bat?.i || 0) && (evacMaxBlue(s, j) > 0 || s.b[j].l.includes("K01")),
      ),
      (j) => Math.min(evacMaxBlue(s, j), s.b[j].n) + (s.b[j].l.includes("K01") ? 10 : 0),
    );
    if (bestPort) evacToTaiwan(s, bestPort);
    if (taiwanVictoryReady(s)) return finish(s, 1, "撤守台灣 · 保全海峽防線");
    return;
  }
  if (t.window == "ai") {
    s.round.interrupt = id;
    return;
  }
  if (t.window == "spy") {
    delete s.spy[t.i];
    return reveal(s, 1, s.hand[2].slice(0, 2));
  }
  if (t.inter && s.q[0]?.ctx) t.march = s.q[0].ctx.t;
  else if (t.march) t.march = s.q.find((q) => q.k == "march") || t.march;
  if (id == "W16") {
    if (t.march) t.march.mp = Math.max(1, t.march.mp - 2);
    setSW(s, 1, 2);
    return reveal(s, 1, s.hand[2].slice(0, 2));
  }
  if (id == "S27") {
    t.march.rain = 1;
    t.march.mp = Math.max(2, t.march.mp - 2);
    return;
  }
  if (id == "S28") {
    t.march.mp--;
    t.march.bonus = (t.march.bonus || 0) - 1;
    t.march.noAir = true;
    return;
  }
  if (id == "S13") {
    t.march.interBoost = true;
    return;
  }
  if (id == "S29" || (id == "E24" && !x)) {
    let e = 3 - h;
    let revealed = [...s.hand[e]];
    let c = pick(
      s,
      usable(s, e).filter((k) => k != s.start[e]),
    );
    if (c) spend(s, e, c);
    return reveal(s, h, revealed);
  }
  if (!x) return;
  x.played[h] = 1;
  let { i } = x;
  if (id == "S18" || id == "C30") {
    if (id == "C30") {
      s.temp.shaanxi = 1;
      s.temp.oos76 = 1;
      hurt(s, x.b, 2);
    }
    return escape(s, x, id == "C30" ? 75 : retreat(s, x)[0]);
  }
  if (id == "S15") {
    if (a.cancel) x.cancel = 1;
    else x[h == x.h ? "a" : "d"] = [die(s), die(s)];
    return;
  }
  if (id == "S17") {
    if (x.res.winner == h) {
      put(s, i, x.res.winner, 2);
      let j = land[i].find((j) => s.b[j].s == x.res.loser);
      if (j) hurt(s, s.b[j], 1);
    }
    return;
  }
  if (id == "E24") {
    x.noAmbush = 1;
    return;
  }
  if (id == "S16") {
    let e = x.h == h ? s.b[i] : x.b,
      eOos = e == x.b ? !x.supplied : !supply(s, e.s).has(i);
    x.dr[e.s] -= 2;
    if (eOos && num(e) > 1) hurt(s, e, 1);
    return;
  }
  x.dr[h] +=
    {
      S11: 2,
      S12: 2,
      S14: 1,
      E14: 2,
      E27: 3,
      E41: 2,
      W07: 3,
      W08: 3,
      W15: 3,
      W18: 3,
      W20: 3,
      W21: 3,
      W22: 3,
      W25: 3,
      W35: 2,
      C16: 3,
      C17: 2,
      C20: 3,
      C29: 2,
    }[id] || 0;
  if (id == "C16") x.counter = 1;
  if (id == "E14") x.scout = true;
  if (id == "W20") x.breach = 2;
  if (id == "W07") x.morale = true;
  if (id == "W18") x.promote = true;
  if (id == "E27") x.trap = true;
  if (id == "S12") x.stop = 1;
  if (["S14", "W20"].includes(id)) x.breach = 2;
  if (id == "E41") {
    x.ambush = 1;
    breakRail(s, i);
  }
  if (["W08", "W15", "W22"].includes(id)) {
    x.dare = x.stop = 1;
    x.planes = 0;
  }
  if (id == "W15" || id == "W22") setSW(s, 1, 4);
  if (id == "W22") politics(s, -2);
  if (id == "W35") x.redBoost = 1;
  if (id == "C17") s.air--;
  if (id == "C20") x.stop = x.coast = 1;
  if (id == "C29") {
    x.destroyElite = 1;
    let b = x.h == 1 ? x.b : s.b[i];
    if (b.e == 1) b.e = -1;
  }
  let r = {
    E27: [0, 0, 2],
    W07: [6, -2],
    W18: [5, 0],
    W20: [5, -1],
    W21: [4, -1, 0, 2],
    W25: [5, 1, 2],
    W35: [3, 0],
  }[id];
  if (r) x.reward = { h, sw: r[0], pol: r[1], men: r[2], kill: r[3] };
}
function breakRail(s, i, n = 1) {
  for (let j of land[i])
    if (rail(s, i, j)) {
      s.cut[edge(i, j)] = 1;
      if (!--n) break;
    }
}
function eventLegal(s, id, h) {
  let own = mine(s, h),
    a = s.b,
    free = (i) => !a[i].s || a[i].s == h,
    at = (i) => a[i].s == h,
    areaOK = (xs) => own.some((i) => xs.includes(Z(i)));
  let tests = {
    S19: () => ids.some((i) => pc(s, i) == h && free(i) && (city.includes(i) || N[i].base_area) && supply(s, h).has(i)),
    S20: () => [...supply(s, h)].some((i) => pc(s, i) == h && free(i)),
    S24: () => ids.some((i) => pc(s, i) == h && free(i) && supply(s, h).has(i) && (s.fort[i] || 0) < 2),
    E13: () => [41, 59, 56].some(free),
    E22: () => areaOK([3, 5]),
    E29: () => ids.some((j) => Z(j) == 4 && s.b[j].g),
    E35: () => [83, 75, 76, 81].some(free),
    E37: () => ids.some((j) => [3, 4, 5].includes(Z(j)) && N[j].base_area && free(j)),
    E40: () => own.some((i) => N[i].base_area),
    W11: () => [90, 86].some(free),
    W17: () => [86, 90, 84, 78].some(free),
    W23: () => [90, 86].some(free),
    W24: () => own.some((j) => [10, 13].includes(area(j))),
    W33: () => [8, 4].some(free),
    W34: () => ids.some((j) => Z(j) != 0 && pc(s, j) == 3 && !sp(s, j) && ["forest", "rural"].includes(N[j].terrain)),
    C02: () => h == 1 || [61, 90].some((i) => a[i].s == 1),
    C13: () => [41, 30, 10].some(free),
    C15: () => [30, 39].some(free),
    C19: () => h == 1 && pc(s, 51) == 1 && a[51].s != 2,
    C21: () => [42, 28, 51].some(free),
    C23: () => own.some((j) => N[j].terrain == "plain" || N[j].rail_hub),
    C26: () => [2, 3].some(free),
    C27: () => areaOK([0]),
    C28: () => areaOK([2, 3]),
    C33: () => a[26].s == 1,
    C35: () => a[5].s == 1,
    C38: () => a[17].s == 1,
    C39: () => own.some((i) => a[i].a),
    C40: () => s.river,
  };
  if (tests[id] && !tests[id]()) return false;
  let req = {
    E12: ["K03", "K06"],
    E15: ["K06"],
    E17: ["K05"],
    E18: ["K07"],
    E20: ["K01"],
    E23: ["W24"],
    E33: ["C01", "C05", "C06"],
    E38: ["C05", "C06"],
    C10: ["K08", "K11"],
    C11: ["W06"],
    C12: ["K09"],
    C34: ["C06"],
    C42: ["C08", "C09", "C05"],
  }[id];
  if (req && !req.some((x) => loc(s, x) && (at(loc(s, x)) || id == "E23"))) return false;
  if (
    (id == "C19" && s.t < 10) ||
    (id == "C39" && s.t < 8) ||
    (id == "C40" && s.t < 6) ||
    (id == "C38" && (s.t < 5 || (s.pol < 4 && !(pc(s, 14) == 2 && pc(s, 19) == 2) && supply(s, 1).has(17)))) ||
    (id == "E17" && s.flip.K05) ||
    (id == "E16" && !mine(s, 1).some((i) => [4, 7].includes(Z(i))))
  )
    return false;
  if (id == "C02" && h == 2 && s.pol < 3 && s.sw[1] >= 50) return false;
  if (id == "S23") return mine(s, h).some((i) => !supply(s, h).has(i));
  if (id == "S22" || id == "S21") return !!(Object.keys(s.cut).length || redeploy(s, { h, left: 3 }).length);
  if (id == "C18") return mine(s, h).some((i) => N[i].port && i != 51);
  if (id == "E09") return [1, 2].some((z) => s.stance[z] < 0);
  if (id == "W32") return s.discard.some((i) => C[i].side == "CCP") || mine(s, h).length;
  return !!mine(s, h).length;
}
function event(s, id, h, a = {}) {
  let i = a.i,
    z = a.z,
    blue = h == 1,
    v = 3 - h,
    own = mine(s, h),
    add = (j, n, g = false, u = false) => put(s, j, h, n, g, u),
    sw = (n) => setSW(s, h, n),
    pol = (n) => politics(s, blue ? -n : n),
    inf = (n) => inflation(s, n),
    opp = (n) => setSW(s, v, n),
    mark = (j, n = 0) => {
      if (!s.b[j].s || s.b[j].s == h) occupy(s, j, h, n);
    },
    base = own.filter((i) => N[i].base_area),
    repair = (n = 1) => {
      for (let e of Object.keys(s.cut).slice(0, n)) delete s.cut[e];
    },
    clear = (n) =>
      Object.keys(s.spy)
        .slice(0, n)
        .forEach((j) => delete s.spy[j]),
    lead = (x, d) => {
      if (d && s.b[d].s == h) place(s, x, d);
    },
    move = (num, opts = {}) => push(s, { k: "campaign", h, id, left: num, done: [], ...opts }),
    choose = (targets, label = "執行事件") => {
      let opts = targets.map((i) => (typeof i == "number" ? site(i, label) : i));
      if (opts.length) push(s, ask(h, C[id].title, opts, { kind: "event", id }));
    },
    go = (ids, opts = {}) => move(1, { from: ids.map((x) => loc(s, x)).filter(Boolean), ...opts }),
    elite = (j) => {
      if (j && s.b[j].s == h) s.b[j].e = 1;
    },
    enemy = (i) => s.b[i].s == v,
    friendly = (i) => !s.b[i].s || s.b[i].s == h;
  if (C[id].category == "persistent") s.perm[id] = 1;
  if (/^S0[1-9]$|^S10$/.test(id)) {
    if (id == "S07") repair();
    return move(major(id) ? 3 : 2, {
      major: major(id),
      bonus: id == "S03" ? 1 : 0,
      cheap: id == "S08",
      ignore: id == "S06",
      fort: id == "S09",
      flag: id == "S04",
    });
  }
  switch (id) {
    case "S19":
      if (!i)
        return choose(
          ids
            .filter((i) => pc(s, i) == h && friendly(i) && (city.includes(i) || N[i].base_area) && supply(s, h).has(i))
            .flatMap((j) => [
              site(j, "正規軍 +2"),
              ...(blue ? [site(j, "灰軍 +3 · 動搖 +1", { gray: 1 })] : []),
            ]),
        );
      add(i, a.gray ? 3 : 2, a.gray);
      if (a.gray) unrest(s, Z(i), 1);
      break;
    case "S20": {
      const targets = [...supply(s, h)].filter((j) => pc(s, j) == h && friendly(j));
      if (!i)
        return choose(
          targets.flatMap((j) => [
            site(j, "集中增援 +2"),
            ...(targets.length > 1 ? [site(j, "分兵 +1，接著選第二格", { split: 1 })] : []),
            ...(s.b[j].e < 0 ? [site(j, "修復精銳", { fix: 1 })] : []),
          ]),
        );
      if (a.fix) elite(i);
      else if (a.split) {
        add(i, 1);
        return choose(targets.filter((j) => j != i).map((j) => site(j, "第二格增援 +1", { last: 1 })));
      } else add(i, a.last ? 1 : 2);
      break;
    }
    case "S21":
      repair(2);
      push(s, { k: "redeploy", h, left: 3 });
      break;
    case "S22":
      if (!a.mode) {
        let opts = [];
        if (Object.keys(s.cut).length) opts.push(op("免費搶修 1 段鐵路", { mode: "rep" }));
        if (redeploy(s, { h, left: 4 }).length) opts.push(op("鐵路戰略調動 4 兵力", { mode: "red" }));
        if (opts.length > 1) return choose(opts);
        a.mode = opts[0]?.mode || "red";
      }
      if (a.mode == "rep") repair(1);
      else push(s, { k: "redeploy", h, left: 4 });
      break;
    case "S23":
      if (!i) return choose(own.filter((j) => !supply(s, h).has(j)));
      s.temp["aid" + i] = 1;
      add(i, 1);
      break;
    case "S24":
      if (!i) return choose(ids.filter((j) => pc(s, j) == h && friendly(j) && supply(s, h).has(j) && (s.fort[j] || 0) < 2));
      s.fort[i] = (s.fort[i] || 0) + 1;
      break;
    case "S25":
    case "S26":
      if (z == null && !i) {
        let o = zoneOpts(s, (j) => s.stance[j] != 2 && !(id == "S25" && s.sc == 1 && blue && s.stance[j] == 1));
        if (s.sc == 3)
          o.push(
            ...ids
              .filter((j) =>
                blue
                  ? s.spy[j]
                  : id == "S26" && pc(s, j) == 1 && !tag(s, s.b[j], "監軍") && Object.keys(s.spy).length < 4,
              )
              .map((j) => site(j, blue ? "清剿" : "滲透")),
          );
        return choose(o);
      }
      if (id == "S26") pol(1);
      if (i) {
        if (blue) delete s.spy[i];
        else s.spy[i] = 1;
      } else if (id == "S25" && s.sc == 1) dip(s, h, z, 0, 3);
      else unrest(s, z, (blue ? -1 : 1) * (id == "S25" ? 2 : 1));
      break;
    case "S30":
      sw(3);
      pol(1);
      break;
    case "E01":
      for (let j of ids.slice(0, 12)) if (!s.b[j].u) occupy(s, j, 3);
      s.p[0] = s.p[1] = 3;
      s.perm.frozen = 1;
      put(s, 78, 4, 1, true);
      place(s, "W03", 78);
      setSW(s, 1, -6);
      politics(s, 1);
      break;
    case "E02":
      s.round.flood = s.temp.flood = 1;
      sw(-2);
      opp(-2);
      break;
    case "E03": {
      let j = by(mine(s, 1), (j) => s.b[j].n);
      if (j) {
        let n = Math.min(s.b[j].n, 2);
        hurt(s, s.b[j], n);
        put(s, 42, 1, n);
      }
      if (blue) {
        sw(4);
        pol(1);
      } else unrest(s, 3, 2);
      break;
    }
    case "E04":
      if (blue) add(59, 2);
      else {
        opp(-4);
        pol(1);
      }
      break;
    case "E05":
      s.temp.E05 = 1;
      politics(s, 1);
      unrest(s, 0, 1);
      unrest(s, 6, 1);
      break;
    case "E07":
      [41, 42, 44].forEach((j) => mark(j));
      add(41, 3);
      sw(5);
      pol(2);
      break;
    case "E08":
      stance(s, 0, 1);
      s.unrest[0] = 0;
      mark(17);
      mark(19);
      sw(6);
      pol(1);
      break;
    case "E09":
      if (z == null) return choose(zoneOpts(s, (j) => [1, 2].includes(j) && s.stance[j] < 0));
      stance(s, z, 1);
      add(34, 2);
      break;
    case "E10":
      add(41, 2);
      add(42, 2);
      sw(4);
      s.temp.pay = 1;
      break;
    case "E11":
      if (!i) return choose(own);
      elite(i);
      break;
    case "E12":
      for (let j of own.filter((j) => [8, 11].includes(area(j))).slice(0, 3)) s.fort[j] = 1;
      go(["K03", "K06"], { bonus: 2, target: 63, safe: true });
      break;
    case "E13":
      if (!i) return choose([41, 59, 56].filter(friendly));
      add(i, 3);
      if (sp(s, i) >= 5 && s.b[i].l.length) build(s, i);
      break;
    case "E15":
      go(["K06"], { ignore: true, mp: 11, bonus: 2 });
      break;
    case "E16":
      stance(s, 7, 1);
      delete s.perm.trespass7;
      mark(86);
      mark(89);
      add(86, 2, true);
      add(89, 2, true);
      break;
    case "E17":
      go(["K05"], { bonus: 2, onWin: [4] });
      break;
    case "E18":
      go(["K07"], { target: 53, bonus: 3, onWin: [4] });
      break;
    case "E19":
      sw(5);
      pol(1);
      zones.forEach((_, j) => {
        if (s.stance[j] == 1) unrest(s, j, -1);
      });
      break;
    case "E20":
      s.temp.guard = 1;
      unrest(s, s.unrest.indexOf(Math.max(...s.unrest)), -1);
      go(["K01"]);
      break;
    case "E21":
      s.temp.salt = 1;
      s.perm.salt = 1;
      break;
    case "E22":
      move(1, { from: own.filter((j) => [3, 5].includes(Z(j))), bonus: 2, onWin: [4] });
      break;
    case "E23":
      if (loc(s, "W24")) {
        let j = loc(s, "W24");
        s.b[j].s = s.f[j] = 1;
        go(["W24"], { mp: 10, bonus: 3, onWin: [4] });
      }
      break;
    case "E25":
      if (!i) return choose([62, 63]);
      mark(i, 3);
      add(i, 1, false, true);
      sw(5);
      pol(1);
      break;
    case "E26":
      break;
    case "E28":
      add(63, 3);
      add(62, 1, false, true);
      sw(4);
      pol(1);
      break;
    case "E29":
      if (!i) return choose(ids.filter((j) => Z(j) == 4 && s.b[j].g));
      hurt(s, s.b[i], Math.min(2, s.b[i].g), 2);
      add(friendly(i) ? i : 63, 2);
      opp(-4);
      unrest(s, 2, 1);
      unrest(s, 1, 1);
      break;
    case "E30":
      unrest(s, 3, 2);
      occupy(s, 48, 2, 2);
      s.flip.W13 = 1;
      lead("W13", 48);
      s.temp.E30 = 1;
      break;
    case "E31":
      add(63, 2);
      lead("C04", 63);
      s.flip.C04 = 1;
      break;
    case "E32":
      discharge(s, "C04", true);
      s.flip.C01 = s.perm.E32 = s.temp.fast2 = 1;
      sw(6);
      pol(2);
      break;
    case "E33":
      {
        let j = by(mine(s, 1), (j) => -Math.min(...own.map((k) => distance[j][k])));
        if (j) hurt(s, s.b[j], 1);
      }
      go(["C01", "C06", "C05"], { mp: 10, safe: true, ignore: true });
      break;
    case "E34":
      move(1, { mp: 3, bonus: 3, ignore: true, target: 83, onWin: [5, 1] });
      break;
    case "E35":
      if (!i) return choose([83, 75, 76, 81].filter(friendly));
      add(i, 3);
      {
        let x = own.flatMap((j) => s.b[j].l).find((x) => face(s, x).P == "游" && L[x].back.tag != "忠烈");
        if (x) s.flip[x] = 1;
      }
      break;
    case "E36":
      mark(76, 2);
      mark(75);
      add(76, 1, false, true);
      s.cap[2] = 76;
      break;
    case "E37":
      if (!i) return choose(ids.filter((j) => [3, 4, 5].includes(Z(j)) && N[j].base_area && friendly(j)));
      add(i, 2, false, true);
      breakRail(s, i);
      break;
    case "E38":
      go(["C05", "C06"], { bonus: 2, onWin: [4] });
      break;
    case "E39":
      pol(2);
      sw(4);
      s.temp.E39 = 1;
      break;
    case "E40":
      if (base.length) {
        add(base[0], 2);
        if (base[1]) add(base[1], 1);
      }
      {
        let j = own.find((j) => s.b[j].u);
        if (j) {
          s.b[j].u--;
          s.b[j].n++;
        }
      }
      break;
    case "E42":
      s.flip.W03 = 1;
      if (loc(s, "W03")) rebel(s, loc(s, "W03"));
      s.temp.xian = 1;
      politics(s, 2);
      setSW(s, 2, 8);
      setSW(s, 1, -6);
      break;
    case "W01":
      s.perm.W01 = 1;
      s.air++;
      {
        let kj = mine(s, 1)[0];
        if (kj) s.b[kj].e = 1;
      }
      setSW(s, 1, 6);
      politics(s, -1);
      break;
    case "W02":
      if (blue) {
        if (enemy(43)) hurt(s, s.b[43], 3);
        discharge(s, "C16", true);
        sw(-5);
      } else {
        mark(38, 4);
        s.flip.C10 = 1;
        opp(-6);
        pol(1);
      }
      break;
    case "W03":
      if (blue) {
        sw(2);
        elite(own.find((j) => s.b[j].e < 0));
      } else {
        opp(-4);
        s.perm.noAid = 1;
      }
      break;
    case "W04":
      put(s, 82, 1, 2);
      put(s, 76, 2, 2);
      setSW(s, 1, 2);
      break;
    case "W05":
      sw(blue ? 3 : 4);
      if (!blue) pol(1);
      break;
    case "W06":
      if (!blue) pol(1);
      push(
        s,
        ask(1, "戰時財政", [op("通膨 +1", { print: 1 }), op("放棄美援 · 意志 −3")], { kind: "warMoney" }),
      );
      break;
    case "W10":
      s.air++;
      break;
    case "W11":
    case "W23":
      if (!i) return choose([90, 86].filter(friendly));
      s.perm.burma = 0;
      add(i, 3);
      elite(i);
      if (id == "W11") {
        lead("K11", i);
        lead("K17", i);
      }
      sw(id == "W11" ? 5 : 4);
      break;
    case "W12":
      sw(5);
      pol(1);
      s.perm.W12 = 1;
      break;
    case "W13":
      add(84, 2, true);
      add(86, 2, true);
      s.perm.chuan = 1;
      move(1, { from: [84, 86] });
      break;
    case "W14":
      s.river = 1;
      s.temp.W14 = 1;
      inf(-1);
      break;
    case "W17":
      if (!i) return choose([86, 90, 84, 78].filter(friendly));
      add(i, 4);
      sw(3);
      pol(1);
      break;
    case "W19":
      s.air = Math.min(s.air + 1, airMax(s));
      s.ja = Math.max(0, s.ja - 1);
      sw(3);
      break;
    case "W24":
      move(1, { from: own.filter((j) => [10, 13].includes(area(j))), bonus: 4, onWin: [5, -1] });
      break;
    case "W26":
    case "W30":
      break;
    case "W27":
      if (!i) return choose([21, 25, 29].map((j) => site(j, "保留此地，其餘增援")));
      for (let j of [21, 25, 29])
        if (j != i) {
          mark(j, 2);
          s.temp["safe" + j] = 1;
        }
      break;
    case "W28":
      for (let j of mine(s, 3)
        .filter((j) => Z(j) == 1)
        .slice(0, 3)) {
        breakRail(s, j);
        hurt(s, s.b[j], 1);
      }
      sw(6);
      pol(2);
      break;
    case "W29":
      if (s.b[38].s == 1 && [0, 1].includes(s.b[39].s)) {
        join(s, 39, s.b[38]);
        s.b[38] = blank();
      }
      mark(38, 3);
      break;
    case "W31":
      s.perm.W31 = 1;
      sw(4);
      add(76, 2);
      break;
    case "W32":
      sw(4);
      s.temp.fast2 = 1;
      {
        let opts = s.discard
          .filter((x) => C[x].side == "CCP" && x != id)
          .map((x) => op(C[x].title, { get: x }));
        if (opts.length) push(s, ask(h, "選取棄牌堆中的中共事件", [...opts, skip()], { kind: "recover" }));
      }
      break;
    case "W33":
      if (!i) return choose([8, 4].filter(friendly));
      add(i, 2, false, true);
      lead("C20", i);
      breakRail(s, i);
      s.f[i] = 2;
      break;
    case "W34":
      for (let j of ids
        .filter((j) => Z(j) != 0 && pc(s, j) == 3 && !sp(s, j) && ["forest", "rural"].includes(N[j].terrain))
        .sort(
          (a1, a2) =>
            (N[a2].base_area ? 4 : 0) +
            +land[a2].some((k) => rail(s, a2, k)) * 2 -
            ((N[a1].base_area ? 4 : 0) + +land[a1].some((k) => rail(s, a1, k)) * 2),
        )
        .slice(0, 2)) {
        mark(j);
        add(j, 1, false, true);
        breakRail(s, j);
      }
      break;
    case "W36":
      for (let j of [68, 74]) {
        mark(j);
        add(j, 1, false, true);
      }
      sw(2);
      break;
    case "W37":
      sw(5);
      pol(1);
      [76, 25, 29].forEach((j) => add(j, 1));
      break;
    case "W41":
      {
        let a = [25, 21, 29, 20].filter(friendly).slice(0, 3);
        a.forEach((j, k) => mark(j, k ? 1 : 2));
        let j = a.find((j) => s.b[j].u);
        if (j) {
          s.b[j].u--;
          s.b[j].n++;
        }
      }
      break;
    case "W42":
      mark(29, 2);
      mark(13, 2);
      add(29, 1, false, true);
      break;

    case "C01":
      s.round.peace = [0, 1];
      draw(s, 1);
      draw(s, 2);
      if (s.t == 1) inf(-1);
      break;
    case "C02":
      if (blue) {
        clear(2);
        sw(3);
      } else {
        if (!i) return choose([61, 90].filter(enemy));
        rebel(s, i);
        opp(-6);
      }
      break;
    case "C03":
      if (blue) {
        add(22, 2);
        s.temp.taiyuan = 3;
      } else {
        delete s.fort[22];
        go(["C11"], { target: 22, bonus: 2 });
      }
      break;
    case "C04":
      if (blue) {
        add(45, 2);
        add(74, 2);
      } else s.perm.C04 = s.perm.freeSea = 1;
      break;
    case "C05":
      s.round.peace = [0];
      if (blue) {
        sw(3);
        inf(-1);
      } else add(2, 2);
      break;
    case "C06":
      if (blue) clear(1);
      else {
        inf(1);
        opp(-3);
        pol(1);
      }
      break;
    case "C07":
      inf(5);
      setSW(s, 1, -8);
      politics(s, 2);
      break;
    case "C08":
      s.air = airMax(s);
      s.fleet = 42;
      move(3, { mp: 4, transport: true });
      break;
    case "C09":
      sw(4);
      s.temp.noCity = 1;
      inf(-1);
      break;
    case "C10":
      go(["K08", "K11"], { targets: [7, 5], winTarget: 5, bonus: 2, onWin: [6, -1] });
      break;
    case "C11":
      go(["W06"], { target: 14, winTarget: 14, bonus: 2, onWin: [6, -1] });
      break;
    case "C12":
      add(78, 3);
      go(["K09"], { target: 76, winTarget: 76, bonus: 2, onWin: [6, -1] });
      break;
    case "C13":
      if (!i) return choose([41, 30, 10].filter(friendly));
      add(i, 3);
      elite(i);
      elite(own.find((j) => j != i && s.b[j].a));
      break;
    case "C14":
      inf(-2);
      pol(1);
      sw(3);
      s.perm.finance = 1;
      break;
    case "C15":
      if (!i) return choose([30, 39].filter(friendly));
      add(i, 2);
      for (let x of own.flatMap((j) => s.b[j].l.slice(1)).slice(0, 2)) lead(x, i);
      build(s, i);
      break;
    case "C18":
      if (!i) return choose(own.filter((j) => N[j].port && j != 51));
      if (friendly(51)) {
        let mv = take(s, s.b[i], 8);
        if (s.b[51].a && mv.a) mv.a = 0;
        join(s, 51, mv);
      }
      break;
    case "C19": {
      if (!i && !a.stay) {
        mark(51, 3);
        lead("K03", 51);
        if (s.fleet) s.fleet = 51;
        s.air = Math.max(1, s.air);
        let evacs = mine(s, 1).filter((j) => j != 51 && (evacMaxBlue(s, j) > 0 || s.b[j].l.includes("K01")));
        if (evacs.length)
          return choose([
            ...evacs.map((j) => site(j, "緊急撤運主力赴台")),
            op("直接就地固守台灣", { stay: 1 }),
          ]);
      } else if (i && s.b[i].s == 1) {
        evacToTaiwan(s, i);
      }
      if (taiwanVictoryReady(s)) finish(s, 1, "撤守台灣 · 保全海峽防線");
      break;
    }
    case "C21":
      if (!i) return choose([42, 28, 51].filter(friendly));
      add(i, 3);
      inf(-1);
      sw(3);
      break;
    case "C22":
      clear(2);
      unrest(s, s.unrest.indexOf(Math.max(...s.unrest)), -1);
      s.temp.purge = s.temp.guard = 1;
      break;
    case "C23":
      move(1, { from: own.filter((j) => N[j].terrain == "plain" || N[j].rail_hub), bonus: 2 });
      break;
    case "C24":
      s.perm.guns = 1;
      push(s, { k: "redeploy", h, left: 3 });
      break;
    case "C25":
      politics(s, 2);
      s.perm.C25 = 1;
      break;
    case "C26":
      if (!i) return choose([2, 3].filter(friendly));
      {
        let j = own.find((j) => s.b[j].a == 4);
        if (j && i != j && !s.b[i].a) {
          s.b[j].a = 0;
          s.b[i].a = 4;
        }
      }
      add(i, 4);
      lead("C06", i);
      lead("C15", i);
      build(s, i, 4);
      break;
    case "C27":
      move(2, { from: own.filter((j) => Z(j) == 0), bonus: 2 });
      break;
    case "C28":
      move(2, { from: own.filter((j) => [2, 3].includes(Z(j))), repeat: true, bonus: 2, onWin: [4] });
      break;
    case "C31":
      {
        let j = loc(s, "C08");
        if (j && j != 53) {
          let moving = take(s, s.b[j], 15);
          if (enemy(53)) battle(s, { i: 53, from: j, h: 2, b: moving, supplied: true, bonus: 2, t: { flag: true } });
          else {
            mark(53);
            join(s, 53, moving);
          }
        } else mark(53, 1);
        s.perm.field = 53;
        sw(6);
        opp(-5);
        pol(1);
      }
      break;
    case "C32":
      break;
    case "C33":
      openGate(s, 26);
      break;
    case "C34":
      s.cut[edge(11, 18)] = 1;
      go(["C06"], { target: 11, bonus: 2 });
      break;
    case "C35":
      s.temp.oos5 = 1;
      if (Object.keys(s.spy).length < 4) s.spy[5] = 1;
      if (enemy(5)) {
        hurt(s, s.b[5], 2);
        if (sp(s, 5) <= 2) rebel(s, 5);
      }
      opp(-6);
      break;
    case "C36":
      s.temp.noRail = 1;
      s.temp.noAttr = true;
      delete s.fort[30];
      if (Object.keys(s.spy).length < 4) s.spy[30] = 1;
      move(2, { from: own.filter((i) => [2, 3].includes(s.b[i].a)), bonus: 2, target: 30 });
      break;
    case "C37":
      s.temp.noSea19 = 1;
      move(2, { from: own.filter((j) => [4, 5].includes(s.b[j].a)), bonus: 2, target: 17 });
      s.temp.beiping = 2;
      break;
    case "C38":
      rebel(s, 17);
      opp(-8);
      sw(8);
      pol(2);
      break;
    case "C39":
      s.river = false;
      move(2, { from: own.filter((j) => s.b[j].a), bonus: 2, targets: [41, 42, 44, 56] });
      break;
    case "C40":
      s.river = false;
      s.temp.noSea = 1;
      s.perm.guns = 0;
      opp(-5);
      pol(1);
      break;
    case "C41":
      for (let j of ca.filter(enemy).slice(0, 2)) if (Object.keys(s.spy).length < 4) s.spy[j] = 1;
      inf(1);
      opp(-5);
      pol(1);
      break;
    case "C42":
      go(["C08", "C09", "C05"], { ignore: true, targets: [86, 84, 70] });
      break;
    default:
      throw Error("無事件 " + id);
  }
}
const waCity = [
  0, 22, 22, 14, 22, 34, 26, 34, 34, 10, 10, 78, 70, 69, 69, 70, 84, 90, 84, 84, 82, 82, 48, 61, 61,
];
function grayStrike(s, z, targets, bonus = 0, onlyBlue = false, extra = {}) {
  let a = mine(s, 4).filter((i) => Z(i) == z && sp(s, i) > 0);
  if (!a.length) return;
  let preferRed = !!extra.preferRed;
  let j =
    targets.find((j) => s.b[j].s == 1 || (!onlyBlue && s.b[j].s == 2)) ||
    (preferRed &&
      by(
        ids.filter((i) => Z(i) == z && s.b[i].s == 2),
        (i) => -sp(s, i),
      )) ||
    by(
      ids.filter((i) => Z(i) == z && (s.b[i].s == 1 || (!onlyBlue && s.b[i].s == 2))),
      (i) => -sp(s, i),
    );
  if (!j) return;
  let i = by(a, (i) => sp(s, i) - distance[i][j]);
  if (!onlyBlue && sp(s, i) * (preferRed && s.b[j].s == 2 ? 1.5 : 1) < sp(s, j)) return;
  battle(s, { i: j, from: i, h: 4, b: take(s, s.b[i], s.b[i].a ? 10 : 6), bonus, ...extra });
}
function warlord(s, id) {
  let c = C[id],
    k = +id.slice(2),
    z = zones.indexOf(c.region),
    i = waCity[k],
    v = s.stance[z],
    cancel = s.round.interrupt == "E06";
  if (s.perm["trespass" + z]) {
    delete s.perm["trespass" + z];
    s.temp["safe" + z] = 1;
    v = -1;
  }
  let stanceLbl = ["反蔣通電", "割據中立", "附蔣親藍", "起義轉紅"][v + 1] || "割據中立",
    stanceText = [c.anti_chiang, c.neutral_act, c.pro_chiang, c.fallback][v + 1] || c.neutral_act || c.title;
  setAiReveal(s, id, {
    h: 4,
    at: i || 0,
    summary:
      (c.region || "地方軍閥") +
      "【" +
      stanceLbl +
      "】" +
      (cancel ? "（遭《銀彈瓦解》取消進攻）" : stanceText),
  });
  if (v == 2) {
    let dest = [0, 34, 82, 84, 69, 22, 69, 84, 82, 22, 1, 69, 84, 61, 34, 22, 82, 69, 82, 82, 84, 22, 69, 84][
      k
    ];
    if (dest) put(s, dest, s.stance[Z(dest)] == 1 ? 1 : 4, 1, true);
    else politics(s, -Math.sign(s.pol));
    return;
  }
  if ((k == 10 && s.t < 5) || (k == 11 && s.t < 8)) {
    put(s, 10, s.stance[0] == 1 ? 1 : 4, 1, true);
    return;
  }
  if (k == 24) {
    if (v == 0) {
      let n = 0;
      for (let zn = 0; zn < 8; zn++)
        if (!s.stance[zn] && n++ < 3)
          put(
            s,
            capitals.find((x) => Z(x) == zn),
            4,
            1,
            true,
          );
      return;
    }
    if (v == -1) {
      s.temp.global = 1;
      return;
    }
  }
  if (v == 1) {
    if (k == 4) {
      unrest(s, 1, 1);
      unrest(s, 2, 1);
      setSW(s, 1, -2);
      return;
    }
    if (k == 8 && s.unrest[z] >= 2) {
      setSW(s, 1, -2);
      stance(s, z, 0);
      return;
    }
    if (k == 11 && s.t >= 8 && s.unrest[z] >= 2 && mine(s, 2).some((i) => Z(i) == 6)) {
      s.flip.W03 = 1;
      s.temp.xian = 1;
      return;
    }
    if (k == 14) {
      unrest(s, z, 2);
      return;
    }
    if (k == 18) return push(s, { k: "campaign", h: 1, left: 1, from: mine(s, 1).filter((j) => Z(j) == 7) });
    if (k == 19) {
      if (mine(s, 1).filter((i) => Z(i) == 7).length >= 2) unrest(s, 7, 2);
      return;
    }
    if (k == 22 && (s.sw[1] < 70 || s.pol > 0)) {
      stance(s, z, -1);
      return;
    }
    if (s.temp.pay || (s.unrest[z] == 0 && ![6, 12, 24].includes(k))) {
      put(s, i, 1, 1, true);
      if (k == 2) s.fort[i] = 1;
      if (k == 3) s.temp.guard = 1;
      return;
    }
    return push(
      s,
      ask(
        1,
        c.title,
        [
          op("撥餉 · " + (k == 24 ? 3 : 2) + " 意志", { pay: 1 }),
          ...(k == 6
            ? []
            : usable(s, 1)
                .filter((x) => !s.start.includes(x))
                .map((x) => op("棄掉 " + C[x].title, { discard: x }))),
          op("拒絕撥餉", { refuse: 1 }),
        ],
        { kind: "pay", i, z, id },
      ),
    );
  }
  if (v == 0) {
    if (k == 4 || k == 12 || k == 14 || k == 22 || (k == 1 && s.t >= 3)) {
      stance(s, z, -1);
      if (k == 4) {
        stance(s, 2, -1);
        put(s, 34, 4, 2, true);
      }
      if (k == 4 || k == 14) setSW(s, 1, -3);
    }
    if (k == 9) s.perm.WA09 = 1;
    if (k == 10) {
      s.perm.frozen = 1;
      return;
    }
    if (k == 19) {
      s.temp.noIntercept = 1;
      return;
    }
    if (k == 8) {
      let j = pick(
        s,
        mine(s, 1).filter((j) => Z(j) == z && !tag(s, s.b[j], "監軍")),
      );
      if (j) occupy(s, j, 4, 2, true);
      return;
    }
    if ((k == 18 && mine(s, 2).some((j) => Z(j) == 7)) || k == 15) {
    } else put(s, i, 4, [1, 4, 5, 9, 12, 22].includes(k) ? 2 : 1, true);
    if (k == 14) put(s, 72, 4, 1, true);
    if ([2, 13, 17].includes(k) && pc(s, i) == 4) s.fort[i] = 1;
    if (!cancel)
      grayStrike(s, z, [], [16, 18, 20].includes(k) ? (k == 20 ? 2 : 1) : 0, false, {
        preferRed: [13, 15, 16, 17, 18, 20, 21, 23].includes(k),
      });
    return;
  }
  if (cancel) return;
  if ([1, 6, 8, 9, 13, 17, 21, 23].includes(k)) breakRail(s, k == 9 ? 11 : i, 2);
  if (k == 9) put(s, 10, 4, 2, true);
  if (k == 19) s.temp.swCut = 1;
  if (k == 16 || k == 11) setSW(s, 1, k == 11 ? -3 : -2);
  if (k == 10) {
    unrest(s, 1, 1);
    unrest(s, 6, 1);
  }
  grayStrike(
    s,
    z,
    {
      1: [23, 20],
      2: [17, 19, 14],
      5: [33, 30],
      12: [61, 65],
      14: [65, 64],
      18: mine(s, 2).filter((i) => Z(i) == 7),
    }[k] || [],
    +[1, 4, 5, 12, 14, 15].includes(k) + +!!s.temp.global,
    k != 18,
    k == 3 ? { reward: { h: 4, pol: 1 } } : {},
  );
}
const jaTargets = [
  [],
  [17, 14],
  [42],
  [16, 22],
  [41],
  [30],
  [56],
  [69, 68],
  [59],
  [37, 54],
  [],
  [61],
  [72],
  [55],
  [],
  [],
  [21, 25],
  [35, 77],
  [61],
  [],
  [20],
  [44, 59, 65],
  [],
  [60, 66],
  [],
  [34, 33, 35],
  [61, 65],
  [70, 72, 89],
];
function nextIjaArmyId(s) {
  let used = new Set(mine(s, 3).map((i) => s.b[i].a).filter(Boolean));
  return [1, 2, 3].find((k) => !used.has(k)) || 0;
}
function ensureIjaArmy(s, b, forceArmy = false) {
  if (!b || b.s != 3) return;
  if (b.a) {
    if (num(b) < 4 || !b.l.length) b.a = 0;
    return;
  }
  if (
    b.l.length &&
    (forceArmy || num(b) >= 6 || (num(b) >= 4 && b.l.some((id) => (+face(s, id).P || 0) >= 7)))
  ) {
    let aid = nextIjaArmyId(s);
    if (aid) b.a = aid;
  }
}
function drawIjaLeaders(s, count = 1) {
  let out = [];
  while (out.length < count && s.cup[3].length) {
    let id = s.cup[3].shift();
    if (!id || id == "?" || s.back[id] == 999 || loc(s, id)) continue;
    out.push(id);
  }
  return out;
}
function mergeIja(s, i, incoming) {
  s.perm["jp" + i] = 1;
  let b = s.b[i];
  if (!b.s) {
    s.b[i] = incoming;
    ensureIjaArmy(s, s.b[i], !!incoming.a);
    let cap = s.b[i].a ? 12 : 6;
    if (s.b[i].n > cap) s.b[i].n = cap;
    return;
  }
  b.n += incoming.n;
  for (let id of incoming.l) if (!b.l.includes(id)) b.l.push(id);
  if (incoming.a && !b.a) b.a = incoming.a;
  ensureIjaArmy(s, b, !!incoming.a);
  // Keep up to 1 Commander + 2 Subordinates (3 generals) in an Area Army, or 2 in a Corps; return extras to cup
  let maxL = b.a ? 3 : 2;
  if (b.l.length > maxL) {
    b.l.sort((a1, a2) => (+face(s, a2).P || 0) - (+face(s, a1).P || 0));
    for (let extra of b.l.splice(maxL)) returnIjaToCup(s, extra);
  }
  let cap = b.a ? 12 : 6;
  if (b.n > cap) b.n = cap;
}
function ijaDeploy(s, port, spCount, drawCount, forceArmy, opts = {}) {
  if (!port || !N[port]) return { at: 0, leaders: [], army: 0, summary: "無可部署登陸格" };
  let leaders = drawIjaLeaders(s, drawCount);
  if (!leaders.length) spCount += 2;
  let b = blank(3, spCount);
  b.l = leaders;
  ensureIjaArmy(s, b, forceArmy);
  let planes = opts.planes || 0;
  let hasEnemy = s.b[port].s && s.b[port].s != 3;
  if (hasEnemy) {
    let bossName = boss(s, b) ? L[boss(s, b)].name : "日軍";
    let summary =
      "日軍" +
      (b.a ? "第 " + b.a + " 方面軍" : "登陸部隊") +
      "（" +
      bossName +
      (b.l.length > 1 ? " 等" + b.l.length + "將" : "") +
      " · " +
      b.n +
      " 兵力）強襲登陸" +
      name(port);
    log(s, summary);
    battle(s, {
      h: 3,
      i: port,
      from: 0,
      b,
      landing: true,
      supplied: true,
      sea: !!opts.ship,
      ship: opts.ship ? 1 : 0,
      planes,
      bonus: opts.bonus || 0,
      card: opts.card || 0,
    });
    return { at: port, leaders, army: b.a, summary };
  } else {
    let wasNonIja = pc(s, port) != 3;
    mergeIja(s, port, b);
    if (s.b[port].a) s.f[port] = 3;
    let cur = s.b[port],
      bossName = boss(s, cur) ? L[boss(s, cur)].name : "日軍";
    let summary =
      "日軍增援" +
      name(port) +
      " +" +
      spCount +
      " 兵力" +
      (cur.a ? "（第 " + cur.a + " 方面軍 · " + bossName + "，共 " + cur.n + " 兵力）" : "（" + bossName + "）");
    log(s, summary);
    if (opts.card) postJapan(s, { card: opts.card, i: port, captured: wasNonIja }, true);
    capital(s);
    return { at: port, leaders, army: cur.a, summary };
  }
}
function ijaExitsFrom(s, u, axisId = 0) {
  if (!u || s.b[u].s != 3 || sp(s, u) < 3) return [];
  let byTarget = new Map();
  let allRoutes = M.meta.ija_advance_axes;
  // Prefer routes matching axisId first, then any intersecting route passing through u!
  let ordered = axisId
    ? [...allRoutes.filter((r) => r.id == axisId), ...allRoutes.filter((r) => r.id != axisId)]
    : allRoutes;
  for (let rt of ordered) {
    let ns = rt.nodes;
    let idx = ns.indexOf(u);
    if (idx < 0 || idx >= ns.length - 1) continue;
    let v = ns[idx + 1];
    if (s.b[u].a && s.b[v].s == 3 && s.b[v].a) continue;
    if (s.temp["safe" + v] || (v == 41 && s.temp.stopNanjing)) continue;
    let hasChinese = !!(s.b[v].s && s.b[v].s != 3),
      isNonIja = pc(s, v) != 3;
    let aheadTarget = ns.slice(idx + 1).some((x) => pc(s, x) != 3 || (s.b[x].s && s.b[x].s != 3));
    if (!hasChinese && !isNonIja && !aheadTarget) continue;
    if (!byTarget.has(v)) {
      byTarget.set(v, {
        u,
        v,
        axis: rt.id,
        routeName: rt.name,
        hasChinese,
        isNonIja,
        onAxis: rt.id == axisId,
      });
    }
  }
  return [...byTarget.values()];
}
function ijaFindAdvance(s, axisId, subOnly = false, onlyFrom = 0) {
  let base = M.meta.ija_advance_axes.filter((a) => a.id == axisId);
  let routes = subOnly
    ? [...base.filter((a) => a.kind == "sub"), ...base.filter((a) => a.kind == "main")]
    : [...base.filter((a) => a.kind == "main"), ...base.filter((a) => a.kind == "sub")];
  let best = null;
  let seenU = new Set();
  for (let rt of routes) {
    let ns = rt.nodes;
    for (let idx = 0; idx < ns.length - 1; idx++) {
      let u = ns[idx];
      if (onlyFrom && u != onlyFrom) continue;
      if (seenU.has(u)) continue;
      seenU.add(u);
      let exits = ijaExitsFrom(s, u, axisId);
      if (!exits.length) continue;
      // Avoid suiciding tiny 3-4 SP stack if ALL exits are 2x stronger Chinese fortresses
      let viable = exits.filter((ex) => !(ex.hasChinese && sp(s, u) <= 4 && sp(s, ex.v) >= sp(s, u) * 2));
      if (!viable.length && !onlyFrom) continue;
      let pool = viable.length ? viable : exits;
      let bestEx = by(pool, (ex) => (ex.hasChinese ? 30 : ex.isNonIja ? 22 : 10) + (ex.onAxis ? 5 : 0));
      let score =
        (s.b[u].a ? 100 : 0) +
        sp(s, u) * 6 +
        (bestEx.hasChinese ? 30 : bestEx.isNonIja ? 22 : 10) +
        idx;
      if (!best || score > best.score) best = { u, v: bestEx.v, exits: pool, score, hasChinese: bestEx.hasChinese };
    }
  }
  return best;
}
function ijaExecuteMove(s, { id, k, u, v, axisId, planes = 0, bonus = 0, silentReveal = false }) {
  if (!u || !v || s.b[u].s != 3 || sp(s, u) < 1) return false;
  let leave = sp(s, u) >= 5 && (N[u].terrain == "city" || N[u].rail_hub || N[u].port) ? 1 : 0;
  let moving = take(s, s.b[u], sp(s, u) - leave);
  let sup = supply(s, 3).has(u);
  let bossNm = boss(s, moving) ? L[boss(s, moving)].name : "日軍";
  let msg =
    "日軍" +
    (moving.a ? "第 " + moving.a + " 方面軍（" + bossNm + "）" : "主力（" + bossNm + "）") +
    "由" +
    name(u) +
    "沿軸" +
    axisId +
    "推進至" +
    name(v) +
    "（" +
    moving.n +
    " 兵力）";
  log(s, msg);
  if (!s.b[v].s || s.b[v].s == 3) {
    let wasNonIja = pc(s, v) != 3;
    mergeIja(s, v, moving);
    if (s.b[v].a) s.f[v] = 3;
    postJapan(s, { card: k, i: v, captured: wasNonIja }, true);
    capital(s);
    if (!silentReveal) setAiReveal(s, id, { at: v, from: u, army: s.b[v].a, leaders: [...s.b[v].l], summary: msg });
    else if (s.aiReveal?.id == id) s.aiReveal.summary += " ｜ " + msg;
    return true;
  } else {
    if (!silentReveal) setAiReveal(s, id, { at: v, from: u, army: moving.a, leaders: [...moving.l], summary: msg });
    else if (s.aiReveal?.id == id) s.aiReveal.summary += " ｜ " + msg;
    battle(s, {
      h: 3,
      i: v,
      from: u,
      b: moving,
      supplied: sup,
      planes,
      bonus,
      card: k,
    });
    return true;
  }
}
function ijaRunAdvance(s, id, k, c, planes, onlyFrom = 0, silentReveal = false) {
  let move = ijaFindAdvance(s, c.axis_id, !!c.sub_only, onlyFrom);
  if (!move) return null;
  let { u, exits } = move;
  if (exits.length == 1) {
    return ijaExecuteMove(s, {
      id,
      k,
      u,
      v: exits[0].v,
      axisId: exits[0].axis,
      planes,
      bonus: c.bonus || 0,
      silentReveal,
    });
  }
  // Fork / intersection! Human chooses in 1P/2P (alternating in hotseat), random in AI Watch / sim!
  if (s.mode == 3 || s.sim) {
    let chosen = pick(s, exits);
    let others = exits
      .filter((e) => e.v != chosen.v)
      .map((e) => name(e.v))
      .join("／");
    log(s, "日軍分叉路口（隨機）：" + name(u) + " → " + name(chosen.v) + "（另線：" + others + "）");
    return ijaExecuteMove(s, {
      id,
      k,
      u,
      v: chosen.v,
      axisId: chosen.axis,
      planes,
      bonus: c.bonus || 0,
      silentReveal,
    });
  }
  let chooser = s.mode == 1 ? 1 : s.mode == 2 ? 2 : (s.forkTurn = s.forkTurn == 1 ? 2 : 1);
  let opts = exits.map((ex) =>
    site(
      ex.v,
      "日軍推向" + name(ex.v) + "（軸" + ex.axis + (ex.hasChinese ? " · 觸發戰鬥" : " · 空地進佔") + "）",
      { v: ex.v, axis: ex.axis },
    ),
  );
  push(
    s,
    ask(chooser, "日軍交錯分叉 · " + name(u) + "（請選推進路線）", opts, {
      kind: "ijaFork",
      id,
      cardNum: k,
      u,
      planes,
      bonus: c.bonus || 0,
      silentReveal,
    }),
  );
  return true;
}
function ijaSecondaryPush(s, t) {
  if (s.end || s.bat) return;
  let preferred = t.axisId ? [t.axisId] : [];
  let others = [1, 2, 3, 4, 5, 6, 7].filter((a) => a != t.skipAxis && a != t.axisId);
  let best = null;
  for (let ax of preferred) {
    let mv = ijaFindAdvance(s, ax, false, 0);
    if (mv) {
      best = { ax, mv };
      break;
    }
  }
  if (!best) {
    for (let ax of others) {
      let mv = ijaFindAdvance(s, ax, false, 0);
      if (!mv) continue;
      if (!best || mv.score > best.mv.score) best = { ax, mv };
    }
  }
  if (!best && t.skipAxis) {
    let mv = ijaFindAdvance(s, t.skipAxis, false, 0);
    if (mv) best = { ax: t.skipAxis, mv };
  }
  if (!best) return;
  ijaRunAdvance(s, t.id, +t.id.slice(1), { axis_id: best.ax, bonus: t.bonus || 0 }, 0, 0, true);
}
function setAiReveal(s, id, info = {}) {
  s.aiReveal = {
    id,
    h: info.h || 3,
    turn: s.t,
    round: s.r,
    seq: s.serial,
    at: info.at || 0,
    from: info.from || 0,
    leaders: info.leaders || [],
    army: info.army || 0,
    summary: info.summary || C[id]?.title || id,
  };
}
function japan(s, id) {
  let k = +id.slice(1),
    c = C[id],
    inter = s.round.interrupt;
  if (inter == "W09") {
    s.temp.mud = 1;
    setSW(s, 1, -4);
    let j = mine(s, 3)[0];
    if (j) hurt(s, s.b[j], 2);
    setAiReveal(s, id, { at: j || 34, summary: "遭《花園口決堤*》阻斷，日軍滯留受損 −2 兵力" });
    return;
  }
  // 1. J30 Unconditional Surrender (includes Soviet August Storm in NE)
  if (c.kind == "surrender" || k == 30) {
    s.perm.surrendered = 1;
    let held = ids.filter((i) => pc(s, i) == 3);
    for (let i of ids)
      if (i <= 12 || held.includes(i)) {
        if (s.b[i].s == 3) destroy(s, s.b[i]);
        if (s.f[i] == 3) s.f[i] = 0;
        if (s.f[i] == 0 && !s.b[i].s) delete s.fort[i];
      }
    s.f = s.f.map((x) => (x == 3 ? 0 : x));
    s.p = s.p.map((x) => (x == 3 ? 0 : x));
    s.ja = 0;
    s.fleet = 51;
    s.river = true;
    s.air = Math.min(airMax(s), s.air + 1);
    // Soviet August Storm hands northern Manchuria entry to CCP
    occupy(s, 2, 2, 2);
    occupy(s, 3, 2, 2);
    s.b[2].e = 1;
    for (let i of [17, 19, 22, 26, 30, 41, 42, 56, 69, 61, 59]) if (held.includes(i)) put(s, i, 5, 1, true);
    occupy(s, 51, 1, s.perm.W12 ? 3 : 2);
    log(s, "蘇軍出兵東北、日本無條件投降！最後一輪（第 7 輪）搶佔受降大城");
    setAiReveal(s, id, { at: 41, summary: "蘇軍出兵東北、日本無條件投降！全圖轉為受降狀態，展開最後一輪（第 7 輪）搶城決勝" });
    return;
  }
  // 2. Strategy Cards (J19 Burma Blockade, J28 Pacific Drawdown)
  if (c.kind == "strategy") {
    if (c.effect == "burma" || k == 19) {
      s.perm.burma = !s.perm.W10;
      inflation(s, 1);
      s.ja = Math.min(3, s.ja + 1);
      let msg = "日軍切斷滇緬公路（通膨 +1）並補充航空隊（日機 " + s.ja + "），各線方面軍同步推進";
      log(s, msg);
      setAiReveal(s, id, { at: 90, summary: msg });
      push(s, { k: "ijaPush", id, skipAxis: 0 });
      return;
    }
    if (c.effect == "pacific" || k == 28) {
      if (s.t < 5) {
        // Before 1941 (T5), Pacific War hasn't started yet — pivot to pressing active front offensive!
        let ax = [1, 2, 3, 4, 5, 6, 7].find((a) => ijaFindAdvance(s, a));
        if (ax && ijaRunAdvance(s, id, k, { axis_id: ax, bonus: 0 }, 0)) return;
        let res = ijaDeploy(s, 19, 4, 1, false, { ship: true, card: k });
        setAiReveal(s, id, res);
        return;
      }
      let n = 4;
      for (let i of mine(s, 3).sort((a1, a2) => sp(s, a2) - sp(s, a1))) {
        let canTake = Math.max(0, sp(s, i) - 1);
        let d = Math.min(canTake, n);
        if (d > 0) {
          hurt(s, s.b[i], d);
          n -= d;
        }
      }
      s.perm.J28 = s.flip.J16 = 1;
      let msg = "太平洋戰局吃緊 · 日軍各線抽調 4 兵力回防本土，關東軍梅津翻［空殼］面";
      log(s, msg);
      setAiReveal(s, id, { at: 10, summary: msg });
      return;
    }
  }
  // 3. Air Raid Cards (J10 Chongqing, J22 Taiwan Airfield Raid)
  if (c.kind == "air_raid") {
    if (c.target == "airfield" && pc(s, 51) != 3) {
      setAiReveal(s, id, { at: 51, summary: "台灣非日軍控制，跨海空襲取消" });
      return;
    }
    let msg = "日軍航空隊無可用架次，空襲取消";
    if (s.ja > 0) {
      let a = Math.min(s.ja, c.air || 2),
        m = Math.min(s.air, a);
      s.air -= m;
      s.ja -= a;
      if (a > m) {
        setSW(s, 1, c.target == "chongqing" ? -4 : -3);
        if (c.target == "chongqing") {
          inflation(s, 1);
          s.perm.bomb = 1;
          msg = "日機 " + a + " 枚轟炸重慶（攔截 " + m + "）· 國府意志 −4、通膨 +1";
        } else {
          s.temp.closed = pick(
            s,
            ids.filter((i) => pc(s, i) == 1 && N[i].airport),
          );
          msg = "台灣日機空襲（攔截 " + m + "）· 國府意志 −3" + (s.temp.closed ? "、" + name(s.temp.closed) + "機場停用" : "");
        }
      } else msg = "國軍空軍全數攔截日機 " + a + " 枚，空襲遭擊退！";
    }
    setAiReveal(s, id, { at: c.target == "chongqing" ? 86 : s.temp.closed || 51, summary: msg });
    push(s, { k: "ijaPush", id, skipAxis: 0 });
    return;
  }
  let planes = s.ja && c.air && inter != "W39" ? Math.min(s.ja, c.air) : 0;
  s.ja -= planes;
  if (inter == "W39") {
    s.ja = Math.max(0, s.ja - 1);
    setSW(s, 2, 4);
  }
  if (c.no_air_next || k == 21) {
    s.perm.noAirNext = 1;
  }
  // 4. Reinforce / Amphibious Landing Cards (draw IJA general(s) + troops, then advance the landing port's corresponding axis 1 hex!)
  if (c.kind == "reinforce") {
    let spVal = c.strength || 4;
    if (s.perm.half) {
      spVal = Math.ceil(spVal / 2);
      s.perm.half = 0;
    }
    // Queue landing-port axis advance right after landing/reinforcement resolves!
    push(s, { k: "ijaPush", id, axisId: c.axis_id || 0, skipAxis: 0 });
    let res = ijaDeploy(s, c.port, spVal, c.draw_leaders || 1, !!c.army, {
      planes,
      ship: !!c.ship,
      card: k,
    });
    setAiReveal(s, id, res);
    return;
  }
  // 5. Rear-Area Sweep Cards (J14, J16, J20)
  if (c.kind == "sweep") {
    if (["W38", "W40"].includes(inter)) {
      let j = mine(s, 3)[0];
      if (j) hurt(s, s.b[j], inter == "W40" ? 2 : 1);
      if (inter == "W40") put(s, 20, 2, 2, false, true);
      setAiReveal(s, id, { at: j || 20, summary: "掃蕩遭中共反掃蕩中斷牌擊破！" });
      return;
    }
    let zs = c.sweep_zones || [1];
    let targets = mine(s, 2)
      .filter((i) => zs.includes(Z(i)) && !s.temp["safe" + i])
      .sort((a1, a2) => sp(s, a1) - sp(s, a2));
    let target = targets[0];
    let from =
      target &&
      by(
        mine(s, 3).filter((u) => sp(s, u) >= 3 && distance[u][target] <= 3),
        (u) => (s.b[u].a ? 40 : 0) + sp(s, u) * 3 - distance[u][target] * 8,
      );
    if (target && from) {
      let leave = sp(s, from) >= 5 && (N[from].terrain == "city" || N[from].rail_hub || N[from].port) ? 1 : 0;
      let moving = take(s, s.b[from], sp(s, from) - leave);
      let sup = supply(s, 3).has(from);
      let msg = "日軍由" + name(from) + "出動 " + moving.n + " 兵力掃蕩" + name(target);
      setAiReveal(s, id, { at: target, from, army: moving.a, leaders: [...moving.l], summary: msg });
      push(s, { k: "ijaPush", id, skipAxis: 0 });
      if (!sp(s, target)) {
        mergeIja(s, target, moving);
        if (s.b[target].a) s.f[target] = 3;
        delete s.cut[edge(from, target)];
      } else {
        battle(s, { h: 3, i: target, from, b: moving, supplied: sup, planes, bonus: c.bonus || 0, card: k });
      }
      return;
    }
    // Fallback if no local IJA sweep force available: reinforce coastal hub + push landing axis!
    let fbAx = c.axis_id || (c.port == 28 ? 3 : 1);
    push(s, { k: "ijaPush", id, axisId: fbAx, skipAxis: 0 });
    let res = ijaDeploy(s, c.port || 19, c.strength || 4, 1, false, { planes, ship: true, card: k });
    setAiReveal(s, id, res);
    return;
  }
  // 6. Dual-Route Axis Advance Cards (12 cards: advance BOTH printed routes 1 hex each; fork junctions chosen by player / random in AI!)
  if (c.kind == "advance") {
    if (s.temp.W14 && (c.axis_id == 2 || c.axes?.includes(2))) {
      s.temp.W14 = 0;
      log(s, "長江要塞封鎖 · 阻滯日軍長江推進");
      setAiReveal(s, id, { at: 41, summary: "遭《長江要塞封鎖》阻滯，日軍本輪停進" });
      return;
    }
    let [ax1, ax2] = c.axes?.length >= 2 ? c.axes : [c.axis_id, 0];
    // Queue 2nd route advance to execute immediately after 1st route resolves!
    push(s, { k: "ijaPush", id, axisId: ax2, skipAxis: ax1, bonus: c.bonus || 0 });
    if (ijaRunAdvance(s, id, k, { ...c, axis_id: ax1 }, planes)) return;
    // Fallback landing at port -> after landing resolves, also advance the landing port's corresponding axis 1 hex!
    push(s, { k: "ijaPush", id, axisId: ax1, skipAxis: 0, bonus: c.bonus || 0 });
    let res = ijaDeploy(s, c.port, c.strength || 4, 1, false, {
      planes,
      ship: !!c.ship,
      bonus: c.bonus || 0,
      card: k,
    });
    setAiReveal(s, id, res);
  }
}
function postJapan(s, x, won) {
  let k = x.card,
    i = x.i,
    newlyTaken = x.captured !== false;
  if (won) {
    if (newlyTaken && (i == 42 || i == 41 || i == 56) && !s.perm["fall" + i]) {
      s.perm["fall" + i] = 1;
      inflation(s, 1);
      if (i == 41) {
        put(s, 86, 1, 2);
        put(s, 76, 2, 2);
      }
    }
    if (newlyTaken && i == 69) s.fleet = 0;
  } else {
    if (k == 2) setSW(s, 1, 4);
    if (k == 16) {
      setSW(s, 2, 4);
      politics(s, 1);
    }
  }
}

function options(s, t) {
  let { h, k, i } = t,
    b = s.b[i],
    x = s.bat;
  switch (k) {
    case "choice":
      return t.opts;
    case "cup": {
      if (!s.cup[h]?.length) return [];
      let sup = supply(s, h),
        rawPool = mine(s, h).filter((j) => sup.has(j)),
        nonNe = s.sc == 2 && !s.perm.surrendered && h <= 2 ? rawPool.filter((j) => Z(j) != 0) : rawPool,
        pool = nonNe.length ? nonNe : rawPool;
      if (!pool.length) return [];
      let leaderless = pool.filter((j) => s.b[j].a && !s.b[j].l.length);
      if (leaderless.length) return leaderless.map((j) => site(j, "盲抽將領接掌兵團"));
      let capOk = pool.filter((j) => s.b[j].l.length < sp(s, j));
      return (capOk.length ? capOk : pool).map((j) => site(j, "指定此地盲抽將領"));
    }
    case "fleet":
      return ids.filter((i) => N[i].port && pc(s, i) == 1).map((i) => site(i, "艦隊駐泊"));
    case "redeploy":
      return redeploy(s, t);
    case "bid":
      return s.hand[h].filter(major).map((id) => op(C[id].title, { id }));
    case "play":
      return playOptions(s, h);
    case "leader":
      return mine(s, h).flatMap((j) => {
        let reach = leaderReach(s, h, j),
          rails = new Set(railReach(s, h, j));
        return s.b[j].l
          .filter((x) => !t.done.includes(x))
          .flatMap((id) =>
            mine(s, h)
              .filter((d) => d != j && (reach.has(d) || rails.has(d)))
              .map((d) => site(d, L[id].name + " 由" + name(j) + "調任", { id, from: j })),
          );
      });
    case "campaign":
      return (t.from || mine(s, h))
        .filter(
          (j) =>
            s.b[j].s == h &&
            (t.id != "S06" || !s.b[j].a) &&
            (t.repeat ||
              (!t.done?.includes(j) &&
                !s.b[j].l.some((id) => t.commanders?.includes(id)) &&
                (!s.b[j].a || !t.armyIds?.includes(s.b[j].a)))) &&
            !(t.id == "S04" && t.done.some((x) => Z(x) == Z(j))),
        )
        .flatMap((j) =>
          (t.targets || [t.target]).map((target) =>
            site(j, "啟動" + (target ? " · " + name(target) : ""), { target }),
          ),
        );
    case "flags":
      return pcOpts(s, h, !!t.cardFlag);
    case "march":
      return s.b[i].s == h ? moves(s, t) : [];
    case "react":
      return s.hand[h]
        .filter((id) => reactable(s, t, id))
        .flatMap((id) => [
          op(C[id].title, { id }),
          ...(id == "S15" && h == 1 ? [op("取消藍骰反噬", { id, cancel: 1 })] : []),
        ]);
    case "support":
      if (!x) return [];
      if (t.kind == "hero") {
        let b = x.h == h ? x.b : s.b[x.i];
        return b.l
          .filter((id) => !s.flip[id] && L[id].back.tag == "忠烈")
          .map((id) => op("忠烈 · " + L[id].name + " 戰後殉國", { id }));
      }
      if (t.kind == "dare") return [op("敢死隊 · 犧牲 1 兵力，戰鬥 +3")];
      if (canAir(s, x.i)) return [op(t.kind == "scout" ? "空偵 · 壓制自動撤退" : "空中支援 · 消耗 1 架次")];
      return [];
    case "evade":
      return x ? retreat(s, x).map((j) => site(j, "戰前撤退", { j })) : [];
    default:
      return null;
  }
}
function run(s) {
  for (let loops = 0; !s.end && loops < 300; loops++) {
    let t = s.q[0];
    if (!t) throw Error("流程中斷");
    let opts = options(s, t);
    if (opts?.length) return;
    s.q.shift();
    if (opts) continue;
    switch (t.k) {
      case "begin":
        begin(s);
        break;
      case "reinforce":
        reinforce(s);
        break;
      case "arrive":
        arrive(s);
        break;
      case "deal":
        deal(s);
        break;
      case "initiative": {
        let h = s.pol > 0 ? 2 : 1;
        s.first = s.t == 1 ? 1 : s.start[1] && !s.start[2] ? 1 : s.start[2] && !s.start[1] ? 2 : h;
        push(
          s,
          s.t > 1 &&
            !s.start[1] &&
            !s.start[2] &&
            s.pol &&
            ask(h, "政治領先 · 指定先手", [op("我方先手", { first: h }), op("對方先手", { first: 3 - h })], {
              kind: "first",
            }),
          { k: "round" },
        );
        break;
      }
      case "round":
        round(s);
        break;
      case "after":
        after(s);
        break;
      case "auto":
        if (t.id.startsWith("WA")) warlord(s, t.id);
        else japan(s, t.id);
        break;
      case "ijaPush":
        ijaSecondaryPush(s, t);
        break;
      case "advance":
        capital(s);
        check(s);
        if (!s.end) nextRound(s);
        break;
      case "close":
        close(s);
        break;
      case "dice":
        dice(s);
        break;
      case "resolve":
        resolve(s);
        break;
      case "cleanup":
        if (s.bat?.continueMarch) push(s, s.bat.continueMarch);
        if (s.bat?.counterMove) push(s, s.bat.counterMove);
        s.bat = null;
        s.temp.noDown = 0;
        break;
      case "startMarch":
        push(s, { k: "react", window: "move", h: 3 - t.m.h, march: t.m }, t.m);
        break;
      default:
        throw Error("未知階段 " + t.k);
    }
  }
  if (!s.end) throw Error("流程循環");
}
function choice(s, t, a) {
  let { id, h, z, i, ctx } = t;
  switch (t.kind) {
    case "recover":
      if (a.get) s.hand[h].push(...s.discard.splice(s.discard.indexOf(a.get), 1));
      break;
    case "first":
      s.first = a.first;
      break;
    case "finance":
      if (a.print && !s.perm.finance) inflation(s, 1);
      s.temp.austere = a.austere;
      s.perm.finance = 0;
      break;
    case "warMoney":
      if (a.print) inflation(s, 1);
      else {
        setSW(s, 1, -3);
        s.perm.noAid = 1;
      }
      break;
    case "aid":
      if (a.fix) {
        s.b[a.i].e = 1;
        let n = a.tax;
        if (n) {
          let fromPool = Math.min(t.pool, n);
          t.pool -= fromPool;
          n -= fromPool;
          for (let j of a.fixed || [])
            if (n && num(s.b[j]) > 0) {
              hurt(s, s.b[j], 1);
              n--;
            }
        }
        let extra = t.pool + (a.remAid || 0);
        if (extra > 0) put(s, a.i, h, extra);
      } else put(s, a.i, h, a.add);
      break;
    case "return":
      place(s, id, a.i);
      break;
    case "dip":
      dip(s, h, z, a.gold);
      break;
    case "event":
      event(s, id, h, a);
      break;
    case "intercept": {
      let b = s.b[a.x],
        n = a.skip
          ? 0
          : roll(s) +
            rank(s, b).D +
            (light(s, b) ? 2 : 0) +
            +(h == 2 && N[ctx.i].terrain == "forest") +
            (ctx.t.interBoost ? 2 : 0);
      ctx.t.intercept = !a.skip;
      if (n >= 10) {
        s.b[ctx.i] = take(s, b, b.a ? size(s, h) : light(s, b) ? 3 : 6);
        ctx.inter = 1;
        ctx.def = ctx.t.interBoost ? 1 : 0;
        log(s, "攔截成功");
        battle(s, ctx);
      } else arriveMove(s, ctx);
      break;
    }
    case "loss":
      applyLoss(s, s.bat, a.g);
      break;
    case "retreat":
      settle(s, s.bat, a.j);
      break;
    case "promote":
      if (a.id) {
        s.flip[a.id] = 1;
        setSW(s, h, 2);
      }
      break;
    case "ijaFork":
      ijaExecuteMove(s, {
        id: t.id,
        k: t.cardNum,
        u: t.u,
        v: a.v,
        axisId: a.axis,
        planes: t.planes || 0,
        bonus: t.bonus || 0,
        silentReveal: !!t.silentReveal,
      });
      break;
    case "pay":
      if (a.refuse) {
        if (id == "WA24")
          s.stance.forEach((v, j) => {
            if (v == 1) unrest(s, j, 1);
          });
        else unrest(s, z, ["WA06", "WA12"].includes(id) ? 2 : 1);
        if (id == "WA07") s.temp.blue2 = 1;
      } else {
        if (a.discard) spend(s, 1, a.discard);
        else setSW(s, 1, id == "WA24" ? -3 : -2);
        if (id != "WA24") {
          unrest(s, z, -1);
          put(s, i, 1, 1, true);
          if (id == "WA02") s.fort[i] = 1;
          if (id == "WA03") s.temp.guard = 1;
        }
      }
      break;
  }
}
function perform(s, t, a) {
  let { h, k, i } = t,
    x = s.bat;
  if (k == "choice") return choice(s, t, a);
  if (a.skip) return;
  switch (k) {
    case "bid":
      s.start[h] = a.id;
      break;
    case "fleet":
      s.fleet = a.i;
      break;
    case "cup": {
      let drawn = null;
      while (s.cup[h]?.length && !drawn) {
        let tok = s.cup[h].shift();
        if (tok == "?") {
          drawn = "?";
          break;
        }
        let id = tok.slice(0, 3);
        if (loc(s, id) || s.back[id] || (id == "C04" && s.perm.E32)) continue;
        if (tok.endsWith("-")) s.flip[id] = 1;
        place(s, id, a.i);
        drawn = id;
        log(
          s,
          side[h] +
            "抽取杯登場：" +
            L[id].name +
            "（" +
            (s.flip[id] ? "反面" : "正面") +
            "）進駐" +
            name(a.i),
        );
      }
      if (--t.left > 0 && s.cup[h]?.length) push(s, t);
      break;
    }
    case "redeploy":
      join(s, a.j, take(s, s.b[a.i], a.n, false));
      if ((t.left -= a.n) > 0) push(s, t);
      break;
    case "play":
      doPlay(s, h, a);
      break;
    case "leader": {
      let b = s.b[a.from],
        wasBoss = b.a && (boss(s, b) == a.id || t.bosses?.[a.from] == a.id);
      if (wasBoss) {
        let half =
          s.report?.turn == s.t &&
          s.report.loser == h &&
          s.report.total >= 20 &&
          s.report.loserBoss == a.id;
        setSW(s, h, -Math.ceil((+face(s, a.id).P || 0) / (half ? 2 : 1)));
      }
      place(s, a.id, a.i);
      cleanArmy(s, b);
      t.done.push(a.id);
      push(s, t);
      break;
    }
    case "campaign": {
      t.done ??= [];
      t.done.push(a.i);
      t.commanders ??= [];
      t.armyIds ??= [];
      t.commanders.push(...s.b[a.i].l);
      if (s.b[a.i].a) t.armyIds.push(s.b[a.i].a);
      if (--t.left > 0) push(s, t);
      let { k, left, from, done, targets, commanders, armyIds, ...props } = t;
      let m = activate(s, h, a.i, { ...props, target: a.target });
      if (t.id == "S02" && done.length == 1 && !s.b[a.i].a) m.mp += 2;
      push(s, { k: "startMarch", m });
      break;
    }
    case "flags":
      s.f[a.i] = h;
      if (--t.left) push(s, t);
      break;
    case "march":
      march(s, t, a);
      break;
    case "react":
      interrupt(s, t, a);
      break;
    case "support":
      if (!x) break;
      if (t.kind == "hero") {
        s.flip[a.id] = 1;
        x.dead.push(a.id);
      }
      if (t.kind == "dare") {
        let b = x.h == 1 ? x.b : s.b[x.i];
        hurt(s, b, 1);
        if (x.card == 23 && x.h == 3) x.freeDare = 1;
        else s.dare--;
        x.dare = x.stop = s.temp.noDown = 1;
        x.dr[1] += 3;
        x.planes = 0;
      }
      if (t.kind == "air") {
        s.air--;
        if (x.planes) x.planes--;
        else x.dr[1] += ["city", "plain", "island"].includes(N[x.i].terrain) ? 2 : 1;
      }
      if (t.kind == "scout") {
        s.air--;
        x.scout = true;
      }
      break;
    case "evade": {
      let b = s.b[x.i],
        isCav = !b.a && num(b) <= 3 && b.l.length && rank(s, b).P == "騎",
        d =
          roll(s) +
          rank(s, b).D +
          (light(s, b) ? 2 : 0) +
          +(h == 2 && ["forest", "mountain", "rural"].includes(N[x.i].terrain)) -
          (tag(s, x.b, "穿插") ? 1 : 0);
      if (((!reg(b) || isCav) && !x.scout && !light(s, x.b)) || (b.l.length && d >= 10))
        escape(s, x, a.j);
      else log(s, "撤退失敗 · 迎戰");
      break;
    }
  }
}
export function legalActions(s) {
  if (s.end) return [];
  let t = s.q[0],
    opts = options(s, t) || [];
  if (!["choice", "play", "cup"].includes(t.k))
    opts.push(
      op(
        {
          bid: "不搶先手",
          march: "結束行軍",
          redeploy: "完成調動",
          fleet: "維持駐泊",
          campaign: "結束戰役",
          evade: "留下迎戰",
          react: "保留手牌",
        }[t.k] || "略過",
        { skip: 1 },
      ),
    );
  return opts.map((a, index) => ({ ...a, index }));
}
export function applyAction(s, a, unchecked = false) {
  if (s.end) throw Error("已結束");
  let x = unchecked ? a : legalActions(s)[typeof a == "number" ? a : a.index];
  if (!x) throw Error("非法行動");
  let t = s.q.shift();
  s.serial++;
  delete s.peek;
  if (!s.sim) {
    s.history.push(x.index);
    if (!x.skip && t.k != "play" && t.k != "march" && t.k != "bid") log(s, side[t.h] + " · " + x.label);
  }
  perform(s, t, x);
  if (!s.bat && !s.q[0]?.ctx && t.k != "react" && s.q[0]?.window != "move") {
    capital(s);
    check(s);
  }
  run(s);
  return s;
}
export function getPlayerView(s, h) {
  let x = structuredClone({ ...s, log: [], history: [], seed: 0, initial: 0, sim: true });
  delete x.watch;
  let v = 3 - h;
  x.hand[v] = Array(s.hand[v].length).fill("?");
  x.deck = Array(s.deck.length).fill("?");
  x.ai = Array(s.ai.length).fill("?");
  if (s.cup) x.cup = s.cup.map((arr) => Array(arr.length).fill("?"));
  if (x.q[0]?.k == "bid") x.start[v] = 0;
  return x;
}
export const saveGame = (s) => JSON.stringify(s);
export function loadGame(str) {
  let s = JSON.parse(str);
  if (
    s.v !== 1 ||
    ![1, 2, 3].includes(s.sc) ||
    s.b?.length !== 91 ||
    !Array.isArray(s.q) ||
    (!s.end && !legalActions(s).length)
  )
    throw Error("無效的存檔");
  return s;
}
export function promptText(s) {
  let t = s.q[0];
  return s.end
    ? "終局結算"
    : t.title ||
        {
          fleet: "調整艦隊駐港",
          cup: "將領抽取杯盲抽 · 餘 " + t.left + " 名（先選地點）",
          redeploy: "免費戰略調動 · 餘 " + t.left + " 兵力",
          bid: "宣告大戰役搶先手",
          play: "選擇手牌",
          march: name(t.i) + " · 餘 " + t.mp + " 移動力",
          flags: "政治插旗 · 餘 " + t.left + " 枚",
          campaign: "選擇部隊 · 餘 " + t.left + " 次",
          leader: "調遣將領",
          support: { dare: "抗戰敢死隊", hero: "忠烈死戰", air: "密接支援", scout: "空中偵察" }[t.kind],
          evade: "戰前撤退",
          react:
            "中斷時機 · " +
            { pre: "擲骰前", post: "擲骰後", result: "戰後", ai: "第三勢力", move: "行軍前", spy: "滲透" }[
              t.window
            ],
        }[t.k];
}

export function forecast(s, a) {
  let t = s.q[0];
  if (t?.k != "march" || !a.en || !s.b[a.j].s) return null;
  let b = structuredClone(s.b[t.i]),
    p = take(
      s,
      b,
      Math.min(t.limit || 100, a.carry || 100, b.a ? size(s, t.h) : !b.l.length || light(s, b) ? 3 : 6),
    ),
    d = s.b[a.j],
    n = num(p) + num(d);
  let [am, dm] = mods(s, {
    from: t.i,
    i: a.j,
    h: t.h,
    b: p,
    supplied: supply(s, t.h).has(t.i),
    bonus: t.bonus,
    sea: a.sea,
  });
  let wins = 0,
    al = 0,
    dl = 0;
  for (let i = 2; i <= 12; i++)
    for (let j = 2; j <= 12; j++) {
      let w = (6 - Math.abs(7 - i)) * (6 - Math.abs(7 - j)),
        r = combatResult(n, i + am, j + dm, city.includes(a.j));
      wins += w * r.win;
      al += w * Math.min(num(p), r.al);
      dl += w * Math.min(num(d), r.dl);
    }
  return {
    am,
    dm,
    win: Math.round((wins * 100) / 1296),
    al: (al / 1296).toFixed(1),
    dl: (dl / 1296).toFixed(1),
  };
}
