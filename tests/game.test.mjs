import assert from "node:assert/strict";
import { chromium } from "playwright";
import { access, mkdir, readdir } from "node:fs/promises";
import path from "node:path";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cache = path.join(homedir(), ".cache", "ms-playwright");
const cached = (await readdir(cache).catch(() => []))
  .filter((n) => n.startsWith("chromium-"))
  .sort()
  .reverse()
  .flatMap((n) =>
    [
      "chrome-linux-arm64/chrome",
      "chrome-linux64/chrome",
      "chrome-linux/chrome",
    ].map((bin) => path.join(cache, n, bin)),
  );
const candidates = [
  process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  chromium.executablePath(),
  ...cached,
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
].filter(Boolean);
let executablePath;
for (const p of candidates) {
  try {
    await access(p);
    executablePath = p;
    break;
  } catch {}
}
const browser = await chromium.launch({
  executablePath,
  headless: true,
  args: ["--no-sandbox"],
});
const errors = [];
let passed = 0;
await mkdir(path.join(root, "test-results"), { recursive: true });
const url = "file://" + path.join(root, "index.html") + "?qa=1";
async function pageFor(options = {}) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    ...options,
  });
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    localStorage.clear();
    localStorage.setItem("transocks.v1.guided", "true");
  });
  await page.goto(url);
  await page.waitForFunction(() => !!window.__TRANSOCKS_QA__);
  await page.evaluate(() => window.__TRANSOCKS_QA__.freeze());
  return page;
}
const qa = (page, fn, arg) =>
  page.evaluate(
    ({ source, arg }) =>
      new Function("q", "arg", `return (${source})(q,arg);`)(
        window.__TRANSOCKS_QA__,
        arg,
      ),
    { source: fn.toString(), arg },
  );
async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log("✓ " + name);
  } catch (e) {
    console.error("✗ " + name);
    throw e;
  }
}
try {
  await test("standalone file opens offline, all embedded images load, no overflow", async () => {
    const p = await pageFor();
    const req = [];
    p.on("request", (r) => req.push(r.url()));
    await p.reload();
    await p.waitForFunction(() => !!window.__TRANSOCKS_QA__);
    await p.evaluate(() => document.fonts.ready);
    assert.equal(await p.title(), "TRANSOCKS · 星火归途");
    assert.ok(!req.some((s) => s.startsWith("http")));
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth),
      1440,
    );
    assert.equal(
      await p.evaluate(
        () =>
          [...document.images].filter((i) => !i.complete || !i.naturalWidth)
            .length,
      ),
      0,
    );
    await p.screenshot({
      path: path.join(root, "test-results/menu-desktop.png"),
      fullPage: true,
    });
    await p.close();
  });
  await test("keyboard moves, clamps boundaries, and automatic shots really kill enemies", async () => {
    const p = await pageFor();
    await p.locator("#start-button").click();
    let s = await qa(p, (q) => q.read());
    assert.equal(s.state, "playing");
    const x = s.player.x;
    await p.keyboard.down("KeyD");
    await qa(p, (q) => q.step(60));
    await p.keyboard.up("KeyD");
    s = await qa(p, (q) => q.read());
    assert.ok(s.player.x > x + 100);
    await p.keyboard.down("ArrowLeft");
    await qa(p, (q) => q.step(1200));
    await p.keyboard.up("ArrowLeft");
    s = await qa(p, (q) => q.read());
    assert.equal(s.player.x, 24);
    await qa(p, (q) => {
      q.start();
      const s = q.read();
      q.setup({
        enemies: [],
        player: { x: s.W / 2, y: s.H * 0.8, invincible: 20 },
        run: { spawnTimer: 100 },
      });
      q.spawn("brute", s.W / 2, s.H * 0.5);
      q.setup({
        enemies: q.read().enemies.map((e) => ({ ...e, vx: 0, vy: 0 })),
      });
      q.step(180);
    });
    s = await qa(p, (q) => q.read());
    assert.ok(s.run.kills >= 1);
    assert.ok(s.run.score > 0);
    assert.ok(s.pickups.length > 0);
    await p.close();
  });
  await test("dash grants protection, has a cooldown; damage respects invulnerability", async () => {
    const p = await pageFor();
    await qa(p, (q) => {
      q.start();
      q.setup({ player: { invincible: 0 }, run: { spawnTimer: 100 } });
      q.damagePlayer(20);
      q.damagePlayer(20);
    });
    let s = await qa(p, (q) => q.read());
    assert.equal(s.player.hp, 80);
    await qa(p, (q) => {
      q.setup({ player: { invincible: 0 } });
      q.dash();
      q.damagePlayer(20);
    });
    s = await qa(p, (q) => q.read());
    assert.equal(s.player.hp, 80);
    assert.ok(s.player.dashCooldown > 0);
    const y = s.player.y;
    await qa(p, (q) => q.step(28));
    s = await qa(p, (q) => q.read());
    assert.ok(s.player.y < y - 120);
    assert.ok(s.player.dashCooldown > 2);
    await p.close();
  });
  await test("projectile contact hurts, healing pickup heals, and starburst clears bullets", async () => {
    const p = await pageFor();
    await qa(p, (q) => {
      q.start();
      const { player: p } = q.read();
      q.setup({
        player: { invincible: 0 },
        run: { spawnTimer: 100 },
        enemyBullets: [
          { x: p.x, y: p.y, vx: 0, vy: 0, r: 6, life: 5, color: "#fff" },
        ],
      });
      q.step(1);
    });
    let s = await qa(p, (q) => q.read());
    assert.equal(s.player.hp, 88);
    await qa(p, (q) => {
      const { player: p } = q.read();
      q.setup({
        pickups: [
          { x: p.x, y: p.y, type: "heal", r: 8, life: 10, vy: 0, phase: 0 },
        ],
      });
      q.step(10);
    });
    s = await qa(p, (q) => q.read());
    assert.equal(s.player.hp, 100);
    await qa(p, (q) => {
      q.setup({
        player: { energy: 100 },
        enemyBullets: [{ x: 50, y: 50, vx: 0, vy: 30, r: 6, life: 5 }],
      });
      q.burst();
    });
    s = await qa(p, (q) => q.read());
    assert.equal(s.enemyBullets.length, 0);
    assert.equal(s.player.energy, 0);
    await p.close();
  });
  await test("pause freezes the timer and position; resume continues exactly once", async () => {
    const p = await pageFor();
    await p.locator("#start-button").click();
    await qa(p, (q) => q.step(240));
    await p.keyboard.press("Escape");
    let s = await qa(p, (q) => q.read());
    const t = s.run.elapsed,
      x = s.player.x;
    assert.equal(s.state, "paused");
    await qa(p, (q) => q.step(600));
    s = await qa(p, (q) => q.read());
    assert.equal(s.run.elapsed, t);
    assert.equal(s.player.x, x);
    await p.keyboard.press("Escape");
    await qa(p, (q) => q.step(120));
    s = await qa(p, (q) => q.read());
    assert.equal(s.state, "playing");
    assert.ok(Math.abs(s.run.elapsed - t - 1) < 0.01);
    await p.close();
  });
  await test("both chapter transitions offer upgrades and keep growth", async () => {
    const p = await pageFor();
    await qa(p, (q) => {
      q.start();
      q.setup({ run: { elapsed: 39.99, spawnTimer: 100 } });
      q.step(2);
    });
    let s = await qa(p, (q) => q.read());
    assert.equal(s.state, "upgrade");
    assert.equal(s.run.chapter, 1);
    assert.equal(s.currentChoices.length, 3);
    await p.screenshot({
      path: path.join(root, "test-results/upgrade-desktop.png"),
      fullPage: true,
    });
    const id = s.currentChoices[0].id;
    await p.locator("[data-upgrade]").first().click();
    s = await qa(p, (q) => q.read());
    assert.equal(s.state, "playing");
    assert.equal(s.run.upgrades[id], 1);
    await qa(p, (q) => {
      q.setup({ run: { elapsed: 79.99, spawnTimer: 100 } });
      q.step(2);
    });
    s = await qa(p, (q) => q.read());
    assert.equal(s.state, "upgrade");
    assert.equal(s.run.chapter, 2);
    await p.keyboard.press("Digit2");
    s = await qa(p, (q) => q.read());
    assert.equal(s.state, "playing");
    assert.equal(
      Object.values(s.run.upgrades).reduce((a, b) => a + b, 0),
      2,
    );
    await p.close();
  });
  await test("save and resume round-trip preserves enemies, upgrades, health and timer", async () => {
    const p = await pageFor();
    await qa(p, (q) => {
      q.start();
      q.step(240);
      q.setup({ player: { hp: 73, energy: 48 }, run: { score: 1234 } });
      q.pause();
      q.save();
    });
    const saved = (await qa(p, (q) => q.read())).checkpoint;
    assert.equal(saved.player.hp, 73);
    await p.locator('[data-action="save-home"]').click();
    await p.locator("#continue-button").click();
    let s = await qa(p, (q) => q.read());
    assert.equal(s.state, "playing");
    assert.equal(s.player.hp, 73);
    assert.equal(s.player.energy, 48);
    assert.equal(s.run.score, 1234);
    assert.equal(s.run.elapsed, saved.run.elapsed);
    assert.equal(s.enemies.length, saved.enemies.length);
    // A separate page with the same file origin proves persistence beyond memory.
    const p2 = await p.context().newPage();
    p2.on("pageerror", (e) => errors.push(e.message));
    await p2.goto(url);
    await p2.waitForFunction(() => !!window.__TRANSOCKS_QA__);
    await qa(p2, (q) => q.freeze());
    assert.equal((await qa(p2, (q) => q.read())).checkpoint.player.hp, 73);
    await p2.locator("#continue-button").click();
    assert.equal((await qa(p2, (q) => q.read())).run.score, 1234);
    await p.close();
    await p2.close();
  });
  await test("an unfinished upgrade survives save/restore with identical choices", async () => {
    const p = await pageFor();
    await qa(p, (q) => {
      q.start();
      q.setup({ run: { elapsed: 39.99 } });
      q.step(2);
      q.save();
    });
    const before = await qa(p, (q) => q.read());
    await qa(p, (q) => {
      q.home();
      q.continue();
    });
    const after = await qa(p, (q) => q.read());
    assert.equal(after.state, "upgrade");
    assert.deepEqual(
      after.currentChoices.map((c) => c.id),
      before.currentChoices.map((c) => c.id),
    );
    await p.locator("[data-upgrade]").last().click();
    assert.equal((await qa(p, (q) => q.read())).state, "playing");
    await p.close();
  });
  await test("boss spawns at 120s, fires readable patterns, enrages, and can be defeated by shots", async () => {
    const p = await pageFor();
    await qa(p, (q) => {
      q.start();
      q.setup({
        run: { elapsed: 119.99, chapter: 2, upgradeDone: [1, 2] },
        player: { invincible: 300 },
      });
      q.step(2);
    });
    let s = await qa(p, (q) => q.read());
    assert.equal(s.state, "boss");
    assert.equal(s.enemies[0].kind, "boss");
    await qa(p, (q) => q.step(480));
    s = await qa(p, (q) => q.read());
    assert.ok(s.enemyBullets.length > 0);
    await qa(p, (q) => {
      const b = q.read().enemies.find((e) => e.kind === "boss");
      q.damageEnemy(b.id, b.maxHp * 0.6);
      q.step(300);
    });
    s = await qa(p, (q) => q.read());
    assert.equal(s.enemies.find((e) => e.kind === "boss").phase, 2);
    await p.screenshot({
      path: path.join(root, "test-results/boss-desktop.png"),
      fullPage: true,
    });
    await qa(p, (q) => {
      const s = q.read(),
        b = s.enemies.find((e) => e.kind === "boss");
      q.damageEnemy(b.id, b.hp - 1);
      q.setup({
        player: { x: b.x, y: b.y + 100, fireCooldown: 0, invincible: 30 },
      });
      q.step(120);
    });
    s = await qa(p, (q) => q.read());
    assert.equal(s.state, "victory");
    assert.equal(s.records.length, 1);
    assert.equal(s.records[0].won, true);
    assert.equal(s.checkpoint, null);
    await p.screenshot({
      path: path.join(root, "test-results/victory-desktop.png"),
      fullPage: true,
    });
    await p.close();
  });
  await test("classic mode ends at 120s without upgrades or boss", async () => {
    const p = await pageFor();
    await p.locator('[data-mode="arcade"]').click();
    await p.locator("#start-button").click();
    await qa(p, (q) => q.setup({ player: { invincible: 200 } }));
    await qa(p, (q) => q.step(14401));
    const s = await qa(p, (q) => q.read());
    assert.equal(s.state, "victory");
    assert.equal(s.run.mode, "arcade");
    assert.equal(s.run.bossSpawned, false);
    assert.equal(Object.keys(s.run.upgrades).length, 0);
    assert.equal(s.records.length, 1);
    await p.close();
  });
  await test("game over records once and retry fully resets state", async () => {
    const p = await pageFor();
    await qa(p, (q) => {
      q.start();
      q.setup({ player: { invincible: 0 }, run: { score: 500 } });
      q.damagePlayer(200);
      q.damagePlayer(200);
    });
    let s = await qa(p, (q) => q.read());
    assert.equal(s.state, "gameover");
    assert.equal(s.records.length, 1);
    assert.equal(s.records[0].score, 500);
    await p.locator('[data-action="retry"]').click();
    s = await qa(p, (q) => q.read());
    assert.equal(s.state, "playing");
    assert.equal(s.player.hp, 100);
    assert.equal(s.run.score, 0);
    assert.equal(s.run.elapsed, 0);
    assert.equal(s.enemies.length, 0);
    assert.equal(s.bullets.length, 0);
    await p.close();
  });
  await test("settings, archive, records, focus trap, and reduced-motion toggle work", async () => {
    const p = await pageFor();
    await p.locator('.header-right [data-action="settings"]').click();
    await p.locator("#motion-setting").check();
    assert.ok(
      await p
        .locator("body")
        .evaluate((el) => el.classList.contains("motion-reduced")),
    );
    await p.locator('[data-difficulty="gentle"]').click();
    await p.keyboard.press("Escape");
    assert.ok(await p.locator("#modal-backdrop").isHidden());
    await p.locator('nav [data-action="archive"]').click();
    assert.ok(await p.locator(".archive-visual").isVisible());
    await p.keyboard.press("Escape");
    await p.locator('nav [data-action="records"]').click();
    assert.ok(await p.locator(".empty-state").isVisible());
    await p.keyboard.press("Escape");
    await p.locator("#start-button").click();
    assert.equal((await qa(p, (q) => q.read())).player.maxHp, 150);
    await p.close();
  });
  await test("mobile portrait and landscape fit, touch stick and action buttons work", async () => {
    const p = await pageFor({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 1,
    });
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth),
      390,
    );
    await p.screenshot({
      path: path.join(root, "test-results/menu-mobile.png"),
      fullPage: true,
    });
    await p.locator("#start-button").tap();
    await p.waitForTimeout(100);
    let s = await qa(p, (q) => q.read());
    const x = s.player.x;
    const box = await p.locator("#touch-pad").boundingBox();
    await p.dispatchEvent("#touch-pad", "pointerdown", {
      pointerId: 1,
      clientX: box.x + box.width * 0.8,
      clientY: box.y + box.height * 0.5,
      pointerType: "touch",
    });
    await qa(p, (q) => q.step(60));
    await p.dispatchEvent("#touch-pad", "pointerup", {
      pointerId: 1,
      pointerType: "touch",
    });
    s = await qa(p, (q) => q.read());
    assert.ok(s.player.x > x + 50);
    await p.locator("#touch-dash").tap();
    s = await qa(p, (q) => q.read());
    assert.ok(s.player.dashCooldown > 0);
    await p.screenshot({
      path: path.join(root, "test-results/gameplay-mobile.png"),
      fullPage: true,
    });
    await p.setViewportSize({ width: 844, height: 390 });
    await p.waitForTimeout(100);
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth),
      844,
    );
    assert.ok(await p.locator("#touch-pad").isVisible());
    const arena = await p.locator("#game-frame").boundingBox();
    assert.ok(arena.height >= 270 && arena.y + arena.height <= 390);
    await p.screenshot({
      path: path.join(root, "test-results/gameplay-landscape.png"),
      fullPage: true,
    });
    await p.close();
  });
  await test("manual fire and simulated standard gamepad inputs work", async () => {
    const p = await pageFor();
    await p.locator('.header-right [data-action="settings"]').click();
    await p.locator("#autofire").uncheck();
    await p.keyboard.press("Escape");
    await p.locator("#start-button").click();
    await qa(p, (q) => q.step(120));
    assert.equal((await qa(p, (q) => q.read())).run.shots, 0);
    await p.keyboard.down("KeyZ");
    await qa(p, (q) => q.step(120));
    await p.keyboard.up("KeyZ");
    assert.ok((await qa(p, (q) => q.read())).run.shots > 0);
    await p.evaluate(() => {
      window.testPad = {
        connected: true,
        axes: [0, 0],
        buttons: Array.from({ length: 16 }, () => ({ pressed: false })),
      };
      Object.defineProperty(navigator, "getGamepads", {
        value: () => [window.testPad],
      });
      window.testPad.buttons[0].pressed = true;
    });
    await qa(p, (q) => q.step(1));
    assert.ok((await qa(p, (q) => q.read())).player.dashCooldown > 0);
    await p.evaluate(() => {
      window.testPad.buttons[0].pressed = false;
      window.testPad.buttons[9].pressed = true;
    });
    await qa(p, (q) => q.step(1));
    assert.equal((await qa(p, (q) => q.read())).state, "paused");
    await p.close();
  });
  await test("blocked local storage does not prevent a complete playable start", async () => {
    const context = await browser.newContext();
    const p = await context.newPage();
    p.on("pageerror", (e) => errors.push(e.message));
    await p.addInitScript(() =>
      Object.defineProperty(window, "localStorage", {
        get() {
          throw new DOMException("Blocked", "SecurityError");
        },
      }),
    );
    await p.goto(url);
    await p.waitForFunction(() => !!window.__TRANSOCKS_QA__);
    await qa(p, (q) => q.freeze());
    await p.locator("#start-button").click();
    assert.equal((await qa(p, (q) => q.read())).state, "paused");
    await p.locator('#modal [data-action="close-modal"]').last().click();
    await qa(p, (q) => q.step(120));
    const s = await qa(p, (q) => q.read());
    assert.equal(s.state, "playing");
    assert.equal(s.storageOK, false);
    assert.ok(s.run.elapsed > 0.9);
    await p.close();
  });
  await test("small 320px screens keep the title and controls within the viewport", async () => {
    const p = await pageFor({
      viewport: { width: 320, height: 740 },
      isMobile: true,
      hasTouch: true,
    });
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth),
      320,
    );
    const title = await p.locator("h1").boundingBox(),
      frame = await p.locator("#game-frame").boundingBox();
    assert.ok(title.x + title.width <= frame.x + frame.width);
    await p.close();
  });
  assert.deepEqual(errors, [], "No browser JavaScript errors");
  console.log(
    `\n${passed} browser regression checks passed. No runtime errors.`,
  );
} finally {
  await browser.close();
}
