// Interaction checks (SPEC §10): swipe, buttons, keyboard, reduced motion. Same runner as screenshots.mjs.
import { chromium, devices } from "playwright";

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:5173/daily-glenn/";
const results = [];
const check = (name, ok, detail = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  (" + detail + ")" : ""}`); };
const position = (page) => page.locator("[aria-live=polite]").filter({ hasText: /Story \d+ of/ }).first().textContent();

async function swipe(page, sel, dx, dy = 0) {
  const box = await page.locator(sel).first().boundingBox();
  const x = box.x + box.width / 2, y = box.y + box.height / 3;
  await page.mouse.move(x, y); await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(x + (dx * i) / 8, y + (dy * i) / 8);
  await page.mouse.up(); await page.waitForTimeout(600);
}

const browser = await chromium.launch();
for (const reduced of [false, true]) {
  const tag = reduced ? "reduced-motion" : "motion";
  // Mobile
  const m = await browser.newContext({ ...devices["iPhone 15"], viewport: { width: 393, height: 852 }, hasTouch: false, isMobile: false, locale: "en-GB", reducedMotion: reduced ? "reduce" : "no-preference" });
  await m.addInitScript(() => localStorage.setItem("dg.onboarded.v1", "true"));
  const p = await m.newPage();
  await p.goto(BASE + "#/"); await p.waitForLoadState("networkidle"); await p.waitForTimeout(800);
  check(`[${tag}] mobile starts at story 1`, (await position(p)) === "Story 1 of 7", await position(p));
  const deck = "article";
  await swipe(p, deck, -250);
  check(`[${tag}] swipe left → next`, (await position(p)) === "Story 2 of 7", await position(p));
  await swipe(p, deck, 250);
  check(`[${tag}] swipe right → back`, (await position(p)) === "Story 1 of 7", await position(p));
  await swipe(p, deck, -40);
  check(`[${tag}] short drag snaps back`, (await position(p)) === "Story 1 of 7", await position(p));
  await p.getByRole("button", { name: "Next story" }).click(); await p.waitForTimeout(600);
  check(`[${tag}] next button`, (await position(p)) === "Story 2 of 7", await position(p));
  await p.getByRole("button", { name: "Previous story" }).click(); await p.waitForTimeout(600);
  check(`[${tag}] previous button`, (await position(p)) === "Story 1 of 7", await position(p));
  if (reduced) {
    // SPEC 7.x: cross-fades instead of slides, so no running animation may touch transform.
    await p.getByRole("button", { name: "Next story" }).click();
    const moving = await p.evaluate(() => document.getAnimations()
      .filter((a) => a.effect?.getKeyframes().some((k) => k.transform && k.transform !== "none")).length);
    const fades = await p.evaluate(() => document.getAnimations().length);
    check(`[${tag}] navigation cross-fades, nothing slides`, moving === 0, `moving=${moving} fades=${fades}`);
    await p.waitForTimeout(400);
  }
  await swipe(p, deck, 0, -250);
  check(`[${tag}] swipe up opens story`, p.url().includes("#/story/"), p.url().replace(BASE, ""));
  await m.close();

  // Desktop keyboard
  const d = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: "en-GB", reducedMotion: reduced ? "reduce" : "no-preference" });
  await d.addInitScript(() => localStorage.setItem("dg.onboarded.v1", "true"));
  const q = await d.newPage();
  await q.goto(BASE + "#/"); await q.waitForLoadState("networkidle"); await q.waitForTimeout(800);
  await q.locator("article").first().focus().catch(() => {});
  if (!reduced) {
    // Read state: lingering doesn't count, moving past does.
    await q.waitForTimeout(2500);
    const before = await q.getByText(/of 7 articles read/).first().textContent();
    await q.keyboard.press("ArrowRight"); await q.waitForTimeout(600);
    const after = await q.getByText(/of 7 articles read/).first().textContent();
    await q.keyboard.press("ArrowLeft"); await q.waitForTimeout(600);
    check(`[${tag}] story counts as read only after moving past it`, before === "0 of 7 articles read" && after === "1 of 7 articles read", `${before} → ${after}`);
  }
  await q.keyboard.press("ArrowRight"); await q.waitForTimeout(600);
  check(`[${tag}] desktop → key`, (await position(q)) === "Story 2 of 7", await position(q));
  await q.keyboard.press("ArrowLeft"); await q.waitForTimeout(600);
  check(`[${tag}] desktop ← key`, (await position(q)) === "Story 1 of 7", await position(q));
  await q.keyboard.press("Enter"); await q.waitForTimeout(600);
  check(`[${tag}] desktop Enter opens story`, q.url().includes("#/story/"), q.url().replace(BASE, ""));
  // A fresh page load (route changes deliberately move focus to the content instead).
  await q.goto("about:blank"); await q.goto(BASE + "#/"); await q.waitForLoadState("networkidle");
  await q.keyboard.press("Tab");
  const first = await q.evaluate(() => document.activeElement?.className ?? "");
  check(`[${tag}] first Tab reaches skip link`, /skip-link/.test(first), first);
  await d.close();
}

// Settings change the reading preview and story pages; SV/EN covers UI and stories.
{
  const c = await browser.newContext({ viewport: { width: 393, height: 852 }, locale: "en-GB" });
  await c.addInitScript(() => localStorage.setItem("dg.onboarded.v1", "true"));
  const p = await c.newPage();
  await p.goto(BASE + "#/settings"); await p.waitForLoadState("networkidle");
  const preview = p.getByText(/News, at your pace/);
  const size0 = await preview.evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
  await p.getByRole("slider").first().press("End"); await p.waitForTimeout(200);
  const size1 = await preview.evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
  check("text size enlarges the preview", size1 > size0 * 1.2, `${size0}px → ${size1}px`);
  await p.getByRole("button", { name: /Lexend/ }).click();
  const font = await preview.evaluate((e) => getComputedStyle(e).fontFamily);
  check("dyslexia font applies to preview", /Lexend/.test(font), font.slice(0, 40));
  await p.goto(BASE + "#/story/sample01"); await p.waitForLoadState("networkidle");
  const para = p.locator("p").filter({ hasText: /tram depot/ }).first();
  const storySize = await para.evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
  const storyFont = await para.evaluate((e) => getComputedStyle(e).fontFamily);
  check("settings apply on story page", storySize > 19 && /Lexend/.test(storyFont), `${storySize}px ${storyFont.slice(0, 20)}`);
  await p.goto(BASE + "#/settings"); await p.getByRole("button", { name: "Swedish (SV)" }).click();
  await p.goto(BASE + "#/story/sample01"); await p.waitForLoadState("networkidle");
  const h1 = await p.locator("h1").first().textContent();
  const lang = await p.evaluate(() => document.documentElement.lang);
  check("SV switches story text and html lang", /spårvagnshallen/i.test(h1 ?? "") && lang === "sv", `${lang}: ${h1}`);
  await c.close();
}
await browser.close();
const failed = results.filter((r) => !r).length;
console.log(`${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
