// Calculator / headless helper for pass-2 research.
// Opens a page in headless Chrome, captures JSON responses (the data feeds behind rate tables and calculators),
// and can read the rendered text. Read-only: it never fills in personal data, never logs in, and skips bot checks.
import fs from "fs";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
let _browser = null;

export async function getBrowser() {
  if (!_browser) {
    const { chromium } = await import("playwright-core");
    const exe = [process.env.CHROME_PATH, "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser"].filter(Boolean).find(p => fs.existsSync(p));
    _browser = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-blink-features=AutomationControlled"] });
  }
  return _browser;
}
export async function closeBrowser() { if (_browser) { await _browser.close().catch(() => {}); _browser = null; } }

const NOISE = /googletagmanager|doubleclick|facebook|analytics|cookielaw|onetrust|adobedtm|demdex|tiktok|bing\.com|linkedin|qualtrics|usercentrics|hotjar|segment|amplitude|googleadservices/i;

/**
 * Render url and capture JSON responses whose URL matches capture (RegExp or substring).
 * clickTabs: array of visible tab labels to click (e.g. rate tabs); text is captured after each click.
 * Returns { ok, status, blocked, finalUrl, text, texts: {tab: text}, json: [{url, status, body, data}], pdfLinks }
 */
export async function renderCapture(url, opts = {}) {
  const browser = await getBrowser();
  const ctx = await browser.newContext({ userAgent: UA, viewport: { width: 1440, height: 900 }, locale: opts.locale || "en-US", ignoreHTTPSErrors: true });
  await ctx.addInitScript(() => { Object.defineProperty(navigator, "webdriver", { get: () => undefined }); });
  const page = await ctx.newPage();
  const captured = [];
  const matchers = (opts.capture || []).map(c => (c instanceof RegExp ? c : new RegExp(String(c).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i")));
  page.on("response", async resp => {
    try {
      const u = resp.url();
      if (NOISE.test(u)) return;
      const ct = (resp.headers()["content-type"] || "").toLowerCase();
      const wanted = matchers.length ? matchers.some(m => m.test(u)) : (/json/.test(ct) || /\.json(\?|$)/i.test(u));
      if (!wanted) return;
      const body = await resp.text().catch(() => "");
      let data = null;
      try { data = JSON.parse(body); } catch {}
      captured.push({ url: u, status: resp.status(), body, data });
    } catch {}
  });
  const out = { url, texts: {}, json: [] };
  try {
    const resp = await page.goto(url, { waitUntil: "domcontentloaded", timeout: opts.timeoutMs || 35000 });
    out.status = resp ? resp.status() : 0;
    await page.waitForLoadState("networkidle", { timeout: 9000 }).catch(() => {});
    await page.waitForTimeout(opts.waitMs ?? 2500);
    for (const label of opts.dismiss || ["Allow all", "Accept all", "Accept All", "Alles accepteren", "Accepteren", "Tout accepter", "Aceptar", "Alle akzeptieren", "Accetta"]) {
      const b = page.getByRole("button", { name: label, exact: false }).first();
      if (await b.isVisible().catch(() => false)) { await b.click({ timeout: 2000 }).catch(() => {}); break; }
    }
    out.finalUrl = page.url();
    out.title = await page.title().catch(() => "");
    out.text = await page.evaluate(() => (document.body?.innerText || "").replace(/[ \t]+/g, " ").trim()).catch(() => "");
    for (const tab of opts.clickTabs || []) {
      const clicked = await page.evaluate((t) => {
        const els = [...document.querySelectorAll("a,button,li,span,div,[role=tab]")];
        const el = els.find(e => (e.innerText || "").trim() === t && e.children.length === 0) || els.find(e => (e.innerText || "").trim() === t);
        if (!el) return false;
        el.click();
        return true;
      }, tab).catch(() => false);
      await page.waitForTimeout(opts.tabWaitMs ?? 1500);
      out.texts[tab] = clicked ? await page.evaluate(() => (document.body?.innerText || "").replace(/[ \t]+/g, " ").trim()).catch(() => "") : null;
    }
    out.pdfLinks = await page.evaluate(() => [...document.querySelectorAll("a[href]")].map(a => ({ href: a.href, text: (a.innerText || "").trim().slice(0, 100) })).filter(l => /\.pdf(\?|$)|coredownload|\/pdf\//i.test(l.href))).catch(() => []);
    out.blocked = out.status === 403 || out.status === 429 || /access denied|just a moment|attention required|verify you are human|captcha|are you a robot|performing security verification|request is blocked|you have been blocked/i.test((out.title || "") + " " + (out.text || "").slice(0, 800));
    out.json = captured;
    out.ok = !out.blocked && !!(out.text || captured.length);
  } catch (e) {
    out.error = String(e).slice(0, 200);
    out.json = captured;
    out.ok = false;
  } finally {
    await ctx.close().catch(() => {});
  }
  return out;
}

/** Plain HTTP GET returning text (works where curl is blocked by HTTP/2 fingerprinting). */
export async function fetchText(url, opts = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), opts.timeoutMs || 25000);
  try {
    const res = await fetch(url, { headers: { "User-Agent": UA, Accept: opts.accept || "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8", "Accept-Language": opts.lang || "en-US,en;q=0.9" }, redirect: "follow", signal: ctrl.signal });
    const body = await res.text();
    return { ok: res.ok, status: res.status, url: res.url, body };
  } catch (e) {
    return { ok: false, status: 0, body: "", error: String(e.cause || e).slice(0, 160) };
  } finally { clearTimeout(t); }
}

export async function fetchJson(url, opts = {}) {
  const r = await fetchText(url, { ...opts, accept: "application/json,text/plain,*/*" });
  if (!r.ok) return { ok: false, status: r.status, error: r.error };
  try { return { ok: true, status: r.status, data: JSON.parse(r.body) }; } catch { return { ok: false, status: r.status, error: "not JSON" }; }
}

/** HTML -> text lines, table cells separated by " | ". */
export function htmlToText(html) {
  return String(html || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<\/(tr|p|div|li|h\d|table|section)>/gi, "\n")
    .replace(/<\/(td|th)>/gi, " | ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
}

export function num(s) {
  if (s === null || s === undefined) return null;
  let t = String(s).replace(/[%\s]/g, "");
  if (/^\d{1,3}(\.\d{3})+,\d+$/.test(t)) t = t.replace(/\./g, "");
  t = t.replace(",", ".");
  const v = parseFloat(t);
  return Number.isFinite(v) ? v : null;
}
