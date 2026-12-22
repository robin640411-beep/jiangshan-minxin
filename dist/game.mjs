import * as E from "./engine.mjs";
import {
  N,
  L,
  C,
  M,
  P,
  side,
  scenes,
  years,
  ids,
  sp,
  pc,
  face,
  rank,
  area,
  Z,
  name,
  legalActions,
  applyAction,
  scores,
  createGame,
  promptText,
  supply,
  land,
  roads,
  edge,
} from "./engine.mjs";
const $ = (q) => document.querySelector(q),
  app = $("#app"),
  dialog = $("dialog"),
  paths = {
    book: "M12 6Q7 3 2 5V20Q7 18 12 21Q17 18 22 20V5Q17 3 12 6V21",
    user: "M9 12a4 4 0 1 0 0-8 4 4 0 1 0 0 8M2 21a7 7 0 0 1 14 0M16 5a4 4 0 0 1 0 7M18 15q4 1 4 6",
    card: "M6 3h13v18H6zM3 5v14M10 8h5m-5 5h5",
    log: "M5 4h14v17H5zM9 2v4m6-4v4M9 11h6m-6 4h5",
    save: "M3 3h14l4 4v14H3zM7 3v6h9V3M7 21v-8h10v8",
    check: "M4 12l5 5L20 6",
    menu: "M3 6h18M3 12h18M3 18h18",
    guide: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20M9 9a3 3 0 1 1 4 3l-1 2m0 3h.1",
    map: "M2 6l7-3 6 3 7-3v15l-7 3-6-3-7 3zM9 3v15m6-12v15",
    flag: "M5 22V3m0 1q4-2 8 0t7 0v10q-4 2-7 0t-8 0",
  };
const icon = (k) => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + paths[k] + '"/></svg>',
  btn = (key, label, cl = "", alt = "") =>
    '<button data-do="' +
    key +
    '" class="' +
    cl +
    '" ' +
    (alt ? 'aria-label="' + alt + '" title="' + alt + '"' : "") +
    ">" +
    label +
    "</button>",
  tool = (k, label) => btn(k, icon(k) + "<span>" + label + "</span>", "", label),
  seal = '<span class="seal">江山<br>民心</span>'.replace(
    "江山<br>民心",
    "<b>江</b><b>山</b><b>民</b><b>心</b>",
  ),
  dot = (h) => '<i class="dot s' + h + '"></i>',
  cardImg = (id) => "art/cards/" + id + ".webp",
  portrait = (id, back) => "art/leaders/" + id + "_" + (back ? "back" : "front") + ".webp",
  lab = (h) => dot(h) + side[h],
  year = (i) => years[i],
  key = "jsmx-v1-",
  store = (i) => localStorage.getItem(key + i);
let s = null,
  sc = 1,
  mode = 1,
  chosen = 0,
  hand = "",
  filter = "",
  origin = 0,
  view = 0,
  zoom = 1,
  dx = 0,
  dy = 0,
  layer = 0,
  actions = [],
  worker = null,
  job = 0,
  toastTimer,
  busy = false,
  paused = false,
  lock = false,
  panel = "",
  latest = 0,
  fit = false,
  tip = true,
  preview = 0;
const human = () => !s.end && (!s.mode || s.mode == s.q[0].h),
  turn = () => s.q[0]?.h || s.mode || 1;
function toast(msg) {
  let el = $("#toast");
  el.textContent = msg;
  el.classList.add("on");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("on"), 2700);
}
function modal(title, html, hold = false) {
  lock = hold;
  dialog.innerHTML =
    '<div class="between modalhead"><h3>' +
    title +
    "</h3>" +
    (hold ? "" : btn("close", "×", "", "關閉")) +
    '</div><div class="content">' +
    html +
    "</div>";
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
function dismiss() {
  if (lock) return;
  dialog.close();
  dialog.innerHTML = "";
  if (panel == "paused") {
    paused = false;
    panel = "";
    schedule();
  }
}
dialog.oncancel = (e) => {
  if (e.target !== dialog) return;
  e.preventDefault();
  dismiss();
};
function lobby() {
  stop();
  s = null;
  app.innerHTML =
    '<section class="lobby"><header><div class="flex brand">' +
    seal +
    '<span class="brandname">歷史戰棋</span><em>TRILOGY</em></div><div class="tools">' +
    tool("guide", "新手指南") +
    tool("book", "規則書") +
    tool("card", "圖鑑") +
    tool("save", "存檔") +
    (store(0) ? btn("resume", "繼續對局", "continue") : "") +
    '</div></header><div class="wrap"><div class="hero"><h1>江山與民心</h1><div class="era">1927 — 1949</div></div><div class="caption between">選擇劇本<span>三部曲　／　獨立戰役</span></div><div class="campaigns">' +
    [1, 2, 3]
      .map((i) =>
        btn(
          "sc" + i,
          '<div class="photo"><img src="art/' +
            i +
            '.webp" style="object-position:' +
            ["", "50", "62", "76"][i] +
            '% center"><div class="roman">' +
            ["", "I", "II", "III"][i] +
            '</div><div class="check">' +
            (sc == i ? icon("check") : "") +
            '</div><div class="ctitle"><span>' +
            year(i) +
            "</span><b>" +
            scenes[i] +
            '</b></div></div><div class="desc"><div class="between"><span>' +
            (i == 2 ? 8 : 10) +
            " 回合</span><span>" +
            ["", "軍閥風雲 · 24 張", "日軍侵華 · 30 張", "國共正面對決"][i] +
            "</span></div><p>" +
            [
              "",
              "整合地方軍閥、圍剿蘇區，或率領紅軍突破封鎖，在西北建立根據地。",
              "抵禦日軍四路進攻，保住抗戰大後方，並在日本投降時爭奪戰後主導權。",
              "在通膨與策反之間守住長江防線，或發動三大戰役，揮師渡江。",
            ][i] +
            "</p></div>",
          "campaign " + (i == sc ? "sel" : ""),
        ),
      )
      .join("") +
    '</div><div class="pick"><div class="modes">' +
    [1, 2, 0]
      .map((h) =>
        btn("mode" + h, h ? dot(h) + "執掌" + side[h] : icon("user") + "同機雙人", mode == h ? "sel" : ""),
      )
      .join("") +
    "</div>" +
    btn("start", "開始戰役", "primary") +
    '</div><div class="foot">' +
    (mode ? "單人對戰　·　" + side[3 - mode] + "由深思型 AI 指揮" : "雙人對戰　·　換手時隱藏手牌") +
    "　·　自動儲存進度</div></div></section>";
}
const intro = [
  "",
  "國府須整合九省、維持 70 點意志，並阻止紅軍立足。中共須保有兩處補給根據地或省控章、十點正規軍力，且意志達 50 或政治軌偏紅。",
  "國共禁止直接互攻。若重慶與西安同陷、日控達十一省或雙方意志俱盡，抗戰失敗。第八回合第五輪日本投降，第六輪爭奪受降地。",
  "中共需折合十省並攻克南京或上海。國府可守住京滬漢其中兩城及七省，或以折合省數追平中共。注意通膨和灰軍動搖。",
];
function guide() {
  modal(
    "指揮官指南",
    "<p>先選劇本，再選擇國府、中共或同機雙人。遊戲自動記錄每一步，隨時可以離開。</p><p>兵力圖層顯示主官或部隊算子，圓形數字是全格兵力。疊邊代表還有其他將領，金色旗帶代表兵團。點算子展開全體將領，金框標出主官。兩指或滾輪可放大。</p>" +
      [
        "首回合可免費調動 4 SP。先點出發地，再點目的地，或選「完成調動」直接發牌。艦隊也可以維持原駐地。",
        "點下方手牌，選擇事件或行動。行動點（OC）至少等於主官星級才能啟動。使用敵方牌的行動點不會觸發敵方事件。",
        "點金色標示的地點行軍。遇敵會停下交戰。可在行軍途中花移動力（MP）修築工事、插旗或破壞鐵路。",
        "戰鬥前可攔截、撤退或派出支援。雙色骰總和加修正查表決定傷亡，色骰另決定政治局勢。",
        "回合末自動處理控制、意志（SW）、損耗與勝負。點上方戰略數值查看各省控制與勝利目標。",
      ]
        .map(
          (x, i) =>
            "<h3>" +
            ["一　整備", "二　出牌", "三　移動", "四　會戰", "五　結算"][i] +
            "</h3><p>" +
            x +
            "</p>",
        )
        .join("") +
      '<div class="note">' +
      intro[s?.sc || sc] +
      '</div><div class="options">' +
      btn("book", "完整規則") +
      btn("notes", "網頁版補判") +
      "</div>",
  );
}
function book() {
  modal(
    "三部曲規則書",
    '<div class="options">' +
      btn("notes", "網頁版補判") +
      btn("crt", "戰鬥速查") +
      '<a href="rules.html" target="_blank">另頁閱讀</a></div><iframe title="規則書" class="book" src="rules.html"></iframe>',
  );
}
function gallery(leaders = false) {
  modal(
    leaders ? "風雲將帥錄 · 90 人" : "卡牌圖鑑 · 210 張",
    '<div class="options">' +
      btn("card", "卡牌", leaders ? "" : "sel") +
      btn("leaders", "將領", leaders ? "sel" : "") +
      btn("counters", "算子") +
      '</div><input class="search" type=search placeholder="輸入編號、名稱或關鍵字"><div class="gallery"></div>',
  );
  function search() {
    let v = $(".search").value.toUpperCase();
    $(".gallery").innerHTML = Object.entries(leaders ? L : C)
      .filter(([k, c]) => (k + " " + JSON.stringify(c)).toUpperCase().includes(v))
      .map(([k, c]) =>
        btn(
          (leaders ? "general:" : "show:") + k,
          '<img loading="lazy" src="' +
            (leaders ? portrait(k, false) : cardImg(k)) +
            '">' +
            (leaders ? c.name : k),
        ),
      )
      .join("");
  }
  $(".search").oninput = search;
  search();
}
function show(id) {
  let c = C[id];
  modal(
    id + "　" + c.title,
    '<img class="illustration" src="' +
      cardImg(id) +
      '"><p>' +
      (c.text ||
        ["割據", "反蔣", "附蔣", "備援"]
          .map(
            (x, i) =>
              "<strong>" + x + "</strong>　" + [c.neutral_act, c.anti_chiang, c.pro_chiang, c.fallback][i],
          )
          .join("<br>")) +
      "</p>" +
      btn("card", "卡牌圖鑑"),
  );
}
function general(id) {
  let g = L[id];
  modal(
    g.name + "　" + id,
    '<div class="between">' +
      [0, 1].map((v) => '<img width="47%" src="' + portrait(id, v) + '">').join("") +
      "</div><h3>" +
      g.clique +
      " · " +
      g.years +
      "</h3><p>" +
      g.biography +
      '</p><div class="note">' +
      g.flip_trigger +
      "</div><p>" +
      g.tactics +
      "</p>" +
      btn("leaders", "將領圖鑑"),
  );
}
function saves() {
  modal(
    "保存與繼續",
    [0, 1, 2, 3]
      .map((i) => {
        let d = store(i),
          a = d && JSON.parse(d);
        return (
          '<div class="save"><b>' +
          (i ? "存檔 " + i : "自動存檔") +
          "</b><p>" +
          (a
            ? scenes[a.sc] +
              " · 第 " +
              a.t +
              " 回合 · " +
              (a.end ? "已結束" : a.mode ? "玩家執掌" + side[a.mode] : "雙人")
            : "空白") +
          '</p><div class="options">' +
          (a ? btn("load" + i, "讀取") : "") +
          (s && i ? btn("save" + i, "儲存至此") : "") +
          "</div></div>"
        );
      })
      .join("") +
      '<p class="muted">存檔保留於目前的瀏覽器。換裝置時請匯出後再匯入。檔案含完整牌序及雙方手牌。</p><div class="options">' +
      (s ? btn("export", "匯出 JSON") : "") +
      btn("import", "匯入存檔") +
      '</div><input type=file id=file hidden accept=".json">',
  );
}
function persist(i = 0) {
  try {
    localStorage.setItem(key + i, E.saveGame(s));
  } catch {
    toast("無法儲存，請匯出 JSON");
  }
}
function start(state) {
  stop();
  lock = false;
  dialog.close();
  dialog.innerHTML = "";
  s = state;
  sc = s.sc;
  mode = s.mode;
  hand = filter = panel = "";
  origin = chosen = 0;
  paused = false;
  view = mode;
  latest = s.report?.seq || 0;
  layer = 0;
  tip = true;
  app.innerHTML =
    '<div class="board"><div class="bar"></div><div class="battlefield"><div class="map"><div class="world"></div><div class="layers"></div><div class="maptools">' +
    btn("plus", "＋", "", "放大") +
    btn("minus", "−", "", "縮小") +
    btn("fit", "⊡", "", "全圖") +
    btn("focus", "◎", "", "定位") +
    '</div><div class="legend">' +
    [1, 2, ...(sc == 2 ? [3] : sc == 1 ? [4] : [])].map(lab).join("") +
    '</div></div><aside class="side"></aside></div><div class="strip"></div></div>';
  persist();
  render();
  bindMap();
  focus(sc == 1 ? 63 : sc == 2 ? 41 : 30);
  schedule();
}
const x = (i) => ((N[i].u - 298) * 1450) / 700,
  y = (i) => ((N[i].v - 28) * 1470) / 944;
function route(i, j, extra) {
  return '<line x1="' + x(i) + '" y1="' + y(i) + '" x2="' + x(j) + '" y2="' + y(j) + '" ' + extra + "/>";
}
function transform() {
  let m = $(".map");
  if (!m) return;
  dx = Math.min(m.clientWidth * 0.76, Math.max(m.clientWidth * 0.24 - 1450 * zoom, dx));
  dy = Math.min(m.clientHeight * 0.76, Math.max(m.clientHeight * 0.24 - 1470 * zoom, dy));
  $(".world").classList.toggle("detailed", zoom >= 1.15);
  $(".world").classList.toggle("overview", zoom < 0.8);
  $(".world").style.transform = "translate(" + dx + "px," + dy + "px) scale(" + zoom + ")";
}
function focus(i, reset = true) {
  let m = $(".map");
  if (!m) return;
  fit = false;
  if (reset) zoom = m.clientWidth < 660 ? 1.55 : Math.max(1.45, Math.min(1.75, m.clientWidth / 670));
  dx = m.clientWidth / 2 - x(i) * zoom;
  dy = m.clientHeight / 2 - y(i) * zoom;
  transform();
}
function scale(v, a, b) {
  let m = $(".map");
  a ??= m.clientWidth / 2;
  b ??= m.clientHeight / 2;
  let k = Math.max(0.14, Math.min(3.6, zoom * v));
  dx = a - ((a - dx) * k) / zoom;
  dy = b - ((b - dy) * k) / zoom;
  zoom = k;
  fit = false;
  transform();
}
function bindMap() {
  let m = $(".map"),
    p = new Map(),
    drag = false,
    last;
  m.onwheel = (e) => {
    e.preventDefault();
    let r = m.getBoundingClientRect();
    scale(Math.exp(-e.deltaY * 0.0018), e.clientX - r.left, e.clientY - r.top);
  };
  let center = () => {
    let [a, b = a] = [...p.values()];
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.hypot(a[0] - b[0], a[1] - b[1])];
  };
  m.onpointerdown = (e) => {
    if (e.target.closest("button")) return;
    drag = !!p.size;
    p.set(e.pointerId, [e.clientX, e.clientY]);
    last = center();
    m.setPointerCapture(e.pointerId);
  };
  m.onpointermove = (e) => {
    if (!p.has(e.pointerId)) return;
    p.set(e.pointerId, [e.clientX, e.clientY]);
    let [a, b, c] = center(),
      r = m.getBoundingClientRect();
    if (!drag && Math.hypot(a - last[0], b - last[1]) < 5) return;
    drag = true;
    $(".officers")?.remove();
    dx += a - last[0];
    dy += b - last[1];
    if (c && last[2]) scale(c / last[2], a - r.left, b - r.top);
    last = [a, b, c];
    transform();
  };
  m.onpointerup = m.onpointercancel = (e) => {
    if (!p.has(e.pointerId)) return;
    p.delete(e.pointerId);
    if (p.size) last = center();
    if (!drag && !p.size && e.type == "pointerup") {
      const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-city]");
      if (hit) return select(+hit.dataset.city);
      let r = m.getBoundingClientRect(),
        dist = (i) =>
          Math.hypot(x(i) * zoom + dx - e.clientX + r.left, y(i) * zoom + dy - e.clientY + r.top + 5),
        i = ids.reduce((a, b) => (dist(a) < dist(b) ? a : b));
      if (dist(i) < Math.max(26, 34 * zoom)) select(i);
    }
  };
}
// Keep the original city positions and route endpoints. Use the physical counter's
// current side for the commander and a separate, always visible total for the stack.
function unitCounter(b) {
  if (b.n) return [b.s == 3 ? 243 : b.s == 2 ? 205 : 141, b.s == 3 ? "日軍" : b.s == 2 ? "紅軍" : "中央軍"];
  if (b.g) return [177, b.s == 5 ? "受降軍" : "地方軍"];
  return [235, "游擊隊"];
}
function counterNode(i, flag, target) {
  const b = s.b[i],
    n = sp(s, i),
    g = E.boss(s, b),
    more = b.l.length - 1;
  const [tile, unit] = unitCounter(b);
  const title = g ? L[g].name : unit,
    label = [name(i), side[b.s], title, more > 0 ? "另有" + more + "名將領" : "", n + " 兵力"]
      .filter(Boolean)
      .join(" ");
  const art = g
    ? `<image class="commander" x="-27" y="-27" width="54" height="54" href="${portrait(g, s.flip[g])}"/>`
    : `<use class="troops" x="-27" y="-27" width="54" height="54" href="#unit-${tile}"/>`;
  const bx = g ? 39 : -20,
    by = g ? 14 : 12;
  const len = Array.from(title).length;
  return `<g data-city="${i}" class="node army s${b.s}${target ? " legal" : ""}${chosen == i ? " selected" : ""}"
    transform="translate(${x(i)} ${y(i)}) scale(.625)" aria-label="${label}">
    <title>${label}</title>
    <rect class="hit" x="-32" y="-50" width="64" height="96"/>
    <rect class="rim" x="-31" y="-31" width="62" height="76" rx="6"/>
    ${more > 0 ? `<rect class="stack-edge" x="-35" y="-24" width="53" height="53" rx="4"/><rect class="stack-edge" x="-32" y="-26" width="53" height="53" rx="4"/>` : ""}
    <rect class="base" x="-28" y="-28" width="56" height="71" rx="4"/>
    ${art}
    <text class="caption" y="40" ${len > 3 ? 'textLength="53" lengthAdjust="spacingAndGlyphs"' : ""}>${title}</text>
    <text class="town" y="-36">${N[i].short_name}</text>
    ${flag ? `<text class="facility" x="37" y="-12">${flag}</text>` : ""}
    ${b.a ? '<path stroke="#614512" stroke-width="1.3" fill="#ffd575" d="M-35 -26h11v17l-5.5 -4-5.5 4z"/>' : ""}
    <g class="total" transform="translate(${bx} ${by})">
      <rect x="-15" y="-15" width="30" height="30" rx="15"/>
      <text class="count" y="7">${n}</text>
    </g>
  </g>`;
}
const troopSymbols = [141, 177, 205, 235, 243]
  .map((tile) => {
    const idx = tile - 141;
    return `<symbol id="unit-${tile}" viewBox="${(idx % 10) * 120} ${Math.floor(idx / 10) * 120} 120 120" overflow="hidden">
     <image href="art/counters-2-front.webp" width="1200" height="1680"/>
  </symbol>`;
  })
  .join("");

function mapDraw() {
  let t = s.q[0],
    h = turn(),
    a = supply(s, h),
    opts = filtered(),
    targets = new Set(human() ? opts.map(dest).filter(Boolean) : []);
  let roads = M.edges
    .map(({ from: i, to: j, type: k }) => {
      let rail = k.includes("rail"),
        sea = k == "sea",
        cut = s.cut[edge(i, j)],
        active = chosen && (i == chosen || j == chosen),
        color = cut
          ? "#ac3527"
          : active
            ? "#ab681c"
            : sea
              ? "#395b6d"
              : rail
                ? "#423d32"
                : k.includes("_")
                  ? "#4a7989"
                  : "#74674f";
      return (
        route(
          i,
          j,
          'stroke="' +
            color +
            '" stroke-width="' +
            (cut || active ? 4 : rail ? 3 : 1.8) +
            '" opacity="' +
            (layer == 3 && !rail ? 0.15 : active ? 1 : 0.74) +
            '" ' +
            (sea || cut ? 'stroke-dasharray="6 6"' : ""),
        ) + (rail && !cut ? route(i, j, 'stroke="#fff2ce" stroke-width="1.3" stroke-dasharray="5 5"') : "")
      );
    })
    .join("");
  if (layer == 5)
    roads += M.meta.ija_advance_axes
      .map((v) =>
        v.nodes
          .slice(1)
          .map((i, j) =>
            route(
              v.nodes[j],
              i,
              'stroke="#ba612c" stroke-width="6" stroke-dasharray="12 5" marker-end="url(#arrow)"',
            ),
          )
          .join(""),
      )
      .join("");
  let nodes = ids
    .map((i) => {
      let b = s.b[i],
        n = sp(s, i),
        v = pc(s, i),
        pt = N[i],
        mark =
          layer == 1
            ? P[area(i)].code
            : layer == 2
              ? a.has(i)
                ? "補"
                : "斷"
              : layer == 4
                ? ["反", "割", "附", "義"][s.stance[Z(i)] + 1]
                : n || "",
        flag = s.spy[i] ? "◆" : s.fort[i] ? "▰" : pt.airport ? "✧" : pt.port ? "⚓" : "";
      if (layer === 0 && n) return counterNode(i, flag, targets.has(i));
      return (
        '<g data-city="' +
        i +
        '" class="node s' +
        v +
        '" transform="translate(' +
        x(i) +
        " " +
        y(i) +
        ')"><g class="site-dot"><title>' +
        pt.name +
        " " +
        side[v] +
        " " +
        n +
        ' SP</title><circle r="28" fill="transparent"/>' +
        (targets.has(i) || chosen == i
          ? '<circle r="26" fill="' +
            (chosen == i ? "#ffeb9b99" : "#ffe697aa") +
            '" stroke="' +
            (chosen == i ? "#262b21" : "#c68016") +
            '" stroke-width="3"/>'
          : "") +
        (mark
          ? '<rect rx="' +
            (b.a ? 2 : 8) +
            '" x="-20" y="-14" width="40" height="27"/><text class="count" y="6">' +
            mark +
            "</text>"
          : '<circle class="spot" r="7"/><circle r="5" fill="var(--c)"/>') +
        '<text y="' +
        (mark ? -19 : -12) +
        '">' +
        pt.short_name +
        "</text>" +
        (flag ? '<text style="font-size:13px" x="' + (mark ? 25 : 13) + '" y="6">' + flag + "</text>" : "") +
        (b.a ? '<path fill="#ffcd61" stroke="#493719" d="M-5 11h10v6H-5z"/>' : "") +
        "</g></g>"
      );
    })
    .join("");
  $(".world").innerHTML =
    '<div class="terrain"><img src="terrain.jpg"></div><svg viewBox="0 0 1450 1470"><defs><marker id="arrow" markerWidth="6" markerHeight="6" refX="6" refY="3" orient="auto"><path d="M0 0L6 3L0 6" fill="#ad461e"/></marker>' +
    troopSymbols +
    "</defs>" +
    roads +
    nodes +
    "</svg>";
  $(".officers")?.remove();
  if (!layer && chosen && s.b[chosen].l.length > 1) showOfficers(chosen);
  $(".layers").innerHTML = [
    "兵力",
    "省控",
    "補給",
    "鐵路",
    ...(sc == 1 ? ["軍閥"] : sc == 2 ? ["", "日軍軸線"] : []),
  ]
    .map((l, i) => (l ? btn("layer" + i, l, layer == i ? "sel" : "") : ""))
    .join("");
}

const acts = {
  event: "事件",
  go: "行軍",
  build: "組建",
  pc: "插旗",
  leader: "調將",
  dip: "外交",
  spy: "滲透",
  purge: "清剿",
  rebel: "策反",
  lower: "降通膨",
  discard: "棄牌",
};
function dest(a) {
  let t = s.q[0];
  return t?.k == "redeploy" ? (origin ? a.j : a.i) : t?.k == "leader" ? (origin ? a.i : a.from) : a.j || a.i;
}
function filtered() {
  let t = s.q[0];
  if (!t) return [];
  return actions.filter(
    (a) =>
      !a.skip &&
      (!hand || a.id == hand || !["play", "react", "bid"].includes(t.k)) &&
      (!filter || a.act == filter) &&
      (!origin || (t.k == "leader" ? a.from : a.i) == origin),
  );
}
function showOfficers(i) {
  const b = s.b[i],
    chief = E.boss(s, b),
    map = $(".map");
  const row = document.createElement("section");
  row.className = "officers";
  row.setAttribute("aria-label", name(i) + "將領");
  row.innerHTML =
    `<div class="officer-head"><strong>${name(i)}　${sp(s, i)} 兵力</strong>${btn("hideOfficers", "×", "", "收起將領")}</div><div class="officer-list">` +
    [chief, ...b.l.filter((id) => id !== chief)]
      .map((id) =>
        btn(
          "general:" + id,
          `<img src="${portrait(id, s.flip[id])}" alt="">${L[id].name}`,
          id === chief ? "chief" : "",
          (id === chief ? "主官 " : "") + L[id].name,
        ),
      )
      .join("") +
    "</div>";
  // Use a sibling of the drag surface so a swipe can scroll the officer list independently.
  map.after(row);
  row.style.maxWidth = map.clientWidth - 76 + "px";
  row.style.bottom = $(".battlefield").clientHeight - map.clientHeight + 8 + "px";
  if (y(i) * zoom + dy > map.clientHeight - 172 && map.clientHeight >= 320) {
    if (map.clientHeight >= 385) row.style.maxWidth = map.clientWidth - 18 + "px";
    row.style.top = "49px";
    row.style.bottom = "auto";
  }
}
function select(i) {
  let t = s.q[0];
  chosen = i;
  if (human() && ["redeploy", "leader"].includes(t.k) && !origin && filtered().some((a) => dest(a) == i))
    origin = i;
  render();
  let box = $(".side");
  box.scrollTop = 0;
}
function piece(n, back = false, w = 52) {
  let idx = (n - 1) % 140,
    col = idx % 10,
    row = Math.floor(idx / 10);
  if (back) col = 9 - col;
  return (
    '<i style="display:inline-block;width:' +
    w +
    "px;height:" +
    w +
    "px;flex:none;background:url(art/counters-" +
    Math.ceil(n / 140) +
    "-" +
    (back ? "back" : "front") +
    ".webp) " +
    -w * col +
    "px " +
    -w * row +
    "px / " +
    w * 10 +
    "px " +
    w * 14 +
    'px"></i>'
  );
}
function counters(page) {
  modal(
    "雙面算子 · 420 枚",
    '<div class="options">' +
      ["將領與兵團", "兵力與軍種", "控制與設施"]
        .map((l, i) => btn("counters:" + (i + 1), l, i + 1 == page ? "sel" : ""))
        .join("") +
      '</div><p class="muted">點選算子查看正反面。</p><div class="pieces">' +
      Array.from({ length: 140 }, (_, k) => {
        let n = (page - 1) * 140 + k + 1;
        return btn("piece:" + n, piece(n), "", "算子 " + n);
      }).join("") +
      "</div>",
  );
}
function stackArt(i) {
  let b = s.b[i],
    a = [];
  if (b.a) a.push(piece(90 + b.a + (b.s == 2 ? 6 : 0), sc == 3));
  for (let [n, start, limit] of [
    [b.n, b.s == 1 ? 141 : b.s == 2 ? 205 : 243, 6],
    [b.g, 177, 4],
  ]) {
    let amount = Math.min(n, limit);
    if (!amount) continue;
    let step =
      amount < 3
        ? 0
        : amount < 5
          ? start == 141 || start == 177
            ? 18
            : start == 205
              ? 16
              : 10
          : start == 141
            ? 28
            : start == 205
              ? 26
              : 16;
    a.push(piece(start + step, amount % 2 == 0));
  }
  if (b.u) a.push(piece(235));
  if (b.e) a.push(piece(b.s == 1 ? 173 : 241, b.e < 0));
  if (s.fort[i]) a.push(piece(381, s.fort[i] == 2));
  if (s.spy[i]) a.push(piece(272));
  if (s.fleet == i) a.push(piece(267));
  return '<div class="pieces">' + a.join("") + "</div>";
}
function detail(i) {
  let b = s.b[i],
    n = N[i],
    h = pc(s, i),
    g = E.boss(s, b);
  return (
    '<section class="detail"><div class="between"><h3>' +
    n.name +
    "</h3><span>" +
    lab(h) +
    "</span></div><small>" +
    P[area(i)].code +
    "　" +
    n.theater +
    "　" +
    { city: "城市", rural: "農村", plain: "平原", forest: "森林", island: "海島", mountain: "高山" }[
      n.terrain
    ] +
    "　" +
    (supply(s, h || turn()).has(i) ? "補給正常" : "斷補") +
    "</small><p>" +
    (sp(s, i) ? "<b>總兵力 " + sp(s, i) + "</b>　" : "") +
    (b.a ? "第 " + b.a + " 兵團　" : "") +
    (b.n ? b.n + " 正規　" : "") +
    (b.g ? b.g + " 灰軍　" : "") +
    (b.u ? b.u + " 游擊　" : "") +
    (b.e ? (b.e > 0 ? "精銳" : "精銳耗損") : "") +
    (s.fort[i] ? " 工事 +" + s.fort[i] : "") +
    (s.spy[i] ? " 地下黨" : "") +
    "</p>" +
    stackArt(i) +
    (g
      ? '<div class="tools">' +
        [g, ...b.l.filter((x) => x != g)]
          .map((id) => btn("general:" + id, '<img class="portrait" src="' + portrait(id, s.flip[id]) + '">'))
          .join("") +
        "</div><small>主官 " +
        L[g].name +
        "　★" +
        face(s, g).S +
        "　攻防 " +
        face(s, g).AD +
        "　" +
        face(s, g).tag +
        "</small>"
      : "") +
    "<div><small>" +
    [
      n.airport ? "機場" : "",
      n.port ? "海港" : "",
      n.yangtze_port ? "江港" : "",
      n.base_area ? "根據地" : "",
      n.rail_hub ? "鐵路" : "",
    ]
      .filter(Boolean)
      .join("　") +
    "</small></div></section>"
  );
}
function cardOption(id) {
  let c = C[id],
    v = c.side == "CCP" ? 2 : c.side == "KMT" ? 1 : 0;
  return btn(
    "hand:" + id,
    '<img class="thumb" src="' +
      cardImg(id) +
      '"><span class="oc">' +
      c.oc +
      "</span><b>" +
      c.title +
      "</b><small>" +
      id +
      " · " +
      (E.forced(s, id) ? "強制事件" : v ? side[v] : "中立") +
      "</small>",
    "s" + v + (hand == id ? " sel" : ""),
  );
}
function list(a) {
  return (
    '<div class="list">' +
    a
      .map((x) =>
        btn(
          "act:" + x.index,
          (x.id && C[x.id] && s.q[0]?.k == "react" ? x.id + "　" : "") + x.label,
          chosen && dest(x) == chosen ? "sel" : "",
        ),
      )
      .join("") +
    "</div>"
  );
}
function controls() {
  if (s.end)
    return (
      "<h3>" +
      (s.end.w ? side[s.end.w] + "勝利" : "和局") +
      "</h3><p>" +
      s.end.reason +
      "</p>" +
      btn("status", "結算明細", "wide") +
      btn("home", "回到主選單", "primary wide")
    );
  let t = s.q[0],
    h = t.h,
    a = filtered(),
    sk = actions.find((x) => x.skip),
    text = "",
    sel = (chosen && detail(chosen)) || "",
    pos = t.k == "march" ? t.i : s.bat?.i;
  if (!human())
    return '<div class="wait"></div><p>正在推演局勢…</p><p class="hint">思考期間可瀏覽地圖與戰報。</p>' + sel;
  if (t.k == "play") {
    if (!hand)
      return (
        sel +
        '<div class="hint">點選下方手牌，決定發動事件或使用行動點。</div>' +
        btn("guide", "指揮官指南", "wide")
      );
    let c = C[hand],
      gr = [...new Set(actions.filter((a) => a.id == hand).map((a) => a.act))];
    text =
      '<div class="between">' +
      btn("show:" + hand, hand + " · " + c.title, "gold") +
      btn("back", "返回") +
      "</div>";
    if (!filter) {
      text +=
        '<p class="hint">' +
        c.text +
        '</p><div class="list">' +
        gr
          .map((k) =>
            k == "event"
              ? btn("act:" + a.find((x) => x.act == "event").index, "發動事件", "sel")
              : btn("group:" + k, c.oc + " OC　" + acts[k]),
          )
          .join("") +
        "</div>";
      if (!gr.length) text += "<p>已宣告大戰役，請打出搶先手的牌。</p>";
      return text;
    }
    text += '<p class="hint">' + acts[filter] + " · 點地圖或從下方選擇</p>";
  }
  if (origin)
    text += '<div class="between"><b>' + name(origin) + " 出發</b>" + btn("reset", "重選") + "</div>";
  if (t.k == "campaign" && t.id) text += '<div class="mini">' + C[t.id].title + "</div>";
  if (sk)
    text +=
      '<div class="options">' +
      btn("act:" + sk.index, sk.label, "sel") +
      (pos ? btn("focus", "定位" + name(pos)) : "") +
      "</div>";
  if (t.k == "redeploy" && !origin)
    text += '<p class="hint">點選出發地。僅限可沿己控鐵路或海港調動的非兵團正規軍。</p>';
  if (t.k == "march")
    text +=
      '<p class="hint">' +
      (t.path || []).map(name).join(" — ") +
      " · " +
      (t.limit || sp(s, t.i)) +
      " SP　點選金色地點行軍。</p>";
  if (t.kind == "intel")
    text += '<div class="options">' + t.list.map((id) => btn("show:" + id, C[id].title)).join("") + "</div>";
  if (t.k == "react" && t.id) text += btn("show:" + t.id, "查看 " + C[t.id].title);
  if (s.bat && ["evade", "react", "support"].includes(t.k))
    text +=
      '<p class="note">' +
      name(s.bat.i) +
      " · " +
      side[s.bat.h] +
      "進攻　" +
      (s.bat.b.n + s.bat.b.g + s.bat.b.u) +
      " 對 " +
      sp(s, s.bat.i) +
      (s.bat.a ? "　骰點 " + s.bat.a.join("+") + " ／ " + s.bat.d.join("+") : "") +
      "</p>";
  if (t.k == "react" || t.k == "bid")
    return (
      text +
      '<div class="list">' +
      a.map((x) => btn("hand:" + x.id, x.id + " " + x.label)).join("") +
      "</div>" +
      sel
    );
  let match = a.filter((x) => chosen && dest(x) == chosen);
  if (t.k == "choice" && t.kind == "intercept") match = [];
  if (["leader", "redeploy"].includes(t.k) && !origin) {
    let seen = [...new Set(a.map(dest))];
    return (
      text +
      '<div class="list">' +
      seen.map((i) => btn("node:" + i, name(i) + "　" + sp(s, i) + " SP")).join("") +
      "</div>" +
      sel
    );
  }
  if (match.length && a.length > match.length) text += list(match) + btn("all", "顯示所有選項", "wide");
  else if (a.length > 40) {
    let group = [...new Set(a.map(dest))];
    text += '<div class="list">' + group.map((i) => btn("node:" + i, name(i))).join("") + "</div>";
  } else text += list(a);
  return text + sel;
}
function render() {
  let h = turn(),
    t = s.q[0],
    pol = s.pol;
  actions = legalActions(s);
  $(".bar").innerHTML =
    '<div class="flex">' +
    btn("menu", icon("menu"), "", "選單") +
    '<span class="title">' +
    scenes[sc] +
    '</span><span class="gold">第 ' +
    s.t +
    " 回合　" +
    s.r +
    ' 輪</span></div><div class="track">' +
    [1, 2]
      .map((v) => btn("status", lab(v) + "<b>" + s.sw[v] + "</b>" + (s.mood[v] > 0 ? " ⁺" : " ⁻")))
      .join("") +
    btn("status", "政治 " + (pol ? (pol > 0 ? "紅" : "藍") + "+" + Math.abs(pol) : "中立")) +
    (sc != 1 ? btn("status", "通膨 " + s.inf) : "") +
    '</div><div class="tools">' +
    tool("log", "戰報") +
    tool("book", "規則書") +
    tool("save", "存檔") +
    "</div>";
  $(".side").innerHTML =
    '<div class="banner"><div class="between"><b>' +
    lab(h) +
    "</b><small>" +
    (human() ? "玩家指揮" : s.end ? "" : "深思 AI") +
    "</small></div><h3>" +
    promptText(s) +
    '</h3></div><div class="sideinner">' +
    controls() +
    "</div>";
  $(".strip").innerHTML =
    '<div class="deck"><img src="art/main.webp">餘 ' +
    s.deck.length +
    ' 張</div><div class="hand">' +
    (s.end
      ? "本局已結束"
      : view
        ? s.hand[view].map(cardOption).join("") || "<small>本輪無手牌</small>"
        : "換手中") +
    '</div><div class="recent">' +
    (s.last ? btn("show:" + s.last, s.last + " · " + C[s.last].title, "gold") : "") +
    "<div>" +
    s.log[0] +
    "</div></div>";
  if (s.mode == 0 && turn() != view && !s.end) {
    $(".strip .hand").innerHTML = "";
    $(".sideinner").innerHTML = "";
  }
  mapDraw();
}
function report() {
  let r = s.report;
  if (!r) return;
  latest = r.seq;
  modal(
    name(r.i) + "會戰 · " + side[r.winner] + "勝",
    '<div class="ribbon">' +
      [0, 1]
        .map(
          (j) =>
            "<div>" +
            lab(j ? r.v : r.h) +
            " · " +
            (j ? "防守" : "進攻") +
            '<div class="dice">' +
            r.dice[j].join(" + ") +
            "</div>修正 " +
            r.mods[j] +
            "　合計 " +
            (j ? r.B : r.A) +
            "<p>戰損 " +
            (j ? r.dl : r.al) +
            " SP</p></div>",
        )
        .join("") +
      "</div><p>投入 " +
      r.total +
      " SP · " +
      (r.over ? "平原輾壓" : r.total >= 20 ? "大型會戰" : r.total >= 6 ? "中型戰鬥" : "小型戰鬥") +
      "</p>" +
      btn("crt", "戰鬥速查") +
      btn("close", "繼續", "primary wide"),
  );
}
function stats() {
  let { p, val } = scores(s);
  modal(
    s.end ? "終局結算" : "戰略總覽",
    "<h3>" +
      scenes[sc] +
      "　" +
      year(sc) +
      "</h3><p>" +
      intro[sc] +
      '</p><div class="ribbon">' +
      [1, 2]
        .map(
          (h) =>
            "<div>" +
            lab(h) +
            "<h3>" +
            val[h] +
            " " +
            ["", "分", "VP", "折合省"][sc] +
            "</h3>" +
            p[h] +
            " 省 · " +
            s.sw[h] +
            " SW<br>首都 " +
            name(s.cap[h]) +
            "</div>",
        )
        .join("") +
      "</div><p>國府空軍 " +
      s.air +
      "　艦隊 " +
      (s.fleet ? name(s.fleet) : "封鎖") +
      "　制江 " +
      (s.river ? "有" : "無") +
      "</p><p>" +
      (sc == 2 ? "日軍航空隊 " + s.ja + "　敢死隊 " + s.dare : "") +
      "　第三勢力牌 " +
      s.ai.length +
      " 張</p><h3>戰區動搖</h3>" +
      E.zones
        .map(
          (z, i) => z + "　" + ["反蔣", "割據", "附蔣", "起義"][s.stance[i] + 1] + "　" + s.unrest[i] + "/3",
        )
        .join("<br>") +
      "<h3>各省控制門檻</h3>" +
      P.map(
        (p, z) =>
          '<div class="eventlog">' +
          lab(s.p[z]) +
          "　" +
          p.code +
          "　門檻 " +
          p.control_threshold +
          " 格　" +
          p.sw_value +
          " SW<br><small>" +
          [1, 2, 3].map((h) => side[h] + " " + p.nodes.filter((i) => pc(s, i) == h).length).join("　") +
          "</small></div>",
      ).join("") +
      "<h3>駐場事件</h3>" +
      s.active.map((id) => btn("show:" + id, C[id].title)).join("") +
      '<h3>棄牌堆</h3><div class="options">' +
      s.discard.map((id) => btn("show:" + id, id)).join("") +
      "</div>",
  );
}
function stop() {
  job++;
  worker?.terminate();
  worker = null;
  busy = false;
}
function schedule() {
  if (!s || paused || busy) return;
  if (s.end) {
    modal(
      "終局 · " + (s.end.w ? side[s.end.w] + "勝利" : "和局"),
      "<h3>" +
        s.end.reason +
        "</h3>" +
        btn("status", "結算明細", "primary wide") +
        btn("close", "查看戰局", "wide"),
    );
    return;
  }
  if (!mode && turn() != view) {
    let h = turn();
    modal(
      "請將裝置交給" + side[h],
      "<p>目前已遮蔽雙方手牌。換手完成後再揭開。</p>" +
        btn("unlock", "我是" + side[h] + "玩家", "primary wide"),
      true,
    );
    return;
  }
  if (human()) {
    if (s.report && latest < s.report.seq && !dialog.open) report();
    return;
  }
  busy = true;
  let task = ++job;
  worker = new Worker("./worker.mjs", { type: "module" });
  worker.onmessage = ({ data }) => {
    if (task != job) return;
    if (data.error) console.error(data.error);
    let a = actions[data.index];
    worker.terminate();
    worker = null;
    setTimeout(() => {
      if (task != job) return;
      busy = false;
      play(a);
    }, 180);
  };
  worker.onerror = (e) => {
    console.error(e);
    stop();
    toast("運算中斷，正在重試");
    setTimeout(schedule, 1000);
  };
  worker.postMessage(E.getPlayerView(s, turn()));
}
function play(a) {
  let prior = s.q[0],
    i = dest(a),
    old = s.last,
    prev = s.report?.seq;
  try {
    applyAction(s, a);
  } catch (e) {
    console.error(e);
    s = E.loadGame(store(0));
    toast("此行動無法完成，已回到上一步");
    render();
    return;
  }
  hand = filter = "";
  origin = 0;
  chosen = 0;
  persist();
  render();
  $(".side").scrollTop = 0;
  if (s.bat?.i) focus(s.bat.i, false);
  else if (s.q[0]?.k == "march") focus(s.q[0].i, false);
  else if (i && N[i] && prior.k != "choice") focus(i, false);
  if (old != s.last && s.last) toast(C[s.last].title);
  if (s.report?.seq != prev && !human()) toast(name(s.report.i) + "會戰 · " + side[s.report.winner] + "勝");
  schedule();
}
function doAction(a) {
  if (
    a.skip ||
    (["march", "redeploy", "flags", "leader", "campaign", "choice"].includes(s.q[0].k) &&
      !a.en &&
      !["fort", "train", "cut"].includes(a.cmd))
  )
    return play(a);
  let id = a.id || s.q[0]?.id,
    f = E.forecast(s, a);
  modal(
    a.label,
    (id && C[id] ? "<strong>" + id + "　" + C[id].title + "</strong><p>" + (C[id].text || "") + "</p>" : "") +
      (a.en ? "<p>目標 " + name(a.j) + " 駐軍 " + sp(s, a.j) + " SP。移入後將開戰。</p>" : "") +
      (f
        ? '<div class="note">攻方修正 ' +
          f.am +
          "　守方修正 " +
          f.dm +
          "<br>估計勝率 " +
          f.win +
          "%　平均戰損 " +
          f.al +
          " ／ " +
          f.dl +
          "<br><small>依現有兵力與地形估算，未計中斷牌、撤退、增派支援與特殊骰效。</small></div>"
        : "") +
      btn("confirm:" + a.index, "確認執行", "primary wide"),
  );
}
function command(k) {
  let [cmd, arg] = k.split(":"),
    n = +arg;
  if (cmd == "hideOfficers") return $(".officers")?.remove();
  if (cmd == "close") return dismiss();
  if (cmd == "guide") return guide();
  if (cmd == "book") return book();
  if (cmd == "counters") return counters(n || 1);
  if (cmd == "piece")
    return modal(
      "雙面算子 · " + n,
      '<div class="between">' +
        piece(n, false, 112) +
        piece(n, true, 112) +
        "</div><br>" +
        btn("counters:" + Math.ceil(n / 140), "返回算子圖鑑"),
    );
  if (cmd == "card" || cmd == "leaders") return gallery(cmd == "leaders");
  if (cmd == "show") return show(arg);
  if (cmd == "general") return general(arg);
  if (cmd == "save") return saves();
  if (cmd == "notes")
    return modal("網頁版規則補判", '<iframe class="book" title="補判" src="notes.html"></iframe>');
  if (cmd == "crt")
    return modal(
      "十三階戰鬥結果表",
      '<p>每列為攻損 / 守損。攻方查守損，守方查攻損。星號平手攻勝，五大核心城除外。</p><div class="between"><b>總值</b><b>大型</b><b>中型</b><b>小型</b></div>' +
        E.CRT.map(
          (r, k) =>
            '<div class="between eventlog"><span>' +
            (k == 0 ? "≤4" : k == 12 ? "≥16" : k + 4) +
            "</span>" +
            [0, 2, 4]
              .map((i) => "<span>" + r[i] + " / " + r[i + 1] + (k >= 7 ? "*" : "") + "</span>")
              .join("") +
            "</div>",
        ).join(""),
    );
  if (cmd == "resume" || /^load\d/.test(k)) {
    try {
      return start(E.loadGame(store(cmd == "resume" ? 0 : k[4])));
    } catch {
      return toast("存檔無法讀取");
    }
  }
  if (/^save\d/.test(k)) {
    persist(k[4]);
    return saves();
  }
  if (cmd == "export") {
    let a = document.createElement("a");
    a.download = scenes[sc] + "-T" + s.t + ".json";
    a.href = URL.createObjectURL(new Blob([E.saveGame(s)], { type: "application/json" }));
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    return;
  }
  if (cmd == "import") {
    let f = $("#file");
    f.onchange = async () => {
      try {
        let d = E.loadGame(await f.files[0].text());
        if (!validReplay(d)) throw Error();
        start(d);
      } catch {
        alert("無效的存檔或版本不符");
      }
    };
    return f.click();
  }
  if (/^sc\d/.test(k)) {
    sc = +k[2];
    return lobby();
  }
  if (/^mode\d/.test(k)) {
    mode = +k[4];
    return lobby();
  }
  if (k == "start" && store(0) && !JSON.parse(store(0)).end)
    return modal(
      "開始新戰役",
      "<p>目前的自動存檔會被取代。手動存檔不受影響。</p>" + btn("new", "確定開新局", "primary wide"),
    );
  if (k == "start" || k == "new") return start(createGame(sc, mode));
  if (k == "menu") {
    stop();
    paused = true;
    panel = "paused";
    return modal(
      "戰役選單",
      '<div class="stack">' +
        btn("status", "戰略總覽") +
        btn("guide", "操作指南") +
        btn("leaders", "將領圖鑑") +
        btn("card", "卡牌圖鑑") +
        btn("notes", "規則補判") +
        btn("save", "儲存與讀取") +
        btn("home", "回到主選單") +
        "</div>",
    );
  }
  if (k == "home") {
    panel = "";
    dismiss();
    return lobby();
  }
  if (k == "status") return stats();
  if (k == "log")
    return modal(
      "戰役紀錄",
      '<div class="options">' +
        (s.report ? btn("report", "最近會戰") : "") +
        (s.last ? btn("show:" + s.last, "最近牌面") : "") +
        btn("crt", "戰鬥表") +
        "</div>" +
        s.log.map((t) => '<div class="eventlog">' + t + "</div>").join(""),
    );
  if (k == "report") return report();
  if (k == "unlock") {
    const firstReveal = !view;
    lock = false;
    view = turn();
    dismiss();
    render();
    if (firstReveal) focus(s.bat?.i || s.q[0]?.i || (sc == 1 ? 63 : sc == 2 ? 41 : 30));
    return schedule();
  }
  if (k == "plus" || k == "minus") return scale(k == "plus" ? 1.25 : 0.8);
  if (k == "fit") {
    $(".officers")?.remove();
    let m = $(".map");
    zoom = Math.min(m.clientWidth / 1390, m.clientHeight / 1490);
    dx = (m.clientWidth - 1370 * zoom) / 2;
    dy = (m.clientHeight - 1470 * zoom) / 2;
    return transform();
  }
  if (k == "focus") return focus(s.bat?.i || s.q[0]?.i || chosen || s.cap[turn()] || 41);
  if (/^layer\d/.test(k)) {
    layer = +k[5];
    return mapDraw();
  }
  if (cmd == "node") return select(n);
  if (cmd == "hand") {
    if (!human() || !["play", "react", "bid"].includes(s.q[0].k)) return show(arg);
    if (s.q[0].k != "play") {
      let a = actions.filter((x) => x.id == arg);
      if (!a.length) return show(arg);
      return modal(
        C[arg].title,
        '<img class="illustration" src="' +
          cardImg(arg) +
          '"><p>' +
          C[arg].text +
          "</p>" +
          a.map((x) => btn("confirm:" + x.index, x.cancel ? x.label : "確認出牌", "primary wide")).join(""),
      );
    }
    hand = arg;
    filter = "";
    chosen = 0;
    $(".hand")
      .querySelector('[data-do="' + k + '"]')
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
  if (cmd == "group") {
    filter = arg;
    let a = filtered();
    if (a.length == 1) return doAction(a[0]);
  }
  if (cmd == "act") return doAction(actions[n]);
  if (cmd == "confirm") {
    dialog.close();
    return play(actions[n]);
  }
  if (k == "back") {
    filter = hand = "";
    chosen = 0;
  }
  if (k == "reset") {
    chosen = origin = 0;
  }
  if (k == "all") chosen = 0;
  let pos = $(".hand").scrollLeft;
  render();
  $(".hand").scrollLeft = pos;
  $(".side").scrollTop = 0;
}
function validReplay(d) {
  if (![0, 1, 2].includes(d.mode) || !Number.isInteger(d.initial) || d.history.length > 6000) return false;
  let v = createGame(d.sc, d.mode, d.initial);
  for (let a of d.history) applyAction(v, a);
  return JSON.stringify(v) == JSON.stringify(d);
}
document.addEventListener("click", (e) => {
  let b = e.target.closest("[data-do]");
  if (b) command(b.dataset.do);
});
window.onresize = () => {
  transform();
  if ($(".officers")) {
    $(".officers").remove();
    showOfficers(chosen);
  }
};
lobby();
