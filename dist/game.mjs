import * as E from "./engine.mjs";
import { watchStep, verifyWatch } from "./watch.mjs";
import { SIM_PROFILES, SIM_COUNTS, aggregateBatch, buildBatchJsonChunks } from "./sim.mjs";
import { W, H, x, y, route, viewport, overview, getTile, allTileKeys } from "./board.mjs";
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
    bolt: "M13 2L4 14h7l-1 8 10-13h-7l0-7z",
    updates: "M12 8v4l3 2M3.3 11a9 9 0 1 1 .7 4.2M3 4v7h7",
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
  artImg = (p) => "art/" + p + ".webp",
  bgImgs = ["terrain.jpg", "art/a1/overview.webp?v=600d"],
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
  thinkTimer = 0,
  battleTimers = [],
  busy = false,
  paused = false,
  lock = false,
  panel = "",
  latest = 0,
  latestAI = 0,
  fit = false,
  tip = true,
  preview = 0,
  simProfile = "fast",
  simCount = 10,
  simSeedInput = "",
  simWorker = null,
  simPool = [],
  simState = null,
  assetsReady = false,
  preloading = false,
  preloadSeq = 0;
const assetHold = new Map();
const simHistKey = "jsmx-sim-wins-v1";
function readSimHistory() {
  try {
    return JSON.parse(localStorage.getItem(simHistKey) || "{}");
  } catch {
    return {};
  }
}
function recordSimHistory(scenario, profile, winnerId) {
  try {
    const h = readSimHistory();
    const k = scenario + ":" + profile;
    const row = (h[k] ??= { kmt: 0, ccp: 0, ija: 0, draw: 0 });
    if (winnerId === 1) row.kmt++;
    else if (winnerId === 2) row.ccp++;
    else if (winnerId === 3) row.ija++;
    else row.draw++;
    localStorage.setItem(simHistKey, JSON.stringify(h));
  } catch {}
}
function clearSimHistory() {
  try {
    localStorage.removeItem(simHistKey);
  } catch {}
}
const simming = () => !!simState,
  watching = () => !simming() && s?.mode === 3,
  human = () => !simming() && !watching() && !s.end && (!s.mode || s.mode == s.q[0].h),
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
  board.classList.toggle("watching", watching() || simming());
  board.classList.toggle("simming", simming());
  if (simming()) {
    renderSimBar();
    return;
  }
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

function showAiThinking(h, delayMs = 0) {
  clearTimeout(thinkTimer);
  thinkTimer = 0;
  const open = () => {
    thinkTimer = 0;
    const el = $("#aiThinking");
    if (!el) return;
    el.innerHTML =
      '<div class="ai-thinking-box"><div class="ai-thinking-side">' +
      lab(h) +
      '</div><div class="ai-thinking-row"><span class="ai-thinking-text">AI思考中．．．</span><span class="ai-hourglass" aria-hidden="true"><svg viewBox="0 0 32 36" class="ai-hg-svg"><defs><clipPath id="hgTopClip"><polygon points="9.5,6.5 22.5,6.5 16,16.5"/></clipPath><clipPath id="hgBotClip"><polygon points="16,19.5 22.5,29.5 9.5,29.5"/></clipPath></defs><path class="ai-hg-glass" d="M8.5 5.5 H23.5 L17.3 18 L23.5 30.5 H8.5 L14.7 18 Z"/><rect class="ai-hg-sand-top" x="9" y="6.5" width="14" height="10.5" clip-path="url(#hgTopClip)"/><rect class="ai-hg-sand-bot" x="9" y="19.5" width="14" height="10.5" clip-path="url(#hgBotClip)"/><line class="ai-hg-stream" x1="16" y1="16.5" x2="16" y2="29.5"/><rect class="ai-hg-cap" x="5.5" y="2.5" width="21" height="3.2" rx="1.4"/><rect class="ai-hg-cap" x="5.5" y="30.3" width="21" height="3.2" rx="1.4"/></svg></span></div></div>';
    el.hidden = false;
  };
  if (delayMs > 0) thinkTimer = setTimeout(open, delayMs);
  else open();
}
function hideAiThinking() {
  clearTimeout(thinkTimer);
  thinkTimer = 0;
  const el = $("#aiThinking");
  if (el) {
    el.hidden = true;
    el.innerHTML = "";
  }
}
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
const CHANGELOG = [
  {
    ver: "v5.6.2",
    date: "2026-12-26",
    title: "新增 AI 思考中彈窗與五秒翻轉沙漏提示",
    badge: "最新",
    items: [
      "電腦進行戰略思考期間，畫面中央彈窗顯示「AI思考中．．．」並於文字末尾附帶每五秒自動翻轉一次的動態沙漏圖示。",
      "當 AI 完成推演並開始於戰場執行行動時立即自動取消彈窗，保持觀戰與對戰過程流暢不遮擋。",
    ],
  },
  {
    ver: "v5.6.1",
    date: "2026-12-26",
    title: "戰局啟動全圖案預載系統與 600 DPI 版圖圖磚記憶體快取",
    items: [
      "新增進入戰局前「全圖案完整預載」機制：點擊開始戰役、繼續對局、讀取存檔、電腦觀戰或快速模擬進入遊戲後，先完整載入全套 479 張美術資源（70 枚 600 DPI A1 戰略版圖圖磚與全景底圖、90 位將領正反雙面共 180 張肖像、210 張歷史與指令卡牌＋3 款牌背、部隊與雙面算子圖表），確認 100% 載入完成後才正式開始戰局與電腦行動。",
      "新增即時分類載入進度畫面：同步顯示總進度百分比、已載入張數與四大圖案分類即時進度，並將所有已載入圖磚常駐於記憶體圖磚池，消除平移縮放地圖、抽牌與開啟將領／會戰視窗時的圖片延遲或閃爍。",
    ],
  },
  {
    ver: "v5.6",
    date: "2026-12-26",
    title: "雙勢力獨立非對稱戰略 AI、劇本 II 抗戰三大漏洞修補與空海受降史實化",
    items: [
      "雙勢力獨立戰略 AI 架構（KMT 國家正規軍大腦 vs CCP 革命游擊／運動戰大腦）：徹底分離國、共雙方的盤面評估、事件卡價值與行動優先序，並由對稱共同隨機數（Paired CRN）MCTS 驅動。國府 AI 專注省控門檻投影、單卡多格插旗奪省、後方低損耗分駐（≤2–3 兵零損耗）、抗戰初期彈性遲滯與敢死隊時機、第 8 回合預留第 7 輪受降手牌及長江防線／遷台決策；中共 AI 專注農村山林根據地分散割據、敵後破襲日軍鐵路補給線、游擊整編與五大野戰軍運動殲敵。",
      "修補劇本 II 三大規則漏洞（零處觸發驗證通過）：① 修正上海／南京／武漢已由日軍佔領後增援或路過重複觸發「幽靈通膨」之錯誤（每城限首次由非日軍失陷時 +1 通膨）；② 新增 J30 前「抗日統一戰線防吃豆腐」保護（禁止和平踏入盟友旗格或未曾淪陷之盟友省控城／大後方，借道未淪陷無旗格不奪控，僅日佔淪陷格與關內交戰省根據地開放敵後游擊奪控）；③ 補齊 J30 前「關東軍滿洲封鎖」閉環（W34 限關內日佔區，投降前東北不領固定增援、不生游擊、不作抽將登場點且不提前翻省章）。",
      "抗戰外援史實化與 J30 空海受降（免改 210 張卡牌）：劇本 II 延安蘇援（2D6≥6 獲 +2 兵）限第 1–4 回合（1937–1940）；觸發 W01《太平洋戰爭*》後，國府昆明駝峰美援成功升級為 +2 藍軍。翻出 J30《日本無條件投降*》時國軍額外重置 +1 空軍，第 8 回合第 7 輪國軍執行空運（不受通膨停飛限制）、海運、河運可直接降落關內受降大城免戰接收並插藍旗！",
      "全三部曲 MCTS 對戰平衡驗證（330+ 局 0 錯誤）：劇本 I 十年內戰（國府 54.0%／中共 44.0%／和局 2.0%）、劇本 II 全面抗戰（平衡 MCTS 50.0% 比 50.0%，深思 MCTS 國府 46.7%／中共 50.0%／日軍 3.3%，平均勝利分 53.07 比 52.13）、劇本 III 國共決戰（國府 42%–48%／中共 52%–58%）。同步更新 v5.6 規則書、玩家幫助卡、離線單檔版與壓縮包。",
    ],
  },
  {
    ver: "v5.5",
    date: "2026-12-25",
    title: "劇本 III 國共決戰深度重調、第 10 回合「撤守台灣」特殊勝與全配件同步",
    items: [
      "劇本 III 深度平衡定案（對稱 MCTS 勝率收斂於 ~50%／50%，0 錯誤）：重製 C19《國民政府遷台與海峽防線*》為第 10 回合限定終局事件（正常洗入 72 張主牌庫，前 9 回合僅可當 3 行動點使用並入棄牌堆循環，避免前期刻意囤兵台灣；第 10 回合國府抽中持有時，可於任一出牌輪次或敵方行動中斷視窗隨時打出）。打出後陳誠與 3 藍軍駐台、艦隊移台，並可緊急自海港海運 3 藍（或機場空運 2 藍）與將領赴台；若同時滿足 ① 控台灣且島上藍軍 ≥8、② 蔣中正或陳誠在台且保有沿海艦隊、③ 國府意志 ≥25 且通膨 <5 級，即刻判定國府「撤守台灣 · 保全海峽防線」獲勝！",
      "印鈔 vs 通膨曲線與財政 AI 重設計：劇本 III 通膨 2 級保留暢通鐵路半價、3 級保留 2 隊空軍並取消鐵路半價與戰略空運，C07《金圓券徹底崩盤*》改為第 7 回合起且通膨 ≥4 強制觸發；修復國府 AI 財政決策，印鈔率由 33.4% 恢復至 ~82%（峰值通膨 ~3.3 級），重現印鈔擴軍與通膨失控的真實博弈。",
      "根除地下黨無標記刷起義漏洞：發動策反（rebel）須格內有地下黨標記，或屬斷補灰軍孤城（國府意志 <50 或紅軌 ≥+4）；每城每回合限策反 1 次、當回合已清剿城市禁止重複滲透；藍軍多於灰軍且藍 ≥3 時大成功改為灰軍倒戈開門而非蒸發整支中央軍兵團。",
      "兵力經濟、政治軌對稱與晚期事件校正：劇本 III 中共固定根據地增援設為中樞 +2、其餘至多 8 處各 +1（終局兵力收斂至 ~80–84）；政治軌達 ±3 以上採對稱結算（領先 +v、落後扣半進位）；長江艦隊起義與 C40 限定第 6 回合起、C38 北平起義限定第 5 回合起並強化 C12、C14、C16。",
      "全套配件同步：同步更新 7 張卡圖與 A4 列印 PDF、600 DPI A1 版圖圖磚（通膨軌與三部曲摘要）、v5.5 規則書與玩家幫助卡，以及單檔離線試玩版。",
    ],
  },
  {
    ver: "v5.4",
    date: "2026-12-25",
    title: "劇本 II 全面抗戰深度平衡、全套配件同步與電腦 AI 強化",
    items: [
      "劇本 II 平衡定案（50 局對稱 MCTS 勝率由國府 15%／中共 83% 調整至國府 50.0%／中共 48.0%／日軍 2.0%，均分 42.64 比 39.96，0 錯誤）：停用劇本 II 無效地下黨滲透／清剿（限劇本 III），全劇本戰略意志軌統一上限 120。",
      "抗戰增援與計分機制調整：劇本 II 中共固定根據地增援設為中樞 +2、其餘至多 6 處各 +1（劇本 I 維持 +4），正規紅軍兵力得分上限設為 +10（50 紅軍封頂）；J30 投降前國府控省意志損益折半（向上取整）。",
      "關東軍滿洲防線：劇本 II 開局增設哈爾濱 3 兵力、長春 2 兵力（不佔日軍抽盃將領），且在 J30 投降前國共禁依基本規則於東北戰區插旗（卡牌特例不限），抑制戰前空降東北。",
      "卡牌重整與觸發放寬：W16《戴笠軍統局情報》改為敵方行軍中斷卡（移動力 −2、國府意志 +2、檢視中共 2 張手牌）；W18、W20、W21 放寬對日戰鬥攔截戰區；W42 移除劇本 II 無效地下黨改補臨沂游擊 1 兵力；S25 地下黨選項限劇本 III。",
      "電腦 AI 與全配件同步：修正劇本 II 國府 AI 過度降通膨、無效清剿、敢死隊浪費與抗戰防崩盤權重，調整中共 AI 對封鎖東北評估；同步更新 6 張卡圖與 A4 列印 PDF、600 DPI A1 版圖圖磚、v5.4 規則書與幫助卡及離線單檔試玩版。",
    ],
  },
  {
    ver: "v5.3",
    date: "2026-12-25",
    title: "劇本 I 十年內戰深度平衡、全套配件同步與版圖座標修正",
    items: [
      "劇本 I 平衡重調（對稱 MCTS 勝率由 4% 提升至國府 54%／中共 44%）：回復軍閥翻牌節奏（T1–2 與 T6–10 每 2 輪翻 1 張、T3–5 每輪翻 1 張）；AI 軍閥戰鬥不推政治軌；［政委］額外推紅限對非軍閥 ≥6 兵力會戰勝且紅骰大於敵骰；地下黨滲透／清剿改為劇本 II／III 啟用。",
      "E42《西安事變*》改為僅中共持有時強制觸發，國府抽到可正常作 3 行動點。",
      "強化附蔣軍閥回饋：動搖值為 0 之附蔣戰區翻到一般軍閥牌（非 WA06／WA12／WA24 必行要餉卡）免要餉改免費補 +1 灰軍，並將同區空灰旗與空省會轉藍納入省控計數；粵桂、川滇、西北、湘系割據軍閥優先攔截紅軍。",
      "調整劇本 I 增援、遷都與終局判定：共軍固定增援中樞 +2、餘根據地每回合上限 +4（延安蘇援自 T5 起）；國府失都遷都 −12 意志；政治軌 ±3 起採對稱結算（領先 +v、落後扣半進位）；［忠烈］劇本 I 限 ≥6 兵力會戰且 +2 意志；第 10 回合先判國府「整合八省」（≥8 省、意志 ≥70、紅 <2 省），再判中共「突圍立根」（≥2 省或 ≥1 省且 ≥3 有補給根據地、正規紅 ≥14、意志 ≥60、紅 +3）。",
      "版圖座標修正與全配件同步：修正全圖 16 枚「控省」標記下移 134 px 偏移使其精準對齊虛線省控框，並調整回合軌「負傷將領歸隊」小卡位置避免遮擋盲抽人數；同步更新 210 張卡圖、600 DPI A1 版圖圖磚、v5.3 規則書、離線單檔版，以及本頁「版本更新說明」。",
    ],
  },
  {
    ver: "v5.2.6",
    date: "2026-12-25",
    title: "AI 快速模擬模式與 1／10／30／100 局並行分析",
    items: [
      "新增「快速模擬」模式：支援單局即時看盤與 10／30／100 局多核並行模擬，提供極速、平衡（輕量 MCTS）與深思（MCTS）三檔思考強度，並可指定隨機種子重現戰局。",
      "內建完整逐步記錄器：記錄雙方手牌、所有出牌選擇與 AI 候選評分、戰鬥明細與每步盤面變化，模擬結束提供統計總表與完整 JSON 匯出。",
    ],
  },
  {
    ver: "v5.2.5",
    date: "2026-12-25",
    title: "僅軍團可插旗鐵律與版圖算子極簡化",
    items: [
      "確立基礎規則「僅正規軍團（國軍兵團、共軍野戰軍、日軍方面軍、地方四大軍閥軍團）可插控制旗」；卡牌明文規則優先凌駕基礎規則。",
      "精簡地圖格算子呈現，僅顯示主官／兵種／XXXX 軍團標記與彩色兵力徽章，右側欄同步提供完整軍團與將領卡片。",
    ],
  },
  {
    ver: "v5.2.4",
    date: "2026-12-24",
    title: "全版圖動態軌條算子、四大軍閥軍團與國軍 AI v8",
    items: [
      "於版圖實時繪製所有動態軌條算子：政治局勢、通膨、戰略意志、回合與負傷歸隊、海空艦隊、地下黨、敢死隊，以及四大陣營軍團面板與待命 XXXX 軍團標記。",
      "新增劇本 II 日軍三大方面軍與劇本 I 地方四大軍閥軍團（奉／晉／馮／桂，上限 10 兵力）編制與副將擋刀規則。",
      "升級國軍電腦為 CRN 雙層搜尋 AI（Grandmaster v8），修正零步空轉與無效換兵。",
    ],
  },
  {
    ver: "v5.2.3",
    date: "2026-12-23",
    title: "全套 210 卡繁體中文術語統一與重製插畫同步",
    items: [
      "統一全套 210 張卡牌、600 DPI A1 版圖、規則書與網頁介面之繁體中文戰棋術語（行動點、移動力、兵力、意志、戰鬥修正等）。",
      "同步更新 180 張重製版主牌與日軍／軍閥卡面插畫及 3 款專屬牌背。",
    ],
  },
  {
    ver: "v5.2",
    date: "2026-12-23",
    title: "全面抗戰七大交錯進軍軸與最高統帥斬首即時勝",
    items: [
      "劇本 II 日軍推進路線擴充為 7 條交錯合流軸（涵蓋 7 個登陸點直叩西安與重慶），推進卡採雙線推進、登陸後立即沿對應軸推 1 格，遇分叉路口由玩家（或雙人奇偶輪流）決定走向。",
      "日軍初期（T1–3）享戰鬥 +2、中期（T4–5）+1、T6 起歸零；劇本 II 共同亡國底線改為日控 ≥9 省、重慶與西安同陷或雙方意志俱盡。",
      "新增全三部曲共通「斬首即時勝」：蔣中正或毛澤東於激戰陣亡永久移出，即判對方直接獲勝。",
      "統一全三部曲每回合手牌為 7 張；劇本 II 第 8 回合第 6 輪末固定翻出 J30《日本無條件投降*》並留第 7 輪搶城受降；新增日軍與軍閥翻牌專屬彈窗。",
    ],
  },
  {
    ver: "v5.0",
    date: "2026-12-23",
    title: "FTP 將領抽取杯、29+1 循環日軍牌組與 600 DPI 版圖",
    items: [
      "導入正統 FTP §10.61「將領抽取杯」盲抽登場，以及激戰（修正 ≥15）以「有色骰」直接判定將領陣亡／負傷與兵團副將擋刀規則。",
      "日軍牌組改為 J01–J29 全混洗循環每輪必翻 ＋ J30 固定壓軸，新增兩棲登陸戰與登陸失敗退回抽取杯機制。",
      "升級原生 600 DPI 版圖圖磚（2048px WebP、2.2× 放大），新增高對比控制旗、工事城垛、地下黨徽章、地點詳情檢視器與雙色骰動畫會戰視窗。",
      "電腦觀戰改為「一個完整行動＝一步」並顯示雙方手牌與近期出牌；修築工事調整為固定 3 移動力（S09 為 2 移動力）。",
    ],
  },
  {
    ver: "v0.5",
    date: "2026-12-22",
    title: "三部曲網頁試玩版首發與全規則合規基準",
    items: [
      "上線《江山與民心 1927–1949》三大劇本完整引擎（210 張牌、90 位雙面將領）、深思型電腦對戰、同機雙人與電腦觀戰模式。",
      "完成 P0＋P1 全規則合規修正、日軍海港補給與階段 5 統一損耗、歷史化插旗規則、單檔離線網頁版與 GitHub Pages 自動部屬。",
    ],
  },
];

function renderChangelogItems(expandAll = false) {
  return CHANGELOG.map(
    (entry, idx) =>
      '<details class="cl-item"' +
      (expandAll || idx === 0 ? " open" : "") +
      '><summary class="cl-sum"><span class="cl-ver">' +
      entry.ver +
      "</span>" +
      (entry.badge ? '<span class="cl-badge">' + entry.badge + "</span>" : "") +
      '<span class="cl-title">' +
      entry.title +
      '</span><span class="cl-date">' +
      entry.date +
      '</span></summary><ul class="cl-list">' +
      entry.items.map((it) => "<li>" + it + "</li>").join("") +
      "</ul></details>",
  ).join("");
}

function showChangelog() {
  modal(
    "版本更新說明 · 歷次更新紀錄",
    '<p class="cl-modal-intro">目前版本 <b>' +
      CHANGELOG[0].ver +
      "</b>（" +
      CHANGELOG[0].date +
      '），以下依時間倒序列出每次重要規則、AI、版圖與介面更新內容。</p><div class="cl-modal-list">' +
      renderChangelogItems(true) +
      "</div>",
  );
}

function lobby() {
  stop();
  simState = null;
  s = null;
  app.innerHTML =
    '<section class="lobby"><header><div class="flex brand">' +
    seal +
    '<span class="brandname">歷史戰棋</span><em>TRILOGY</em></div><div class="tools">' +
    tool("updates", "更新說明") +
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
              "抵禦日軍七大交錯軸進攻，保住抗戰大後方，並在日本投降時爭奪戰後主導權。",
              "在通膨與策反之間守住長江防線，或發動三大戰役，揮師渡江。",
            ][i] +
            "</p></div>",
          "campaign " + (i == sc ? "sel" : ""),
        ),
      )
      .join("") +
    '</div><div class="pick"><div class="modes">' +
    [1, 2, 0, 3, 4]
      .map((h) =>
        btn(
          "mode" + h,
          h === 4
            ? icon("bolt") + "快速模擬"
            : h === 3
              ? "電腦觀戰"
              : h
                ? dot(h) + "執掌" + side[h]
                : icon("user") + "同機雙人",
          mode == h ? "sel" : "",
        ),
      )
      .join("") +
    "</div>" +
    btn(
      "start",
      mode === 4
        ? simCount === 1
          ? "開始模擬 1 局"
          : "開始模擬 " + simCount + " 局"
        : mode === 3
          ? "開始觀戰"
          : "開始戰役",
      "primary",
    ) +
    "</div>" +
    (mode === 4
      ? '<div class="sim-setup">' +
        '<div class="sim-setup-row"><span class="sim-setup-label">模擬局數</span><div class="sim-count-btns">' +
        SIM_COUNTS.map((n) =>
          btn(
            "simCount:" + n,
            "<b>" + n + " 局</b><small>" + (n === 1 ? "即時看盤" : "多核並行") + "</small>",
            simCount === n ? "sel" : "",
          ),
        ).join("") +
        "</div></div>" +
        '<div class="sim-setup-row"><span class="sim-setup-label">電腦思考強度</span><div class="sim-prof-btns">' +
        Object.values(SIM_PROFILES)
          .map((p) =>
            btn(
              "simProf:" + p.id,
              "<b>" + p.label.split("（")[0] + "</b><small>" + p.label.replace(/^[^（]+/, "") + "</small>",
              simProfile === p.id ? "sel" : "",
            ),
          )
          .join("") +
        '</div></div><div class="sim-setup-row"><label class="sim-setup-label" for="simSeed">起始亂數種子</label><input id="simSeed" class="sim-seed-input" type="number" inputmode="numeric" placeholder="留空隨機生成（多局依序遞增種子，保證可重現）" value="' +
        simSeedInput +
        '"></div><div class="sim-setup-desc">' +
        SIM_PROFILES[simProfile].desc +
        " · 完整記錄每局每一步、雙方手牌、所有出牌選擇與電腦候選評分，對局結束提供完整 JSON 下載。</div></div>"
      : "") +
    '<div class="foot">' +
    (mode === 4
      ? "背景高速執行整局電腦對戰，完整輸出可分析 JSON，不覆寫目前自動存檔"
      : mode === 3
        ? "雙方由深思型電腦指揮，按「下一步」逐點觀戰"
        : mode
          ? "單人對戰　·　" + side[3 - mode] + "由深思型電腦指揮"
          : "雙人對戰　·　換手時隱藏手牌") +
    (mode === 4 ? "" : "　·　自動儲存進度") +
    '</div><section class="changelog" aria-label="版本更新說明"><div class="cl-head"><div class="cl-head-left"><span class="cl-heading">版本更新說明</span><span class="cl-cur">目前版本 ' +
    CHANGELOG[0].ver +
    '</span><span class="cl-sub">點選任一版本展開歷次更新內容</span></div>' +
    btn("updates", "展開全部更新日誌", "cl-all-btn") +
    '</div><div class="cl-body">' +
    renderChangelogItems(false) +
    "</div></section></div></section>";
  const seedEl = $("#simSeed");
  if (seedEl) {
    seedEl.oninput = (e) => {
      simSeedInput = e.target.value.replace(/[^\d]/g, "").slice(0, 10);
    };
  }
}
const intro = [
  "",
  "終局先判國府整合八省（≥8省含附蔣灰控、意志≥70且紅<2省），再判中共突圍立根（≥2省或≥1省且≥3有補給根據地、正規紅≥14、意志≥60且政治軌紅+3），否則比戰略總分。",
  "國共禁止直接互攻。若重慶與西安同陷、日控達九省或雙方意志俱盡，抗戰失敗。第八回合第六輪末日本投降，第七輪爭奪受降地。",
  "中共需折合十省並攻克南京或上海。國府可守住京滬漢其中兩城及七省，或以折合省數追平中共。注意通膨和灰軍動搖。",
];
function guide() {
  modal(
    "指揮官指南",
    "<p>先選劇本，再選擇國府、中共、同機雙人或電腦觀戰。觀戰時按「下一步」推進一次決策或最多 1 移動力，點說明欄查看牌面與本步結果。遊戲自動記錄每一步，隨時可以離開。</p><p>兵力圖層顯示主官或部隊算子，圓形數字是全格兵力。疊邊代表還有其他將領，金色旗帶代表兵團。點算子展開全體將領，金框標出主官。兩指或滾輪可放大。全圖縮小時點一格可直接放大。手機點下方「操作」或「手牌」可展開，再點一次或碰觸地圖即可收起。選牌後會切至操作。右上角的四角圖示可隱藏工具列，再點即可返回。原圖可查看印刷版，兩側印刷表格僅供參照，實際數值以遊戲面板為準。</p>" +
      [
        "首回合可免費調動 4 兵力。先點出發地，再點目的地，或選「完成調動」直接發牌。艦隊也可以維持原駐地。",
        "點下方手牌，選擇事件或行動。行動點至少等於主官星級才能啟動。使用敵方牌的行動點不會觸發敵方事件。",
        "點金色標示的地點行軍。遇敵會停下交戰。行軍中可花移動力修築工事、破軌，或留 1 兵駐守插旗（共軍政委於農村／山林可免留兵紮根插旗）。",
        "戰鬥前可攔截、撤退或派出支援。雙色骰總和加修正查表決定傷亡，色骰另決定政治局勢。",
        "回合末自動處理控制、戰略意志、損耗與勝負。點上方戰略數值查看各省控制與勝利目標。",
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
              (a.end ? "已結束" : a.mode === 3 ? "電腦觀戰" : a.mode ? "玩家執掌" + side[a.mode] : "雙人")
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
function buildAssetJobs() {
  const jobs = [];
  for (const u of bgImgs) jobs.push({ cat: 0, getUrl: () => u, decode: true });
  for (const k of allTileKeys()) jobs.push({ cat: 0, tileKey: k });
  for (const id of Object.keys(L)) {
    jobs.push({ cat: 1, getUrl: () => portrait(id, false) });
    jobs.push({ cat: 1, getUrl: () => portrait(id, true) });
  }
  for (const k of ["main", "ija", "warlord"]) jobs.push({ cat: 2, getUrl: () => artImg(k), decode: true });
  for (const id of Object.keys(C)) jobs.push({ cat: 2, getUrl: () => cardImg(id) });
  for (const [h, u, g] of [
    [1, 0, 0],
    [1, 0, 1],
    [2, 0, 0],
    [2, 1, 0],
    [3, 0, 0],
  ])
    jobs.push({ cat: 3, getUrl: () => unitArt(h, u, g), decode: true });
  for (const n of [1, 2, 3]) {
    jobs.push({ cat: 3, getUrl: () => artImg("counters-" + n + "-front") });
    jobs.push({ cat: 3, getUrl: () => artImg("counters-" + n + "-back") });
  }
  for (const i of [1, 2, 3]) jobs.push({ cat: 3, getUrl: () => artImg(String(i)) });
  return jobs;
}
function waitImageLoaded(img, url, eagerDecode = false) {
  return new Promise((resolve) => {
    let settled = false,
      retried = false,
      timer = setTimeout(() => finish(false), 12000);
    const finish = (ok) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      img.onload = img.onerror = null;
      if (ok && eagerDecode && typeof img.decode === "function" && img.naturalWidth > 0) {
        img
          .decode()
          .catch(() => {})
          .finally(() => resolve(true));
      } else resolve(ok);
    };
    if (img.src && img.complete) {
      if (img.naturalWidth > 0) return finish(true);
      if (!url.startsWith("blob:") && !url.startsWith("data:")) {
        retried = true;
        img.src = url + (url.includes("?") ? "&" : "?") + "r=1";
      } else return finish(false);
    }
    img.onload = () => finish(true);
    img.onerror = () => {
      if (!retried && !url.startsWith("blob:") && !url.startsWith("data:")) {
        retried = true;
        img.src = url + (url.includes("?") ? "&" : "?") + "r=1";
        return;
      }
      finish(false);
    };
    if (!img.src) img.src = url;
    if (img.complete && img.naturalWidth > 0) finish(true);
  });
}
function preloadAllAssets(targetSc, targetMode, onReady) {
  stop();
  simState = null;
  s = null;
  dialog.close();
  dialog.innerHTML = "";
  const seq = ++preloadSeq;
  preloading = true;
  const jobs = buildAssetJobs(),
    total = jobs.length,
    catNames = ["戰略版圖與地形", "雙面將領肖像", "歷史與指令卡牌", "部隊與雙面算子"],
    catTotals = [0, 0, 0, 0],
    catDone = [0, 0, 0, 0];
  for (const j of jobs) catTotals[j.cat]++;
  const modeLabel =
    targetMode === 4
      ? "快速模擬"
      : targetMode === 3
        ? "電腦觀戰"
        : targetMode
          ? "執掌" + side[targetMode]
          : "同機雙人";
  app.innerHTML =
    '<section class="preload-screen" aria-live="polite"><div class="preload-card"><div class="flex brand preload-brand">' +
    seal +
    '<span class="brandname">江山與民心</span><em>1927 — 1949</em></div>' +
    '<div class="preload-sub">' +
    ["", "劇本 I", "劇本 II", "劇本 III"][targetSc] +
    " · " +
    scenes[targetSc] +
    "（" +
    year(targetSc) +
    "）　｜　" +
    modeLabel +
    "</div>" +
    '<h2 class="preload-title">正在載入全部戰場圖案資源…</h2>' +
    '<p class="preload-hint">全部圖案載入完成後將自動開始進行遊戲</p>' +
    '<div class="preload-meter-head"><b id="preloadPct">0%</b><span id="preloadCount">0 / ' +
    total +
    " 張圖案</span></div>" +
    '<div class="preload-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i id="preloadFill" style="width:0%"></i></div>' +
    '<div class="preload-cats">' +
    catNames
      .map(
        (nm, idx) =>
          '<div class="preload-cat" id="preloadCat' +
          idx +
          '"><span>' +
          nm +
          '</span><b id="preloadCatNum' +
          idx +
          '">0 / ' +
          catTotals[idx] +
          "</b></div>",
      )
      .join("") +
    "</div>" +
    '<div class="preload-actions">' +
    btn("cancelLoad", "返回主選單") +
    "</div></div></section>";
  let done = 0,
    cursor = 0,
    rafId = 0;
  const paint = () => {
    rafId = 0;
    if (seq !== preloadSeq) return;
    const pct = total ? Math.floor((done * 100) / total) : 100;
    const pctEl = $("#preloadPct"),
      cntEl = $("#preloadCount"),
      fillEl = $("#preloadFill"),
      barEl = $(".preload-track");
    if (pctEl) pctEl.textContent = pct + "%";
    if (cntEl) cntEl.textContent = done + " / " + total + " 張圖案";
    if (fillEl) fillEl.style.width = pct + "%";
    if (barEl) barEl.setAttribute("aria-valuenow", String(pct));
    for (let i = 0; i < 4; i++) {
      const numEl = $("#preloadCatNum" + i),
        boxEl = $("#preloadCat" + i);
      if (numEl) numEl.textContent = catDone[i] + " / " + catTotals[i];
      if (boxEl) boxEl.classList.toggle("done", catDone[i] >= catTotals[i]);
    }
  };
  const schedulePaint = () => {
    if (!rafId && typeof requestAnimationFrame === "function") rafId = requestAnimationFrame(paint);
  };
  const nextFrame = () =>
    new Promise((r) => (typeof requestAnimationFrame === "function" ? requestAnimationFrame(() => r()) : setTimeout(r, 0)));
  (async () => {
    await nextFrame();
    if (seq !== preloadSeq) return;
    let sinceYield = 0;
    const workerRun = async () => {
      while (cursor < total && seq === preloadSeq) {
        const j = jobs[cursor++];
        if (j.tileKey) {
          const tile = getTile(j.tileKey);
          await waitImageLoaded(tile, tile.src, false);
          if (tile.naturalWidth > 0) tile.decoding = "sync";
        } else {
          const url = j.getUrl();
          let img = assetHold.get(url);
          if (!img) {
            img = new Image();
            img.decoding = "async";
            assetHold.set(url, img);
          }
          await waitImageLoaded(img, url, !!j.decode);
        }
        done++;
        catDone[j.cat]++;
        schedulePaint();
        if (++sinceYield >= 28) {
          sinceYield = 0;
          await nextFrame();
        }
      }
    };
    await Promise.all(Array.from({ length: 24 }, workerRun));
    if (seq !== preloadSeq) return;
    if (rafId && typeof cancelAnimationFrame === "function") cancelAnimationFrame(rafId);
    paint();
    assetsReady = true;
    preloading = false;
    await nextFrame();
    if (seq !== preloadSeq) return;
    onReady();
  })();
}
function start(state) {
  if (!assetsReady && typeof HTMLImageElement !== "undefined") {
    return preloadAllAssets(state.sc, state.mode, () => start(state));
  }
  preloading = false;
  stop();
  simState = null;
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
    dx = Math.min(m.clientWidth * 0.45, Math.max(m.clientWidth * 0.55 - W * zoom, dx));
    dy = Math.min(m.clientHeight * 0.45, Math.max(m.clientHeight * 0.55 - H * zoom, dy));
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
      const jump = document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-jump]");
      if (jump) {
        const jid = +jump.dataset.jump;
        if (jid) {
          focus(jid);
          select(jid);
        }
        return;
      }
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
function armyMeta(sc, h, aid) {
  if (h === 1) {
    const names =
      sc === 1
        ? ["", "第一集團軍", "第二集團軍", "第三集團軍", "第四集團軍", "第五集團軍", "第六集團軍"]
        : sc === 2
          ? ["", "第一戰區", "第三戰區", "第五戰區", "第九戰區", "第八戰區", "第四戰區"]
          : ["", "東北剿總", "徐州剿總", "華北剿總", "華中剿總", "西北長官", "第六兵團"];
    return {
      name: names[aid] || "第" + aid + "兵團",
      short: "國" + ["", "①", "②", "③", "④", "⑤", "⑥"][aid],
      cap: sc === 3 ? "15兵" : "12兵",
      fill: "#1d4f8c",
      dark: "#10305a",
      tint: "#ddeaf8",
    };
  }
  if (h === 2) {
    const names =
      sc === 1
        ? ["", "紅一方面軍", "紅四方面軍", "紅二方面軍", "紅軍兵團", "紅軍兵團"]
        : sc === 2
          ? ["", "八路軍", "新四軍", "共軍兵團", "共軍兵團", "共軍兵團"]
          : ["", "第一野戰軍", "第三野戰軍", "第二野戰軍", "第四野戰軍", "華北野戰軍"];
    return {
      name: names[aid] || "第" + aid + "軍團",
      short: "共" + ["", "①", "②", "③", "④", "⑤"][aid],
      cap: sc === 3 ? "15兵" : "10兵",
      fill: "#a92420",
      dark: "#6d1412",
      tint: "#fae0dc",
    };
  }
  if (h === 3) {
    const names = ["", "華北方面軍", "華中派遣軍", "華南方面軍"];
    return {
      name: names[aid] || "第" + aid + "方面軍",
      short: "日" + ["", "①", "②", "③"][aid],
      cap: "12兵",
      fill: "#a66c12",
      dark: "#694106",
      tint: "#fbf1d6",
    };
  }
  const names = ["", "奉系東北軍", "晉綏軍團", "西北軍團", "新桂系軍團"];
  return {
    name: names[aid] || "軍閥軍團",
    short: ["", "奉①", "晉②", "馮③", "桂④"][aid] || "閥" + aid,
    cap: "10兵",
    fill: "#505860",
    dark: "#2f353b",
    tint: "#e6e8ea",
  };
}
function troopParts(b) {
  const parts = [];
  if (b.n) {
    if (b.s === 1) parts.push({ short: "藍", label: "中央軍", n: b.n, fill: "#1d4f8c", stroke: "#dceeff" });
    else if (b.s === 2) parts.push({ short: "紅", label: "紅軍", n: b.n, fill: "#b02622", stroke: "#ffe0da" });
    else parts.push({ short: "日", label: "日軍", n: b.n, fill: "#a66c12", stroke: "#fff0bf" });
  }
  if (b.g) {
    if (b.s === 5) parts.push({ short: "降", label: "受降軍", n: b.g, fill: "#71665d", stroke: "#efe7dc" });
    else parts.push({ short: "灰", label: "地方灰軍", n: b.g, fill: "#525a62", stroke: "#e4e8ec" });
  }
  if (b.u) parts.push({ short: "游", label: "游擊隊", n: b.u, fill: "#cc5f14", stroke: "#ffe1bd" });
  return parts;
}
function troopBadgesSvg(b, total) {
  const parts = troopParts(b);
  if (parts.length <= 1) {
    const p = parts[0] || { fill: "#525a62", stroke: "#f3ecd8" };
    return `<g class="total single-sp" transform="translate(57 -22)">
      <circle r="34" fill="${p.fill}" stroke="${p.stroke}" stroke-width="4"/>
      <text class="count" y="15" ${total > 9 ? 'textLength="48" lengthAdjust="spacingAndGlyphs"' : ""}>${total}</text>
    </g>`;
  }
  const shown = parts.slice(0, 2);
  const ys = [-48, -4];
  return shown
    .map(
      (p, idx) => `<g class="sp-pill" transform="translate(57 ${ys[idx]})">
        <rect x="-37" y="-19" width="74" height="38" rx="19" fill="${p.fill}" stroke="${p.stroke}" stroke-width="3"/>
        <text y="9" font-size="24" font-weight="900" fill="#fffaf0">${p.short}${p.n}</text>
      </g>`,
    )
    .join("");
}
function counterNode(i, g) {
  const b = s.b[i],
    n = sp(s, i),
    [tile] = unitCounter(b);
  const spSvg = troopBadgesSvg(b, n);
  // 1. Deployed Army: Pure physical XXXX Army Marker Counter (left) + Troop Strength (right)!
  if (b.a > 0) {
    const am = armyMeta(s.sc, b.s, b.a);
    const kindLbl = b.s === 3 ? "方面軍" : "軍團";
    const botTxt = b.e > 0 ? (b.e === 1 ? "★精銳" : "精銳耗") : kindLbl;
    return `<g class="force army-marker">
      <rect x="-94" y="-74" width="110" height="110" rx="10" fill="${am.tint}" stroke="${am.fill}" stroke-width="5.5"/>
      <rect x="-92" y="-72" width="106" height="31" rx="6" fill="${am.fill}"/>
      <text class="army-title" x="-39" y="-50" ${am.name.length > 4 ? 'textLength="94" lengthAdjust="spacingAndGlyphs"' : ""}>${am.name}</text>
      <text class="army-xxxx" x="-39" y="-17">X X X X</text>
      <rect x="-85" y="-1" width="92" height="26" rx="6" fill="${am.dark}"/>
      <text x="-39" y="18" font-size="18" font-weight="900" fill="#ffe79e">${botTxt}</text>
      ${spSvg}
    </g>`;
  }
  // 2. Non-Army with Commander(s): Leader Counter (fanned stack + clean N將 badge below SP) + Troop Strength only!
  if (g) {
    const multi = b.l.length > 1;
    const secondG = multi ? b.l.find((x) => x !== g) : null;
    return `<g class="force">
      ${
        multi
          ? `<rect class="stack-edge" x="-99" y="-79" width="110" height="110" rx="7"/>
             ${secondG ? `<image class="commander-back" x="-97" y="-77" width="106" height="106" opacity="0.6" href="${portrait(secondG, s.flip[secondG])}"/>` : ""}
             <rect class="stack-edge" x="-95" y="-76" width="110" height="110" rx="7"/>`
          : ""
      }
      <image class="commander" x="-92" y="-73" width="110" height="110" href="${portrait(g, s.flip[g])}"/>
      ${b.e > 0 ? `<rect x="-92" y="-73" width="26" height="24" rx="5" fill="${b.e === 1 ? "#e6a817" : "#6c5d49"}" stroke="#fff4d0" stroke-width="2"/><text x="-79" y="-55" font-size="16" font-weight="900" fill="#231704">精</text>` : ""}
      ${spSvg}
      ${
        multi
          ? `<g class="multi-gen" transform="translate(57 30)">
              <rect x="-28" y="-13" width="56" height="26" rx="13" fill="#1e2420" stroke="#ffd86b" stroke-width="2.5"/>
              <text y="7" font-size="18" font-weight="900" fill="#ffe282">${b.l.length}將</text>
            </g>`
          : ""
      }
    </g>`;
  }
  // 3. Unled Troops: Soldier Silhouette Counter + Troop Strength only!
  return `<g class="force">
    <use class="troops" x="-92" y="-73" width="110" height="110" href="#unit-${tile}"/>
    ${spSvg}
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

function boardMarkers() {
  const mk = [];
  const factionStyle = [
    null,
    { fill: "#1d4f8c", dark: "#12325b", light: "#dbe9fa", ink: "#fff9ec", lbl: "國府", short: "國" },
    { fill: "#a92420", dark: "#6d1412", light: "#fadcd8", ink: "#fff9ec", lbl: "中共", short: "共" },
    { fill: "#b07314", dark: "#70470a", light: "#faecc8", ink: "#fff9ec", lbl: "日軍", short: "日" },
    { fill: "#525a62", dark: "#31373d", light: "#e3e6e8", ink: "#fff9ec", lbl: "軍閥", short: "閥" },
  ];
  const cir = ["", "①", "②", "③", "④", "⑤", "⑥"];
  const wlShort = ["", "奉", "晉", "馮", "桂"];
  const wlZones = [0, 1, 2, 5];
  const stanceNames = ["反蔣通電", "割據中立", "附蔣親藍", "起義轉紅"];
  const stanceCols = ["#9b221e", "#5b6268", "#1d4f8c", "#b82d22"];
  const stageNames = ["", "增援階段", "發牌階段", "行動階段", "結算階段", "回合結束", "戰局終結"];

  const squareToken = (cx, cy, sz, bg, bd, topTxt, midTxt, botTxt, extra = "") => {
    const h = sz / 2,
      r = Math.max(8, Math.round(sz * 0.08));
    return `<g class="bm-token" transform="translate(${cx} ${cy})"${extra}>
      <rect x="${-h}" y="${-h}" width="${sz}" height="${sz}" rx="${r}" fill="${bg}" stroke="${bd}" stroke-width="5"/>
      <rect x="${-h + 8}" y="${-h + 8}" width="${sz - 16}" height="${sz - 16}" rx="${Math.max(4, r - 4)}" fill="none" stroke="rgba(255,248,230,.55)" stroke-width="2.5"/>
      ${topTxt ? `<text y="${-h + Math.round(sz * 0.27)}" font-size="${Math.round(sz * 0.145)}" font-weight="800" fill="#ffe9b0">${topTxt}</text>` : ""}
      ${midTxt ? `<text y="${Math.round(sz * 0.09)}" font-size="${Math.round(sz * (midTxt.length > 3 ? 0.22 : 0.28))}" font-weight="900" fill="#fffaf0">${midTxt}</text>` : ""}
      ${botTxt ? `<text y="${h - Math.round(sz * 0.14)}" font-size="${Math.round(sz * 0.13)}" font-weight="700" fill="#fff4d8">${botTxt}</text>` : ""}
    </g>`;
  };

  const leaderCardSvg = (gx, gy, sz, gid, badge = "") => {
    const gf = face(s, gid),
      nm = L[gid]?.name || gid;
    const isBlue = gid[0] === "K",
      isRed = gid[0] === "C",
      isIja = gid[0] === "J";
    const col = isBlue ? "#1d4f8c" : isRed ? "#a92420" : isIja ? "#a66c12" : "#505860";
    const pad = Math.round(sz * 0.06);
    const imgH = Math.round(sz * 0.62);
    return `<g class="bm-chip" transform="translate(${gx} ${gy})">
      <rect x="0" y="0" width="${sz}" height="${sz}" rx="10" fill="#fcf8ed" stroke="${col}" stroke-width="4.5"/>
      <image x="${pad}" y="${pad}" width="${sz - pad * 2}" height="${imgH}" preserveAspectRatio="xMidYMin slice" href="${portrait(gid, s.flip[gid])}"/>
      <rect x="3" y="${sz - Math.round(sz * 0.31)}" width="${sz - 6}" height="${Math.round(sz * 0.28)}" rx="5" fill="${col}"/>
      <text x="${sz / 2}" y="${sz - Math.round(sz * 0.18)}" font-size="${Math.round(sz * 0.125)}" font-weight="800" fill="#fffaf0">${nm}</text>
      <text x="${sz / 2}" y="${sz - Math.round(sz * 0.055)}" font-size="${Math.round(sz * 0.105)}" font-weight="700" fill="#ffe599">★${gf.S} ${gf.AD} 資${gf.P}</text>
      ${badge ? `<rect x="${sz - 46}" y="4" width="42" height="24" rx="5" fill="#f3c64f" stroke="#5b3d08" stroke-width="2"/><text x="${sz - 25}" y="21" font-size="16" font-weight="900" fill="#2c1d06">${badge}</text>` : ""}
    </g>`;
  };

  // 1. On-Map 16 Province Control Markers (dashed 186x186 box at [ctrl_px - 93, ctrl_py - 60], center y = ctrl_py + 33)
  for (let z = 0; z < P.length; z++) {
    const owner = s.p[z];
    if (!owner || !factionStyle[owner]) continue;
    const pr = P[z],
      st = factionStyle[owner];
    const cx = pr.ctrl_px,
      cy = pr.ctrl_py + 33;
    mk.push(
      squareToken(
        cx,
        cy,
        172,
        st.fill,
        "#fff5d6",
        st.lbl + "控省",
        pr.code,
        "意志 +" + pr.sw_value,
      ),
    );
  }

  // 2. Turn Record Track Marker (tx0=6300, ty0=5740, cw_t=353, 210x210 seat at sbx, 6468)
  {
    const t = Math.max(1, Math.min(10, s.t));
    const cx = 6318 + (t - 1) * 353 + 176.5;
    const cy = 6468 + 105;
    const ah = s.q[0]?.h || 0;
    const actCol = factionStyle[ah]?.fill || "#8c2c1b";
    const sub = s.stage === 3 ? "第 " + s.r + " 輪" : stageNames[s.stage] || "進行中";
    mk.push(
      `<g class="bm-token" transform="translate(${cx} ${cy})">
        <rect x="-96" y="-96" width="192" height="192" rx="16" fill="#2b2118" stroke="#f0c869" stroke-width="6"/>
        <rect x="-86" y="-86" width="172" height="172" rx="10" fill="none" stroke="rgba(240,200,105,.5)" stroke-width="2.5"/>
        <rect x="-82" y="-82" width="164" height="40" rx="6" fill="${actCol}"/>
        <text y="-55" font-size="24" font-weight="900" fill="#fff8e8">當前回合</text>
        <text y="14" font-size="54" font-weight="900" fill="#ffdf85">第${t}回</text>
        <text y="62" font-size="26" font-weight="800" fill="#f7ebd0">${sub}${ah && factionStyle[ah] ? "·" + factionStyle[ah].short : ""}</text>
      </g>`,
    );
    // Wounded generals scheduled to return on future turns (1..10)
    const byTurn = {};
    for (let [gid, bt] of Object.entries(s.back || {})) {
      if (bt >= 1 && bt <= 10 && L[gid]) (byTurn[bt] = byTurn[bt] || []).push(gid);
    }
    for (let [btStr, glist] of Object.entries(byTurn)) {
      const bt = +btStr;
      const tcx = 6318 + (bt - 1) * 353 + 176.5;
      const shown = glist.slice(0, 4);
      const sz = 72,
        gap = 8,
        totW = shown.length * sz + (shown.length - 1) * gap;
      shown.forEach((gid, idx) => {
        const gx = tcx - totW / 2 + idx * (sz + gap);
        const gy = 5970;
        mk.push(
          `<g class="bm-chip" transform="translate(${gx} ${gy})">
            <title>第 ${bt} 回合負傷歸隊：${L[gid].name}</title>
            <rect width="${sz}" height="${sz}" rx="8" fill="#fdf7e7" stroke="#b57c22" stroke-width="3.5"/>
            <image x="4" y="4" width="${sz - 8}" height="${sz - 24}" preserveAspectRatio="xMidYMin slice" href="${portrait(gid, s.flip[gid])}"/>
            <rect x="2" y="${sz - 22}" width="${sz - 4}" height="20" rx="4" fill="#7c4a0d"/>
            <text x="${sz / 2}" y="${sz - 7}" font-size="14" font-weight="800" fill="#fff8e6">歸:${L[gid].name.slice(0, 2)}</text>
          </g>`,
        );
      });
    }
  }

  // 3. 13-Space Political Track Marker (px0=7015, py0=2750, cw_p=217, seat y=2836..3040)
  {
    const pol = Math.max(-6, Math.min(6, s.pol || 0));
    const idx = pol + 6;
    const cx = 7039 + idx * 217 + 102.5;
    const cy = 2836 + 102;
    const bg = pol < 0 ? "#184688" : pol > 0 ? "#9e1f1c" : "#5e503d";
    const valTxt = pol < 0 ? "藍+" + Math.abs(pol) : pol > 0 ? "紅+" + pol : "0 均勢";
    mk.push(squareToken(cx, cy, 184, bg, "#ffe7a3", "政治局勢", valTxt, "民心標記"));
  }

  // 4. KMT 0-5 Inflation Track Marker (ix0=7015, iy0=3530, cw_i=238, seat x=7043+idx*238, y=3616)
  {
    const inf = Math.max(0, Math.min(5, s.inf || 0));
    const cx = 7043 + inf * 238 + 105;
    const cy = 3616 + 103;
    const infNames = ["平穩", "赤字", "貶值", "惡性", "金圓", "崩盤"];
    const bg = s.sc === 1 ? "#6b6e72" : inf >= 4 ? "#9e1f1c" : inf >= 2 ? "#b56a12" : "#1d4f8c";
    mk.push(
      squareToken(
        cx,
        cy,
        186,
        bg,
        "#ffe7a3",
        s.sc === 1 ? "I篇未啟用" : "國府通膨",
        inf + " 級",
        infNames[inf],
      ),
    );
  }

  // 5. Strategic Will Track Markers (Ones 0..9 at y=4504, Tens 00..120 at y=4764)
  {
    const sw1 = Math.max(0, s.sw[1] || 0),
      sw2 = Math.max(0, s.sw[2] || 0);
    const o1 = sw1 % 10,
      o2 = sw2 % 10;
    const t1 = Math.min(12, Math.floor(sw1 / 10)),
      t2 = Math.min(12, Math.floor(sw2 / 10));
    const moodTxt = (h) => (s.mood[h] > 0 ? "氣勢 ＋" : "氣勢 −");
    const drawSwSet = (rowY, stepX, baseX, d1, d2, kind) => {
      const same = d1 === d2;
      if (same) {
        const cx = baseX + d1 * stepX + 105;
        const cy = rowY + 105;
        const bars = [
          { h: 1, sw: sw1, yOff: -48 },
          { h: 2, sw: sw2, yOff: 48 },
        ];
        for (let b of bars) {
          const st = factionStyle[b.h];
          const mood = s.mood[b.h] > 0 ? "＋" : "−";
          mk.push(
            `<g class="bm-chip" transform="translate(${cx} ${cy + b.yOff})">
              <rect x="-94" y="-43" width="188" height="86" rx="12" fill="${st.fill}" stroke="#ffebb3" stroke-width="4"/>
              <text x="0" y="-10" font-size="21" font-weight="800" fill="#ffe9b0">${st.lbl}${kind === "ones" ? "個位" : "十位"} · 氣勢${mood}</text>
              <text x="0" y="30" font-size="38" font-weight="900" fill="#fffaf0">${b.sw}</text>
            </g>`,
          );
        }
        return;
      }
      for (let it of [
        { h: 1, d: d1, sw: sw1 },
        { h: 2, d: d2, sw: sw2 },
      ]) {
        const st = factionStyle[it.h];
        const cx = baseX + it.d * stepX + 105;
        const cy = rowY + 105;
        const top = st.lbl + (kind === "ones" ? "個位" : "十位");
        const mid = String(it.sw);
        const bot = kind === "tens" && it.sw >= 130 ? "破表 " + moodTxt(it.h) : moodTxt(it.h);
        mk.push(squareToken(cx, cy, 176, st.fill, "#ffebb3", top, mid, bot));
      }
    };
    drawSwSet(4504, 220, 7035, o1, o2, "ones");
    drawSwSet(4764, 217, 7033, t1, t2, "tens");
  }

  // 6. Air / Naval / Secret Holding Boxes (x=76+si*284, y=3638+gi*360, box=196x196)
  {
    const cellCenter = (gi, si) => [76 + si * 284 + 98, 3638 + gi * 360 + 98];
    const maxAir =
      s.sc === 1 ? 1 : s.sc === 2 ? (s.perm.W01 ? 2 : 1) + (s.perm.W10 ? 1 : 0) : [3, 3, 2, 1, 1, 1][s.inf];
    const readyAir = Math.max(0, Math.min(3, s.air || 0));
    for (let k = 0; k < readyAir; k++) {
      const [cx, cy] = cellCenter(0, k);
      mk.push(squareToken(cx, cy, 174, "#1d4f8c", "#d8ecff", "國府空軍", "待命" + cir[k + 1], "支援 +2"));
    }
    const spentAir = Math.max(0, maxAir - readyAir);
    if (spentAir > 0) {
      const [cx, cy] = cellCenter(0, 3);
      mk.push(squareToken(cx, cy, 170, "#4a627d", "#cfd9e4", "國府空軍", "已出擊", "× " + spentAir + " 枚"));
    }
    // Row 1: IJA Air (Sc2)
    if (s.sc === 2 && !s.perm.surrendered) {
      const readyJa = Math.max(0, Math.min(3, s.ja || 0));
      for (let k = 0; k < readyJa; k++) {
        const [cx, cy] = cellCenter(1, k);
        mk.push(squareToken(cx, cy, 174, "#a66c12", "#fff0c2", "日軍航空", "待命" + cir[k + 1], "制空支援"));
      }
      const spentJa = Math.max(0, 3 - readyJa);
      if (spentJa > 0) {
        const [cx, cy] = cellCenter(1, 3);
        mk.push(squareToken(cx, cy, 170, "#755d38", "#e8dbb8", "日軍航空", "已出擊", "× " + spentJa + " 枚"));
      }
    }
    // Row 2: Fleets (沿海 / 長江 / 日本 / 重慶號)
    if (s.fleet && N[s.fleet]) {
      const [cx, cy] = cellCenter(2, 0);
      mk.push(
        squareToken(
          cx,
          cy,
          174,
          "#196684",
          "#c7f0ff",
          "沿海艦隊",
          N[s.fleet].name.slice(0, 3),
          "點擊定位",
          ` data-jump="${s.fleet}"`,
        ),
      );
    }
    if (s.river) {
      const [cx, cy] = cellCenter(2, 1);
      mk.push(squareToken(cx, cy, 174, "#1d7080", "#c7f0ff", "長江艦隊", "暢通", "跨江守+2"));
    }
    if (s.sc === 2 && !s.perm.surrendered) {
      const [cx, cy] = cellCenter(2, 2);
      mk.push(squareToken(cx, cy, 174, "#9e6810", "#ffebb5", "日本艦隊", "制海", "艦砲 +1"));
    }
    if (s.sc === 3) {
      const [cx, cy] = cellCenter(2, 3);
      const redShip = !!s.perm.C35;
      mk.push(
        squareToken(
          cx,
          cy,
          174,
          redShip ? "#9e1f1c" : "#1d4f8c",
          "#ffe59c",
          "重慶號",
          redShip ? "已起義" : "巡弋中",
          redShip ? "轉歸中共" : "艦砲支援",
        ),
      );
    }
    // Row 3: CCP Spies & Dare-to-Die Corps
    const spyCities = Object.keys(s.spy || {})
      .map(Number)
      .filter((i) => s.spy[i] && N[i]);
    for (let idx = 0; idx < Math.min(3, spyCities.length); idx++) {
      const cid = spyCities[idx];
      const [cx, cy] = cellCenter(3, idx);
      const extraSpy = idx === 2 && spyCities.length > 3 ? " +" + (spyCities.length - 3) : "";
      mk.push(
        squareToken(
          cx,
          cy,
          174,
          "#8f1c19",
          "#ffe094",
          "地下黨潛伏",
          N[cid].name.slice(0, 3) + extraSpy,
          "點擊定位",
          ` data-jump="${cid}"`,
        ),
      );
    }
    if (s.dare > 0) {
      const [cx, cy] = cellCenter(3, 3);
      mk.push(squareToken(cx, cy, 174, "#a92420", "#ffd97d", "抗戰敢死隊", "待命", "× " + s.dare + " 枚"));
    }
  }

  // Helper to collect active armies by faction (h=1 KMT, h=2 CCP, h=3 IJA, h=4 Warlords)
  const armiesBySide = { 1: {}, 2: {}, 3: {}, 4: {} };
  for (let i of ids) {
    const b = s.b[i];
    if (b.s >= 1 && b.s <= 4 && b.a > 0) {
      armiesBySide[b.s][b.a] = { i, b, n: sp(s, i), g: E.boss(s, b) };
    }
  }

  // Physical XXXX Army Marker Counter resting on the Army Track when an Army is unlocked but not yet formed!
  const armyCounterSvg = (gx, gy, sz, h, aid) => {
    const am = armyMeta(s.sc, h, aid);
    const hdrH = Math.round(sz * 0.27);
    return `<g class="bm-token" transform="translate(${gx} ${gy})">
      <title>${am.name}軍團標記（尚未成立，待組建後移至版圖）</title>
      <rect x="0" y="0" width="${sz}" height="${sz}" rx="12" fill="${am.tint}" stroke="${am.fill}" stroke-width="6"/>
      <rect x="4" y="4" width="${sz - 8}" height="${hdrH}" rx="7" fill="${am.fill}"/>
      <text x="${sz / 2}" y="${Math.round(hdrH * 0.76)}" font-size="${Math.round(sz * (am.name.length > 4 ? 0.14 : 0.165))}" font-weight="900" fill="#fffaf0">${am.name}</text>
      <text x="${sz / 2}" y="${Math.round(sz * 0.49)}" font-size="${Math.round(sz * 0.155)}" font-weight="900" letter-spacing="3" fill="${am.dark}">X X X X</text>
      <text x="${sz / 2}" y="${Math.round(sz * 0.67)}" font-size="${Math.round(sz * 0.13)}" font-weight="800" fill="#3a2f24">軍團標記 · 待命</text>
      <rect x="${Math.round(sz * 0.08)}" y="${Math.round(sz * 0.74)}" width="${Math.round(sz * 0.84)}" height="${Math.round(sz * 0.19)}" rx="7" fill="${am.fill}"/>
      <text x="${sz / 2}" y="${Math.round(sz * 0.875)}" font-size="${Math.round(sz * 0.115)}" font-weight="800" fill="#ffe9ad">6 移動力 · 上限 ${am.cap}</text>
    </g>`;
  };

  // Helper to render strength tokens on a strength track (deployed armies on 1..maxSp, unformed unlocked armies resting on 0!)
  const drawStrengthTrackTokens = (armiesMap, unlockedCount, maxSp, getCellRect, st, prefixFn) => {
    const buckets = {};
    for (let aid = 1; aid <= unlockedCount; aid++) {
      const info = armiesMap[aid];
      const v = info ? Math.max(0, Math.min(maxSp, info.n)) : 0;
      (buckets[v] = buckets[v] || []).push(
        info ? { aid, deployed: true, ...info } : { aid, deployed: false, i: 0, n: 0 },
      );
    }
    for (let [vStr, list] of Object.entries(buckets)) {
      const [bx, by, bw, bh] = getCellRect(+vStr);
      const cnt = list.length;
      const cols = cnt <= 1 ? 1 : cnt <= 4 ? 2 : 3;
      const rows = Math.ceil(cnt / cols);
      const sz =
        cnt === 1
          ? Math.min(bw - 14, bh - 14, 152)
          : Math.min(Math.floor((bw - 10 - (cols - 1) * 4) / cols), Math.floor((bh - 10 - (rows - 1) * 4) / rows), 88);
      list.forEach((item, idx) => {
        const ci = idx % cols,
          ri = Math.floor(idx / cols);
        const ox = bw / 2 + (ci - (cols - 1) / 2) * (sz + 4);
        const oy = bh / 2 + (ri - (rows - 1) / 2) * (sz + 4);
        const label = prefixFn(item.aid);
        const bg = item.deployed ? st.fill : st.dark;
        const opacity = item.deployed ? "1" : "0.78";
        const jumpAttr = item.deployed ? ` data-jump="${item.i}"` : "";
        const tipTxt = item.deployed
          ? `${st.lbl}${label}：駐${N[item.i].name}（${item.n} 兵力）`
          : `${st.lbl}${label}：尚未成立（兵力軌待命）`;
        mk.push(
          `<g class="bm-chip" transform="translate(${bx + ox} ${by + oy})" opacity="${opacity}"${jumpAttr}>
            <title>${tipTxt}</title>
            <rect class="bm-jump-bg" x="${-sz / 2}" y="${-sz / 2}" width="${sz}" height="${sz}" rx="${Math.round(sz * 0.16)}" fill="${bg}" stroke="${item.deployed ? "#ffeaad" : "#cfd5dc"}" stroke-width="${cnt === 1 ? 4 : 2.5}"/>
            <text y="${cnt === 1 ? -10 : -2}" font-size="${cnt === 1 ? Math.round(sz * 0.28) : Math.round(sz * 0.34)}" font-weight="900" fill="#fffaf0">${label}</text>
            <text y="${cnt === 1 ? 26 : Math.round(sz * 0.33)}" font-size="${cnt === 1 ? Math.round(sz * 0.22) : Math.round(sz * 0.24)}" font-weight="800" fill="${item.deployed ? "#ffe598" : "#dce2e8"}">${item.deployed ? item.n + "兵" : "待命"}</text>
          </g>`,
        );
      });
    }
  };

  // Helper to render Left-Side Vertical Shared Army Panels (KMT 6 slots & CCP 5 slots)
  const drawSideArmyPanel = (h, yTop, panelH, totalSlots, unlockedCount) => {
    const st = factionStyle[h];
    const map = armiesBySide[h];
    // Left 0..15 vertical strength track (includes unformed unlocked armies at 0!)
    drawStrengthTrackTokens(
      map,
      unlockedCount,
      15,
      (val) => {
        const colI = val <= 7 ? 0 : 1,
          rowI = val <= 7 ? 7 - val : 15 - val;
        return [80 + colI * 206, yTop + 64 + rowI * 206, 200, 200];
      },
      st,
      (aid) => st.short + cir[aid],
    );
    // Right army leader strips
    const stride = Math.floor((panelH - 68) / totalSlots);
    const LB = totalSlots === 6 ? 196 : 204;
    const b1x = 516,
      b2x = b1x + LB + 14,
      b2w = 674 - (LB + 42);
    for (let aid = 1; aid <= totalSlots; aid++) {
      const ay = yTop + 60 + (aid - 1) * stride;
      const b1y = ay + 48;
      const info = map[aid];
      if (aid > unlockedCount) {
        mk.push(
          `<g transform="translate(${b1x} ${b1y})">
            <rect width="${b2x + b2w - b1x}" height="${LB}" rx="8" fill="rgba(55,48,40,.14)"/>
            <text x="${(b2x + b2w - b1x) / 2}" y="${LB / 2 + 10}" font-size="30" font-weight="800" fill="rgba(72,62,50,.65)">本劇本未開放</text>
          </g>`,
        );
        continue;
      }
      if (!info) {
        // Unformed Army: place its physical XXXX Army Marker Counter right here on the Army Track!
        mk.push(armyCounterSvg(b1x + 4, b1y + 4, LB - 8, h, aid));
        mk.push(
          `<g transform="translate(${b2x + 12} ${b1y + Math.round(LB * 0.24)})">
            <rect width="${b2w - 24}" height="${Math.round(LB * 0.52)}" rx="10" fill="rgba(255,252,242,.72)" stroke="${st.fill}" stroke-width="2" stroke-dasharray="10 6"/>
            <text x="${(b2w - 24) / 2}" y="${Math.round(LB * 0.22)}" font-size="25" font-weight="900" fill="${st.fill}">尚未成立 · 軍團標記待命</text>
            <text x="${(b2w - 24) / 2}" y="${Math.round(LB * 0.41)}" font-size="20" font-weight="700" fill="#6b5e4c">組建後標記移至版圖城市格</text>
          </g>`,
        );
        continue;
      }
      const { i, b, n, g } = info;
      if (g) mk.push(leaderCardSvg(b1x + 4, b1y + 4, LB - 8, g, "主官"));
      const subs = b.l.filter((x) => x !== g).slice(0, 2);
      const subSz = Math.min(138, LB - 16);
      subs.forEach((sg, si) => {
        mk.push(leaderCardSvg(b2x + 10 + si * (subSz + 10), b1y + 8, subSz, sg, "副將"));
      });
      // Elite badge + Clickable City Location & SP pill inside right box
      const pillX = b2x + b2w - 156;
      const cityNm = N[i].name.replace(/／.*/, "").slice(0, 4);
      mk.push(
        `<g class="bm-chip" transform="translate(${pillX} ${b1y + 12})" data-jump="${i}">
          <title>點擊鏡頭跳至 ${N[i].name}（${n} 兵力）</title>
          <rect class="bm-jump-bg" width="146" height="84" rx="12" fill="${st.fill}" stroke="#ffeaad" stroke-width="4"/>
          <text x="73" y="34" font-size="25" font-weight="900" fill="#fffaf0">駐 ${cityNm}</text>
          <text x="73" y="68" font-size="27" font-weight="900" fill="#ffe599">${n} 兵力</text>
        </g>`,
      );
      if (b.e > 0) {
        mk.push(
          `<g class="bm-chip" transform="translate(${pillX} ${b1y + 106})">
            <rect width="146" height="54" rx="10" fill="${b.e === 1 ? "#b87a14" : "#6c5d49"}" stroke="#fff1c4" stroke-width="3"/>
            <text x="73" y="36" font-size="23" font-weight="900" fill="#fffaf0">${b.e === 1 ? "★ 精銳 +1" : "精銳耗損"}</text>
          </g>`,
        );
      }
    }
  };

  drawSideArmyPanel(1, 32, 1924, 6, [0, 4, 6, 5][s.sc]);
  drawSideArmyPanel(2, 5070, 1914, 5, [0, 3, 2, 5][s.sc]);

  // 7C. Mid-Right Left: IJA 3 Armies Panel (x=7015, y=1405, w=1410, h=1315)
  {
    const st = factionStyle[3],
      map = armiesBySide[3];
    if (s.sc === 2) {
      drawStrengthTrackTokens(
        map,
        3,
        12,
        (v) => [7032 + v * 106, 1463, 104, 114],
        st,
        (aid) => "日" + cir[aid],
      );
    }
    const sy0 = 1591,
      stride = 360,
      LB = 196;
    for (let aid = 1; aid <= 3; aid++) {
      const ay = sy0 + (aid - 1) * stride;
      const b1x = 7041,
        b1y = ay + 42,
        b2x = 7253,
        b2w = 1146;
      if (s.sc !== 2) {
        mk.push(
          `<g transform="translate(${b1x} ${b1y})">
            <rect width="${b2x + b2w - b1x}" height="${LB}" rx="8" fill="rgba(55,48,40,.11)"/>
            <text x="${(b2x + b2w - b1x) / 2}" y="${LB / 2 + 10}" font-size="30" font-weight="800" fill="rgba(92,74,48,.62)">僅全面抗戰篇啟用</text>
          </g>`,
        );
        continue;
      }
      const info = map[aid];
      if (!info) {
        // Unformed IJA Army: place physical XXXX IJA Army Marker right on the IJA Army Track!
        mk.push(armyCounterSvg(b1x + 4, b1y + 4, LB - 8, 3, aid));
        mk.push(
          `<g transform="translate(${b2x + 24} ${b1y + 46})">
            <rect width="${b2w - 48}" height="104" rx="12" fill="rgba(255,250,234,.75)" stroke="${st.fill}" stroke-width="2.5" stroke-dasharray="12 6"/>
            <text x="${(b2w - 48) / 2}" y="46" font-size="28" font-weight="900" fill="${st.dark}">方面軍標記待命於此（尚未登陸／編組）</text>
            <text x="${(b2w - 48) / 2}" y="84" font-size="22" font-weight="700" fill="#705936">翻出日軍登陸或滿 6 兵有將成軍後移至版圖</text>
          </g>`,
        );
        continue;
      }
      const { i, b, n, g } = info;
      if (g) mk.push(leaderCardSvg(b1x + 4, b1y + 4, LB - 8, g, "司令"));
      const subs = b.l.filter((x) => x !== g).slice(0, 3);
      subs.forEach((sg, si) => {
        mk.push(leaderCardSvg(b2x + 14 + si * 184, b1y + 10, 172, sg, "副將"));
      });
      const cityNm = N[i].name.replace(/／.*/, "").slice(0, 4);
      mk.push(
        `<g class="bm-chip" transform="translate(${b2x + b2w - 220} ${b1y + 24})" data-jump="${i}">
          <title>點擊鏡頭跳至日軍第 ${aid} 方面軍：${N[i].name}（${n} 兵力）</title>
          <rect class="bm-jump-bg" width="204" height="142" rx="14" fill="${st.fill}" stroke="#fff0bf" stroke-width="4.5"/>
          <text x="102" y="42" font-size="26" font-weight="800" fill="#fff0bf">第 ${aid} 方面軍</text>
          <text x="102" y="88" font-size="34" font-weight="900" fill="#fffaf0">駐 ${cityNm}</text>
          <text x="102" y="128" font-size="28" font-weight="900" fill="#ffe694">${n} 兵力</text>
        </g>`,
      );
    }
  }

  // 7D. Mid-Right Right: Four Great Warlords 4 Armies Panel (x=8455, y=1405, w=1420, h=1315)
  {
    const st = factionStyle[4],
      map = armiesBySide[4];
    if (s.sc === 1) {
      drawStrengthTrackTokens(
        map,
        4,
        10,
        (v) => [8473 + v * 126, 1463, 124, 114],
        st,
        (aid) => wlShort[aid] + cir[aid],
      );
    }
    const sy0 = 1591,
      stride = 270,
      LB = 174;
    for (let aid = 1; aid <= 4; aid++) {
      const ay = sy0 + (aid - 1) * stride;
      const b1x = 8481,
        b1y = ay + 42,
        b2x = 8671,
        b2w = 1178;
      if (s.sc !== 1) {
        mk.push(
          `<g transform="translate(${b1x} ${b1y})">
            <rect width="${b2x + b2w - b1x}" height="${LB}" rx="8" fill="rgba(55,48,40,.11)"/>
            <text x="${(b2x + b2w - b1x) / 2}" y="${LB / 2 + 10}" font-size="28" font-weight="800" fill="rgba(72,78,84,.62)">僅十年內戰篇啟用</text>
          </g>`,
        );
        continue;
      }
      const wz = wlZones[aid - 1];
      const stanceV = s.stance[wz] ?? 0;
      const stanceTxt = stanceNames[stanceV + 1] || "割據中立";
      const stanceBg = stanceCols[stanceV + 1] || "#5b6268";
      const unrestVal = s.unrest[wz] || 0;
      const info = map[aid];
      if (info) {
        const { i, b, n, g } = info;
        if (g) mk.push(leaderCardSvg(b1x + 4, b1y + 4, LB - 8, g, "統帥"));
        const subs = b.l.filter((x) => x !== g).slice(0, 3);
        subs.forEach((sg, si) => {
          mk.push(leaderCardSvg(b2x + 14 + si * 168, b1y + 8, 156, sg, "副將"));
        });
        const cityNm = N[i].name.replace(/／.*/, "").slice(0, 4);
        mk.push(
          `<g class="bm-chip" transform="translate(${b2x + b2w - 420} ${b1y + 18})">
            <rect width="194" height="136" rx="12" fill="${stanceBg}" stroke="#fff1cc" stroke-width="3.5"/>
            <text x="97" y="46" font-size="24" font-weight="800" fill="#ffe9ad">戰區態度</text>
            <text x="97" y="88" font-size="30" font-weight="900" fill="#fffaf0">${stanceTxt}</text>
            <text x="97" y="122" font-size="22" font-weight="700" fill="#f5e6c8">動搖 ${unrestVal} / 3</text>
          </g>
          <g class="bm-chip" transform="translate(${b2x + b2w - 212} ${b1y + 18})" data-jump="${i}">
            <title>點擊鏡頭跳至${E.warlordArmyNames[aid]}：${N[i].name}（${n} 兵力）</title>
            <rect class="bm-jump-bg" width="198" height="136" rx="12" fill="${st.fill}" stroke="#ffeaad" stroke-width="4"/>
            <text x="99" y="42" font-size="24" font-weight="800" fill="#ffe599">${E.warlordArmyNames[aid]}</text>
            <text x="99" y="86" font-size="32" font-weight="900" fill="#fffaf0">駐 ${cityNm}</text>
            <text x="99" y="122" font-size="26" font-weight="900" fill="#ffe599">${n} 兵力</text>
          </g>`,
        );
      } else {
        // Unformed Warlord Army: place physical XXXX Warlord Army Marker right here + theater stance badge!
        mk.push(armyCounterSvg(b1x + 4, b1y + 4, LB - 8, 4, aid));
        const note =
          stanceV === 1
            ? "已附蔣親藍（併入國軍指揮 · 軍閥標記撤回待命）"
            : stanceV === 2
              ? "已起義轉紅（軍閥標記撤回待命）"
              : "未達 4 兵有將成軍門檻 · 標記待命於此";
        mk.push(
          `<g transform="translate(${b2x + 16} ${b1y + 24})">
            <rect width="230" height="124" rx="12" fill="${stanceBg}" stroke="#fff1cc" stroke-width="3.5"/>
            <text x="115" y="54" font-size="28" font-weight="900" fill="#fffaf0">${stanceTxt}</text>
            <text x="115" y="96" font-size="22" font-weight="700" fill="#ffe9ad">動搖 ${unrestVal} / 3</text>
            <text x="665" y="74" font-size="26" font-weight="800" fill="#5b5244">${note}</text>
          </g>`,
        );
      }
    }
  }

  return `<g class="board-markers">${mk.join("")}</g>`;
}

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
    (original ? "" : boardMarkers()) +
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
  if (b.a) troops.push(armyMeta(s.sc, b.s, b.a).name + "（XXXX）");
  if (b.n) troops.push(`${b.s == 3 ? "日軍" : b.s == 2 ? "紅軍" : "中央軍"} ${b.n}`);
  if (b.g) troops.push(`${b.s == 5 ? "受降軍" : "地方灰軍"} ${b.g}`);
  if (b.u) troops.push(`游擊隊 ${b.u}`);
  if (b.e) troops.push(b.e > 0 ? "精銳 +1" : "精銳耗損");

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
    `<div class="cp-force">${total ? `<b>${side[b.s || h]} 總兵力 ${total} 兵力</b>` + (troops.length ? `<span>${troops.join(" · ")}</span>` : "") : `<span class="muted">${h ? side[h] + "控制 · " : "無駐軍 · "}目前無兵力</span>`}</div>` +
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
    if (mobile.matches || watching() || simming() || mapOnly) {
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
  if (mobile.matches || watching() || simming()) peek = i;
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
    g = E.boss(s, b),
    total = sp(s, i),
    parts = troopParts(b),
    sup = supply(s, h || turn()).has(i);

  const leaderCardHtml = (id, roleLabel, isChief = false) => {
    const gf = face(s, id);
    return btn(
      "general:" + id,
      `<img class="dt-portrait" src="${portrait(id, s.flip[id])}" alt="${L[id].name}">` +
        `<div class="dt-ginfo"><span class="dt-role${isChief ? " chief" : ""}">${roleLabel}</span>` +
        `<b>${L[id].name}</b><small>★${gf.S} · 資${gf.P} · ${gf.AD}${gf.tag ? " · [" + gf.tag + "]" : ""}</small></div>`,
      "dt-gen" + (isChief ? " chief" : ""),
      "查看 " + L[id].name + " 詳情",
    );
  };

  const forceChipsHtml = total
    ? `<div class="dt-forces"><span class="dt-total">總兵力 ${total}</span>` +
      parts
        .map(
          (p) =>
            `<span class="dt-sp" style="background:${p.fill};border-color:${p.stroke}">${p.label} ${p.n}</span>`,
        )
        .join("") +
      (b.e ? `<span class="dt-sp dt-elite">${b.e > 0 ? "★ 精銳 +1" : "精銳耗損"}</span>` : "") +
      `</div>`
    : `<p class="muted">目前無駐軍兵力</p>`;

  let unitBlock = "";
  if (b.a > 0) {
    // Deployed Army Status Card: Army Badge + Status + Commander Counter + Subordinate Counters + Troops!
    const am = armyMeta(s.sc, b.s, b.a);
    const maxCap = b.s === 3 ? 12 : b.s === 4 ? 10 : s.sc === 3 ? 15 : b.s === 1 ? 12 : 10;
    const attrTxt = total <= 2 ? "無損" : total <= 6 ? "行軍損1" : "行軍損2";
    const subs = b.l.filter((x) => x !== g);
    const chiefRole = b.s === 3 ? "司令官" : b.s === 4 ? "軍閥統帥" : "兵團主官";
    unitBlock =
      `<div class="dt-army-card" style="--ac:${am.fill};--ad:${am.dark};--at:${am.tint}">` +
      `<div class="dt-army-head">` +
      `<span class="dt-xxxx">XXXX</span>` +
      `<div class="dt-army-title"><strong>${am.name}</strong><small>編制上限 ${maxCap} 兵 · 6 移動力 · ${attrTxt}</small></div>` +
      `</div>` +
      `<div class="dt-army-status">` +
      `<span>狀態：已成軍部署</span>` +
      `<span>副將：${subs.length} / 2${subs.length ? "（修正支援＋擋刀）" : ""}</span>` +
      (b.e ? `<span>精銳：${b.e > 0 ? "完好（+1 修正）" : "耗損面"}</span>` : "") +
      `</div>` +
      (g ? `<div class="dt-sec-lbl">主將算子</div><div class="dt-gen-grid">${leaderCardHtml(g, chiefRole, true)}</div>` : "") +
      `<div class="dt-sec-lbl">副官算子${subs.length ? "（" + subs.length + "）" : ""}</div>` +
      (subs.length
        ? `<div class="dt-gen-grid">${subs.map((sid) => leaderCardHtml(sid, "副將", false)).join("")}</div>`
        : `<div class="dt-empty-sub">尚無配屬副將</div>`) +
      `<div class="dt-sec-lbl">軍團兵力</div>` +
      forceChipsHtml +
      `</div>`;
  } else if (g) {
    // Non-Army Commander(s): Leader Counter(s) + Troops!
    const isLight = ["游", "騎"].includes(face(s, g).P);
    const formNote = isLight ? "騎兵／游擊縱隊（上限 3 兵 · 10 移動力）" : "軍級縱隊（上限 6 兵 · 8 移動力）";
    const others = b.l.filter((x) => x !== g);
    unitBlock =
      `<div class="dt-leader-card">` +
      `<div class="dt-sec-lbl">${formNote}</div>` +
      `<div class="dt-gen-grid">` +
      leaderCardHtml(g, others.length ? "資深指揮官" : "指揮官", true) +
      others.map((oid) => leaderCardHtml(oid, "同駐將領", false)).join("") +
      `</div>` +
      `<div class="dt-sec-lbl">駐軍兵力</div>` +
      forceChipsHtml +
      `</div>`;
  } else if (total > 0) {
    const [tile, uname] = unitCounter(b);
    unitBlock =
      `<div class="dt-leader-card">` +
      `<div class="dt-sec-lbl">無將領編制（${b.u && !b.n && !b.g ? "游擊隊 · 7 移動力" : "師級 · 上限 3 兵 · 5 移動力"}）</div>` +
      `<div class="dt-unled"><img class="dt-portrait" src="art/a1/unit-${tile}.webp" alt="${uname}">${forceChipsHtml}</div>` +
      `</div>`;
  } else {
    unitBlock = forceChipsHtml;
  }

  const tags = [
    s.f[i] ? side[s.f[i]] + "插旗" : "",
    s.fort[i] ? (s.fort[i] >= 2 ? "堅固要塞 +2" : "野戰工事 +1") : "",
    s.spy[i] ? "地下黨潛伏" : "",
    s.fleet == i ? "沿海艦隊駐泊" : "",
    n.airport ? "機場" : "",
    n.port ? "海港" : "",
    n.yangtze_port ? "江港" : "",
    n.base_area ? "根據地" : "",
    n.rail_hub ? "鐵路樞紐" : "",
  ].filter(Boolean);

  return (
    `<section class="detail">` +
    `<div class="between"><h3>${n.name}</h3><span>${lab(h)}</span></div>` +
    `<small>${P[area(i)].code}　${n.theater}　${
      { city: "城市", rural: "農村", plain: "平原", forest: "森林", island: "海島", mountain: "高山" }[n.terrain]
    }　<b class="dt-sup ${sup ? "ok" : "oos"}">${sup ? "補給正常" : "斷補"}</b></small>` +
    unitBlock +
    (tags.length ? `<div class="dt-tags">${tags.map((t) => `<span>${t}</span>`).join("")}</div>` : "") +
    `</section>`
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
      (E.forced(s, id, s.q[0]?.h || 0) ? "強制事件" : v ? side[v] : "中立") +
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
              : btn("group:" + k, c.oc + " 行動點　" + acts[k]),
          )
          .join("") +
        "</div>";
      if (!gr.length) text += "<p>已宣告大戰役，請打出搶先手的牌。</p>";
      return text + sel;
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
      " 兵力　點選金色地點行軍。</p>";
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
      sel +
      text +
      '<div class="list">' +
      seen.map((i) => btn("node:" + i, name(i) + "　" + sp(s, i) + " 兵力")).join("") +
      "</div>"
    );
  }
  if (match.length && a.length > match.length) text += list(match) + btn("all", "顯示所有選項", "wide");
  else if (a.length > 40) {
    let group = [...new Set(a.map(dest))];
    text += '<div class="list">' + group.map((i) => btn("node:" + i, name(i))).join("") + "</div>";
  } else text += list(a);
  return sel + text;
}
function watchHeader(e) {
  return e
    ? dot(e.h) +
        side[e.h] +
        " 電腦　" +
        (e.card
          ? (e.owner !== e.h ? "回應" + side[e.owner] + " " : "") + e.card + " " + C[e.card].title
          : "第 " + e.turn + " 回合 · 第 " + e.round + " 輪")
    : "電腦觀戰 · 雙方就位";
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
  return side[turn()] + " 電腦 · " + promptText(s);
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
  const title = e ? watchHeader(e) : "電腦觀戰 · 按下一步開始";
  const summary = e
    ? (e.use && !e.mp && !e.use.endsWith("後續行動") ? e.use + " · " : "") + e.action
    : watchPrompt();
  const note =
    (e?.auto && C[e.auto] ? "翻開 " + e.auto + " " + C[e.auto].title + (e.battle ? " · " + e.battle : "") : "") ||
    e?.mp ||
    e?.battle ||
    (s.end ? watchPrompt() : e ? "接著　" + watchPrompt() : "雙方使用深思型電腦");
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
    '<div class="banner between"><strong>電腦觀戰</strong><span>第 ' + (e?.step || 0) + " 步</span></div>";
  let body = '<div class="sideinner watch-text" aria-live="polite">';
  if (e) {
    body += "<small>第 " + e.turn + " 回合 · 第 " + e.round + " 輪　" + side[e.h] + " 電腦</small>";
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
      "<h3>國府對中共</h3><p>按「下一步」讓電腦執行一個完整行動。可隨時查看雙方手牌與剛打出的手牌，點任一牌面可放大檢視原牌。</p>";
  if (chosen) body += detail(chosen);
  body += '<p class="watch-upcoming">' + (s.end ? "終局" : "接著") + "　" + watchPrompt() + "</p>";
  body += "<h3>雙方手牌與剛打出的牌</h3>" + watchHandsPanel();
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
function fmtDuration(ms) {
  if (ms < 1000) return ms + " 毫秒";
  const sec = ms / 1000;
  if (sec < 60) return sec.toFixed(1) + " 秒";
  const m = Math.floor(sec / 60);
  const r = Math.round(sec - m * 60);
  return m + " 分 " + r + " 秒";
}
function simStepCard(st) {
  const act = st.action || {};
  const cardTxt = act.card_id ? act.card_id + " " + (act.card_title || "") : "";
  const moveTxt =
    act.from && act.to && act.from !== act.to
      ? act.from + " → " + act.to
      : act.to || act.from || "";
  const badges = [];
  if (st.battle)
    badges.push(
      '<span class="sim-badge battle">會戰 · ' +
        st.battle.location +
        " " +
        st.battle.winner +
        "勝（−" +
        st.battle.losses.att +
        "/−" +
        st.battle.losses.def +
        "）</span>",
    );
  if (st.delta?.flags?.length)
    badges.push(
      '<span class="sim-badge flag">插旗 ' +
        st.delta.flags.map((f) => f.city + "→" + f.to).join("、") +
        "</span>",
    );
  if (st.delta?.provinces?.length)
    badges.push(
      '<span class="sim-badge prov">省控 ' +
        st.delta.provinces.map((p) => p.code + "→" + p.to).join("、") +
        "</span>",
    );
  if (st.ai_reveal)
    badges.push('<span class="sim-badge third">' + st.ai_reveal.card_id + " " + st.ai_reveal.title + "</span>");
  return (
    '<div class="sim-step-item"><div class="sim-step-head"><span><b>#' +
    st.step +
    "</b> · T" +
    st.turn +
    "R" +
    st.round +
    " · " +
    dot(st.side_id) +
    st.side +
    "</span><small>" +
    st.task_kind +
    " · " +
    st.ai_think_ms +
    "ms</small></div><div class=" +
    '"sim-step-body">' +
    (cardTxt ? "<strong>" + cardTxt + "</strong> · " : "") +
    act.label +
    (moveTxt && !act.label.includes(moveTxt) ? "（" + moveTxt + "）" : "") +
    (act.mp_cost !== null ? " [−" + act.mp_cost + " MP]" : "") +
    "</div>" +
    (badges.length ? '<div class="sim-step-badges">' + badges.join("") + "</div>" : "") +
    "</div>"
  );
}
function fmtBytes(bytes) {
  if (bytes >= 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(2) + " MB";
  return Math.max(1, Math.round(bytes / 1024)) + " KB";
}
function simWinMeter(wins, total) {
  const pct = (v) => (total ? ((v * 100) / total).toFixed(1) + "%" : "—");
  const w1 = total ? (wins.kmt / total) * 100 : 50;
  const w2 = total ? (wins.ccp / total) * 100 : 50;
  const w3 = total ? (wins.ija / total) * 100 : 0;
  const w0 = total ? (wins.draw / total) * 100 : 0;
  return (
    '<div class="sim-meter-wrap">' +
    '<div class="sim-seats">' +
    '<div class="sim-seat kmt"><span>' +
    dot(1) +
    "國府電腦</span><b>" +
    pct(wins.kmt) +
    "</b><small>" +
    wins.kmt +
    " 勝</small></div>" +
    '<div class="sim-seat ccp"><span>' +
    dot(2) +
    "中共電腦</span><b>" +
    pct(wins.ccp) +
    "</b><small>" +
    wins.ccp +
    " 勝</small></div>" +
    (wins.ija || sc === 2
      ? '<div class="sim-seat ija"><span>' +
        dot(3) +
        "抗戰崩潰</span><b>" +
        pct(wins.ija) +
        "</b><small>" +
        wins.ija +
        " 局</small></div>"
      : "") +
    "</div>" +
    '<div class="sim-tug' +
    (total ? "" : " empty") +
    '">' +
    '<i class="seg-kmt" style="width:' +
    w1.toFixed(2) +
    '%"></i>' +
    '<i class="seg-ija" style="width:' +
    w3.toFixed(2) +
    '%"></i>' +
    '<i class="seg-draw" style="width:' +
    w0.toFixed(2) +
    '%"></i>' +
    '<i class="seg-ccp" style="width:' +
    w2.toFixed(2) +
    '%"></i></div>' +
    (wins.draw ? '<div class="sim-draw-note">和局 ' + wins.draw + " 局（" + pct(wins.draw) + "）</div>" : "") +
    "</div>"
  );
}
function simBatchSidebar() {
  const st = simState;
  const b = st.batch;
  const doneCount = b.summaries.length;
  const target = b.target;
  const pct = target ? Math.min(100, Math.round((doneCount / target) * 100)) : 0;
  const elapsed = st.done ? b.durationMs : Math.round(performance.now() - b.startedAt);
  const ratePerSec = elapsed > 200 && doneCount > 0 ? doneCount / (elapsed / 1000) : 0;
  const etaMs = ratePerSec > 0 && !st.done && !st.paused ? Math.round(((target - doneCount) / ratePerSec) * 1000) : 0;
  const agg = aggregateBatch(b.summaries, {
    sc,
    targetGames: target,
    baseSeed: st.seed,
    profile: st.profile,
    durationMs: elapsed,
    aborted: b.aborted,
  });
  const a = agg.aggregate;
  const m = agg.meta;
  const statusLbl = st.done ? (b.aborted ? "已中止" : "批次完成") : st.paused ? "已暫停" : "多核模擬中";
  const statusCls = st.done ? "done" : st.paused ? "paused" : "run";

  let html =
    '<div class="banner between"><strong>' +
    icon("bolt") +
    " 快速模擬 · " +
    target +
    ' 局</strong><span class="sim-pill ' +
    statusCls +
    '">' +
    statusLbl +
    "</span></div>" +
    '<div class="sideinner sim-side">' +
    '<div class="sim-meta-line"><span>' +
    SIM_PROFILES[st.profile].label +
    "</span><span>" +
    b.workers +
    " 核並行 · #" +
    st.seed +
    "</span></div>" +
    simWinMeter(a.wins, doneCount) +
    '<div class="sim-prog"><div class="sim-prog-bar"><i style="width:' +
    pct +
    '%"></i></div><div class="sim-prog-txt"><span>本次已完成 ' +
    doneCount +
    " / " +
    target +
    " 局（" +
    pct +
    "%）</span><span>" +
    fmtDuration(elapsed) +
    (etaMs ? " · 餘 " + fmtDuration(etaMs) : "") +
    "</span></div></div>" +
    '<div class="sim-kpi-grid">' +
    '<div class="sim-kpi"><small>累計完整步數</small><b>' +
    m.total_steps_all_games.toLocaleString() +
    "</b></div>" +
    '<div class="sim-kpi"><small>累計出牌選擇</small><b>' +
    m.total_card_choices_all_games.toLocaleString() +
    "</b></div>" +
    '<div class="sim-kpi"><small>累計會戰 / 均回</small><b>' +
    m.total_battles_all_games.toLocaleString() +
    " 戰 · " +
    a.avg_turns +
    "回</b></div>" +
    '<div class="sim-kpi"><small>場均插旗（藍/紅）</small><b>藍' +
    a.avg_flags_planted.kmt +
    " · 紅" +
    a.avg_flags_planted.ccp +
    "</b></div></div>";

  html += '<div class="sim-ctl-grid">';
  if (st.running) {
    html += btn("simPause", "暫停派發新局", "wide") + btn("simAbort", "停止並保留已完成局數", "wide");
  } else if (st.paused) {
    html +=
      btn("simResume", "繼續模擬剩餘 " + (target - doneCount) + " 局", "primary wide") +
      (doneCount
        ? btn("simDownload", "⬇ 下載已完成 " + doneCount + " 局完整 JSON（約 " + fmtBytes(b.totalBytes) + "）", "gold wide")
        : "") +
      btn("simAbort", "結束批次並結算", "wide");
  } else if (st.done) {
    if (doneCount) {
      html +=
        btn("simDownload", "⬇ 下載完整 " + doneCount + " 局 JSON（約 " + fmtBytes(b.totalBytes) + "）", "primary wide") +
        btn("simDownloadSummary", "下載精簡統計摘要 JSON", "gold wide") +
        btn("simModal", "查看批次分析報告", "wide");
    }
    html +=
      btn("simAgain", "再模擬 " + target + " 局（新種子）", "wide") +
      btn("home", "回到主選單", "wide");
  }
  html += "</div>";

  if (chosen) html += detail(chosen);

  const tab = st.tab || "games";
  html +=
    '<div class="sim-tabs">' +
    [
      ["games", "逐局"],
      ["reasons", "勝因"],
      ["cards", "出牌"],
      ["history", "歷史"],
    ]
      .map(([k, l]) => btn("simTab:" + k, l, tab === k ? "sel" : ""))
      .join("") +
    "</div>";

  if (tab === "reasons") {
    const entries = Object.entries(a.win_reasons).sort((x, y) => y[1] - x[1]);
    html += entries.length
      ? '<div class="sim-steps">' +
        entries
          .map(([k, v]) => {
            const p = doneCount ? ((v * 100) / doneCount).toFixed(1) : "0.0";
            return (
              '<div class="sim-reason-row"><div class="between"><span>' +
              k +
              "</span><b>" +
              v +
              " 局（" +
              p +
              "%）</b></div><div class=\"sim-prog-bar\"><i style=\"width:" +
              p +
              '%"></i></div></div>'
            );
          })
          .join("") +
        '<div class="sim-step-item"><small>場均得分：國府 <b>' +
        a.avg_scores.kmt +
        "</b> ｜ 中共 <b>" +
        a.avg_scores.ccp +
        "</b><br>場均新建軍團：藍 <b>" +
        a.avg_armies_built.kmt +
        "</b> ｜ 紅 <b>" +
        a.avg_armies_built.ccp +
        "</b><br>累計將領傷亡：<b>" +
        a.total_generals_killed +
        " 陣亡</b> / <b>" +
        a.total_generals_wounded +
        " 負傷</b> · 10:1 輾壓 <b>" +
        a.total_overruns +
        "</b> 次</small></div></div>"
      : '<p class="muted">等待首局完成…</p>';
  } else if (tab === "cards") {
    const topCards = a.card_stats.slice(0, 25);
    const actMap = {
      event: "事件",
      go: "出兵",
      build: "組團",
      pc: "插旗",
      dip: "外交",
      leader: "調將",
      spy: "滲透",
      purge: "清剿",
      rebel: "策反",
      lower: "降膨",
      discard: "棄牌",
    };
    const fmtActs = (obj) =>
      Object.entries(obj || {})
        .sort((x, y) => y[1] - x[1])
        .slice(0, 6)
        .map(([k, v]) => (actMap[k] || k) + ":" + v)
        .join(" · ");
    html += doneCount
      ? '<div class="sim-step-item"><small><b>國府出牌用途</b>：' +
        (fmtActs(a.card_play_totals.kmt) || "—") +
        "<br><b>中共出牌用途</b>：" +
        (fmtActs(a.card_play_totals.ccp) || "—") +
        '</small></div><div class="sim-steps">' +
        topCards
          .map(
            (c) =>
              '<div class="sim-step-item"><div class="sim-step-head"><span><b>' +
              c.card_id +
              "</b> " +
              c.title +
              "</span><small>共 " +
              c.plays +
              " 次</small></div><div class=\"sim-step-body\"><small>事件 " +
              c.as_event +
              " 次" +
              (c.event_win_rate !== null ? "（發動方勝率 <b>" + c.event_win_rate + "%</b>）" : "") +
              " · 行動點 " +
              c.as_oc +
              " 次</small></div></div>",
          )
          .join("") +
        "</div>"
      : '<p class="muted">等待首局完成…</p>';
  } else if (tab === "history") {
    const hist = readSimHistory();
    const rows = [1, 2, 3].map((scId) => {
      const r = hist[scId + ":" + st.profile] || { kmt: 0, ccp: 0, ija: 0, draw: 0 };
      const tot = r.kmt + r.ccp + r.ija + r.draw;
      const p1 = tot ? ((r.kmt * 100) / tot).toFixed(1) + "%" : "—";
      const p2 = tot ? ((r.ccp * 100) / tot).toFixed(1) + "%" : "—";
      return (
        '<div class="sim-step-item"><div class="sim-step-head"><span><b>' +
        scenes[scId] +
        "</b></span><small>累計 " +
        tot +
        " 局</small></div><div class=\"sim-step-body\">" +
        dot(1) +
        "國府 <b>" +
        p1 +
        "</b>（" +
        r.kmt +
        "勝） ｜ " +
        dot(2) +
        "中共 <b>" +
        p2 +
        "</b>（" +
        r.ccp +
        "勝）" +
        (r.ija ? " ｜ 日崩 " + r.ija : "") +
        "</div></div>"
      );
    });
    html +=
      '<p class="muted sim-note">本瀏覽器於「' +
      SIM_PROFILES[st.profile].label +
      '」下跨批次累計之歷史勝率：</p><div class="sim-steps">' +
      rows.join("") +
      "</div>" +
      btn("simClearHistory", "清除本機累計歷史勝率", "wide");
  } else {
    const list = b.summaries
      .map((g, idx) => ({ g, idx }))
      .sort((x, y) => y.g.game_no - x.g.game_no);
    html += list.length
      ? '<p class="muted sim-note">點任一局可檢視該局終局盤面，或單獨下載該局 JSON：</p><div class="sim-steps">' +
        list
          .map(
            ({ g, idx }) =>
              '<div class="sim-step-item' +
              (b.inspectIdx === idx ? " active-game" : "") +
              '"><div class="sim-step-head"><span><b>第 ' +
              g.game_no +
              " 局</b> · " +
              (g.winner_id ? dot(g.winner_id) + g.winner + "勝" : g.winner) +
              "</span><small>T" +
              g.total_turns +
              " · " +
              g.total_steps +
              " 步</small></div><div class=\"sim-step-body\"><small>" +
              g.reason +
              " · 得分 " +
              g.scores.kmt +
              ":" +
              g.scores.ccp +
              " · 出牌 " +
              g.total_card_choices +
              " · 種子 #" +
              g.seed +
              '</small></div><div class="sim-game-acts">' +
              btn("simInspect:" + idx, "看終局盤面") +
              btn("simDownloadOne:" + idx, "下載單局 JSON") +
              "</div></div>",
          )
          .join("") +
        "</div>"
      : '<p class="muted">正在並行模擬首批對局，請稍候數秒…</p>';
  }

  return html + "</div>";
}
function simSidebar() {
  if (simState?.batch) return simBatchSidebar();
  const st = simState;
  const p = st?.progress;
  const stats = p?.stats;
  const pct = p ? (p.done ? 100 : Math.min(99, Math.round((((p.turn - 1) + Math.min(p.round, 7) / 7) / p.maxTurns) * 100))) : 0;
  const spd = p && p.elapsedMs > 80 ? Math.round((p.step * 1000) / p.elapsedMs) : 0;
  const statusLbl = st.done
    ? p?.aborted
      ? "已中止"
      : p?.error
        ? "發生異常"
        : "模擬完成"
    : st.paused
      ? "已暫停"
      : "高速模擬中";
  const statusCls = st.done ? (p?.error ? "err" : "done") : st.paused ? "paused" : "run";

  let html =
    '<div class="banner between"><strong>' +
    icon("bolt") +
    ' 電腦快速模擬</strong><span class="sim-pill ' +
    statusCls +
    '">' +
    statusLbl +
    "</span></div>" +
    '<div class="sideinner sim-side">' +
    '<div class="sim-meta-line"><span>' +
    SIM_PROFILES[st.profile].label +
    "</span><span>種子 #" +
    st.seed +
    "</span></div>" +
    '<div class="sim-prog"><div class="sim-prog-bar"><i style="width:' +
    pct +
    '%"></i></div><div class="sim-prog-txt"><span>第 ' +
    (p?.turn || 1) +
    " / " +
    (p?.maxTurns || 10) +
    " 回合 · 第 " +
    (p?.round || 1) +
    " 輪</span><span>" +
    fmtDuration(p?.elapsedMs || 0) +
    (spd ? " · " + spd + " 步/秒" : "") +
    "</span></div></div>" +
    '<div class="sim-kpi-grid">' +
    '<div class="sim-kpi"><small>已紀錄步數</small><b>' +
    (p?.step || 0) +
    "</b></div>" +
    '<div class="sim-kpi"><small>出牌 / 會戰</small><b>' +
    (p?.cardChoiceCount || 0) +
    " 牌 · " +
    (stats?.battles?.total || 0) +
    " 戰</b></div>" +
    '<div class="sim-kpi"><small>雙方插旗</small><b>藍' +
    (stats?.flags_planted?.kmt || 0) +
    " · 紅" +
    (stats?.flags_planted?.ccp || 0) +
    "</b></div>" +
    '<div class="sim-kpi"><small>實控省區</small><b>藍' +
    (p?.provinces?.kmt || 0) +
    " · 紅" +
    (p?.provinces?.ccp || 0) +
    (sc === 2 ? " · 日" + (p?.provinces?.ija || 0) : "") +
    "</b></div></div>";

  if (st.done && p?.end) {
    html +=
      '<div class="sim-end-card"><div class="sim-end-win">' +
      (p.end.w ? dot(p.end.w) + side[p.end.w] + "勝利" : "和局") +
      "</div><small>" +
      p.end.reason +
      " · 比分 " +
      (p.scores?.kmt ?? 0) +
      " : " +
      (p.scores?.ccp ?? 0) +
      "</small></div>";
  }

  html += '<div class="sim-ctl-grid">';
  if (st.running) {
    html += btn("simPause", "暫停模擬", "wide") + btn("simAbort", "中止並產出紀錄", "wide");
  } else if (st.paused) {
    html +=
      btn("simResume", "繼續模擬", "primary wide") +
      btn("simDownload", "下載目前進度 JSON", "gold wide") +
      btn("simAbort", "結束並結算", "wide");
  } else if (st.done) {
    html +=
      btn("simDownload", "⬇ 下載完整模擬 JSON", "primary wide") +
      btn("simModal", "查看模擬統計摘要", "gold wide") +
      btn("simAgain", "再模擬一局（新種子）", "wide") +
      btn("home", "回到主選單", "wide");
  }
  html += "</div>";

  if (chosen) html += detail(chosen);

  // Step / Battle / Flag / Turn Explorer
  const tab = st.tab || "all";
  html +=
    '<div class="sim-tabs">' +
    [
      ["all", "步驟"],
      ["battle", "會戰"],
      ["flag", "插旗"],
      ["turn", "回合"],
    ]
      .map(([k, l]) => btn("simTab:" + k, l, tab === k ? "sel" : ""))
      .join("") +
    "</div>";

  const fullReport = st.report;
  if (tab === "turn") {
    const snaps = fullReport?.summary?.turn_snapshots || [];
    html += snaps.length
      ? '<div class="sim-turn-list">' +
        snaps
          .map(
            (sn) =>
              '<div class="sim-turn-row"><b>' +
              (sn.label === "start_of_game" ? "開局" : "T" + sn.turn + (sn.label === "end_of_game" ? " 終" : " 末")) +
              "</b><span>意志 藍" +
              sn.sw.kmt +
              "/紅" +
              sn.sw.ccp +
              "</span><span>省 藍" +
              sn.provinces.kmt +
              "/紅" +
              sn.provinces.ccp +
              (sc === 2 ? "/日" + sn.provinces.ija : "") +
              "</span><span>軍團 藍" +
              sn.armies.kmt +
              "/紅" +
              sn.armies.ccp +
              "</span></div>",
          )
          .join("") +
        "</div>"
      : '<p class="muted">暫停或模擬完成後顯示各回合完整快照。</p>';
  } else if (tab === "battle") {
    const list = fullReport ? [...fullReport.battles].reverse().slice(0, 60) : p?.recentBattles || [];
    html += list.length
      ? '<div class="sim-steps">' +
        list
          .map(
            (b) =>
              '<div class="sim-step-item"><div class="sim-step-head"><span><b>第 ' +
              b.battle_no +
              " 戰</b> · T" +
              b.turn +
              " · #" +
              b.step +
              " · " +
              b.location +
              "</span><small>" +
              b.scale +
              "</small></div><div class=" +
              '"sim-step-body">' +
              dot(b.attacker_id) +
              b.attacker +
              " " +
              b.att_sp +
              "兵 vs " +
              dot(b.defender_id) +
              b.defender +
              " " +
              b.def_sp +
              "兵 → <strong>" +
              b.winner +
              "勝</strong>（損 −" +
              b.losses.att +
              " / −" +
              b.losses.def +
              "）" +
              (b.dice
                ? "<br><small>骰果：攻 [" +
                  b.dice.att.join("+") +
                  "]" +
                  fmtDrm(b.mods.att) +
                  "=" +
                  b.totals.att +
                  " ｜ 守 [" +
                  b.dice.def.join("+") +
                  "]" +
                  fmtDrm(b.mods.def) +
                  "=" +
                  b.totals.def +
                  "</small>"
                : "") +
              "</div></div>",
          )
          .join("") +
        "</div>"
      : '<p class="muted">尚無會戰紀錄。</p>';
  } else if (tab === "flag") {
    const src = fullReport ? fullReport.steps : (p?.recentSteps || []).slice().reverse();
    const list = src
      .filter((x) => x.delta?.flags?.length || x.delta?.provinces?.length)
      .reverse()
      .slice(0, 80);
    html += list.length
      ? '<div class="sim-steps">' + list.map(simStepCard).join("") + "</div>"
      : '<p class="muted">尚無插旗或省控變動紀錄。</p>';
  } else {
    const list = fullReport ? fullReport.steps.slice(-80).reverse() : p?.recentSteps || [];
    html += list.length
      ? '<p class="muted sim-note">顯示最近 ' +
        list.length +
        " 步（完整 " +
        (p?.step || list.length) +
        " 步與每格兵力／手牌／變化量均收錄於下載 JSON）。</p>" +
        '<div class="sim-steps">' +
        list.map(simStepCard).join("") +
        "</div>"
      : '<p class="muted">正在初始化模擬對局…</p>';
  }

  return html + "</div>";
}
function renderSimBar() {
  const st = simState;
  const compact = mobile.matches;
  if (st.batch) {
    const b = st.batch;
    const doneCount = b.summaries.length;
    const target = b.target;
    const pct = target ? Math.min(100, Math.round((doneCount / target) * 100)) : 0;
    const elapsed = st.done ? b.durationMs : Math.round(performance.now() - b.startedAt);
    const kmtW = b.summaries.filter((x) => x.winner_id === 1).length;
    const ccpW = b.summaries.filter((x) => x.winner_id === 2).length;
    const summary =
      "已完成 " +
      doneCount +
      " / " +
      target +
      " 局 · 藍 " +
      kmtW +
      " 勝 / 紅 " +
      ccpW +
      " 勝 · 累計 " +
      b.totalSteps.toLocaleString() +
      " 步";
    const cta = st.done
      ? btn("simDownload", "⬇ 下載 JSON", "primary watch-next")
      : st.paused
        ? btn("simResume", "繼續", "primary watch-next")
        : btn("simPause", "暫停", "watch-next");
    if (compact) {
      $(".dock").innerHTML =
        '<button data-do="actions" class="watch-brief" aria-controls="orders" aria-expanded="' +
        (drawer === "actions") +
        '"><strong><b class="watch-label">' +
        (drawer === "actions" ? "收起" : "統計") +
        "</b>⚡ 批次模擬 " +
        doneCount +
        "/" +
        target +
        "</strong><span>" +
        summary +
        "</span><small>耗時 " +
        fmtDuration(elapsed) +
        "</small></button>" +
        cta;
      $(".strip").innerHTML = "";
    } else {
      $(".dock").innerHTML = "";
      $(".strip").innerHTML =
        '<div class="sim-strip">' +
        '<div class="sim-strip-info"><strong>' +
        icon("bolt") +
        " 批次快速模擬（" +
        target +
        " 局）· " +
        scenes[sc] +
        "</strong><span>" +
        summary +
        " · 耗時 " +
        fmtDuration(elapsed) +
        '</span><div class="sim-prog-bar"><i style="width:' +
        pct +
        '%"></i></div></div>' +
        '<div class="sim-strip-acts">' +
        (st.done
          ? (doneCount
              ? btn("simModal", "批次報告", "gold") +
                btn("simDownloadSummary", "精簡摘要") +
                btn("simDownload", "⬇ 下載完整 " + doneCount + " 局 JSON", "primary")
              : btn("simAgain", "重新模擬", "primary"))
          : st.paused
            ? btn("simAbort", "結束") +
              (doneCount ? btn("simDownload", "下載已完成 JSON", "gold") : "") +
              btn("simResume", "繼續模擬", "primary")
            : btn("simAbort", "停止保留") + btn("simPause", "暫停派發", "primary")) +
        "</div></div>";
    }
    return;
  }
  const p = st?.progress;
  const pct = p ? (p.done ? 100 : Math.min(99, Math.round((((p.turn - 1) + Math.min(p.round, 7) / 7) / p.maxTurns) * 100))) : 0;
  const summary = st.done
    ? (p?.end ? (p.end.w ? side[p.end.w] + "勝利" : "和局") + " · " + p.end.reason : "模擬已結束")
    : st.paused
      ? "模擬已暫停 · 第 " + (p?.turn || 1) + " 回合 · " + (p?.step || 0) + " 步"
      : "第 " + (p?.turn || 1) + " / " + (p?.maxTurns || 10) + " 回合 · 第 " + (p?.step || 0) + " 步 · " + (p?.stats?.battles?.total || 0) + " 戰";
  const cta = st.done
    ? btn("simDownload", "⬇ 下載 JSON", "primary watch-next")
    : st.paused
      ? btn("simResume", "繼續模擬", "primary watch-next")
      : btn("simPause", "暫停", "watch-next");
  if (compact) {
    $(".dock").innerHTML =
      '<button data-do="actions" class="watch-brief" aria-controls="orders" aria-expanded="' +
      (drawer === "actions") +
      '"><strong><b class="watch-label">' +
      (drawer === "actions" ? "收起" : "監控") +
      "</b>⚡ 快速模擬 · " +
      pct +
      "%</strong><span>" +
      summary +
      "</span><small>種子 #" +
      st.seed +
      " · " +
      fmtDuration(p?.elapsedMs || 0) +
      "</small></button>" +
      cta;
    $(".strip").innerHTML = "";
  } else {
    $(".dock").innerHTML = "";
    $(".strip").innerHTML =
      '<div class="sim-strip">' +
      '<div class="sim-strip-info"><strong>' +
      icon("bolt") +
      " 電腦快速模擬 · " +
      scenes[sc] +
      "</strong><span>" +
      summary +
      " · 種子 #" +
      st.seed +
      " · 耗時 " +
      fmtDuration(p?.elapsedMs || 0) +
      '</span><div class="sim-prog-bar"><i style="width:' +
      pct +
      '%"></i></div></div>' +
      '<div class="sim-strip-acts">' +
      (st.done
        ? btn("simModal", "統計摘要", "gold") +
          btn("simAgain", "再模擬一局") +
          btn("simDownload", "⬇ 下載完整對戰 JSON", "primary")
        : st.paused
          ? btn("simAbort", "結束") +
            btn("simDownload", "下載目前 JSON", "gold") +
            btn("simResume", "繼續模擬", "primary")
          : btn("simAbort", "提前結束") + btn("simPause", "暫停模擬", "primary")) +
      "</div></div>";
  }
}
function showSimBatchModal() {
  const b = simState?.batch;
  if (!b || !b.summaries.length) return;
  const elapsed = simState.done ? b.durationMs : Math.round(performance.now() - b.startedAt);
  const { meta: m, aggregate: a } = aggregateBatch(b.summaries, {
    sc,
    targetGames: b.target,
    baseSeed: simState.seed,
    profile: simState.profile,
    durationMs: elapsed,
    aborted: b.aborted,
  });
  const reasonRows = Object.entries(a.win_reasons)
    .sort((x, y) => y[1] - x[1])
    .map(
      ([k, v]) =>
        "<tr><td>" +
        k +
        "</td><td>" +
        v +
        " 局</td><td>" +
        ((v * 100) / m.completed_games).toFixed(1) +
        "%</td></tr>",
    )
    .join("");
  const topCards = a.card_stats
    .slice(0, 8)
    .map(
      (c) =>
        "<tr><td>" +
        c.card_id +
        " " +
        c.title +
        "</td><td>" +
        c.plays +
        "</td><td>" +
        c.as_event +
        "</td><td>" +
        (c.event_win_rate !== null ? c.event_win_rate + "%" : "—") +
        "</td></tr>",
    )
    .join("");
  modal(
    "批次快速模擬完成 · " + m.completed_games + " 局統計報告",
    '<div class="sim-modal">' +
      '<div class="sim-modal-hero">' +
      simWinMeter(a.wins, m.completed_games) +
      '<div class="sim-modal-sub">' +
      m.scenario_name +
      "（" +
      m.years +
      "） · " +
      m.ai_profile_label +
      " · 起始種子 #" +
      m.base_seed +
      " · 耗時 " +
      fmtDuration(m.duration_ms) +
      "</div></div>" +
      '<div class="sim-modal-grid">' +
      "<div><small>完成局數／錯誤</small><b>" +
      m.completed_games +
      " / " +
      m.target_games +
      " 局（" +
      m.errors +
      " 誤）</b></div>" +
      "<div><small>累計總步數</small><b>" +
      m.total_steps_all_games.toLocaleString() +
      " 步</b></div>" +
      "<div><small>累計出牌選擇</small><b>" +
      m.total_card_choices_all_games.toLocaleString() +
      " 次</b></div>" +
      "<div><small>累計會戰（均回）</small><b>" +
      m.total_battles_all_games.toLocaleString() +
      " 戰（" +
      a.avg_turns +
      " 回）</b></div>" +
      "<div><small>場均插旗</small><b>藍" +
      a.avg_flags_planted.kmt +
      " · 紅" +
      a.avg_flags_planted.ccp +
      (m.scenario === 2 ? " · 日" + a.avg_flags_planted.ija : m.scenario === 1 ? " · 灰" + a.avg_flags_planted.warlord : "") +
      "</b></div>" +
      "<div><small>場均得分</small><b>藍 " +
      a.avg_scores.kmt +
      " ： 紅 " +
      a.avg_scores.ccp +
      "</b></div></div>" +
      '<div class="sim-modal-table-wrap"><table class="sim-modal-table"><thead><tr><th>結束方式 / 勝因</th><th>局數</th><th>比例</th></tr></thead><tbody>' +
      reasonRows +
      "</tbody></table></div>" +
      (topCards
        ? '<div class="sim-modal-table-wrap"><table class="sim-modal-table"><thead><tr><th>熱門關鍵卡牌（前 8 名）</th><th>總出牌</th><th>發動事件</th><th>發動方勝率</th></tr></thead><tbody>' +
          topCards +
          "</tbody></table></div>"
        : "") +
      '<p class="muted sim-modal-hint">完整批次 JSON 檔收錄全部 ' +
      m.completed_games +
      " 局之完整 " +
      m.total_steps_all_games.toLocaleString() +
      " 步決策紀錄、全部 " +
      m.total_card_choices_all_games.toLocaleString() +
      " 次出牌選擇（含手牌與候選評分）、會戰骰果與可重現回放牌序（約 " +
      fmtBytes(b.totalBytes) +
      "）。</p>" +
      '<div class="sim-modal-acts">' +
      btn("simDownload", "⬇ 下載完整 " + m.completed_games + " 局模擬 JSON（約 " + fmtBytes(b.totalBytes) + "）", "primary wide") +
      btn("simDownloadSummary", "下載精簡統計摘要 JSON（不含逐步行軍細節）", "gold wide") +
      btn("close", "檢視逐局盤面與詳細統計", "wide") +
      btn("simAgain", "再模擬 " + b.target + " 局（新種子）", "wide") +
      btn("home", "回到主選單", "wide") +
      "</div></div>",
  );
}
function showSimResultModal() {
  if (simState?.batch) return showSimBatchModal();
  const rep = simState?.report;
  if (!rep) return;
  const r = rep.result;
  const m = rep.meta;
  const st = rep.summary;
  const prettyBytes = new Blob([JSON.stringify(rep, null, 2)]).size;
  const sizeLabel =
    prettyBytes >= 1024 * 1024
      ? (prettyBytes / (1024 * 1024)).toFixed(2) + " MB"
      : Math.round(prettyBytes / 1024) + " KB";
  const snaps = (st.turn_snapshots || [])
    .map(
      (sn) =>
        "<tr><td>" +
        (sn.label === "start_of_game" ? "開局" : "T" + sn.turn) +
        "</td><td>" +
        sn.sw.kmt +
        " / " +
        sn.sw.ccp +
        "</td><td>" +
        (sn.pol ? (sn.pol > 0 ? "紅+" : "藍+") + Math.abs(sn.pol) : "中立") +
        "</td><td>" +
        sn.provinces.kmt +
        " / " +
        sn.provinces.ccp +
        (m.scenario === 2 ? " / 日" + sn.provinces.ija : "") +
        "</td><td>" +
        sn.armies.kmt +
        " / " +
        sn.armies.ccp +
        "</td></tr>",
    )
    .join("");
  modal(
    "快速模擬完成 · " + (r.winner_id ? side[r.winner_id] + "勝利" : r.winner),
    '<div class="sim-modal">' +
      '<div class="sim-modal-hero">' +
      '<div class="sim-modal-win">' +
      (r.winner_id ? dot(r.winner_id) : "") +
      "<strong>" +
      (r.winner_id ? side[r.winner_id] + "勝利" : r.winner) +
      "</strong></div>" +
      '<div class="sim-modal-reason">' +
      r.reason +
      "　｜　終局得分 藍 " +
      r.scores.kmt +
      " ： 紅 " +
      r.scores.ccp +
      "</div>" +
      '<div class="sim-modal-sub">' +
      m.scenario_name +
      "（" +
      m.years +
      "） · " +
      m.ai_profile_label +
      " · 種子 #" +
      m.seed +
      "</div></div>" +
      '<div class="sim-modal-grid">' +
      "<div><small>總回合／步數</small><b>" +
      m.total_turns +
      " 回合 / " +
      m.total_steps +
      " 步</b></div>" +
      "<div><small>模擬耗時</small><b>" +
      fmtDuration(m.duration_ms) +
      "</b></div>" +
      "<div><small>總會戰（輾壓）</small><b>" +
      st.battles.total +
      " 戰（" +
      st.battles.overruns +
      "）</b></div>" +
      "<div><small>將領陣亡／負傷</small><b>" +
      st.battles.generals_killed +
      " 亡 / " +
      st.battles.generals_wounded +
      " 傷</b></div>" +
      "<div><small>插旗總計</small><b>藍" +
      st.flags_planted.kmt +
      " · 紅" +
      st.flags_planted.ccp +
      (m.scenario === 2 ? " · 日" + st.flags_planted.ija : m.scenario === 1 ? " · 灰" + st.flags_planted.warlord : "") +
      "</b></div>" +
      "<div><small>新組建兵團</small><b>藍 " +
      st.armies_built.kmt +
      " · 紅 " +
      st.armies_built.ccp +
      "</b></div></div>" +
      '<div class="sim-modal-table-wrap"><table class="sim-modal-table"><thead><tr><th>時點</th><th>意志 藍/紅</th><th>政治</th><th>省控 藍/紅</th><th>軍團 藍/紅</th></tr></thead><tbody>' +
      snaps +
      "</tbody></table></div>" +
      '<p class="muted sim-modal-hint">JSON 檔內含完整 ' +
      m.total_steps +
      " 步決策紀錄、雙方手牌、每步兵力／插旗／省控／軌條變化量、" +
      rep.battles.length +
      " 場會戰完整骰果與可重現回放牌序（約 " +
      sizeLabel +
      "）。</p>" +
      '<div class="sim-modal-acts">' +
      btn("simDownload", "⬇ 下載模擬對戰 JSON 檔（" + m.total_steps + " 步）", "primary wide") +
      btn("close", "檢視最終戰局與逐步紀錄", "wide") +
      btn("simAgain", "再模擬一局（新種子）", "wide") +
      btn("home", "回到主選單", "wide") +
      "</div></div>",
  );
}
function triggerJsonDownload(blob, filename, msg) {
  const a = document.createElement("a");
  a.download = filename;
  a.href = URL.createObjectURL(blob);
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 15000);
  toast(msg + "（" + fmtBytes(blob.size) + "）");
}
function downloadSimJson(onlySummary = false, singleIndex = -1) {
  if (simState?.batch) {
    const b = simState.batch;
    if (!b.summaries.length) {
      toast("目前尚無已完成的對局可下載");
      return;
    }
    if (singleIndex >= 0 && b.gameJsons[singleIndex]) {
      const g = b.summaries[singleIndex];
      const blob = new Blob([b.gameJsons[singleIndex]], { type: "application/json;charset=utf-8" });
      return triggerJsonDownload(
        blob,
        "江山與民心-模擬-" + scenes[sc] + "-第" + g.game_no + "局-seed" + g.seed + "-" + g.winner + ".json",
        "已下載第 " + g.game_no + " 局完整紀錄 JSON",
      );
    }
    const elapsed = simState.done ? b.durationMs : Math.round(performance.now() - b.startedAt);
    const metaOpts = {
      sc,
      targetGames: b.target,
      baseSeed: simState.seed,
      profile: simState.profile,
      durationMs: elapsed,
      aborted: b.aborted,
    };
    if (onlySummary) {
      const { meta, aggregate } = aggregateBatch(b.summaries, metaOpts);
      const summaryDoc = {
        schema: "jiangshan-minxin-batch-summary-v1",
        generated_at: new Date().toISOString(),
        meta,
        aggregate,
        games: b.summaries.map(({ card_use, ...rest }) => rest),
      };
      const blob = new Blob([JSON.stringify(summaryDoc, null, 2)], { type: "application/json;charset=utf-8" });
      return triggerJsonDownload(
        blob,
        "江山與民心-模擬摘要-" + scenes[sc] + "-" + b.summaries.length + "局-seed" + simState.seed + ".json",
        "已下載 " + b.summaries.length + " 局精簡統計摘要 JSON",
      );
    }
    // Zero-lag chunked Blob streaming assembly for 10/30/100 full games!
    const chunks = buildBatchJsonChunks(b.summaries, b.gameJsons, metaOpts);
    const blob = new Blob(chunks, { type: "application/json;charset=utf-8" });
    return triggerJsonDownload(
      blob,
      "江山與民心-完整模擬-" +
        scenes[sc] +
        "-" +
        simState.profile +
        "-" +
        b.summaries.length +
        "局-seed" +
        simState.seed +
        ".json",
      "已下載完整 " + b.summaries.length + " 局模擬 JSON（共 " + b.totalSteps.toLocaleString() + " 步）",
    );
  }
  const rep = simState?.report;
  if (!rep) {
    toast("模擬仍在進行中，請先暫停或等待對局結束");
    return;
  }
  const text = JSON.stringify(rep, null, 2);
  const blob = new Blob([text], { type: "application/json;charset=utf-8" });
  const wName = rep.result.winner || "未完成";
  triggerJsonDownload(
    blob,
    "江山與民心-模擬-" +
      rep.meta.scenario_name +
      "-" +
      rep.meta.ai_profile +
      "-seed" +
      rep.meta.seed +
      "-" +
      wName +
      ".json",
    "已下載模擬紀錄 JSON（共 " + rep.meta.total_steps + " 步）",
  );
}
function stopBatchPool() {
  for (const w of simPool) {
    try {
      w.terminate();
    } catch {}
  }
  simPool = [];
}
function finishBatch(aborted = false) {
  stopBatchPool();
  if (!simState?.batch) return;
  simState.running = false;
  simState.paused = false;
  simState.done = true;
  simState.batch.aborted = aborted;
  simState.batch.durationMs = Math.round(performance.now() - simState.batch.startedAt);
  render();
  if (simState.batch.summaries.length) showSimBatchModal();
}
function dispatchNextBatchGame(w) {
  if (!simState?.batch || !simState.running || simState.paused || w._busy) return;
  const b = simState.batch;
  if (b.nextIdx >= b.target) return;
  const idx = b.nextIdx++;
  b.inFlight++;
  w._busy = true;
  w.postMessage({
    cmd: "runGame",
    sc,
    seed: (simState.seed + idx) >>> 0,
    profile: simState.profile,
    gameNo: idx + 1,
  });
}
function startBatchSimulation(baseSeed, targetCount) {
  const numWorkers = Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 4) - 1), targetCount);
  simState = {
    running: true,
    paused: false,
    done: false,
    profile: simProfile,
    seed: baseSeed,
    progress: null,
    report: null,
    tab: "games",
    batch: {
      target: targetCount,
      workers: numWorkers,
      startedAt: performance.now(),
      durationMs: 0,
      nextIdx: 0,
      inFlight: 0,
      aborted: false,
      summaries: [],
      gameJsons: [],
      states: [],
      totalSteps: 0,
      totalBytes: 0,
      inspectIdx: -1,
    },
  };
  render();
  bindMap();
  fit = true;
  transform();
  for (let wi = 0; wi < numWorkers; wi++) {
    const w = new Worker("./sim_worker.mjs", { type: "module" });
    w.onmessage = ({ data }) => {
      w._busy = false;
      if (!simState?.batch) return;
      const b = simState.batch;
      b.inFlight = Math.max(0, b.inFlight - 1);
      if (data.type === "gameDone") {
        const pos = b.summaries.length;
        b.summaries.push(data.summary);
        b.gameJsons.push(data.gameJson);
        b.states.push(data.state);
        b.totalSteps += data.summary.total_steps || 0;
        b.totalBytes += data.byteSize || data.gameJson.length;
        if (data.summary.completed) recordSimHistory(sc, simState.profile, data.summary.winner_id);
        if (b.inspectIdx < 0) {
          s = data.state;
        }
      } else if (data.type === "gameError") {
        console.error("Batch sim game error:", data.error);
      }
      if (b.summaries.length >= b.target || (b.nextIdx >= b.target && b.inFlight === 0)) {
        finishBatch(false);
        return;
      }
      render();
      if (simState.running && !simState.paused) dispatchNextBatchGame(w);
    };
    w.onerror = (e) => {
      w._busy = false;
      console.error(e);
      if (!simState?.batch) return;
      simState.batch.inFlight = Math.max(0, simState.batch.inFlight - 1);
      toast("部分背景模擬執行緒異常，已繼續其餘工作");
    };
    simPool.push(w);
    dispatchNextBatchGame(w);
  }
}
function startSimulation(overrideSeed = null) {
  if (!assetsReady && typeof HTMLImageElement !== "undefined") {
    return preloadAllAssets(sc, 4, () => startSimulation(overrideSeed));
  }
  preloading = false;
  stop();
  drawer = "";
  mapOnly = false;
  mapWidth = mapHeight = 0;
  lock = false;
  dialog.close();
  dialog.innerHTML = "";
  const parsedSeed =
    overrideSeed !== null
      ? overrideSeed >>> 0
      : simSeedInput.trim()
        ? (parseInt(simSeedInput.trim(), 10) >>> 0)
        : (Math.random() * 2 ** 31) >>> 0;
  s = createGame(sc, 3, parsedSeed);
  mode = 4;
  hand = filter = panel = "";
  origin = chosen = peek = 0;
  paused = false;
  view = 0;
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
    '</div></div><aside class="side" id="orders"></aside></div><div class="strip" id="cards"></div><nav class="dock" aria-label="模擬控制"></nav>' +
    btn("restore", icon("shrink"), "restore-map", "返回操作介面") +
    "</div>";
  if (simCount > 1) return startBatchSimulation(parsedSeed, simCount);
  simState = {
    running: true,
    paused: false,
    done: false,
    profile: simProfile,
    seed: parsedSeed,
    progress: null,
    report: null,
    tab: "all",
  };
  render();
  bindMap();
  fit = true;
  transform();
  simWorker = new Worker("./sim_worker.mjs", { type: "module" });
  simWorker.onmessage = ({ data }) => {
    if (!simState) return;
    if (data.state) s = data.state;
    if (data.progress) simState.progress = data.progress;
    if (data.report) simState.report = data.report;
    if (data.type === "started") {
      simState.seed = data.seed;
      render();
    } else if (data.type === "progress") {
      render();
    } else if (data.type === "paused") {
      simState.running = false;
      simState.paused = true;
      render();
    } else if (data.type === "resumed") {
      simState.running = true;
      simState.paused = false;
      render();
    } else if (data.type === "done") {
      simWorker?.terminate();
      simWorker = null;
      simState.running = false;
      simState.paused = false;
      simState.done = true;
      if (data.report?.result?.completed) recordSimHistory(sc, simState.profile, data.report.result.winner_id);
      render();
      showSimResultModal();
    }
  };
  simWorker.onerror = (e) => {
    console.error(e);
    simWorker?.terminate();
    simWorker = null;
    if (simState) {
      simState.running = false;
      simState.done = true;
      render();
    }
    toast("背景模擬程序異常中斷");
  };
  simWorker.postMessage({ cmd: "start", sc, seed: parsedSeed, profile: simProfile });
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
  if (simming()) {
    $(".side").innerHTML = simSidebar();
    refreshDock();
    mapDraw();
    transform();
    return;
  }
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
    (human() ? "玩家指揮" : s.end ? "" : "深思電腦") +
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
    (u.loss > 0 ? '<div class="clash-dmg" aria-label="傷亡 ' + u.loss + ' 兵力">−' + u.loss + "</div>" : "") +
    '<div class="clash-win-badge">勝</div>' +
    "</div>" +
    '<div class="clash-name">' +
    u.gName +
    (u.sub ? " <small>+" + u.sub + " 副將</small>" : "") +
    "</div>" +
    '<div class="clash-sp">兵力 <b>' +
    u.sp +
    " 兵</b></div>" +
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
    (u.loss > 0 ? '<strong class="loss-num">−' + u.loss + " 兵</strong>" : "<span>無傷亡（0 兵）</span>") +
    "</div></div>";

  modal(
    name(r.i) + "會戰",
    '<div class="clash-stage stage-faceoff" id="clashStage">' +
      '<div class="clash-arena">' +
      fighterCard(sides[0]) +
      '<div class="clash-mid"><div class="clash-vs">對決</div><div class="clash-spark"></div></div>' +
      fighterCard(sides[1]) +
      "</div>" +
      '<div class="clash-meta">' +
      '<div class="clash-scale"><strong>' +
      scaleText +
      "</strong><span>總參戰兵力 " +
      r.total +
      " 兵</span></div>" +
      '<div class="clash-drm-bar">' +
      "<span>進攻方修正 <b>" +
      fmtDrm(sides[0].drm) +
      "</b></span>" +
      "<span>防禦方修正 <b>" +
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
      " 兵 · 守損 " +
      r.dl +
      " 兵</div>" +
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
            ["", "分", "勝利分", "折合省"][sc] +
            "</h3>" +
            p[h] +
            " 省 · " +
            s.sw[h] +
            " 意志<br>首都 " +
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
          " 意志<br><small>" +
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
  hideAiThinking();
  worker?.terminate();
  worker = null;
  simWorker?.terminate();
  simWorker = null;
  stopBatchPool();
  busy = false;
}
function schedule(step = false) {
  if (!s || paused || busy || simming()) return;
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
  let kind = s.q[0]?.k;
  let thinkDelay =
    watching() || (!["march", "flags", "leader"].includes(kind) && !(kind === "redeploy" && s.q[0]?.n < 4))
      ? 0
      : 380;
  showAiThinking(turn(), thinkDelay);
  let task = ++job;
  worker = new Worker("./worker.mjs", { type: "module" });
  worker.onmessage = ({ data }) => {
    if (task != job) return;
    hideAiThinking();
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
      (a.en ? "<p>目標 " + name(a.j) + " 駐軍 " + sp(s, a.j) + " 兵力。移入後將開戰。</p>" : "") +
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
  if (k === "cancelLoad") {
    preloadSeq++;
    preloading = false;
    return lobby();
  }
  if (preloading) return;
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
  if (cmd == "updates") return showChangelog();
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
  if (cmd == "simCount" && SIM_COUNTS.includes(n)) {
    simCount = n;
    return lobby();
  }
  if (cmd == "simProf" && SIM_PROFILES[arg]) {
    simProfile = arg;
    return lobby();
  }
  if (k == "simPause") {
    if (simState?.batch) {
      simState.running = false;
      simState.paused = true;
      render();
      return;
    }
    simWorker?.postMessage({ cmd: "pause" });
    return;
  }
  if (k == "simResume") {
    if (simState?.batch) {
      simState.running = true;
      simState.paused = false;
      for (const w of simPool) dispatchNextBatchGame(w);
      render();
      return;
    }
    simWorker?.postMessage({ cmd: "resume" });
    return;
  }
  if (k == "simAbort") {
    if (simState?.batch) return finishBatch(true);
    simWorker?.postMessage({ cmd: "abort" });
    return;
  }
  if (k == "simDownload") return downloadSimJson(false);
  if (k == "simDownloadSummary") return downloadSimJson(true);
  if (cmd == "simDownloadOne") return downloadSimJson(false, n);
  if (cmd == "simInspect" && simState?.batch?.states[n]) {
    simState.batch.inspectIdx = n;
    s = simState.batch.states[n];
    chosen = 0;
    render();
    toast("已切換盤面至第 " + simState.batch.summaries[n].game_no + " 局終局狀態");
    return;
  }
  if (k == "simClearHistory") {
    clearSimHistory();
    render();
    toast("已清除本機累計歷史勝率");
    return;
  }
  if (k == "simModal") return showSimResultModal();
  if (k == "simAgain") {
    simSeedInput = "";
    return startSimulation((Math.random() * 2 ** 31) >>> 0);
  }
  if (cmd == "simTab" && simState) {
    simState.tab = arg;
    render();
    return;
  }
  if (/^sc\d/.test(k)) {
    sc = +k[2];
    return lobby();
  }
  if (/^mode\d/.test(k)) {
    mode = +k[4];
    return lobby();
  }
  if (k == "start" && mode === 4) return startSimulation();
  if (k == "start" && store(0) && !JSON.parse(store(0)).end)
    return modal(
      "開始新戰役",
      "<p>目前的自動存檔會被取代。手動存檔不受影響。</p>" + btn("new", "確定開新局", "primary wide"),
    );
  if (k == "start" || k == "new") return start(createGame(sc, mode));
  if (k == "menu") {
    if (simming()) {
      if (simState.running) {
        if (simState.batch) {
          simState.running = false;
          simState.paused = true;
        } else simWorker?.postMessage({ cmd: "pause" });
      }
      const hasData = !!(simState.report || simState.batch?.summaries?.length);
      return modal(
        "快速模擬選單",
        '<div class="stack">' +
          (hasData ? btn("simDownload", "⬇ 下載完整模擬 JSON", "primary") : "") +
          (simState.batch && hasData ? btn("simDownloadSummary", "下載精簡統計摘要 JSON", "gold") : "") +
          (simState.done && hasData ? btn("simModal", "模擬統計摘要") : "") +
          btn("status", "目前戰略總覽") +
          btn("simAgain", "重新模擬（新種子）") +
          btn("notes", "規則補判") +
          btn("home", "回到主選單") +
          "</div>",
      );
    }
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
