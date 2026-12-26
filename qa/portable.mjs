// Package resources as inline JS and object URLs. No server or third-party dependencies.
import fs from "node:fs";
import assert from "node:assert/strict";
import * as E from "../dist/engine.mjs";
import * as B from "../dist/board.mjs";
const read = (path) => fs.readFileSync("dist/" + path, "utf8");
const encode = (path) => fs.readFileSync("dist/" + path, "base64");
function inline(src) {
  return src
    .replace(/^export /gm, "")
    .replace('import * as E from "./engine.mjs";', "")
    .replace(
      /import (\{[^}]*\}) from "\.\/(board|engine)\.mjs";/g,
      (_, names, id) => "const " + names + "=" + (id === "board" ? "B" : "E") + ";",
    );
}
const wrap = (key, src, exports) =>
  "const " + key + "=(()=>{\n" + inline(src) + "\nreturn {" + Object.keys(exports).join(",") + "};})();\n";
const engine = wrap(
  "E",
  read("engine.mjs").replace(
    'import D from "./data.mjs";',
    () => read("data.mjs").replace(/^export default /, "const D=") + ";\n",
  ),
  E,
);
const board = wrap(
  "B",
  read("board.mjs").replace(
    /tile\.src = "art\/a1\/" \+ key \+ "\.webp(?:\?[^"]*)?";/,
    'tile.src = asset("art/a1/" + key + ".webp");',
  ),
  B,
);
const worker =
  '"use strict";\n' + engine + inline(read("ai.mjs")) + "\n" + read("worker.mjs").replace(/^import .*\n/, "");
new Function(worker);
const simWorker =
  '"use strict";\n' +
  engine +
  "const AI=(()=>{\n" +
  inline(read("ai.mjs")) +
  "\nreturn {chooseAIAction};})();\n" +
  "const SIM=(()=>{\n" +
  inline(read("sim.mjs")).replace('import { chooseAIAction } from "./ai.mjs";', "const {chooseAIAction}=AI;") +
  "\nreturn {SimSession,compactGameSummary};})();\n" +
  "const {SimSession,compactGameSummary}=SIM;\n" +
  read("sim_worker.mjs").replace(/^import .*\n/m, "");
new Function(simWorker);
const files = {};
for (const rel of fs.readdirSync("dist/art", { recursive: true })) {
  if (rel.endsWith(".webp") && rel !== "a1/overview.webp") files["art/" + rel] = encode("art/" + rel);
}
function resources(files, rules, notes) {
  const cache = new Map();
  const url = (source, type) => URL.createObjectURL(new Blob([source], { type }));
  cache.set("rules.html", url(rules, "text/html;charset=utf-8"));
  cache.set(
    "notes.html",
    url(
      notes.replace('href="rules.html"', 'href="' + cache.get("rules.html") + '"'),
      "text/html;charset=utf-8",
    ),
  );
  return (path) => {
    if (!cache.has(path)) {
      if (!files[path]) throw new Error("Missing " + path);
      const raw = atob(files[path]),
        bytes = new Uint8Array(raw.length);
      for (let i = 0; i < bytes.length; i++) bytes[i] = raw.charCodeAt(i);
      cache.set(path, url(bytes, "image/webp"));
      delete files[path];
    }
    return cache.get(path);
  };
}
let game = inline(
  read("game.mjs")
    .replace(
      'import { watchStep, verifyWatch } from "./watch.mjs";',
      () =>
        "const {watchStep,verifyWatch}=(()=>{" +
        inline(read("watch.mjs")) +
        "; return {watchStep,verifyWatch};})();",
    )
    .replace(
      'import { SIM_PROFILES, SIM_COUNTS, aggregateBatch, buildBatchJsonChunks } from "./sim.mjs";',
      () =>
        "const {SIM_PROFILES,SIM_COUNTS,aggregateBatch,buildBatchJsonChunks}=(()=>{" +
        'const chooseAIAction=()=>{throw new Error("AI runs in simWorker");};' +
        inline(read("sim.mjs")).replace('import { chooseAIAction } from "./ai.mjs";', "") +
        "; return {SIM_PROFILES,SIM_COUNTS,aggregateBatch,buildBatchJsonChunks};})();",
    ),
)
  .replaceAll('new Worker("./worker.mjs", { type: "module" })', "new Worker(workerURL)")
  .replaceAll('new Worker("./sim_worker.mjs", { type: "module" })', "new Worker(simWorkerURL)")
  .replace(
    'cardImg = (id) => "art/cards/" + id + ".webp" + (id.startsWith("J") ? "?v=5" : ""),',
    'cardImg = (id) => asset("art/cards/" + id + ".webp"),',
  )
  .replace('artImg = (p) => "art/" + p + ".webp",', 'artImg = (p) => asset("art/" + p + ".webp"),')
  .replace('bgImgs = ["terrain.jpg", "art/a1/overview.webp?v=600d"],', "bgImgs = [],")
  .replace(/=> ("art\/(?:cards|leaders)\/".*?\.webp"),/g, "=> asset($1),")
  .replace(/src="art\/' \+\s+i \+\s+'\.webp"/, 'src="\' + asset("art/"+i+".webp") + \'"')
  .replace('background:url(art/counters-" +', 'background:url(" + asset("art/counters-" +')
  .replace('".webp) " +', '".webp") + ") " +')
  .replaceAll('href="art/a1/unit-${tile}.webp"', 'href="${asset("art/a1/unit-"+tile+".webp")}"')
  .replaceAll('src="art/a1/unit-${tile}.webp"', 'src="${asset("art/a1/unit-"+tile+".webp")}"')
  .replaceAll('return "art/a1/unit-" + tile + ".webp";', 'return asset("art/a1/unit-" + tile + ".webp");')
  .replaceAll(/(href|src)="(art\/main.webp|rules.html|notes.html)"/g, '$1="\' + asset("$2") + \'"')
  .replaceAll("localStorage.", "portableStorage.");
assert.doesNotMatch(
  game + board,
  /(href|src)="(art\/|rules\.html|notes\.html)|url\(art\/|new Worker\("|=> "art\/|tile\.src = "art\/|return "art\/|from "\.\/.+\.mjs"/,
);
const app =
  '(()=>{"use strict";\n' +
  "const asset=(" +
  resources.toString() +
  ")(" +
  [files, read("rules.html"), read("notes.html")].map((x) => JSON.stringify(x)).join(",") +
  ");\n" +
  "const workerURL=URL.createObjectURL(new Blob([" +
  JSON.stringify(worker) +
  '],{type:"text/javascript"}));\n' +
  "const simWorkerURL=URL.createObjectURL(new Blob([" +
  JSON.stringify(simWorker) +
  '],{type:"text/javascript"}));\n' +
  "const portableStorage=(()=>{try{return localStorage}catch{const tmp=new Map();return {getItem:k=>tmp.get(k),setItem:(k,v)=>tmp.set(k,v)}}})();\n" +
  engine +
  board +
  game +
  "\n})();";
new Function(app);
const style = read("style.css")
  .replace("url(terrain.jpg)", "url(data:image/jpeg;base64," + encode("terrain.jpg") + ")")
  .replace(
    /url\(art\/a1\/overview\.webp(?:\?[^)]*)?\)/,
    "url(data:image/webp;base64," + encode("art/a1/overview.webp") + ")",
  );
assert.ok(!style.includes("url(art/") && !style.includes("url(terrain.jpg)"), "Unresolved CSS asset URL");
const html = read("index.html")
  .replace('<link rel="stylesheet" href="style.css" />', () => "<style>" + style + "</style>")
  .replace(
    '<script type="module" src="game.mjs"></script>',
    () => "<script>" + app.replace(/<\/script/gi, "<\\/script") + "</script>",
  );
assert.ok(html.includes("<script>") && html.includes("<style>"));
const filename = "../06_網頁試玩發行版/江山與民心_網頁試玩版_0.5_離線.html";
fs.writeFileSync(filename, html);
console.log(
  filename,
  fs.statSync(filename).size,
  "bytes",
  Object.keys(files).length,
  "images plus two backgrounds",
);
