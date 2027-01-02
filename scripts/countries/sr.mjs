// // Standalone mortgage rate scraper for Suriname (SR), currency SRD.
// Standalone residential mortgage rate scraper (research module, not wired into sync.mjs). No AI in the runtime path.
// Plain HTTP first; headless Chrome only where flagged; official PDF rate sheets via /usr/bin/pdftotext.
import fs from "fs";
import { execFileSync } from "child_process";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const COUNTRY = "SR";
const CURRENCY = "SRD";
const FEE = "SRD 0";
const LANG = "nl-SR,nl;q=0.9,en;q=0.8";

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
    "lender": "Finabank",
    "url": "https://finabanknv.com/en/borrow/compare-home-financing-options/",
    "method": "http",
    "starter": [
      {
        "name": "Regular Home Mortgage (up to USD/EUR 75,000 equivalent)",
        "type": "variable",
        "termYears": 25,
        "rate": 12,
        "maxLtv": 80
      }
    ],
    "patterns": [
      {
        "name": "Regular Home Mortgage (up to USD/EUR 75,000 equivalent in SRD)",
        "type": "variable",
        "termYears": 25,
        "regex": "Current interest rate\\s*7\\.00%\\s*fixed under the applicable programme\\s*(\\d{1,2}\\.\\d{2})%\\s*up to",
        "maxLtv": 75,
        "min": 5,
        "max": 25
      },
      {
        "name": "Regular Home Mortgage (above USD/EUR 75,000 equivalent in SRD)",
        "type": "variable",
        "termYears": 25,
        "regex": "up to USD/EUR 75,000 equivalent in SRD;\\s*(\\d{1,2}\\.\\d{2})%\\s*above that",
        "maxLtv": 75,
        "min": 5,
        "max": 25
      },
      {
        "name": "7% Mortgage (government-backed programme, fixed)",
        "type": "fixed",
        "termYears": 25,
        "regex": "Current interest rate\\s*(\\d\\.\\d{2})%\\s*fixed under the applicable programme",
        "maxLtv": 100,
        "min": 3,
        "max": 10
      }
    ]
  },
  {
    "lender": "De Surinaamsche Bank (DSB)",
    "url": "https://www.dsb.sr/nl/particulier/producten/lenen-en-hypotheken/hypotheek/",
    "method": "http",
    "starter": [
      {
        "name": "Standaardhypotheek",
        "type": "variable",
        "termYears": 25,
        "rate": 16,
        "maxLtv": 80
      }
    ],
    "patterns": [
      {
        "name": "Standaardhypotheek (standard mortgage rate)",
        "type": "variable",
        "termYears": 25,
        "regex": "De hypotheekrente bedraagt\\s*(\\d{1,2}(?:[.,]\\d+)?)\\s*%\\s*per jaar",
        "maxLtv": 80,
        "min": 5,
        "max": 30
      },
      {
        "name": "7% Woningbouwfinanciering (programme)",
        "type": "fixed",
        "termYears": 25,
        "regex": "of de\\s*(\\d)%\\s*woningbouwfinanciering",
        "maxLtv": 100,
        "min": 3,
        "max": 10
      }
    ]
  },
  {
    "lender": "Hakrinbank (NTFM)",
    "url": "https://www.hakrinbank.com/7-hypothecaire-lening/",
    "method": "http",
    "starter": [
      {
        "name": "7% Hypothecaire lening (programme, max SRD 2m)",
        "type": "fixed",
        "termYears": 30,
        "rate": 7,
        "maxLtv": 100
      },
      {
        "name": "Hypothecaire lening (regular)",
        "type": "variable",
        "termYears": 25,
        "rate": 13,
        "maxLtv": 80
      }
    ],
    "patterns": [
      {
        "name": "7% Hypothecaire lening (Cash Reserve Scheme programme)",
        "type": "fixed",
        "termYears": 30,
        "regex": "Met de\\s*(\\d)%\\s*hypothecaire lening",
        "maxLtv": 100,
        "min": 3,
        "max": 10
      }
    ]
  },
  {
    "lender": "Republic Bank (Suriname)",
    "url": "https://nl.republicbanksr.com/personal/mortgages",
    "method": "starter",
    "starter": [
      {
        "name": "Hypotheek (regular)",
        "type": "variable",
        "termYears": 25,
        "rate": 13,
        "maxLtv": 80
      },
      {
        "name": "7% Kasreserve Hypotheek (programme)",
        "type": "fixed",
        "termYears": 25,
        "rate": 7,
        "maxLtv": 100
      }
    ]
  },
  {
    "lender": "Surinaamse Volkscredietbank",
    "url": "https://www.vcbbank.sr/",
    "method": "starter",
    "starter": [
      {
        "name": "Hypotheek",
        "type": "variable",
        "termYears": 25,
        "rate": 13,
        "maxLtv": 80
      }
    ]
  },
  {
    "lender": "Southern Commercial Bank",
    "url": "https://www.southerncommercialbank.com/",
    "method": "starter",
    "starter": [
      {
        "name": "Hypotheek",
        "type": "variable",
        "termYears": 25,
        "rate": 13,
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
    console.log(JSON.stringify(out, null, 2));
  }).catch(async err => {
    console.error(err);
    process.exit(1);
  });
}
