import * as E from "./engine.mjs";
import { watchStep, verifyWatch } from "./watch.mjs";
import { W, H, x, y, route, viewport, overview } from "./board.mjs";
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
    expand: "M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6",
    shrink: "M9 3v6H3m12-6v6h6m0 6h-6v6M9 21v-6H3",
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
  cardImg = (id) => "art/cards/" + id + ".webp" + (id.startsWith("J") ? "?v=5" : ""),
  portrait = (id, back) => "art/leaders/" + id + "_" + (back ? "back" : "front") + ".webp",
  lab = (h) => dot(h) + side[h],
  year = (i) => years[i],
  key = "jsmx-v1-",
  store = (i) => localStorage.getItem(key + i);
let s = null,
  sc = 1,
  mode = 1,
  chosen = 0,
  peek = 0,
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
  battleTimers = [],
  busy = false,
  paused = false,
  lock = false,
  panel = "",
  latest = 0,
  latestAI = 0,
  fit = false,
  tip = true,
  preview = 0;
const watching = () => s?.mode === 3,
  human = () => !watching() && !s.end && (!s.mode || s.mode == s.q[0].h),
  turn = () => s.q[0]?.h || (watching() ? s.watch?.entries[0]?.h : s.mode) || 1;

// The map keeps its own camera while a compact screen shows one drawer at a time.
const mobile = matchMedia(
  "(max-width: 720px), (max-width: 960px) and (max-height: 540px), (pointer: coarse) and (max-width: 1024px) and (max-height: 600px)",
);
let drawer = "",
  mapOnly = false,
  ownFull = false,
  mapWidth = 0,
  mapHeight = 0;
function refreshDock() {
  const board = $(".board");
  if (!board) return;
  board.classList.toggle("compact", mobile.matches);
  board.classList.toggle("map-only", mobile.matches && mapOnly);
  board.dataset.drawer = mobile.matches ? drawer : "";
  board.classList.toggle("watching", watching());
  if (watching()) {
    renderWatchBar();
    return;
  }
  const t = s.q[0],
    concealed = !mode && turn() != view && !s.end;
  const waiting = human() && ["react", "evade", "support", "choice", "bid"].includes(t?.k);
  const picking = human() && t?.k === "play" && !hand;
  const prompt = s.end
    ? "終局結算"
    : concealed
      ? "換手中"
      : !human()
        ? "電腦推演中"
        : hand
          ? filter
            ? acts[filter] + " · 選擇目標"
            : C[hand].title
          : promptText(s);
  const amount = concealed || !view || s.end ? 0 : s.hand[view].length;
  const active = drawer === "actions",
    showHand = drawer === "cards";
  $(".dock").innerHTML =
    `<button data-do="actions" class="dock-actions${waiting ? " pending" : ""}" aria-expanded="${active}" aria-controls="orders">
 <strong>${icon("log")}${active ? "收起" : "操作"}</strong><span class="phase" aria-live="polite">${s.end ? "" : dot(turn())}${chosen && !concealed && !s.end ? name(chosen) + " · " : ""}${prompt}</span></button>
 <button data-do="cards" aria-expanded="${showHand}" aria-controls="cards" class="dock-cards${picking ? " ready" : ""}" ${concealed || s.end ? "disabled" : ""}>${icon("card")}${showHand ? "收起" : "手牌"} <b>${amount}</b></button>`;
}
function setDrawer(next) {
  if (!mobile.matches || !s) return;
  if (next) $(".officers")?.remove();
  drawer = next;
  refreshDock();
}
function toggleMapOnly(enabled) {
  mapOnly = enabled;
  drawer = "";
  $(".officers")?.remove();
  refreshDock();
  if (enabled && document.fullscreenEnabled && !document.fullscreenElement) {
    document.documentElement
      .requestFullscreen()
      .then(() => {
        ownFull = !!document.fullscreenElement;
        if (ownFull && !mapOnly) document.exitFullscreen().catch(() => {});
      })
      .catch(() => {});
  } else if (!enabled && ownFull && document.fullscreenElement) {
    document.exitFullscreen().catch(() => {});
  }
  if (fit) transform();
}
document.addEventListener("fullscreenchange", () => {
  if (!document.fullscreenElement && ownFull) {
    ownFull = false;
    if (mapOnly) toggleMapOnly(false);
  }
});
mobile.addEventListener("change", () => {
  if (!s) return;
  toggleMapOnly(false);
  transform();
});
document.addEventListener("keydown", (e) => {
  if (!s || dialog.open || e.key !== "Escape") return;
  if (mapOnly) toggleMapOnly(false);
  else setDrawer("");
});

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
  battleTimers.forEach(clearTimeout);
  battleTimers = [];
  dialog.close();
  dialog.innerHTML = "";
  if (panel == "paused" || panel == "battle" || panel == "aireveal") {
    paused = false;
    let prevPanel = panel;
    panel = "";
    if (prevPanel == "aireveal" && s?.report && latest < s.report.seq) {
      report(!watching());
      return;
    }
    if (prevPanel == "paused" || !watching()) schedule();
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
    [1, 2, 0, 3]
      .map((h) =>
        btn(
          "mode" + h,
          h === 3 ? "AI 觀戰" : h ? dot(h) + "執掌" + side[h] : icon("user") + "同機雙人",
          mode == h ? "sel" : "",
        ),
      )
      .join("") +
    "</div>" +
    btn("start", mode === 3 ? "開始觀戰" : "開始戰役", "primary") +
    '</div><div class="foot">' +
    (mode === 3
      ? "雙方由深思型 AI 指揮，按「下一步」逐點觀戰"
      : mode
        ? "單人對戰　·　" + side[3 - mode] + "由深思型 AI 指揮"
        : "雙人對戰　·　換手時隱藏手牌") +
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
    "<p>先選劇本，再選擇國府、中共、同機雙人或 AI 觀戰。觀戰時按「下一步」推進一次決策或最多 1 MP，點說明欄查看牌面與本步結果。遊戲自動記錄每一步，隨時可以離開。</p><p>兵力圖層顯示主官或部隊算子，圓形數字是全格兵力。疊邊代表還有其他將領，金色旗帶代表兵團。點算子展開全體將領，金框標出主官。兩指或滾輪可放大。全圖縮小時點一格可直接放大。手機點下方「操作」或「手牌」可展開，再點一次或碰觸地圖即可收起。選牌後會切至操作。右上角的四角圖示可隱藏工具列，再點即可返回。原圖可查看印刷版，兩側印刷表格僅供參照，實際數值以遊戲面板為準。</p>" +
      [
        "首回合可免費調動 4 SP。先點出發地，再點目的地，或選「完成調動」直接發牌。艦隊也可以維持原駐地。",
        "點下方手牌，選擇事件或行動。行動點（OC）至少等於主官星級才能啟動。使用敵方牌的行動點不會觸發敵方事件。",
        "點金色標示的地點行軍。遇敵會停下交戰。行軍中可花移動力（MP）修築工事、破軌，或留 1 SP 駐守插旗（共軍政委於農村／山林可免留兵紮根插旗）。",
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
              (a.end ? "已結束" : a.mode === 3 ? "AI 觀戰" : a.mode ? "玩家執掌" + side[a.mode] : "雙人")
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
  drawer = "";
  mapOnly = false;
  mapWidth = mapHeight = 0;
  lock = false;
  dialog.close();
  dialog.innerHTML = "";
  s = state;
  sc = s.sc;
  mode = s.mode;
  hand = filter = panel = "";
  origin = chosen = peek = 0;
  paused = false;
  view = watching() ? 0 : mode;
  latest = s.report?.seq || 0;
  latestAI = s.aiReveal?.seq || 0;
  layer = 0;
  tip = true;
  app.innerHTML =
    '<div class="board"><div class="bar"></div><div class="battlefield"><div class="map"><div class="world"><div class="terrain"></div><svg viewBox="0 0 9933 7016"></svg></div><div class="layers"></div><div class="maptools">' +
    btn("plus", "＋", "", "放大") +
    btn("minus", "−", "", "縮小") +
    btn("fit", "⊡", "", "全圖") +
    btn("focus", "◎", "", "定位") +
    '</div><div class="legend">' +
    [1, 2, ...(sc == 2 ? [3] : sc == 1 ? [4] : [])].map(lab).join("") +
    '</div></div><aside class="side" id="orders"></aside></div><div class="strip" id="cards"></div><nav class="dock" aria-label="戰局操作"></nav>' +
    btn("restore", icon("shrink"), "restore-map", "返回操作介面") +
    "</div>";
  persist();
  render();
  bindMap();
  focus((watching() && s.watch?.entries[0]?.at) || (sc == 1 ? 63 : sc == 2 ? 41 : 30));
  if (watching() && s.watch?.entries[0]?.from) followWatch(s.watch.entries[0]);
  schedule();
}
function transform() {
  const m = $(".map");
  if (!m) return;
  // Keep the same point at the center on rotation or when browser chrome changes height.
  if (!fit && mapWidth && mapHeight) {
    dx += (m.clientWidth - mapWidth) / 2;
    dy += (m.clientHeight - mapHeight) / 2;
  }
  mapWidth = m.clientWidth;
  mapHeight = m.clientHeight;
  if (fit) [dx, dy, zoom] = overview(m);
  if (!fit) {
    dx = Math.min(m.clientWidth * 0.3, Math.max(m.clientWidth * 0.7 - W * zoom, dx));
    dy = Math.min(m.clientHeight * 0.3, Math.max(m.clientHeight * 0.7 - H * zoom, dy));
  }
  viewport(m, dx, dy, zoom);
}
function focus(i, reset = true) {
  let m = $(".map");
  if (!m) return;
  fit = false;
  if (reset) zoom = m.clientWidth < 660 ? 0.68 : Math.max(0.56, Math.min(0.68, m.clientWidth / 1700));
  mapWidth = m.clientWidth;
  mapHeight = m.clientHeight;
  dx = mapWidth / 2 - x(i) * zoom;
  dy = m.clientHeight / 2 - y(i) * zoom;
  transform();
}
function scale(v, a, b) {
  let m = $(".map");
  a ??= m.clientWidth / 2;
  b ??= m.clientHeight / 2;
  let k = Math.max(Math.min(0.1, overview(m)[2]), Math.min(2.8, zoom * v));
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
    $(".officers")?.remove();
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
    if (drawer) setDrawer("");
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
    fit = false;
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
      if (hit) return tapCity(+hit.dataset.city);
      let r = m.getBoundingClientRect(),
        dist = (i) =>
          Math.hypot(x(i) * zoom + dx - e.clientX + r.left, y(i) * zoom + dy - e.clientY + r.top + 5),
        i = ids.reduce((a, b) => (dist(a) < dist(b) ? a : b));
      if (dist(i) < Math.max(19, 166 * zoom)) tapCity(i);
      else if (peek) {
        peek = 0;
        $(".city-peek")?.remove();
      }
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
const terrainPalette = {
  city: ["城市 +1", "#92bade", "#122c4e"],
  forest: ["森林 +1", "#9ac494", "#18441c"],
  mountain: ["高山 +2", "#c0aa90", "#44301c"],
  island: ["海島 +2", "#84c2d2", "#0e425a"],
  rural: ["農村 · 游擊", "#ecb084", "#6c2a10"],
  plain: ["平原", "#f5f2e9", "#66563f"],
};
function counterNode(i, g) {
  const b = s.b[i],
    n = sp(s, i),
    [tile, unit] = unitCounter(b);
  const title = g ? L[g].name : unit;
  const gf = g ? face(s, g) : null;
  const art = g
    ? `<image class="commander" x="-92" y="-70" width="106" height="106" href="${portrait(g, s.flip[g])}"/>`
    : `<use class="troops" x="-90" y="-68" width="104" height="104" href="#unit-${tile}"/>`;
  const len = Array.from(title).length;
  return `<g class="force">
    ${b.l.length > 1 ? '<rect class="stack-edge" x="-98" y="-70" width="100" height="106" rx="6"/><rect class="stack-edge" x="-95" y="-70" width="100" height="106" rx="5"/>' : ""}
    ${art}
    ${b.a ? '<path stroke="#614512" stroke-width="2" fill="#ffd575" d="M-98 -73h14v28l-7 -6-7 6z"/>' : ""}
    <text class="caption" x="56" y="${gf ? "14" : "29"}" ${len > 2 ? 'textLength="78" lengthAdjust="spacingAndGlyphs"' : ""}>${title}</text>
    ${gf ? `<rect class="gstat-bg" x="18" y="19" width="76" height="24" rx="5"/><text class="gstat" x="56" y="37">★${gf.S} ${gf.AD}</text>` : ""}
    <g class="total" transform="translate(57 -39)">
      <rect x="-34" y="-31" width="68" height="62" rx="31"/>
      <text class="count" y="14" ${n > 9 ? 'textLength="50" lengthAdjust="spacingAndGlyphs"' : ""}>${n}</text>
    </g>
  </g>`;
}
// The printed "1" belongs to the individual piece, not to a whole stack.
const troopSymbols = [
  [141, "#d4e4f8", "#c2d2e6"],
  [177, "#e4e5e2", "#d2d3d0"],
  [205, "#f8e0da", "#e6cec8"],
  [235, "#f4984a", "#d66822"],
  [243, "#f6eac2", "#e4d8b0"],
]
  .map(
    ([tile, body, ground]) =>
      `<symbol id="unit-${tile}" viewBox="0 0 120 120">
    <image href="art/a1/unit-${tile}.webp" width="120" height="120"/>
    <path fill="${body}" d="${tile == 235 ? "M7 49h24v39H7z" : "M7 63h25v31H7z"}"/>
    <path fill="${ground}" d="${tile == 235 ? "M7 88h24v6H7z" : "M7 94h25v18H7z"}"/>
  </symbol>`,
  )
  .join("");

function mapDraw() {
  let h = turn(),
    a = supply(s, h),
    opts = filtered(),
    targets = new Set(human() ? opts.map(dest).filter(Boolean) : []);
  const original = layer === 6;
  let roads = original
    ? ""
    : M.edges
        .map(({ from: i, to: j, type: k }) => {
          const cut = s.cut[edge(i, j)],
            active = chosen && (i === chosen || j === chosen);
          if (!cut && !active && !(layer === 3 && k.includes("rail"))) return "";
          return route(
            i,
            j,
            cut
              ? 'stroke="#a82a1d" stroke-width="14" stroke-dasharray="16 9"'
              : active
                ? 'stroke="#e68914" opacity=".82" stroke-width="12"'
                : 'stroke="#165e79" stroke-width="13" opacity=".65"',
            k === "sea",
          );
        })
        .join("");
  const trace = watching() && s.watch?.entries[0];
  if (!original && trace?.from && trace.at && trace.from !== trace.at) {
    roads += route(
      trace.from,
      trace.at,
      'class="watch-route" stroke="#aa351d" stroke-width="13" ' +
        (s.watch.pending ? 'stroke-dasharray="21 10" ' : "") +
        'marker-end="url(#arrow)"',
    );
  }
  if (layer === 5)
    roads += M.meta.ija_advance_axes
      .map((v) =>
        v.nodes
          .slice(1)
          .map((i, j) =>
            route(
              v.nodes[j],
              i,
              v.kind === "main"
                ? 'stroke="#b3391a" stroke-width="11" marker-end="url(#arrow)"'
                : 'stroke="#c96a1c" stroke-width="8" stroke-dasharray="18 9" marker-end="url(#arrow)"',
            ),
          )
          .join(""),
      )
      .join("");
  const pcFlagFill = ["", "#1e64b4", "#c62828", "#d49a1a", "#5c646b", "#71665d"];
  const nodes = ids
    .map((i) => {
      const pt = N[i],
        b = s.b[i],
        n = sp(s, i),
        v = pc(s, i),
        g = E.boss(s, b),
        ft = s.fort[i] || 0,
        fl = s.f[i] || 0;
      const [terrain, band, ink] = terrainPalette[pt.terrain];
      const mark =
        layer === 1
          ? P[area(i)].code
          : layer === 2
            ? a.has(i)
              ? "補"
              : "斷"
            : layer === 4
              ? ["反", "割", "附", "義"][s.stance[Z(i)] + 1]
              : n || "";
      const label = [
        pt.name,
        terrain,
        side[v],
        fl ? "插" + side[fl] + "旗" : "",
        ft ? (ft >= 2 ? "堅固要塞 +2" : "野戰工事 +1") : "",
        s.spy[i] ? "地下黨潛伏" : "",
        g ? L[g].name : "",
        b.l.length > 1 ? "另有" + (b.l.length - 1) + "名將領" : "",
        n + " 兵力",
      ]
        .filter(Boolean)
        .join(" ");
      const army = layer === 0 && n;
      const main = army
        ? counterNode(i, g)
        : mark
          ? `<rect class="layer-field" x="-68" y="-56" width="136" height="78" rx="12"/><text class="layer-value" y="1">${mark}</text>`
          : v && !fl
            ? `<circle class="control" cx="72" cy="12" r="15"/>`
            : "";
      const pcFlagSvg = fl
        ? `<g class="pc-flag f${fl}" transform="translate(92 70)">
            <circle class="pc-flag-bg" r="26" fill="#101d1a" stroke="#fff6db" stroke-width="4"/>
            <line x1="-10" y1="-15" x2="-10" y2="17" stroke="#fff6db" stroke-width="4.5" stroke-linecap="round"/>
            <path d="M-8 -14 L16 -6 L-8 3 Z" fill="${pcFlagFill[fl]}" stroke="#fff6db" stroke-width="2.5" stroke-linejoin="round"/>
          </g>`
        : "";
      const fortSvg = ft
        ? `<g class="fort-badge lv${ft}" transform="translate(-80 72)">
            <path class="fort-wall" d="M-34 -20 h12 v9 h8 v-9 h14 v9 h8 v-9 h12 v44 h-54 Z"/>
            <text class="fort-txt" x="-7" y="15">${ft >= 2 ? "塞+2" : "堡+1"}</text>
          </g>`
        : "";
      const spySvg = s.spy[i]
        ? `<g class="spy-badge" transform="translate(0 -104)">
            <circle r="22" fill="#7d1414" stroke="#ffe19e" stroke-width="3.5"/>
            <text y="8">密</text>
          </g>`
        : "";
      return `<g data-city="${i}" class="node s${v}${fl ? " flagged" : ""}${ft ? " fortified fort" + ft : ""}${army ? " army" : ""}${!original && targets.has(i) ? " legal" : ""}${!original && (chosen || trace?.at) === i ? " selected" : ""}" transform="translate(${x(i)} ${y(i)})" aria-label="${label}">
      <title>${label}</title>
      ${!original && ft ? `<rect class="fort-frame" x="-104" y="-104" width="208" height="208" rx="10"/>` : ""}
      ${!original && fl ? `<rect class="flag-frame" x="-107" y="-107" width="214" height="214" rx="8" stroke="${pcFlagFill[fl]}"/>` : ""}
      <rect class="active-edge" x="-109" y="-109" width="218" height="218"/>
      ${
        original
          ? ""
          : `<g class="terrain-tag" data-type="${pt.terrain}"><rect fill="${band}" x="-92" y="45" width="184" height="50"/><text fill="${ink}" y="81">${terrain}</text></g>
        ${main}
        ${n ? `<g class="mini-force"><rect x="-78" y="-74" width="156" height="115" rx="25"/><text y="18">${n}</text></g>` : ""}
        ${fortSvg}
        ${pcFlagSvg}
        ${spySvg}`
      }
    </g>`;
    })
    .join("");
  $(".world > svg").innerHTML =
    '<defs><marker id="arrow" markerWidth="4" markerHeight="4" refX="4" refY="2" orient="auto"><path d="M0 0L4 2L0 4" fill="#ad461e"/></marker>' +
    troopSymbols +
    "</defs>" +
    roads +
    nodes;
  $(".officers")?.remove();
  $(".city-peek")?.remove();
  if (peek && !drawer) showCityPeek(peek);
  else if (!mapOnly && !drawer && !layer && chosen && s.b[chosen].l.length > 1) showOfficers(chosen);
  $(".layers").innerHTML = [
    "兵力",
    "省控",
    "補給",
    "鐵路",
    sc == 1 ? "軍閥" : "",
    sc == 2 ? "日軍軸線" : "",
    "原圖",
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
  if (mobile.matches) {
    const rect = map.getBoundingClientRect(),
      mtop = $(".layers").getBoundingClientRect().bottom - rect.top + 7,
      bottom = rect.bottom - $(".dock").getBoundingClientRect().top + 7;
    row.style.maxWidth = Math.max(130, map.clientWidth - 86) + "px";
    if (y(i) * zoom + dy > (mtop + map.clientHeight - bottom) / 2) row.style.top = mtop + "px";
    else row.style.bottom = bottom + "px";
    return;
  }
  row.style.maxWidth = map.clientWidth - 76 + "px";
  row.style.bottom = $(".battlefield").clientHeight - map.clientHeight + 8 + "px";
  if (y(i) * zoom + dy > map.clientHeight - 172 && map.clientHeight >= 320) {
    if (map.clientHeight >= 385) row.style.maxWidth = map.clientWidth - 18 + "px";
    row.style.top = "49px";
    row.style.bottom = "auto";
  }
}
function showCityPeek(i) {
  const n = N[i],
    b = s.b[i],
    h = pc(s, i),
    g = E.boss(s, b),
    total = sp(s, i),
    ft = s.fort[i] || 0,
    fl = s.f[i] || 0,
    sup = supply(s, h || turn()).has(i),
    map = $(".map");
  if (!n || !map) return;
  const terrName = terrainPalette[n.terrain][0];
  const pills = [];
  if (fl) pills.push(`<span class="cp-pill cp-flag s${fl}">⚑ ${side[fl]}插旗</span>`);
  if (ft) pills.push(`<span class="cp-pill cp-fort">${ft >= 2 ? "堅固要塞 防+2" : "野戰工事 防+1"}</span>`);
  if (s.spy[i]) pills.push(`<span class="cp-pill cp-spy">密 · 地下黨</span>`);
  if (n.port) pills.push(`<span class="cp-pill">海港</span>`);
  if (n.yangtze_port) pills.push(`<span class="cp-pill">江港</span>`);
  if (n.airport) pills.push(`<span class="cp-pill">機場</span>`);
  if (n.rail_hub) pills.push(`<span class="cp-pill">鐵路樞紐</span>`);
  if (n.base_area) pills.push(`<span class="cp-pill">★ 根據地</span>`);
  const kmtFix = M.meta.kmt_fixed_reinforcements[String(i)];
  if (kmtFix) pills.push(`<span class="cp-pill cp-kmt">國府固定 +${kmtFix}</span>`);
  else if (M.meta.kmt_warlord_reinforcements[String(i)]) pills.push(`<span class="cp-pill">省會 +1 灰</span>`);
  else if (n.resource_value >= 2) pills.push(`<span class="cp-pill">資源 ${n.resource_value}</span>`);

  const troops = [];
  if (b.a) troops.push(b.s == 3 ? `第 ${b.a} 方面軍` : `第 ${b.a} 兵團`);
  if (b.n) troops.push(`${b.s == 3 ? "日軍" : b.s == 2 ? "紅軍" : "中央軍"} ${b.n}`);
  if (b.g) troops.push(`${b.s == 5 ? "受降軍" : "地方軍"} ${b.g}`);
  if (b.u) troops.push(`游擊隊 ${b.u}`);
  if (b.e) troops.push(b.e > 0 ? "精銳" : "精銳耗損");

  const leaders = g
    ? [g, ...b.l.filter((id) => id !== g)]
        .map((id) => {
          const gf = face(s, id);
          return btn(
            "general:" + id,
            `<img src="${portrait(id, s.flip[id])}" alt=""><div><b>${L[id].name}${id === g ? "（主官）" : ""}</b><small>★${gf.S} · 資歷 ${gf.P} · 攻防 ${gf.AD}${gf.tag ? " · [" + gf.tag + "]" : ""}</small></div>`,
            "cp-gen" + (id === g ? " chief" : ""),
            L[id].name + " 詳情",
          );
        })
        .join("")
    : "";

  const legalHere = !watching() && human() ? filtered().filter((a) => dest(a) === i) : [];
  const row = document.createElement("section");
  row.className = "city-peek";
  row.setAttribute("aria-label", n.name + " 地點詳情");
  row.innerHTML =
    `<div class="cp-head">` +
    `<div class="cp-title"><strong>${n.name}</strong><span class="cp-sub">${P[area(i)].code} · ${terrName}</span>` +
    `<span class="cp-sup ${sup ? "ok" : "oos"}">${sup ? "補給正常" : "斷補"}</span></div>` +
    `<div class="cp-acts">${btn("zoomCity:" + i, "放大", "cp-zoom", "放大檢視此地")}${btn("hidePeek", "×", "cp-close", "關閉")}</div></div>` +
    (pills.length ? `<div class="cp-pills">${pills.join("")}</div>` : "") +
    `<div class="cp-force">${total ? `<b>${side[b.s || h]} 總兵力 ${total} SP</b>` + (troops.length ? `<span>${troops.join(" · ")}</span>` : "") : `<span class="muted">${h ? side[h] + "控制 · " : "無駐軍 · "}目前無兵力</span>`}</div>` +
    (leaders ? `<div class="cp-gens">${leaders}</div>` : "") +
    (legalHere.length && mobile.matches
      ? `<div class="cp-footer">${btn("openCityActions", "查看此地可執行行動（" + legalHere.length + "）", "primary wide")}</div>`
      : "");
  map.after(row);
  if (mobile.matches) {
    const rect = map.getBoundingClientRect();
    const dock = $(".dock");
    if (!mapOnly && dock && dock.offsetHeight) {
      row.style.bottom = Math.max(10, rect.bottom - dock.getBoundingClientRect().top + 8) + "px";
    } else {
      row.style.bottom = "12px";
    }
  }
}
function tapCity(i) {
  if (zoom < 0.27) {
    focus(i);
    if (mobile.matches || watching() || mapOnly) {
      peek = i;
      $(".city-peek")?.remove();
      showCityPeek(i);
    }
    return;
  }
  if (mapOnly) {
    peek = i;
    focus(i, false);
    $(".city-peek")?.remove();
    showCityPeek(i);
    return;
  }
  if (mobile.matches || watching()) peek = i;
  select(i);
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
    (b.a ? (b.s == 3 ? "第 " + b.a + " 方面軍　" : "第 " + b.a + " 兵團　") : "") +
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
function watchHeader(e) {
  return e
    ? dot(e.h) +
        side[e.h] +
        " AI　" +
        (e.card
          ? (e.owner !== e.h ? "回應" + side[e.owner] + " " : "") + e.card + " " + C[e.card].title
          : "第 " + e.turn + " 回合 · 第 " + e.round + " 輪")
    : "AI 觀戰 · 雙方就位";
}
function watchHistory() {
  return (
    "<h3>觀戰紀錄 · 最近 30 步</h3>" +
    (s.watch?.entries || [])
      .map(
        (e) =>
          '<div class="eventlog"><small>第 ' +
          e.step +
          " 步　" +
          watchHeader(e) +
          "</small><p>" +
          e.use +
          " " +
          e.action +
          "</p><strong>" +
          (e.mp || e.battle || "") +
          "</strong></div>",
      )
      .join("")
  );
}
function watchPrompt() {
  if (s.end) return (s.end.w ? side[s.end.w] + "勝利" : "和局") + " · " + s.end.reason;
  if (s.watch?.pending) return "繼續支付移動力，付清後結算";
  return side[turn()] + " AI · " + promptText(s);
}
function watchMiniCard(id, badge = "") {
  const c = C[id],
    v = c.side == "CCP" ? 2 : c.side == "KMT" ? 1 : 0;
  return btn(
    "show:" + id,
    '<img class="thumb" alt="" src="' +
      cardImg(id) +
      '"><span class="oc">' +
      (c.oc || "•") +
      "</span><b>" +
      c.title +
      "</b><small>" +
      id +
      (badge ? " · " + badge : E.forced(s, id) ? " · 強制" : "") +
      "</small>",
    "watch-mini s" + v,
  );
}
function watchLastPlayed(h) {
  return (s.watch?.entries || []).find(
    (e) => e.card && e.h === h && !e.use.endsWith("後續行動") && C[e.card],
  );
}
function watchHandsPanel() {
  const cur = s.watch?.entries[0];
  const last1 = watchLastPlayed(1),
    last2 = watchLastPlayed(2);
  const playedItems = [];
  if (cur?.card && C[cur.card]) {
    playedItems.push(
      '<div class="watch-played-item"><small>' +
        dot(cur.owner || cur.h) +
        "當前作用牌（" +
        cur.use +
        "）</small>" +
        watchMiniCard(cur.card, cur.use.replace(/.* · /, "")) +
        "</div>",
    );
  }
  for (const [h, lp] of [
    [1, last1],
    [2, last2],
  ]) {
    if (lp && lp.card !== cur?.card) {
      playedItems.push(
        '<div class="watch-played-item"><small>' +
          dot(h) +
          side[h] +
          "剛打出（第 " +
          lp.step +
          " 步）</small>" +
          watchMiniCard(lp.card, lp.use) +
          "</div>",
      );
    }
  }
  const rows = [1, 2]
    .map((h) => {
      const cards = s.hand[h] || [],
        active = !s.end && turn() === h;
      return (
        '<div class="watch-hand-row' +
        (active ? " active" : "") +
        '"><div class="watch-hand-head">' +
        dot(h) +
        "<strong>" +
        side[h] +
        "手牌</strong><span>" +
        cards.length +
        " 張" +
        (active ? " · 行動中" : "") +
        '</span></div><div class="watch-hand-cards">' +
        (cards.length ? cards.map((id) => watchMiniCard(id)).join("") : "<small>本輪無手牌</small>") +
        "</div></div>"
      );
    })
    .join("");
  return (
    '<div class="watch-hands">' +
    (playedItems.length ? '<div class="watch-played-row">' + playedItems.join("") + "</div>" : "") +
    rows +
    '<div class="watch-deck-meta"><small>主牌庫餘 ' +
    s.deck.length +
    " 張 · 棄牌堆 " +
    s.discard.length +
    " 張（點任一張牌可放大檢視）</small></div></div>"
  );
}
function renderWatchBar() {
  const e = s.watch?.entries[0],
    compact = mobile.matches,
    showCards = drawer === "cards";
  const title = e ? watchHeader(e) : "AI 觀戰 · 按下一步開始";
  const summary = e
    ? (e.use && !e.mp && !e.use.endsWith("後續行動") ? e.use + " · " : "") + e.action
    : watchPrompt();
  const note =
    (e?.auto && C[e.auto] ? "翻開 " + e.auto + " " + C[e.auto].title + (e.battle ? " · " + e.battle : "") : "") ||
    e?.mp ||
    e?.battle ||
    (s.end ? watchPrompt() : e ? "接著　" + watchPrompt() : "雙方使用深思型 AI");
  const trigger = compact ? "button" : "div";
  const playedThumb =
    !compact && e?.card && C[e.card]
      ? btn(
          "show:" + e.card,
          '<img alt="" src="' + cardImg(e.card) + '"><span>' + e.card + "</span>",
          "watch-strip-card",
        )
      : "";
  const info =
    "<" +
    trigger +
    ' class="watch-brief" ' +
    (compact
      ? 'data-do="actions" aria-controls="orders" aria-expanded="' + (drawer === "actions") + '"'
      : "") +
    "><strong>" +
    (compact ? '<b class="watch-label">' + (drawer === "actions" ? "收起" : "說明") + "</b>" : "") +
    title +
    "</strong><span>" +
    summary +
    "</span><small>" +
    (compact && e?.mp ? note.replace("本步 ", "").replaceAll("　", " ") : note) +
    "</small></" +
    trigger +
    ">";
  const handsBtn = compact
    ? '<button data-do="cards" class="watch-cards-btn' +
      (showCards ? " active" : "") +
      '" aria-expanded="' +
      showCards +
      '" aria-controls="cards">' +
      icon("card") +
      "<span>" +
      (showCards ? "收起" : "手牌") +
      "</span><small>藍" +
      s.hand[1].length +
      "·紅" +
      s.hand[2].length +
      "</small></button>"
    : "";
  const next = s.end
    ? btn("status", "結算", "primary watch-next")
    : '<button data-do="next" class="primary watch-next" ' +
      (busy ? 'disabled aria-busy="true"' : "") +
      ">" +
      (busy ? "推演中…" : "下一步") +
      "</button>";
  if (compact) {
    $(".dock").innerHTML = info + handsBtn + next;
    $(".strip").innerHTML = watchHandsPanel();
  } else {
    $(".dock").innerHTML = "";
    $(".strip").innerHTML =
      '<div class="watch-desktop-hands">' +
      [1, 2]
        .map(
          (h) =>
            '<div class="watch-strip-side' +
            (!s.end && turn() === h ? " active" : "") +
            '"><span class="watch-strip-tag">' +
            dot(h) +
            side[h] +
            " " +
            s.hand[h].length +
            '</span><div class="watch-hand-cards">' +
            (s.hand[h].length
              ? s.hand[h].map((id) => watchMiniCard(id)).join("")
              : "<small>無手牌</small>") +
            "</div></div>",
        )
        .join("") +
      '</div><div class="watch-desktop-ctl">' +
      playedThumb +
      info +
      next +
      "</div>";
  }
}
function watchExplanation() {
  const e = s.watch?.entries[0];
  const title =
    '<div class="banner between"><strong>AI 觀戰</strong><span>第 ' + (e?.step || 0) + " 步</span></div>";
  let body = '<div class="sideinner watch-text" aria-live="polite">';
  if (e) {
    body += "<small>第 " + e.turn + " 回合 · 第 " + e.round + " 輪　" + side[e.h] + " AI</small>";
    if (e.card)
      body += btn(
        "show:" + e.card,
        '<img alt="" src="' +
          cardImg(e.card) +
          '"><span>' +
          e.card +
          " " +
          C[e.card].title +
          "<strong>" +
          e.use +
          "</strong></span>",
        "watch-card",
      );
    body += '<p class="watch-action">' + e.action + "</p>";
    if (e.mp) body += '<strong class="watch-cost">' + e.mp + "</strong>";
    if (e.battle) body += btn("report", e.battle, "wide gold");
    if (e.auto) body += btn("show:" + e.auto, "自動翻開 " + e.auto + " " + C[e.auto].title, "wide");
    if (e.effects.length)
      body += '<div class="watch-effects">' + e.effects.map((v) => "<p>" + v + "</p>").join("") + "</div>";
  } else
    body +=
      "<h3>國府對中共</h3><p>按「下一步」讓 AI 執行一個完整行動。可隨時查看雙方手牌與剛打出的手牌，點任一牌面可放大檢視原牌。</p>";
  body += '<p class="watch-upcoming">' + (s.end ? "終局" : "接著") + "　" + watchPrompt() + "</p>";
  body += "<h3>雙方手牌與剛打出的牌</h3>" + watchHandsPanel();
  if (chosen) body += detail(chosen);
  if (s.end) body += btn("home", "回到主選單", "wide");
  if (e) body += watchHistory();
  return title + body + "</div>";
}
function followWatch(e) {
  if (!e?.at) return;
  const m = $(".map");
  const from = e.from || e.at;
  const spanX = (Math.abs(x(e.at) - x(from)) + 230) * zoom;
  const spanY = (Math.abs(y(e.at) - y(from)) + 230) * zoom;
  const top = mobile.matches ? $(".layers").getBoundingClientRect().bottom : 45;
  const bottom = mobile.matches ? $(".dock").getBoundingClientRect().top : m.clientHeight - 40;
  const right = mobile.matches ? m.clientWidth - 38 : m.clientWidth - 54;
  // Frame both pieces when possible. On long routes track departure until arrival.
  const both = spanX <= right && spanY <= bottom - top;
  const i = s.watch.pending ? from : e.at;
  dx = right / 2 - (both ? (x(e.at) + x(from)) / 2 : x(i)) * zoom;
  dy = (top + bottom) / 2 - (both ? (y(e.at) + y(from)) / 2 : y(i)) * zoom;
  transform();
}
function commitWatch(index) {
  const saved = E.saveGame(s);
  try {
    const e = watchStep(s, index);
    if (mapOnly) toggleMapOnly(false);
    chosen = 0;
    peek = 0;
    render();
    $(".side").scrollTop = 0;
    if (e.at && !fit) followWatch(e);
    persist();
    if (s.aiReveal && latestAI < s.aiReveal.seq && !dialog.open) showAiReveal(false);
    else if (s.report && latest < s.report.seq && !dialog.open) report();
  } catch (err) {
    console.error(err);
    s = E.loadGame(saved);
    render();
    toast("本步未完成，請重試");
  }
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
    btn("status", "戰況", "mobile-status", "戰況") +
    tool("log", "戰報") +
    tool("book", "規則書") +
    tool("save", "存檔") +
    btn("wideMap", icon("expand"), "wide-map", "全螢幕地圖") +
    "</div>";
  if (watching()) {
    $(".side").innerHTML = watchExplanation();
    refreshDock();
    mapDraw();
    transform();
    return;
  }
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
  refreshDock();
  mapDraw();
  transform();
}
function unitArt(h, guerrilla, gray) {
  let tile = h == 3 ? 243 : h == 4 || (h == 1 && gray) ? 177 : h == 2 ? (guerrilla ? 235 : 205) : 141;
  return "art/a1/unit-" + tile + ".webp";
}
function fmtDrm(v) {
  return (v >= 0 ? "+" : "−") + Math.abs(v);
}
function showAiReveal(resumeAfter = false) {
  let r = s.aiReveal;
  if (!r || !C[r.id]) return;
  latestAI = r.seq;
  panel = "aireveal";
  let c = C[r.id];
  if (r.at && !fit) focus(r.at, false);
  const gensHtml = r.leaders?.length
    ? '<div class="airev-gens">' +
      r.leaders
        .map(
          (id) =>
            '<div class="airev-gen"><img src="' +
            portrait(id, s.flip[id]) +
            '" alt=""><span><b>' +
            L[id].name +
            "</b><small>★" +
            face(s, id).S +
            " · 資歷 " +
            face(s, id).P +
            " · " +
            face(s, id).AD +
            "</small></span></div>",
        )
        .join("") +
      "</div>"
    : "";
  const isWarlord = r.h === 4;
  const cardBody = isWarlord
    ? ["割據", "反蔣", "附蔣", "備援"]
        .map(
          (x, i) =>
            "<strong>" + x + "</strong>：" + [c.neutral_act, c.anti_chiang, c.pro_chiang, c.fallback][i],
        )
        .filter((x) => !x.endsWith("undefined"))
        .join("<br>")
    : c.text || "";
  modal(
    (isWarlord ? "軍閥翻牌 · " : "日軍翻牌 · ") + r.id + " " + c.title,
    '<div class="airev-wrap">' +
      '<div class="airev-tag">' +
      dot(r.h || 3) +
      "<span>第 " +
      r.turn +
      " 回合 · 第 " +
      r.round +
      " 輪末（本輪出牌結束，翻開" +
      (isWarlord ? "軍閥風雲卡" : "日軍卡") +
      "）</span></div>" +
      '<div class="airev-main">' +
      '<img class="airev-card" src="' +
      cardImg(r.id) +
      '" alt="' +
      c.title +
      '">' +
      '<div class="airev-info">' +
      '<div class="airev-summary">' +
      r.summary +
      "</div>" +
      (r.army ? '<div class="airev-army">★ 日軍第 ' + r.army + " 方面軍編制</div>" : "") +
      gensHtml +
      '<p class="airev-text">' +
      cardBody +
      "</p>" +
      '<div class="airev-meta">' +
      (isWarlord
        ? "軍閥牌庫餘 " + s.ai.length + " 張（抽空重洗）"
        : "日軍牌庫餘 " + s.ai.length + " 張（抽空重洗） · 日軍將領杯餘 " + (s.cup?.[3]?.length || 0) + " 名") +
      "</div>" +
      "</div></div>" +
      btn("close", s.report && latest < s.report.seq ? "進入會戰" : "繼續", "primary wide") +
      "</div>",
  );
}
function report(resumeAfter = false) {
  let r = s.report;
  if (!r) return;
  latest = r.seq;
  battleTimers.forEach(clearTimeout);
  battleTimers = [];
  if (resumeAfter) panel = "battle";
  const scaleText = r.over
    ? "10:1 平原輾壓"
    : r.total >= 20
      ? "大型會戰"
      : r.total >= 6
        ? "中型戰鬥"
        : "小型戰鬥";
  const sides = [
    {
      role: "進攻方",
      cls: "att",
      h: r.h,
      boss: r.attBoss,
      flip: r.attFlip,
      sub: r.attSub || 0,
      sp: r.attSp ?? Math.max(1, r.total - (r.defSp || 1)),
      loss: r.al,
      drm: r.mods?.[0] ?? 0,
      dice: r.dice?.[0] || null,
      sum: r.A,
      won: r.winner === r.h,
      art: r.attBoss ? portrait(r.attBoss, r.attFlip) : unitArt(r.h, r.attGuerrilla, r.attGray),
      gName: r.attBoss ? L[r.attBoss].name : r.attGuerrilla ? "敵後游擊隊" : "無將領部隊",
    },
    {
      role: "防禦方",
      cls: "def",
      h: r.v,
      boss: r.defBoss,
      flip: r.defFlip,
      sub: r.defSub || 0,
      sp: r.defSp ?? Math.max(1, r.total - (r.attSp || 1)),
      loss: r.dl,
      drm: r.mods?.[1] ?? 0,
      dice: r.dice?.[1] || null,
      sum: r.B,
      won: r.winner === r.v,
      art: r.defBoss ? portrait(r.defBoss, r.defFlip) : unitArt(r.v, r.defGuerrilla, r.defGray),
      gName: r.defBoss ? L[r.defBoss].name : r.defGuerrilla ? "敵後游擊隊" : "無將領部隊",
    },
  ];
  const fighterCard = (u) =>
    '<div class="clash-unit ' +
    u.cls +
    " f" +
    u.h +
    (u.loss > 0 ? " has-loss" : "") +
    (u.won ? " is-win" : "") +
    '">' +
    '<div class="clash-role">' +
    lab(u.h) +
    " · " +
    u.role +
    "</div>" +
    '<div class="clash-avatar-wrap">' +
    '<img class="clash-avatar" alt="" src="' +
    u.art +
    '">' +
    (u.loss > 0 ? '<div class="clash-dmg" aria-label="傷亡 ' + u.loss + ' SP">−' + u.loss + "</div>" : "") +
    '<div class="clash-win-badge">勝</div>' +
    "</div>" +
    '<div class="clash-name">' +
    u.gName +
    (u.sub ? " <small>+" + u.sub + " 副將</small>" : "") +
    "</div>" +
    '<div class="clash-sp">兵力 <b>' +
    u.sp +
    " SP</b></div>" +
    "</div>";

  const diceBox = (u) =>
    '<div class="clash-res-side f' +
    u.h +
    (u.won ? " is-win" : "") +
    '">' +
    '<div class="clash-res-head">' +
    dot(u.h) +
    "<span>" +
    u.role +
    "</span>" +
    (u.won ? '<b class="clash-res-win">勝利</b>' : "") +
    "</div>" +
    (u.dice
      ? '<div class="clash-dice-row">' +
        '<span class="die-pip die-c' +
        u.h +
        '">' +
        u.dice[0] +
        '</span><span class="die-plus">+</span><span class="die-pip die-w">' +
        u.dice[1] +
        '</span><span class="die-eq">修正 ' +
        fmtDrm(u.drm) +
        " = <b>" +
        u.sum +
        "</b></span></div>"
      : '<div class="clash-dice-row"><span class="die-eq">10:1 直接輾壓（免擲骰）</span></div>') +
    '<div class="clash-loss-line">傷亡：' +
    (u.loss > 0 ? '<strong class="loss-num">−' + u.loss + " SP</strong>" : "<span>無傷亡（0 SP）</span>") +
    "</div></div>";

  modal(
    name(r.i) + "會戰",
    '<div class="clash-stage stage-faceoff" id="clashStage">' +
      '<div class="clash-arena">' +
      fighterCard(sides[0]) +
      '<div class="clash-mid"><div class="clash-vs">VS</div><div class="clash-spark"></div></div>' +
      fighterCard(sides[1]) +
      "</div>" +
      '<div class="clash-meta">' +
      '<div class="clash-scale"><strong>' +
      scaleText +
      "</strong><span>總參戰兵力 " +
      r.total +
      " SP</span></div>" +
      '<div class="clash-drm-bar">' +
      "<span>進攻方 DRM <b>" +
      fmtDrm(sides[0].drm) +
      "</b></span>" +
      "<span>防禦方 DRM <b>" +
      fmtDrm(sides[1].drm) +
      "</b></span>" +
      "</div></div>" +
      '<div class="clash-outcome">' +
      '<div class="clash-res-grid">' +
      diceBox(sides[0]) +
      diceBox(sides[1]) +
      "</div>" +
      '<div class="clash-verdict">' +
      dot(r.winner) +
      "<strong>" +
      side[r.winner] +
      "獲勝</strong>　｜　攻損 " +
      r.al +
      " SP · 守損 " +
      r.dl +
      " SP</div>" +
      (r.casualties?.length
        ? '<div class="clash-casualties">' +
          r.casualties
            .map(
              (c) =>
                '<span class="cas-badge ' +
                (c.kind === "killed" ? "cas-killed" : "cas-wounded") +
                '">' +
                dot(c.side) +
                (c.kind === "killed"
                  ? "☠ " + c.name + " 陣亡（雙6永久移出）"
                  : "🩹 " + c.name + " 負傷（" + (c.side === 3 ? "退回日軍杯" : "+2回合歸隊") + "）") +
                "</span>",
            )
            .join("") +
          "</div>"
        : "") +
      "</div>" +
      '<div class="clash-actions">' +
      btn("crt", "戰鬥表") +
      btn("close", "繼續", "primary wide") +
      "</div></div>",
  );
  const stage = $("#clashStage");
  if (!stage) return;
  battleTimers.push(
    setTimeout(() => {
      stage.classList.remove("stage-faceoff");
      stage.classList.add("stage-clash");
    }, 620),
    setTimeout(() => {
      stage.classList.add("stage-result");
    }, 1040),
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
      "</h3><p>政治 " +
      (s.pol ? (s.pol > 0 ? "紅" : "藍") + "+" + Math.abs(s.pol) : "中立") +
      (sc !== 1 ? "　通膨 " + s.inf : "") +
      "</p><p>" +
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
function schedule(step = false) {
  if (!s || paused || busy) return;
  if (watching() && !step) return;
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
  if (!watching() && s.aiReveal && latestAI < s.aiReveal.seq && !dialog.open) {
    showAiReveal(true);
    return;
  }
  if (!watching() && s.report && latest < s.report.seq && !dialog.open) {
    report(true);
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
  if (human()) return;
  if (watching() && s.watch?.pending) return commitWatch();
  busy = true;
  if (watching()) renderWatchBar();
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
      if (watching()) return commitWatch(a?.index);
      play(a);
    }, 180);
  };
  worker.onerror = (e) => {
    console.error(e);
    stop();
    if (watching()) {
      renderWatchBar();
      toast("運算中斷，請按下一步重試");
      return;
    }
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
  if (mapOnly && (s.end || human())) toggleMapOnly(false);
  drawer = "";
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
  if (k === "next") {
    if (!watching() || busy || s.end || dialog.open || paused || mapOnly) return;
    return schedule(true);
  }
  if (k === "wideMap" || k === "restore") return toggleMapOnly(k === "wideMap");
  if (k === "actions" || k === "cards") {
    peek = 0;
    $(".city-peek")?.remove();
    return setDrawer(drawer === k ? "" : k);
  }
  if (k === "openCityActions") {
    peek = 0;
    $(".city-peek")?.remove();
    return setDrawer("actions");
  }
  if (k === "hidePeek") {
    peek = 0;
    return $(".city-peek")?.remove();
  }
  if (cmd === "zoomCity" && N[n]) {
    let m = $(".map");
    if (m) {
      fit = false;
      zoom = Math.max(zoom < 1.15 ? 1.28 : Math.min(2.4, zoom * 1.35), 1.25);
      mapWidth = m.clientWidth;
      mapHeight = m.clientHeight;
      dx = mapWidth / 2 - x(n) * zoom;
      dy = mapHeight * 0.34 - y(n) * zoom;
      transform();
    }
    return;
  }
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
    if (watching()) renderWatchBar();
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
        (watching() ? watchHistory() + "<h3>戰役紀錄</h3>" : "") +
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
  if (k == "plus" || k == "minus") return scale(k == "plus" ? 1.38 : 0.72);
  if (k == "fit") {
    peek = 0;
    $(".city-peek")?.remove();
    $(".officers")?.remove();
    fit = true;
    return transform();
  }
  if (k == "focus")
    return focus(
      (watching() && s.watch?.entries[0]?.at) || s.bat?.i || s.q[0]?.i || chosen || s.cap[turn()] || 41,
    );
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
    if (mobile.matches) drawer = "actions";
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
    if (mobile.matches) drawer = "cards";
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
  if (![0, 1, 2, 3].includes(d.mode) || !Number.isInteger(d.initial) || d.history.length > 6000) return false;
  if (d.mode === 3) return verifyWatch(d);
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
