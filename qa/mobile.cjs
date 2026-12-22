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
    for (let [w, h, sc] of [
      [390, 844, 3],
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
      await p.route("**/*", async (r) => {
        const u = new URL(r.request().url()),
          file = path.resolve(root, "." + (u.pathname === "/" ? "/index.html" : u.pathname));
        if (u.origin !== "https://local.invalid" || !file.startsWith(root + path.sep)) return r.abort();
        return r.fulfill({
          path: file,
          ...(file.endsWith(".mjs") ? { contentType: "text/javascript" } : {}),
        });
      });
      p.setDefaultTimeout(4000);
      const sel = (x) => p.locator('[data-do="' + x + '"]:visible').first();
      const click = (x) => sel(x).tap();
      const visible = (x) => p.locator(x).isVisible();
      const shot = async (x) => {
        await p.waitForTimeout(250);
        await p.screenshot({ path: "/private/tmp/jsmxPocket" + w + x + ".png" });
      };
      const folded = async () => {
        assert.ok(!(await visible(".side")) && !(await visible(".strip")) && (await visible(".dock")));
        const rect = await p.locator(".map").boundingBox();
        assert.equal(rect.width, w);
        assert.equal(rect.height, h);
      };
      await p.goto("https://local.invalid/");
      await click("sc" + sc);
      await click("mode0");
      await click("start");
      await click("unlock");
      await shot("start");
      if (w > 1000) {
        assert.ok((await visible(".side")) && (await visible(".strip")) && !(await visible(".dock")));
        await p.close();
        continue;
      }
      await folded();
      const before = await p.locator(".world").getAttribute("style");
      await click("actions");
      await shot("orders");
      assert.ok((await visible(".side")) && !(await visible(".strip")));
      await click("cards");
      assert.ok(!(await visible(".side")) && (await visible(".strip")));
      await click("cards");
      await folded();
      assert.equal(await p.locator(".world").getAttribute("style"), before);
      await click("wideMap");
      await shot("full");
      assert.ok(
        !(await visible(".bar")) &&
          !(await visible(".dock")) &&
          !(await visible(".maptools")) &&
          (await visible(".restore-map")),
      );
      await click("restore");
      await folded();
      await click("status");
      await click("close");
      for (let i = 0; i < 10; i++) {
        const s = await p.evaluate(() => JSON.parse(localStorage["jsmx-v1-0"]));
        if (s.q[0].k === "play") break;
        await click("actions");
        await p.locator(".side .options .sel").first().tap();
        if (await sel("unlock").count()) {
          assert.equal(await p.locator(".hand button").count(), 0);
          await click("unlock");
        }
        await folded();
      }
      await click("cards");
      assert.equal(await p.locator(".hand button").count(), 6);
      await shot("cards");
      await p.locator(".hand button").first().tap();
      assert.ok((await visible(".side")) && !(await visible(".strip")));
      await shot("pick");
      const label = await p.locator(".side .gold").first().innerText();
      await click("actions");
      await folded();
      await click("actions");
      assert.equal(await p.locator(".side .gold").first().innerText(), label);
      await click("back");
      assert.ok(await visible(".strip"));
      await p.touchscreen.tap(w * 0.44, h * 0.4);
      await folded();
      await p.reload();
      await click("resume");
      await click("unlock");
      await folded();
      await p.setViewportSize({ width: h, height: w });
      await shot("rotate");
      assert.ok(await visible(".dock"));
      console.log(w, h, sc, "ok", errors);
      assert.deepEqual(errors, []);
      await p.close();
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
