// Watching is just a presentation layer. Each completed order is one normal engine action.
import {
  C,
  L,
  side,
  name,
  ids,
  sp,
  boss,
  marchStrength,
  promptText,
  legalActions,
  applyAction,
  createGame,
} from "./engine.mjs";

function unit(s, t, a) {
  const g = boss(s, s.b[t.i]);
  return (g ? L[g].name : "無將領部隊") + " " + marchStrength(s, t, a) + " SP";
}
function changes(s, before) {
  const result = [];
  for (const [label, from, to] of [
    ["國府意志", before.sw[1], s.sw[1]],
    ["中共意志", before.sw[2], s.sw[2]],
    ["政治", before.pol, s.pol],
    ["通膨", before.inf, s.inf],
    ["空軍", before.air, s.air],
  ]) {
    if (from !== to) result.push(label + " " + from + " → " + to);
  }
  for (const i of ids) {
    const b = s.b[i],
      prev = before.troops[i - 1],
      n = sp(s, i);
    if (prev[0] !== b.s || prev[1] !== n) {
      const show = (h, num) => (num ? side[h] + " " + num + " SP" : "空城");
      result.push(name(i) + "　" + show(...prev) + " → " + show(b.s, n));
    }
  }
  return result;
}
function heading(s, t, a, w) {
  let card = "",
    use = "",
    action = a.label,
    owner = t.h,
    source = w.source;
  if (t.k === "play") {
    card = a.id;
    use = a.act === "event" ? "發動事件" : a.act === "discard" ? "棄牌" : "使用 " + C[card].oc + " OC";
    action = a.act === "event" ? C[card].text : a.act === "discard" ? "未執行事件或行動" : a.label;
    w.source = { card, use, h: t.h };
  } else if (t.k === "react" && !a.skip) {
    card = a.id;
    use = "打出中斷牌";
    action = a.cancel ? a.label : C[card].text;
  } else if (t.k === "bid" && !a.skip) {
    card = a.id;
    use = "宣告先手";
    action = "保留此牌，本回合優先打出";
  } else {
    if ((t.k === "react" && t.window === "ai") || t.kind === "pay") {
      card = t.id;
      owner = card.startsWith("WA") ? 4 : 3;
      use = side[owner] + "指令";
    } else if (source && !["bid", "fleet", "redeploy"].includes(t.k)) {
      card = source.card;
      owner = source.h;
      use = side[owner] + " · " + source.use + " · 後續行動";
    }
    if (t.k === "react" || t.k === "support" || t.k === "choice") action = promptText(s) + " · " + a.label;
    if (t.k === "campaign" && !a.skip)
      action = name(a.i) + " · 啟動部隊" + (a.target ? "，目標 " + name(a.target) : "");
    if (t.k === "march" && a.skip) action = name(t.i) + " · 結束行軍，放棄 " + t.mp + " MP";
  }
  return {
    turn: s.t,
    round: s.r,
    h: t.h,
    owner,
    card,
    use,
    action,
    at: a.j || a.i || t.i || s.bat?.i || 0,
    from: 0,
  };
}
export function watchStep(s, index) {
  if (s.mode !== 3 || s.end) throw Error("觀戰已結束");
  const w = (s.watch ??= { step: 0, source: null, pending: null, entries: [] });
  const t = s.q[0],
    pending = w.pending;
  const a = legalActions(s)[pending?.index ?? index];
  if (!a) throw Error("未知的觀戰指令");
  const entry = heading(s, t, a, w);
  entry.step = ++w.step;
  entry.effects = [];
  if (t.k === "march" && !a.skip) {
    const prev = pending?.paid || 0,
      paid = Math.min(a.c, prev + 1),
      done = paid === a.c;
    const label = a.label
      .split(" · ")
      .slice(1)
      .join(" · ")
      .replace(/\s+[\d.]+ MP$/, "");
    const route = name(t.i) + (t.i !== a.j ? " → " + name(a.j) : "");
    entry.action = (a.cmd === "step" ? unit(s, t, a) + " · " : "") + route + " · " + label;
    entry.mp = "本步 −" + (paid - prev) + " MP　已付 " + paid + " / " + a.c + "　餘 " + (t.mp - paid) + " MP";
    entry.from = t.i;
    if (!done) {
      // Reserve the cost, freeze this exact order and keep the piece at the origin until paid.
      w.pending = { index: a.index, paid };
      entry.effects.push("尚需 " + (a.c - paid) + " MP，部隊仍在" + name(t.i));
    } else w.pending = null;
  }
  if (!w.pending) {
    const before = {
      sw: [...s.sw],
      pol: s.pol,
      inf: s.inf,
      air: s.air,
      troops: ids.map((i) => [s.b[i].s, sp(s, i)]),
    };
    const old = s.log.slice(),
      report = s.report?.seq;
    const activate = !a.skip && (a.act === "go" || t.k === "campaign");
    const initial = activate ? unit(s, { i: a.i, h: t.h, limit: a.m }) : "";
    const mp = t.march?.mp;
    applyAction(s, a);
    const next = s.q[0];
    if (activate) {
      const m = next?.k === "march" ? next : next?.march;
      entry.action =
        "啟動 " +
        name(a.i) +
        " · " +
        initial +
        (m ? " · " + m.mp + " MP" : "") +
        (a.target ? " · 目標 " + name(a.target) : "");
    }
    if (t.window === "move" && mp !== undefined && t.march.mp !== mp)
      entry.effects.push("行軍額度 " + mp + " → " + t.march.mp + " MP");
    if (s.report?.seq !== report) {
      const r = s.report;
      entry.battle = name(r.i) + " · " + side[r.winner] + "勝，攻損 " + r.al + "，守損 " + r.dl;
      entry.at = r.i;
    }
    if (s.bat) entry.effects.push(name(s.bat.i) + "會戰進行中");
    else if (next?.ctx || next?.inter) entry.effects.push("部隊等待攔截判定");
    // Capture automatic events even when a third-party card overwrites s.last in this step.
    let n = Math.max(0, s.log.length - old.length);
    while (n < s.log.length && s.log[n] !== old[0]) n++;
    const lines = s.log
      .slice(0, n)
      .reverse()
      .map((l) => l.replace(/^T\d+ · \d+　/, ""));
    if (t.kind === "intercept" && !a.skip && !lines.includes("攔截成功")) entry.effects.push("攔截失敗");
    for (const line of lines) {
      const flip = line.match(/^翻開 ((?:WA|J)\d+)/);
      if (flip) {
        entry.auto = flip[1];
        w.source = { card: entry.auto, h: entry.auto.startsWith("WA") ? 4 : 3, use: "指令" };
      }
      if (entry.card && line.includes(entry.card + " " + C[entry.card].title)) continue;
      if (!line.includes(entry.action) && !line.endsWith(a.label) && !line.startsWith("翻開 "))
        entry.effects.push(line);
    }
    entry.effects.push(...changes(s, before));
    if (s.t !== entry.turn || s.r !== entry.round) w.source = null;
    if (s.end) entry.effects.push(s.end.reason);
  }
  w.entries.unshift(entry);
  w.entries.length = Math.min(30, w.entries.length);
  return entry;
}

export function verifyWatch(d) {
  const v = createGame(d.sc, 3, d.initial);
  for (const index of d.history) {
    watchStep(v, index);
    while (v.watch.pending) watchStep(v);
  }
  const remaining = d.watch?.pending;
  if (remaining) {
    if (!Number.isInteger(remaining.paid) || remaining.paid < 1 || remaining.paid > 20) return false;
    for (let i = 0; i < remaining.paid; i++) {
      watchStep(v, remaining.index);
      if (!v.watch.pending) return false;
    }
  }
  return JSON.stringify(d) === JSON.stringify(v);
}
