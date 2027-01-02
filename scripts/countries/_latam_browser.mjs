
// Shared lazy headless Chrome for the MX/BR/CL/CO/KE modules (same launch options as browser-helper.mjs)
import fs from "fs";
let _p = null;
function exe() {
  for (const p of [process.env.CHROME_PATH, "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser"].filter(Boolean)) {
    try { if (fs.existsSync(p)) return p; } catch {}
  }
  return undefined;
}
export async function getSharedBrowser() {
  if (!_p) {
    _p = (async () => {
      const { chromium } = await import("playwright-core");
      const executablePath = exe();
      return chromium.launch({ ...(executablePath ? { executablePath } : {}), headless: true, args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-blink-features=AutomationControlled", "--disable-dev-shm-usage"] });
    })();
  }
  return _p;
}
export async function closeSharedBrowser() {
  if (_p) { try { (await _p).close(); } catch {} _p = null; }
}
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
export async function headlessPage(url, opts = {}) {
  let ctx = null;
  const hits = [];
  try {
    const browser = await getSharedBrowser();
    ctx = await browser.newContext({ userAgent: UA, viewport: { width: 1440, height: 900 }, locale: opts.locale || "es-419" });
    await ctx.addInitScript(() => { Object.defineProperty(navigator, "webdriver", { get: () => undefined }); });
    const page = await ctx.newPage();
    if (opts.captureJson) {
      page.on("response", async (resp) => {
        try {
          const ct = resp.headers()["content-type"] || "";
          if (/json/i.test(ct) && !/analytics|google|adobe|tealium|cookielaw|onetrust/i.test(resp.url())) {
            const body = await resp.text();
            if (body.length < 400000) hits.push({ url: resp.url(), body });
          }
        } catch {}
      });
    }
    await page.route("**/*", route => {
      const rt = route.request().resourceType();
      if (rt === "image" || rt === "media" || rt === "font") return route.abort();
      return route.continue();
    });
    const resp = await page.goto(url, { waitUntil: "domcontentloaded", timeout: opts.timeoutMs || 30000 });
    const status = resp ? resp.status() : 0;
    await page.waitForLoadState("networkidle", { timeout: 7000 }).catch(() => {});
    await page.waitForTimeout(opts.waitMs || 2500);
    if (opts.interact) { try { await opts.interact(page); } catch {} }
    const title = await page.title().catch(() => "");
    const text = await page.evaluate(() => (document.body?.innerText || "").replace(/[ \t]+/g, " ").replace(/\n{2,}/g, "\n").trim()).catch(() => "");
    const html = await page.content().catch(() => "");
    const blocked = status === 403 || status === 429 || /access denied|just a moment|attention required|verify you are human|captcha|incapsula|un momento|request rejected/i.test(title + " " + text.slice(0, 600));
    if (blocked || !text) return { ok: false, status, text: "", html: "", blocked: true, json: hits };
    return { ok: true, status, text, html, blocked: false, json: hits };
  } catch (e) {
    return { ok: false, status: 0, text: "", html: "", error: String(e), json: hits };
  } finally { if (ctx) await ctx.close().catch(() => {}); }
}
