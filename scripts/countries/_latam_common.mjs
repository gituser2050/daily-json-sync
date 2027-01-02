const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function decodeEntities(s) {
  return String(s || "")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&eacute;/gi, "é").replace(/&Eacute;/g, "É")
    .replace(/&aacute;/gi, "á").replace(/&iacute;/gi, "í").replace(/&oacute;/gi, "ó").replace(/&uacute;/gi, "ú")
    .replace(/&atilde;/gi, "ã").replace(/&otilde;/gi, "õ").replace(/&ccedil;/gi, "ç")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}

export function cleanHtml(html) {
  let t = String(html || "");
  // Some sites (e.g. Banco do Brasil) embed card text as escaped HTML inside attributes/JSON
  t = t.replace(/\\u003C/gi, "<").replace(/\\u003E/gi, ">").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">");
  t = t.replace(/\\u00([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
  return decodeEntities(
    t.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ")
  ).replace(/\s+/g, " ").trim();
}

export async function fetchHttp(url, opts = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), opts.timeoutMs || 20000);
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": UA, "Accept": opts.accept || "text/html,application/json;q=0.9,*/*;q=0.8", "Accept-Language": opts.lang || "es,pt;q=0.9,en;q=0.8", ...(opts.headers || {}) },
      redirect: "follow",
      signal: ctrl.signal,
    });
    if (!res.ok) return { ok: false, status: res.status, text: "", raw: "" };
    const raw = await res.text();
    return { ok: true, status: res.status, raw, text: cleanHtml(raw) };
  } catch (e) {
    return { ok: false, status: 0, text: "", raw: "", error: String(e) };
  } finally { clearTimeout(t); }
}

export async function fetchJson(url, opts = {}) {
  const r = await fetchHttp(url, { ...opts, accept: "application/json" });
  if (!r.ok) return { ok: false, status: r.status, data: null };
  try { return { ok: true, status: r.status, data: JSON.parse(r.raw) }; } catch { return { ok: false, status: r.status, data: null }; }
}

export async function fetchPdfBytes(url, timeoutMs = 30000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers: { "User-Agent": UA, "Accept": "application/pdf,*/*" }, redirect: "follow", signal: ctrl.signal });
    if (!res.ok) return null;
    const buf = new Uint8Array(await res.arrayBuffer());
    if (String.fromCharCode(...buf.slice(0, 4)) !== "%PDF") return null;
    return buf;
  } catch { return null; } finally { clearTimeout(t); }
}

// Headless fallback for PDFs blocked for plain HTTP (e.g. CDN 403): download through a Chrome context.
export async function fetchPdfBytesHeadless(url) {
  let ctx = null;
  try {
    const { getSharedBrowser } = await import("./_latam_browser.mjs");
    const browser = await getSharedBrowser();
    ctx = await browser.newContext({ userAgent: UA, acceptDownloads: true });
    const r = await ctx.request.get(url, { timeout: 40000 });
    if (!r.ok()) return null;
    const body = new Uint8Array(await r.body());
    if (String.fromCharCode(...body.slice(0, 4)) !== "%PDF") return null;
    return body;
  } catch { return null; } finally { if (ctx) await ctx.close().catch(() => {}); }
}

export async function pdfToText(bytes) {
  if (!bytes) return "";
  const candidates = ["pdfjs-dist/legacy/build/pdf.mjs", "pdfjs-dist/build/pdf.mjs"];
  for (const c of candidates) {
    try {
      const pdfjs = await import(c);
      const doc = await pdfjs.getDocument({ data: bytes, useSystemFonts: true, isEvalSupported: false, disableFontFace: true }).promise;
      let out = "";
      for (let i = 1; i <= doc.numPages; i++) {
        const page = await doc.getPage(i);
        const tc = await page.getTextContent();
        const lines = new Map();
        for (const it of tc.items) {
          const y = Math.round(it.transform[5] / 2) * 2;
          if (!lines.has(y)) lines.set(y, []);
          lines.get(y).push([it.transform[4], it.str]);
        }
        for (const y of [...lines.keys()].sort((a, b) => b - a)) {
          out += lines.get(y).sort((a, b) => a[0] - b[0]).map(x => x[1]).join(" ") + "\n";
        }
      }
      return out.replace(/[ \t]+/g, " ");
    } catch { /* try next */ }
  }
  return "";
}

export function num(s) {
  if (s === null || s === undefined) return null;
  let v = String(s).trim().replace(/\s/g, "");
  if (/^\d{1,3}(\.\d{3})+,\d+$/.test(v)) v = v.replace(/\./g, "").replace(",", ".");
  else v = v.replace(",", ".");
  const n = parseFloat(v);
  return Number.isFinite(n) ? Number(n.toFixed(2)) : null;
}

export function inRange(v, min, max) { return typeof v === "number" && Number.isFinite(v) && v >= min && v <= max; }

export function makeCollector() {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const lenders = [];
  const products = [];
  const live = new Map();
  return {
    nowIso, today, lenders, products,
    isLive: (l) => live.has(l),
    addLive(lender, url, method, rows) {
      rows = (rows || []).filter(Boolean);
      if (!rows.length || live.has(lender)) return false;
      live.set(lender, method);
      products.push(...rows.map(r => ({ ...r, lender, url: r.url || url, source: "live", method })));
      lenders.push({ lender, status: "ok", source: "live", scrapeMethod: method, lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
      return true;
    },
    addStarter(lender, url, rows) {
      if (live.has(lender) || lenders.some(x => x.lender === lender)) return;
      rows = (rows || []).filter(Boolean);
      products.push(...rows.map(r => ({ ...r, lender, url: r.url || url, source: "starter", method: "starter" })));
      lenders.push({ lender, status: "starter", source: "starter", scrapeMethod: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
    },
    finish(country, currency) {
      products.sort((a, b) => a.rate - b.rate || a.lender.localeCompare(b.lender));
      const byMethod = {};
      for (const l of lenders) byMethod[l.scrapeMethod] = (byMethod[l.scrapeMethod] || 0) + 1;
      return {
        country, currency, lastChecked: nowIso,
        lenderSummary: { total: lenders.length, live: lenders.filter(l => l.source === "live").length, starter: lenders.filter(l => l.source === "starter").length, byMethod },
        lenders, products,
      };
    },
  };
}

export async function safe(fn) { try { return await fn(); } catch { return null; } }
