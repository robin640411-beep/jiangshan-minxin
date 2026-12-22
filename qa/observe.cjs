// Offline mobile integration test. No network listener. Serve only the local build via Playwright.
const { chromium } = require(
  process.env.PLAYWRIGHT ||
    "/Users/robin/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright",
);
const assert = require("node:assert/strict"),
  path = require("node:path");
(async () => {
  const root = path.resolve("dist");
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const portable = process.argv.includes("--portable");
    for (let [w, h, sc] of portable
      ? [
          [390, 844, 1],
          [320, 568, 3],
        ]
      : [
          [390, 844, 1],
          [360, 740, 2],
          [844, 390, 1],
          [320, 568, 3],
          [1440, 900, 1],
        ]) {
      const p = await browser.newPage({
        viewport: { width: w, height: h },
        isMobile: w < 1000,
        hasTouch: true,
      });
      const errors = [];
      p.on("pageerror", (e) => {
        errors.push(String(e));
        console.error(e);
      });
      if (portable) await p.route(/^https?:/, (r) => r.abort());
      else
        await p.route("**/*", async (r) => {
          const u = new URL(r.request().url()),
            file = path.resolve(root, "." + (u.pathname === "/" ? "/index.html" : u.pathname));
          if (u.origin !== "https://local.invalid" || !file.startsWith(root + path.sep)) return r.abort();
          return r.fulfill({
            path: file,
            ...(file.endsWith(".mjs") ? { contentType: "text/javascript" } : {}),
          });
        });
      p.setDefaultTimeout(9500);
      const sel = (x) => p.locator('[data-do="' + x + '"]:visible').first();
      const click = (x) => sel(x).tap();
      const visible = (x) => p.locator(x).isVisible();
      const shot = async (x) => {
        await p.waitForTimeout(250);
        await p.screenshot({ path: "/private/tmp/jsmxWatch" + w + x + ".png" });
      };

      const E = await import("../dist/engine.mjs");
      const { watchStep } = await import("../dist/watch.mjs");
      const state = () => p.evaluate(() => JSON.parse(localStorage["jsmx-v1-0"]));
      const next = async () => {
        const n = (await state()).watch?.step || 0;
        await click("next");
        await p.waitForFunction((n) => JSON.parse(localStorage["jsmx-v1-0"]).watch?.step === n + 1, n);
        assert.equal(await sel("next").isEnabled(), true);
      };
      await p.goto(
        portable
          ? require("node:url").pathToFileURL(path.resolve("../江山與民心_網頁試玩版_0.5_離線.html")).href
          : "https://local.invalid/",
      );
      await click("sc" + sc);
      await click("mode3");
      await shot("menu");
      await click("start");
      await p.waitForTimeout(500);
      assert.equal((await state()).mode, 3);
      assert.equal((await state()).serial, 0);
      await shot("start");
      await next();
      await p.waitForTimeout(680);
      assert.equal((await state()).watch.step, 1);
      assert.equal(await p.locator(".hand button").count(), 0);
      if (w === 390) {
        for (let j = 0; j < 16 && !(await state()).watch.entries[0].card; j++) await next();
        assert.ok((await state()).watch.entries[0].card);
        await shot("first");
      }
      const s = E.createGame(sc, 3, 331);
      while (s.q[0].k !== "play") watchStep(s, E.legalActions(s).find((a) => a.skip).index);
      const a = E.legalActions(s).find((a) => a.act === "go" && (sc === 2 || a.i === (sc === 1 ? 30 : 5)));
      watchStep(s, a.index);
      while (s.q[0].k === "react") watchStep(s, E.legalActions(s).find((a) => a.skip).index);
      const order =
        E.legalActions(s).find((a) => a.cmd === "step" && a.c === 3) ||
        E.legalActions(s).find((a) => a.c > 1);
      assert.ok(order);
      watchStep(s, order.index);
      await p.evaluate((s) => (localStorage["jsmx-v1-0"] = JSON.stringify(s)), s);
      await p.reload();
      await click("resume");
      assert.equal((await state()).watch.pending.paid, 1);
      await shot("move");
      if (w < 1000) await click("actions");
      assert.ok(await visible(".watch-card"));
      await shot("info");
      await p.evaluate(async () => {
        const images = [...document.querySelectorAll(".watch-card img,.terrain img")];
        for (const img of images) await img.decode();
      });
      await p.locator(".watch-card").click();
      await click("close");
      if (w < 1000) await click("actions");
      const serial = s.serial;
      while (s.watch.pending) {
        watchStep(s);
        await next();
        assert.deepEqual(await state(), JSON.parse(JSON.stringify(s)));
      }
      assert.equal((await state()).serial, serial + 1);
      await shot("arrived");
      await click("menu");
      await click("close");
      await p.waitForTimeout(610);
      assert.equal((await state()).serial, serial + 1);
      await next();
      await p.waitForTimeout(650);
      const after = await state();
      assert.equal(after.watch.step, s.watch.step + 1);
      assert.equal(after.serial, serial + (after.watch.pending ? 1 : 2));
      assert.deepEqual(errors, []);
      console.log(w, h, sc, order.label, "passed");
      await p.close();
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
