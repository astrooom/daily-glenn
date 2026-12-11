// Screenshot every screen at phone and desktop sizes (SPEC §10 visual check).
// Runs inside the Playwright Docker image:  make screenshots   (needs `make dev` running)
import { chromium, devices } from "playwright";
import { mkdirSync } from "node:fs";

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:5173/daily-glenn/";
const OUT = process.env.OUT ?? "/out";
mkdirSync(OUT, { recursive: true });

const viewports = [
  { name: "mobile", opts: { ...devices["iPhone 15"], viewport: { width: 393, height: 852 } } },
  { name: "desktop-1280", opts: { viewport: { width: 1280, height: 720 } } },
  { name: "desktop-1440", opts: { viewport: { width: 1440, height: 900 } } },
];
const routes = [
  ["reader", "#/"], ["story", "#/story/sample01"], ["preferences", "#/preferences"],
  ["settings", "#/settings"], ["how", "#/how-we-choose"], ["done", "#/done"], ["onboarding", "#/onboarding"],
];

const browser = await chromium.launch();
for (const vp of viewports) {
  for (const lang of ["en", "sv"]) {
    const ctx = await browser.newContext({ ...vp.opts, locale: lang === "en" ? "en-GB" : "sv-SE" });
    await ctx.addInitScript(() => localStorage.setItem("dg.onboarded.v1", "true"));
    const page = await ctx.newPage();
    for (const [name, hash] of routes) {
      if (lang === "sv" && !["reader", "preferences", "settings", "how"].includes(name)) continue;
      await page.goto(BASE + hash);
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${OUT}/${vp.name}-${lang}-${name}.png`, fullPage: vp.name === "mobile" });
    }
    if (vp.name === "mobile" && lang === "en") {
      await page.goto(BASE + "#/");
      await page.getByRole("button", { name: /open menu/i }).click();
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${OUT}/${vp.name}-${lang}-drawer.png` });
    }
    await ctx.close();
  }
}
await browser.close();
console.log("screenshots written to", OUT);
