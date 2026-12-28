// Selective lazy Playwright Chromium helper (only launched when a JS-heavy bank is scraped)
import fs from "fs";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

let _browserPromise = null;

function findChromeExecutable() {
  const candidates = [
    process.env.CHROME_PATH,
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ].filter(Boolean);
  for (const p of candidates) {
    try { if (fs.existsSync(p)) return p; } catch {}
  }
  return undefined;
}

async function getBrowser() {
  if (!_browserPromise) {
    _browserPromise = (async () => {
      const { chromium } = await import("playwright-core");
      const executablePath = findChromeExecutable();
      return chromium.launch({
        ...(executablePath ? { executablePath } : {}),
        headless: true,
        args: [
          "--no-sandbox",
          "--disable-setuid-sandbox",
          "--disable-blink-features=AutomationControlled",
          "--disable-dev-shm-usage",
        ],
      });
    })();
  }
  return _browserPromise;
}

export async function fetchPageTextHeadless(url, opts = {}) {
  const timeoutMs = opts.timeoutMs || 22000;
  const waitMs = opts.waitMs || 2500;
  let ctx = null;
  try {
    const browser = await getBrowser();
    ctx = await browser.newContext({
      userAgent: UA,
      viewport: { width: 1440, height: 900 },
      locale: opts.locale || "en-US",
    });
    await ctx.addInitScript(() => {
      Object.defineProperty(navigator, "webdriver", { get: () => undefined });
    });
    const page = await ctx.newPage();
    await page.route("**/*", route => {
      const rt = route.request().resourceType();
      if (rt === "image" || rt === "media" || rt === "font") return route.abort();
      return route.continue();
    });
    const resp = await page.goto(url, { waitUntil: "domcontentloaded", timeout: timeoutMs });
    const status = resp ? resp.status() : 0;
    await page.waitForLoadState("networkidle", { timeout: 6000 }).catch(() => {});
    await page.waitForTimeout(waitMs);
    const title = await page.title().catch(() => "");
    const text = await page.evaluate(() => (document.body?.innerText || "").replace(/[ \t]+/g, " ").replace(/\n{2,}/g, "\n").trim()).catch(() => "");
    const blocked = status === 403 || status === 429 || /access denied|just a moment|attention required|verify you are human|captcha|incapsula/i.test(title + " " + text.slice(0, 600));
    if (blocked || !text) return { ok: false, status, text: "", blocked: true };
    return { ok: true, status, text, blocked: false };
  } catch (e) {
    return { ok: false, status: 0, text: "", error: String(e) };
  } finally {
    if (ctx) await ctx.close().catch(() => {});
  }
}

export async function runHeadlessBatch(items, fn, concurrency = 4) {
  const out = [];
  for (let i = 0; i < items.length; i += concurrency) {
    const slice = items.slice(i, i + concurrency);
    const res = await Promise.all(slice.map(fn));
    out.push(...res);
  }
  return out;
}

export async function closeBrowser() {
  if (_browserPromise) {
    try {
      const b = await _browserPromise;
      await b.close();
    } catch {}
    _browserPromise = null;
  }
}
