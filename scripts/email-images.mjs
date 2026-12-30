/**
 * Draws the emails' titles and button words as pictures in Liquorstore, which mail apps can't load:
 * node scripts/email-images.mjs. Uses the run-coila skill's browser, and needs a connection (Adobe Fonts).
 * Emails already sent keep using these files: never delete one.
 */
import { chromium } from "../.claude/skills/run-coila/node_modules/playwright-core/index.mjs";
import { KINDS } from "../convex/lib/emails.ts";

const root = new URL("..", import.meta.url).pathname;
const browser = await chromium.launch({ channel: "chrome", headless: true });
const draw = async (file, words, { width, height, css }) => {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 3 });
  await page.setContent(`<link rel="stylesheet" href="https://use.typekit.net/hrm0pld.css"><style>body{margin:0;color:#222222;white-space:nowrap;${css}}</style><span>${words}</span>`, { waitUntil: "networkidle" });
  const [loaded, wide] = await page.evaluate(async () => {
    const got = await document.fonts.load("400 21px liquor-store");
    await document.fonts.ready;
    return [got.length > 0, document.querySelector("span").getBoundingClientRect().width];
  });
  if (!loaded) throw new Error("Liquorstore didn't load");
  if (wide > width) throw new Error(`Too wide (${wide}): ${words}`);
  await page.screenshot({ path: `${root}public/assets/images/${file}.png` });
  await page.close();
};
for (const kind of Object.values(KINDS)) for (const lang of ["fr", "en"]) {
  await draw(`email-${kind.img}-${lang}`, kind[lang].button, { width: 240, height: 54, css: "background:#c89b72;font:400 21px/54px liquor-store;text-align:center" });
  await draw(`email-${kind.img}-title-${lang}`, kind[lang].title, { width: 310, height: 38, css: "background:#ffffff;font:400 28px/38px liquor-store" });
}
await browser.close();
