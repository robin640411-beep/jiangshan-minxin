// Exercise mobile transitions with the real engine and a minimal UI stub, without a browser or network.
import fs from "node:fs";
import assert from "node:assert/strict";
import * as E from "../dist/engine.mjs";
const nodes = new Map();
class Box {
  constructor() {
    this.classes = new Set();
    this.classList = { toggle: (k, v) => (v ? this.classes.add(k) : this.classes.delete(k)) };
    this.dataset = {};
    this.style = {};
    this.children = [];
    this.clientWidth = 390;
    this.clientHeight = 844;
    this.open = false;
    this.innerHTML = "";
  }
  querySelector(key) {
    return box(key);
  }
  append(el) {
    this.children.push(el);
  }
  remove() {}
  after() {}
  setAttribute() {}
  scrollIntoView() {}
  closest() {
    return null;
  }
  showModal() {
    this.open = true;
  }
  close() {
    this.open = false;
  }
  getBoundingClientRect() {
    return { top: 773, bottom: 825 };
  }
}
function box(key) {
  if (key === ".officers") return null;
  if (!nodes.has(key)) nodes.set(key, new Box());
  return nodes.get(key);
}
const media = { matches: true, addEventListener() {} };
const store = new Map();
Object.assign(globalThis, {
  matchMedia: () => media,
  window: {},
  devicePixelRatio: 1,
  Image: Box,
  localStorage: { getItem: (k) => store.get(k), setItem: (k, v) => store.set(k, v) },
  document: { querySelector: box, addEventListener() {}, createElement: () => new Box() },
});
let source = fs
  .readFileSync("dist/game.mjs", "utf8")
  .replaceAll(/from "(\.\/.+?\.mjs)"/g, (_, s) => 'from "' + new URL("../dist/" + s, import.meta.url) + '"');
source += "\nexport {command,start,play,refreshDock,render};";
let ui;
if (process.argv.includes("--portable")) {
  const html = fs.readFileSync("../06_網頁試玩發行版/江山與民心_網頁試玩版_0.5_離線.html", "utf8");
  const script = html.split("<script>")[1].split("</script>")[0];
  assert.ok(script.endsWith("})();"));
  ui = new Function(
    "return " + script.slice(0, -5) + "return {command,start,play,refreshDock,render,asset,workerURL,simWorkerURL};})();",
  )();
  const worker = await (await fetch(ui.workerURL)).text();
  const s = E.createGame(1, 0, 442);
  let reply;
  new Function("postMessage", "onmessage", "state", worker + "\nonmessage({data:state})")(
    (result) => (reply = result),
    null,
    E.getPlayerView(s, s.q[0].h),
  );
  assert.ok(!reply.error && E.legalActions(s)[reply.index]);
  const simWorkerCode = await (await fetch(ui.simWorkerURL)).text();
  let simReply;
  new Function("postMessage", "onmessage", simWorkerCode + '\nonmessage({data:{cmd:"runGame",sc:1,seed:442,profile:"fast",gameNo:1}})')(
    (result) => (simReply = result),
    null,
  );
  assert.ok(simReply && simReply.type === "gameDone" && simReply.summary?.winner, "portable simWorker failed");
  for (let rel of fs.readdirSync("dist/art", { recursive: true })) {
    if (!rel.endsWith(".webp") || rel === "a1/overview.webp") continue;
    const path = "art/" + rel;
    const bytes = Buffer.from(await (await fetch(ui.asset(path))).arrayBuffer());
    assert.ok(bytes.equals(fs.readFileSync("dist/" + path)), path);
  }
  console.log("portable AI move, simWorker, and embedded WebP files passed");
} else ui = await import("data:text/javascript;base64," + Buffer.from(source).toString("base64"));
const click = ui.command,
  state = () => box(".board").dataset.drawer,
  phase = () => box(".dock").innerHTML;
for (const sc of [1, 2, 3]) {
  const s = E.createGame(sc, 0, 331);
  ui.start(s);
  assert.equal(state(), "");
  assert.ok(box("dialog").open);
  assert.equal(box(".strip .hand").innerHTML, "");
  click("unlock");
  assert.equal(state(), "");
  click("actions");
  assert.equal(state(), "actions");
  click("cards");
  assert.equal(state(), "cards");
  click("cards");
  assert.equal(state(), "");
  click("wideMap");
  assert.ok(box(".board").classes.has("map-only"));
  click("restore");
  assert.ok(!box(".board").classes.has("map-only"));
  const pos = () =>
    box(".world")
      .style.transform.match(/-?[\d.]+/g)
      .map(Number);
  const [x, y] = pos();
  const rotate = (w, h) => {
    box(".map").clientWidth = w;
    box(".map").clientHeight = h;
    window.onresize();
  };
  rotate(844, 390);
  assert.ok(Math.abs(pos()[0] - x - 227) < 0.001 && Math.abs(pos()[1] - y + 227) < 0.001);
  rotate(390, 844);
  assert.deepEqual(pos(), [x, y]);
  while (s.q[0].k !== "play") {
    ui.play(E.legalActions(s).find((a) => a.skip));
    if (box("dialog").open) click("unlock");
  }
  assert.equal(state(), "");
  const id = s.hand[s.q[0].h][0];
  const saved = E.saveGame(s);
  click("cards");
  click("hand:" + id);
  assert.equal(state(), "actions");
  assert.ok(phase().includes(E.C[id].title));
  click("actions");
  assert.equal(state(), "");
  click("actions");
  assert.ok(phase().includes(E.C[id].title));
  click("back");
  assert.equal(state(), "cards");
  assert.equal(E.saveGame(s), saved);
  for (const k of ["react", "evade", "support", "choice", "bid"]) {
    const old = s.q[0];
    s.q[0] = { k, h: old.h, window: "pre", kind: "air", title: "等待反應" };
    ui.refreshDock();
    assert.match(phase(), /pending/);
    s.q[0] = old;
  }
  media.matches = false;
  ui.refreshDock();
  assert.ok(!box(".board").classes.has("compact"));
  media.matches = true;
  console.log("scenario", sc, "drawer logic passed");
}

// Reopen a watch game after a three-point airlift (v5: one complete order = one watch step).
const { watchStep, verifyWatch } = await import("../dist/watch.mjs");
const v = E.createGame(1, 3, 331);
while (v.q[0].k !== "play") watchStep(v, E.legalActions(v).find((a) => a.skip).index);
watchStep(v, E.legalActions(v).find((a) => a.act === "go" && a.i === 30).index);
while (v.q[0].k === "react") watchStep(v, E.legalActions(v).find((a) => a.skip).index);
watchStep(v, E.legalActions(v).find((a) => a.air && a.j === 41).index);
const midway = E.saveGame(v);
const loaded = E.loadGame(midway);
assert.ok(verifyWatch(loaded), "watch reload replay failed");
ui.start(loaded);
assert.ok(phase().includes("−3 移動力"));
console.log("resume and inspect watched airlift passed");
