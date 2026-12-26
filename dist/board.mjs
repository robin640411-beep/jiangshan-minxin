// Logical 300 dpi print coordinates (backed by native 600 dpi 2048 px tiles). One A1 space is 210 × 210; its terrain starts at y + 41.
import { N, ids } from "./engine.mjs";
export const W = 9933,
  H = 7016,
  x = (i) => N[i].px,
  y = (i) => N[i].py;
const size = 1024,
  tilePool = new Map();
export function allTileKeys() {
  const keys = [];
  for (let u = 0; u < W; u += size) {
    for (let v = 0; v < H; v += size) keys.push(u + "-" + v);
  }
  return keys;
}
export function getTile(key) {
  let tile = tilePool.get(key);
  if (!tile) {
    const [u, v] = key.split("-").map(Number);
    tile = new Image();
    tile.dataset.tile = key;
    tile.alt = "";
    tile.draggable = false;
    tile.decoding = "async";
    Object.assign(tile.style, {
      left: (100 * u) / W + "%",
      top: (100 * v) / H + "%",
      width: (100 * Math.min(W - u, size)) / W + "%",
      height: (100 * Math.min(H - v, size)) / H + "%",
    });
    tile.src = "art/a1/" + key + ".webp?v=600d";
    tilePool.set(key, tile);
  }
  return tile;
}
export function viewport(m, dx, dy, zoom) {
  const w = m.clientWidth,
    h = m.clientHeight,
    world = m.querySelector(".world"),
    bg = world.querySelector(".terrain");
  world.style.width = W * zoom + "px";
  world.style.height = H * zoom + "px";
  world.style.transform = "translate(" + dx + "px," + dy + "px)";
  world.classList.toggle("overview", zoom < 0.27);
  const visible = new Set();
  // Keep the print underlay even while the full-resolution 600 dpi pieces are loading.
  if (zoom >= 0.16 || (zoom >= 0.1 && devicePixelRatio > 1.2)) {
    const start = (d) => Math.max(0, Math.floor((-d / zoom - 110) / size) * size);
    for (let u = start(dx); u < Math.min(W, (w - dx) / zoom + 110); u += size) {
      for (let v = start(dy); v < Math.min(H, (h - dy) / zoom + 110); v += size) {
        visible.add(u + "-" + v);
      }
    }
  }
  for (let tile of [...bg.children]) if (!visible.delete(tile.dataset.tile)) tile.remove();
  for (let key of visible) bg.append(getTile(key));
}
const bounds = [0, W, 0, H];
export function overview(m) {
  const [l, r, t, b] = bounds,
    w = m.clientWidth,
    h = m.clientHeight;
  const board = m.closest(".compact");
  if (board) {
    const bare = board.classList.contains("map-only");
    const top = bare ? 6 : m.querySelector(".layers").getBoundingClientRect().bottom + 5;
    const bottom = bare ? h - 6 : board.querySelector(".dock").getBoundingClientRect().top - 5;
    const right = bare ? w - 6 : m.querySelector(".maptools").getBoundingClientRect().left - 5;
    const z = Math.max(0.015, Math.min((right - 6) / (r - l), (bottom - top) / (b - t)));
    return [(right + 6 - (l + r) * z) / 2, (bottom + top - (t + b) * z) / 2, z];
  }
  const z = Math.max(0.02, Math.min((w - 22) / (r - l), (h - 59) / (b - t)));
  return [(w - (l + r) * z) / 2, (h + 37 - (t + b) * z) / 2, z];
}
// Follow the original clipped endpoints and the quadratic bend of the sea routes.
export function route(i, j, extra, sea = false) {
  const vx = x(j) - x(i),
    vy = y(j) - y(i),
    k = 108 / Math.max(Math.abs(vx), Math.abs(vy));
  const a = x(i) + vx * k,
    b = y(i) + vy * k,
    c = x(j) - vx * k,
    d = y(j) - vy * k;
  const seg = sea
    ? " Q" +
      ((a + c) / 2 + Math.abs(d - b) * 0.16 + 44) +
      " " +
      ((b + d) / 2 + Math.abs(c - a) * 0.08 + 18) +
      " "
    : " L";
  return '<path fill="none" d="M' + a + " " + b + seg + c + " " + d + '" ' + extra + "/>";
}
