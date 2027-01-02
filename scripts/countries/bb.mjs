// // Standalone mortgage rate scraper for Barbados (BB), currency BBD.
// Standalone residential mortgage rate scraper (research module, not wired into sync.mjs). No AI in the runtime path.
// Plain HTTP first; headless Chrome only where flagged; official PDF rate sheets via /usr/bin/pdftotext.
import { fetchPageTextHeadless, runHeadlessBatch, closeBrowser } from "../browser-helper.mjs";
import fs from "fs";
import { execFileSync } from "child_process";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const COUNTRY = "BB";
const CURRENCY = "BBD";
const FEE = "BDS$0";
const LANG = "en";

function htmlToText(html) {
  return String(html || "").normalize("NFC")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&ndash;|&#8211;|&mdash;/gi, "-")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(parseInt(d, 10)))
    .replace(/&[a-z]+;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

async function fetchRaw(url, timeoutMs = 20000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      redirect: "follow",
      headers: { "User-Agent": UA, "Accept": "text/html,application/xhtml+xml,application/json,application/pdf;q=0.9,*/*;q=0.8", "Accept-Language": LANG },
      signal: ctrl.signal,
    });
    const buf = Buffer.from(await res.arrayBuffer());
    return { ok: res.ok, status: res.status, buf, html: buf.toString("utf8") };
  } catch (e) {
    return { ok: false, status: 0, buf: Buffer.alloc(0), html: "", error: String(e) };
  } finally {
    clearTimeout(t);
  }
}

function looksBlocked(text) {
  return /access denied|just a moment|attention required|verify you are human|sucuri website firewall|one moment, please/i.test(text.slice(0, 1500));
}

async function fetchHttpText(url) {
  const r = await fetchRaw(url);
  if (!r.ok || !r.html) return { ok: false, status: r.status, text: "" };
  const text = htmlToText(r.html);
  if (looksBlocked(text) || text.length < 40) return { ok: false, status: r.status, text: "" };
  return { ok: true, status: r.status, text };
}

async function fetchHeadlessText(url) {
  const r = await fetchPageTextHeadless(url, { timeoutMs: 30000, waitMs: 3500 });
  if (!r.ok) return { ok: false, text: "" };
  const text = String(r.text || "").normalize("NFC").replace(/\s+/g, " ");
  if (looksBlocked(text)) return { ok: false, text: "" };
  return { ok: true, text };
}

function pdfToText(buf) {
  if (buf.length < 500 || !buf.slice(0, 8).toString("latin1").includes("%PDF")) return "";
  try {
    return execFileSync("/usr/bin/pdftotext", ["-layout", "-", "-"], { input: buf, maxBuffer: 20 * 1024 * 1024, timeout: 20000 }).toString("utf8").normalize("NFC").replace(/\s+/g, " ");
  } catch {
    return "";
  }
}

// Find the current PDF linked from an index page (e.g. weekly offer sheets whose file name changes).
async function discoverPdf(indexUrl, linkPattern) {
  const r = await fetchRaw(indexUrl);
  if (!r.ok) return null;
  const re = new RegExp(`href=["']([^"']*${linkPattern}[^"']*\\.pdf)["']`, "i");
  const m = r.html.match(re);
  if (!m) return null;
  try { return new URL(m[1].replace(/&amp;/g, "&"), indexUrl).href; } catch { return null; }
}

async function fetchPdfText(spec) {
  let pdfUrl = spec.pdfUrl || spec.url;
  if (spec.pdfIndex) pdfUrl = (await discoverPdf(spec.pdfIndex, spec.pdfLinkPattern)) || pdfUrl;
  const r = await fetchRaw(pdfUrl, 25000);
  if (!r.ok) return { ok: false, text: "", pdfUrl };
  const text = pdfToText(r.buf);
  return { ok: text.length > 40, text, pdfUrl };
}

function num(s) {
  const v = parseFloat(String(s).replace(/\s+/g, "").replace(",", "."));
  return Number.isFinite(v) ? Number(v.toFixed(3)) : null;
}

function extract(text, patterns, spec) {
  const rows = [];
  const seen = new Set();
  for (const p of patterns || []) {
    let m;
    try { m = text.match(new RegExp(p.regex, "i")); } catch { m = null; }
    if (!m) continue;
    const rate = num(m[p.group || 1]);
    if (rate === null || rate < (p.min ?? 0.5) || rate > (p.max ?? 30)) continue;
    if (seen.has(p.name)) continue;
    seen.add(p.name);
    const row = {
      lender: spec.lender, name: p.name, type: p.type, termYears: p.termYears, maxLtv: p.maxLtv ?? 80,
      purpose: p.purpose || "Purchase", rate, fee: p.fee ?? FEE, feeNum: p.feeNum ?? 0, url: spec.url, source: "live",
    };
    if (p.aprGroup && m[p.aprGroup]) { const a = num(m[p.aprGroup]); if (a !== null) row.apr = a; }
    rows.push(row);
  }
  return rows;
}

const SPECS = [
  {
    "lender": "RBC Royal Bank (Barbados)",
    "url": "https://www.rbcroyalbank.com/caribbean/services/mortgages/general-bb-s-or.html",
    "method": "http",
    "starter": [
      {
        "name": "Residential Mortgage",
        "type": "variable",
        "termYears": 0,
        "rate": 3.4,
        "maxLtv": 80
      }
    ],
    "patterns": [
      {
        "name": "Residential Mortgage (RBC indicative average rate)",
        "type": "variable",
        "termYears": 0,
        "regex": "average mortgage rates:\\s*Barbados\\s*(\\d{1,2}\\.\\d{1,2})\\s*%",
        "maxLtv": 90,
        "min": 1,
        "max": 15
      }
    ]
  },
  {
    "lender": "Sagicor Bank (Barbados)",
    "url": "https://support.sagicor.bank/hc/en-us/articles/9046209800205--Mortgage",
    "method": "headless",
    "starter": [
      {
        "name": "Residential Mortgage",
        "type": "variable",
        "termYears": 0,
        "rate": 4.35,
        "maxLtv": 100
      }
    ],
    "patterns": [
      {
        "name": "Residential Mortgage (rates start at)",
        "type": "variable",
        "termYears": 0,
        "regex": "Interest rates start at\\s*(\\d{1,2}\\.\\d{1,2})\\s*%",
        "maxLtv": 100,
        "min": 2,
        "max": 12
      }
    ]
  },
  {
    "lender": "Republic Bank (Barbados)",
    "url": "https://rfhl.com/barbados/en/bank/personal/mortgages/residential-mortgages",
    "method": "starter",
    "starter": [
      {
        "name": "Residential Mortgage",
        "type": "variable",
        "termYears": 0,
        "rate": 3.75,
        "maxLtv": 100
      }
    ]
  },
  {
    "lender": "CIBC Caribbean (Barbados)",
    "url": "https://www.cibccaribbean.com/personal-banking/mortgages/buying-a-home",
    "method": "starter",
    "starter": [
      {
        "name": "Residential Mortgage",
        "type": "variable",
        "termYears": 0,
        "rate": 3.75,
        "maxLtv": 80
      }
    ]
  },
  {
    "lender": "Scotiabank (Barbados)",
    "url": "https://bb.scotiabank.com/personal/borrowing/mortgages.html",
    "method": "starter",
    "starter": [
      {
        "name": "Residential Mortgage",
        "type": "variable",
        "termYears": 0,
        "rate": 3.75,
        "maxLtv": 80
      }
    ]
  },
  {
    "lender": "First Citizens (Barbados)",
    "url": "https://www.firstcitizensgroup.com/bb/mortgage/",
    "method": "starter",
    "starter": [
      {
        "name": "Residential Mortgage",
        "type": "variable",
        "termYears": 0,
        "rate": 3.75,
        "maxLtv": 100
      }
    ]
  },
  {
    "lender": "Barbados Public Workers' Co-operative Credit Union",
    "url": "https://www.publicworkers.bb/mortgages.html",
    "method": "starter",
    "starter": [
      {
        "name": "Mortgage Loan",
        "type": "variable",
        "termYears": 0,
        "rate": 4.5,
        "maxLtv": 80
      }
    ]
  },
  {
    "lender": "City of Bridgetown Co-operative Credit Union",
    "url": "https://cobcreditunion.com/",
    "method": "starter",
    "starter": [
      {
        "name": "Home & Mortgage Loan",
        "type": "variable",
        "termYears": 0,
        "rate": 4.5,
        "maxLtv": 80
      }
    ]
  }
];

export async function scrape() {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const lenders = [];
  const products = [];
  const done = new Map();

  const record = (spec, rows, method, sourceUrl) => {
    if (!rows.length || done.has(spec.lender)) return;
    done.set(spec.lender, method);
    products.push(...rows);
    lenders.push({ lender: spec.lender, status: "ok", source: "live", method, lastSuccessDate: today, sourceUrl: sourceUrl || spec.url, productCount: rows.length });
  };

  // 1. Plain HTTP: HTML pages and PDFs linked directly (polite: small parallel batches)
  const httpSpecs = SPECS.filter(s => ["http", "pdf"].includes(s.method));
  for (let i = 0; i < httpSpecs.length; i += 4) {
    await Promise.all(httpSpecs.slice(i, i + 4).map(async spec => {
      try {
        if (spec.method === "pdf") {
          const r = await fetchPdfText(spec);
          if (r.ok) record(spec, extract(r.text, spec.patterns, spec), "pdf", r.pdfUrl);
          return;
        }
        const r = await fetchHttpText(spec.fetchUrl || spec.url);
        if (r.ok) record(spec, extract(r.text, spec.patterns, spec), "http", spec.fetchUrl || spec.url);
      } catch {}
    }));
  }

  // 2. Headless Chrome: lenders flagged headless, plus HTTP lenders that failed today and allow a headless fallback
  const needHeadless = SPECS.filter(s => !done.has(s.lender) && (s.method === "headless" || s.headlessFallback));
  if (needHeadless.length) {
    const res = await runHeadlessBatch(needHeadless, async spec => {
      const r = await fetchHeadlessText(spec.fetchUrl || spec.url);
      return { spec, rows: r.ok ? extract(r.text, spec.patterns, spec) : [] };
    }, 3);
    for (const { spec, rows } of res) record(spec, rows, "headless", spec.fetchUrl || spec.url);
  }

  // 3. Starter rows for lenders that publish no machine-readable rate (or failed today)
  for (const spec of SPECS) {
    if (done.has(spec.lender)) continue;
    const rows = (spec.starter || []).map(st => ({
      lender: spec.lender, name: st.name, type: st.type, termYears: st.termYears, maxLtv: st.maxLtv ?? 80,
      purpose: "Purchase", rate: st.rate, fee: FEE, feeNum: 0, url: spec.url, source: "starter",
    }));
    products.push(...rows);
    lenders.push({ lender: spec.lender, status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: spec.url, productCount: rows.length });
  }

  const order = SPECS.map(s => s.lender);
  lenders.sort((a, b) => order.indexOf(a.lender) - order.indexOf(b.lender));
  products.sort((a, b) => (a.source === b.source ? 0 : a.source === "live" ? -1 : 1) || a.rate - b.rate || a.lender.localeCompare(b.lender));
  return {
    country: COUNTRY,
    currency: CURRENCY,
    lastChecked: nowIso,
    lenderSummary: {
      total: lenders.length,
      live: lenders.filter(l => l.source === "live").length,
      starter: lenders.filter(l => l.source === "starter").length,
    },
    lenders,
    products,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  scrape().then(async out => {
    await closeBrowser();
    console.log(JSON.stringify(out, null, 2));
  }).catch(async err => {
    await closeBrowser();
    console.error(err);
    process.exit(1);
  });
}
