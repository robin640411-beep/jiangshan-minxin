const { chromium } = require(
  process.env.PLAYWRIGHT ||
    "/Users/robin/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright",
);
const assert = require("node:assert/strict");
(async () => {
  const E = await import("../dist/engine.mjs");
  const b = await chromium.launch({ channel: "chrome", headless: true });
  try {
    for (let [width, height, sc, center] of [
      [390, 844, 3, 30],
      [390, 844, 1, 63],
      [1440, 900, 3, 30],
      [844, 390, 2, 41],
      [360, 740, 2, 41],
    ]) {
      const p = await b.newPage({ viewport: { width, height }, hasTouch: true, isMobile: width < 900 });
      p.setDefaultTimeout(4000);
      const errors = [];
      p.on("pageerror", (e) => errors.push(e.message));
      p.on("response", (r) => {
        if (r.status() >= 400) errors.push(r.url());
      });
      const click = (k) =>
        p
          .locator('[data-do="' + k + '"]')
          .first()
          .click();
      const shot = async (name) => {
        await p.waitForTimeout(350);
        await p.screenshot({ path: "/private/tmp/jsmxA1" + sc + "-" + width + name + ".png" });
      };
      await p.goto("http://127.0.0.1:8797/", { waitUntil: "networkidle" });
      await click("sc" + sc);
      await click("mode0");
      await click("start");
      await click("unlock");
      const check = async () => {
        const s = await p.evaluate(() => JSON.parse(localStorage["jsmx-v1-0"]));
        const armies = await p
          .locator(".node.army")
          .evaluateAll((rows) =>
            rows.map((r) => [
              +r.dataset.city,
              r.querySelector(".commander,.troops").getAttribute("href"),
              +r.querySelector(".count").textContent,
              r.querySelector(".caption").textContent,
            ]),
          );
        assert.equal(await p.locator(".node").count(), 90);
        assert.equal(armies.length, E.ids.filter((i) => E.sp(s, i)).length);
        for (let [i, src, sp, title] of armies) {
          let id = E.boss(s, s.b[i]);
          assert.equal(sp, E.sp(s, i));
          if (id) {
            assert.equal(src, "art/leaders/" + id + (s.flip[id] ? "_back" : "_front") + ".webp");
            assert.equal(title, E.L[id].name);
          } else
            assert.equal(src, "#unit-" + (s.b[i].n ? [0, 141, 205, 243][s.b[i].s] : s.b[i].g ? 177 : 235));
        }
        return armies.length;
      };
      const total = await check();
      const board = await p.evaluate(() =>
        Array.from(document.querySelectorAll(".node"), (g) => {
          const pt = g.transform.baseVal[0].matrix;
          const box = g.querySelector(".terrain-tag").getBBox();
          const u = g.querySelector(".force")?.getBBox();
          return [
            +g.dataset.city,
            pt.e,
            pt.f,
            g.querySelector(".terrain-tag").dataset.type,
            box.y,
            u ? [u.x, u.y, u.x + u.width, u.y + u.height] : null,
          ];
        }),
      );
      for (const [i, x, y, terrain, start, box] of board) {
        const pt = E.N[i];
        assert.deepEqual([x, y, terrain], [pt.px, pt.py, pt.terrain]);
        if (box)
          assert.ok(
            box[0] > -105 && box[1] > -105 && box[2] < 105 && box[3] < start,
            JSON.stringify([i, box, start]),
          );
      }
      const loaded = async () =>
        p.evaluate(async () => {
          let a = [...document.querySelectorAll(".terrain img")];
          await Promise.all(a.map((el) => el.decode()));
          return a.length;
        });
      assert.ok((await loaded()) > 0);
      await click("layer6");
      assert.equal(await p.locator(".force,.terrain-tag").count(), 0);
      await shot("paper");
      await click("layer0");
      await check();
      await shot("start");
      const c = p.locator('[data-city="' + center + '"]');
      await c.locator(".total .count").tap();
      assert.equal(await p.locator(".node.selected").getAttribute("data-city"), String(center));
      assert.ok((await p.locator(".detail").textContent()).includes("總兵力"));
      const s = await p.evaluate(() => JSON.parse(localStorage["jsmx-v1-0"]));
      if (s.b[center].l.length > 1) {
        assert.equal(await p.locator(".officer-list button").count(), s.b[center].l.length);
        assert.equal(
          await p.locator(".officer-list .chief").getAttribute("data-do"),
          "general:" + E.boss(s, s.b[center]),
        );
        const tray = await p.locator(".officers").boundingBox(),
          map = await p.locator(".map").boundingBox();
        assert.ok(tray.y + tray.height <= map.y + map.height && tray.y >= map.y, "officers outside map");
        await shot("selected");
        await p.locator(".officer-list .chief").tap();
        await click("close");
        await click("hideOfficers");
      }
      await click("plus");
      await loaded();
      await shot("zoom");
      await click("layer2");
      assert.equal(await p.locator(".node.army").count(), 0);
      await click("layer0");
      await check();
      await click("fit");
      await shot("fit");
      assert.equal(await p.locator(".terrain img").count(), 0);
      await p.locator('[data-city="' + center + '"] .mini-force').tap();
      assert.ok((await loaded()) > 0);
      assert.equal(await p.locator(".world.overview").count(), 0);
      await click("focus");
      const box = await p.locator(".map").boundingBox();
      const before = await c.boundingBox();
      const px = box.x + box.width * 0.5,
        py = box.y + box.height * 0.5;
      await p.mouse.move(px, py);
      await p.mouse.down();
      await p.mouse.move(px - 95, py - 38, { steps: 6 });
      await p.mouse.up();
      const after = await c.boundingBox();
      assert.ok(Math.abs(after.x - before.x + 95) < 1.5 && Math.abs(after.y - before.y + 38) < 1.5);
      await loaded();
      if (width === 390) {
        const cdp = await p.context().newCDPSession(p),
          pinch = (type, w) =>
            cdp.send("Input.dispatchTouchEvent", {
              type,
              touchPoints: w
                ? [
                    { x: px - w, y: py },
                    { x: px + w, y: py },
                  ]
                : [],
            });
        await pinch("touchStart", 38);
        await pinch("touchMove", 65);
        await pinch("touchEnd", 0);
        assert.ok((await c.boundingBox()).width > after.width * 1.4);
        await loaded();
      }
      await p.reload();
      await click("resume");
      await click("unlock");
      await check();
      console.log({ width, sc, total, errors });
      assert.deepEqual(errors, []);
      await p.close();
    }
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
