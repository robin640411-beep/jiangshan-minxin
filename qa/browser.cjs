const { chromium } = require(
  process.env.PLAYWRIGHT ||
    "/Users/robin/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright",
);
(async () => {
  const b = await chromium.launch({ channel: "chrome", headless: true });
  try {
    for (let [width, height, sc] of [
      [1440, 900, 1],
      [390, 844, 2],
      [844, 390, 3],
      [360, 740, 1],
    ]) {
      let p = await b.newPage({
        viewport: { width, height },
        hasTouch: true,
        isMobile: width < 1100,
        acceptDownloads: true,
      });
      p.setDefaultTimeout(4500);
      p.on("pageerror", (e) => console.error("PAGE", e));
      p.on("console", (m) => {
        if (m.type() == "error") console.error(m.text());
      });
      let snap = async (v) => p.screenshot({ path: "/private/tmp/jsmx" + width + v + ".png" }),
        click = (k) =>
          p
            .locator('[data-do="' + k + '"]:visible')
            .first()
            .click(),
        state = async () => p.evaluate(() => JSON.parse(localStorage.getItem("jsmx-v1-0")));
      await p.goto("http://127.0.0.1:8797/", { waitUntil: "networkidle" });
      await click("sc" + sc);
      await snap("menu");
      await click("mode0");
      await click("start");
      await click("unlock");
      await snap("board");
      const point = await p.locator(".map").boundingBox(),
        world = p.locator(".world");
      const before = await world.getAttribute("style");
      await p.mouse.move(point.x + point.width * 0.5, point.y + point.height * 0.5);
      await p.mouse.down();
      await p.mouse.move(point.x + point.width * 0.4, point.y + point.height * 0.4, { steps: 6 });
      await p.mouse.up();
      if (before === (await world.getAttribute("style"))) throw Error("drag failed");
      if (width === 390) {
        await click("menu");
        await click("card");
        await click("counters");
        await click("counters:2");
        await click("piece:141");
        await p.evaluate(async () => {
          await Promise.all(
            Array.from(document.querySelectorAll("dialog i")).map((i) => {
              let a = new Image();
              a.src = getComputedStyle(i).backgroundImage.split('"')[1];
              return a.decode();
            }),
          );
        });
        await snap("piece");
        await click("close");
        let c = await p.context().newCDPSession(p);
        let touch = (type, touchPoints) => c.send("Input.dispatchTouchEvent", { type, touchPoints });
        await touch("touchStart", [
          { x: 110, y: 240 },
          { x: 230, y: 240 },
        ]);
        await touch("touchMove", [
          { x: 70, y: 240 },
          { x: 270, y: 240 },
        ]);
        await touch("touchEnd", []);
        console.log("pinch", await world.getAttribute("style"));
      }
      await click("plus");
      await click("minus");
      await click("fit");
      await click("focus");
      await click("layer2");
      await click("layer0");
      let v = await state(),
        n = 0;
      while (v.q[0].k != "play" && n++ < 8) {
        if (width < 1000 && !(await p.locator(".side").isVisible())) await click("actions");
        let sk = p.locator(".side .options .sel").first();
        await sk.click();
        if (await p.locator("[data-do=unlock]").count()) await click("unlock");
        v = await state();
      }
      console.log(
        width,
        v.q[0].k,
        v.hand[1].length,
        await p.evaluate(() => [
          document.body.scrollWidth,
          document.body.scrollHeight,
          document.querySelector(".map").clientHeight,
        ]),
      );
      if (width < 1000) await click("cards");
      await p.locator(".hand button").first().click();
      await snap("hand");
      console.log(
        "bounds",
        await p.evaluate(() => [
          document.querySelector(".bar").clientWidth,
          document.querySelector(".side").scrollWidth,
          document.querySelector(".side").clientWidth,
        ]),
      );
      if (await p.locator('[data-do="group:go"]').count()) {
        await click("group:go");
        if (!(await p.locator("dialog[open]").count())) await p.locator(".side .list button").first().click();
        await p.locator("dialog .primary").first().click();
        if (await p.locator("[data-do=unlock]").count()) await click("unlock");
      }
      await p.keyboard.press("Escape");
      await click("save");
      await click("save1");
      const dl = p.waitForEvent("download");
      await click("export");
      const d = await dl;
      const original = await state();
      const choice = p.waitForEvent("filechooser");
      await click("import");
      const picker = await choice;
      await picker.setFiles({
        name: "save.json",
        mimeType: "application/json",
        buffer: require("node:fs").readFileSync(await d.path()),
      });
      await p.waitForSelector("[data-do=unlock]");
      await click("unlock");
      if ((await state()).serial !== original.serial) throw Error("save mismatch");
      await click("save");
      await click("load1");
      if (await p.locator("[data-do=unlock]").count()) await click("unlock");
      await p.reload();
      await click("resume");
      await click("unlock");
      await click("status");
      await click("close");
      await click("book");
      await p.frameLocator("iframe").locator("h2").first().waitFor();
      await click("notes");
      await p.frameLocator("iframe").locator("h2").first().waitFor();
      await click("close");
      await p.close();
    }
    let p = await b.newPage();
    p.on("pageerror", (e) => console.log(e));
    p.on("console", (m) => console.log(m.text()));
    await p.goto("http://127.0.0.1:8797/");
    await p.click("[data-do=mode2]");
    await p.click("[data-do=start]");
    await p.waitForFunction(() => JSON.parse(localStorage["jsmx-v1-0"]).q[0].h == 2);
    console.log("AI ready", await p.locator(".banner").textContent());
    await p.waitForTimeout(200);
    await p.close();
    p = await b.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await p.goto("http://127.0.0.1:8797/");
    await p.click("[data-do=sc3]");
    await p.click("[data-do=mode1]");
    await p.click("[data-do=start]");
    await p.click("[data-do=actions]");
    await p.waitForSelector(".side .options .sel");
    console.log("human ready", await p.locator(".banner").textContent());
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
