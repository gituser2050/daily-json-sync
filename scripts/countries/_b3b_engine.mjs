
// Shared research engine for Kenya + batch 3B country scrapers (new file, research only).
// Methods: http (plain fetch HTML), pdf (pdftotext), headless (Chrome render), calculator-feed (captured JSON/XHR),
// calculator-example (standard example loan via a public calculator), custom (country-specific parser returning rows).
import { execFileSync } from "child_process";
import { renderCapture, closeBrowser as closeCalcBrowser } from "../calc-helper.mjs";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

export function htmlToText(html) {
  return String(html || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<\/(tr|p|div|li|h\d|table|section)>/gi, "\n")
    .replace(/<\/(td|th)>/gi, " | ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(parseInt(d, 10)))
    .replace(/[ \t\u200b]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

export async function fetchRaw(url, opts = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), opts.timeoutMs || 25000);
  try {
    const res = await fetch(url, {
      redirect: "follow",
      headers: { "User-Agent": UA, "Accept": opts.accept || "text/html,application/xhtml+xml,application/pdf,application/json;q=0.9,*/*;q=0.8", "Accept-Language": opts.lang || "en-US,en;q=0.9" , ...(opts.headers || {}) },
      signal: ctrl.signal,
      ...(/^(GET|POST|HEAD)$/.test(opts.method || "") ? { method: opts.method } : {}),
      ...(opts.body ? { body: opts.body } : {}),
    });
    const buf = Buffer.from(await res.arrayBuffer());
    return { ok: res.ok, status: res.status, url: res.url, buf, text: buf.toString("utf8") };
  } catch (e) {
    return { ok: false, status: 0, buf: Buffer.alloc(0), text: "", error: String(e.cause || e).slice(0, 160) };
  } finally { clearTimeout(t); }
}

export async function fetchHttp(url, opts = {}) {
  const r = await fetchRaw(url, opts);
  if (!r.ok) return { ok: false, status: r.status, text: "", raw: r.text };
  if (/just a moment|attention required|verify you are human|access denied/i.test(r.text.slice(0, 3000)) && r.text.length < 20000) return { ok: false, status: r.status, text: "", raw: r.text, blocked: true };
  return { ok: true, status: r.status, text: htmlToText(r.text), raw: r.text };
}

export function pdfBufToText(buf, layout = true) {
  try {
    return execFileSync("pdftotext", [...(layout ? ["-layout"] : []), "-", "-"], { input: buf, maxBuffer: 60 * 1024 * 1024, timeout: 20000 }).toString("utf8");
  } catch { return ""; }
}

export async function fetchPdf(url, opts = {}) {
  const r = await fetchRaw(url, { ...opts, accept: "application/pdf,*/*" });
  if (!r.ok || !r.buf.slice(0, 8).toString("latin1").includes("%PDF")) return { ok: false, status: r.status, text: "" };
  const text = pdfBufToText(r.buf, opts.layout !== false);
  return { ok: text.length > 40, status: r.status, text, flat: text.replace(/\s+/g, " ") };
}

export async function fetchHeadless(url, opts = {}) {
  const r = await renderCapture(url, { timeoutMs: 35000, waitMs: opts.waitMs ?? 3000, locale: opts.locale, capture: opts.capture, clickTabs: opts.clickTabs });
  return r;
}

export function num(s) {
  if (s === null || s === undefined) return null;
  let t = String(s).replace(/[%\s\u00a0]/g, "");
  if (/^\d{1,3}(\.\d{3})+,\d+$/.test(t)) t = t.replace(/\./g, "");
  if (/^\d{1,3}(,\d{3})+\.\d+$/.test(t)) t = t.replace(/,/g, "");
  t = t.replace(",", ".");
  const v = parseFloat(t);
  return Number.isFinite(v) ? v : null;
}

// rule: { name, type, termYears, maxLtv, re (RegExp or string), group=1, min, max, add=0, mult=1, fee, feeNum, purpose }
export function applyRules(text, rules, ctx) {
  const rows = [];
  const flat = String(text || "").replace(/\s+/g, " ");
  for (const r of rules || []) {
    const re = r.re instanceof RegExp ? r.re : new RegExp(r.re, r.flags || "i");
    const m = flat.match(re) || String(text || "").match(re);
    if (!m) continue;
    let v = num(m[r.group ?? 1]);
    if (v === null) continue;
    if (r.addFrom) { const a = ctx && ctx.refs ? ctx.refs[r.addFrom] : null; if (a === null || a === undefined) continue; v = v + a; }
    v = v * (r.mult ?? 1) + (r.add ?? 0);
    v = Number(v.toFixed(3));
    if (r.min !== undefined && v < r.min) continue;
    if (r.max !== undefined && v > r.max) continue;
    rows.push({ name: r.name, type: r.type, termYears: r.termYears ?? 0, maxLtv: r.maxLtv ?? 80, purpose: r.purpose || "Purchase", rate: v, fee: r.fee, feeNum: r.feeNum });
  }
  return rows;
}

async function runSource(src, ctx) {
  const method = src.method;
  if (method === "custom") {
    const rows = await src.fn(ctx);
    return rows && rows.length ? { rows, method: src.label || "http" } : null;
  }
  let res;
  if (method === "pdf") res = await fetchPdf(src.url, src);
  else if (method === "headless") res = await fetchHeadless(src.url, src);
  else if (method === "calculator-feed") res = await fetchHeadless(src.url, { ...src, capture: src.capture || [] });
  else res = await fetchHttp(src.url, src);
  if (!res || !res.ok) return null;
  if (src.parse) {
    const rows = await src.parse(res, ctx);
    return rows && rows.length ? { rows, method } : null;
  }
  if (method === "calculator-feed" && src.parseJson) {
    for (const j of res.json || []) {
      const rows = await src.parseJson(j, ctx);
      if (rows && rows.length) return { rows, method };
    }
    return null;
  }
  const rows = applyRules(src.useRaw ? res.raw : res.text, src.rules, ctx);
  return rows.length ? { rows, method } : null;
}

export async function runCountry(cfg) {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const ctx = { refs: {}, today };
  let referenceRate;
  if (cfg.reference) {
    try {
      const ref = await cfg.reference();
      if (ref && ref.rate !== null && ref.rate !== undefined) {
        referenceRate = ref;
        if (ref.key) ctx.refs[ref.key] = ref.rate;
        for (const [k, v] of Object.entries(ref.extra || {})) ctx.refs[k] = v;
      }
    } catch {}
  }
  const lenders = [];
  const products = [];
  const feeDefault = cfg.fee ?? "0";
  for (const L of cfg.lenders) {
    let got = null;
    for (const src of L.sources || []) {
      try { got = await runSource(src, ctx); } catch { got = null; }
      if (got) break;
      await sleep(250);
    }
    if (got) {
      const rows = got.rows.map(p => ({ lender: L.lender, name: p.name, type: p.type, termYears: p.termYears ?? 0, maxLtv: p.maxLtv ?? 80, purpose: p.purpose || "Purchase", rate: p.rate, fee: p.fee ?? feeDefault, feeNum: p.feeNum ?? 0, url: p.url || L.url, source: "live" }));
      products.push(...rows);
      lenders.push({ lender: L.lender, status: "ok", source: "live", method: got.method, lastSuccessDate: today, sourceUrl: L.url, productCount: rows.length });
    } else {
      const st = L.starter && L.starter.length ? L.starter : [{ name: L.starterName || cfg.defaultStarterName || "Home Loan (rate on enquiry)", type: L.starterType || "variable", termYears: 0, rate: null }];
      const rows = st.map(p => ({ lender: L.lender, name: p.name, type: p.type, termYears: p.termYears ?? 0, maxLtv: p.maxLtv ?? 80, purpose: "Purchase", rate: p.rate ?? null, fee: p.fee ?? feeDefault, feeNum: p.feeNum ?? 0, url: L.url, source: "starter" }));
      products.push(...rows);
      lenders.push({ lender: L.lender, status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: L.url, productCount: rows.length });
    }
  }
  products.sort((a, b) => ((a.rate ?? 1e9) - (b.rate ?? 1e9)) || a.lender.localeCompare(b.lender));
  const methodCounts = { http: 0, headless: 0, pdf: 0, "calculator-feed": 0, "calculator-example": 0, starter: 0 };
  for (const l of lenders) { const m = l.method; if (m in methodCounts) methodCounts[m]++; }
  return {
    country: cfg.country,
    currency: cfg.currency,
    lastChecked: nowIso,
    ...(referenceRate ? { referenceRate: { name: referenceRate.name, rate: referenceRate.rate, sourceUrl: referenceRate.sourceUrl, lastUpdated: referenceRate.lastUpdated || today } } : {}),
    lenderSummary: { total: lenders.length, live: lenders.filter(l => l.source === "live").length, starter: lenders.filter(l => l.source === "starter").length },
    methodCounts,
    lenders,
    products,
  };
}

export async function main(scrape) {
  try { const d = await scrape(); console.log(JSON.stringify(d, null, 2)); }
  catch (e) { console.error(e); process.exitCode = 1; }
  finally { await closeCalcBrowser().catch(() => {}); }
}

export function isMain(metaUrl) {
  return !!process.argv[1] && metaUrl === "file://" + process.argv[1];
}
