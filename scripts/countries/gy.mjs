// // Standalone mortgage rate scraper for Guyana (GY), currency GYD.
// Standalone residential mortgage rate scraper (research module, not wired into sync.mjs). No AI in the runtime path.
// Plain HTTP first; headless Chrome only where flagged; official PDF rate sheets via /usr/bin/pdftotext.
import { fetchPageTextHeadless, runHeadlessBatch, closeBrowser } from "../browser-helper.mjs";
import fs from "fs";
import { execFileSync } from "child_process";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const COUNTRY = "GY";
const CURRENCY = "GYD";
const FEE = "G$0";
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
    "lender": "Guyana Bank for Trade and Industry (GBTI)",
    "url": "https://gbtibank.com/mortgage-centre/",
    "method": "headless",
    "starter": [
      {
        "name": "Residential Mortgage (standard rate, G$20m-40m tier)",
        "type": "variable",
        "termYears": 25,
        "rate": 4.75,
        "maxLtv": 80
      }
    ],
    "patterns": [
      {
        "name": "Residential Mortgage up to G$4m (standard rate)",
        "type": "variable",
        "termYears": 25,
        "regex": "Standard Rate\\s*GBTI Adv\\.\\s*Up to \\$4m\\s*(\\d+(?:\\.\\d+)?)%",
        "maxLtv": 90,
        "min": 2,
        "max": 12
      },
      {
        "name": "Residential Mortgage G$4m-9m (standard rate)",
        "type": "variable",
        "termYears": 25,
        "regex": "Up to \\$4m\\s*\\d+(?:\\.\\d+)?%\\s*As low as \\d+(?:\\.\\d+)?%\\s*\\$4m-9m\\s*(\\d+(?:\\.\\d+)?)%",
        "maxLtv": 90,
        "min": 2,
        "max": 12
      },
      {
        "name": "Residential Mortgage G$9m-20m (standard rate)",
        "type": "variable",
        "termYears": 25,
        "regex": "\\$9m-\\$20m\\s*(\\d+(?:\\.\\d+)?)%",
        "maxLtv": 90,
        "min": 2,
        "max": 12
      },
      {
        "name": "Residential Mortgage G$20m-40m (standard rate)",
        "type": "variable",
        "termYears": 25,
        "regex": "\\$20-\\$40m\\s*(\\d+(?:\\.\\d+)?)%",
        "maxLtv": 90,
        "min": 2,
        "max": 12
      },
      {
        "name": "Residential Mortgage G$40m-60m (standard rate)",
        "type": "variable",
        "termYears": 25,
        "regex": "\\$40-\\$60m\\s*(\\d+(?:\\.\\d+)?)%",
        "maxLtv": 90,
        "min": 2,
        "max": 12
      }
    ]
  },
  {
    "lender": "Citizens Bank Guyana",
    "url": "https://citizensbankgy.com/choose-your-mortgage/",
    "method": "http",
    "starter": [
      {
        "name": "Residential Mortgage (up to G$30m)",
        "type": "variable",
        "termYears": 30,
        "rate": 4.6,
        "maxLtv": 80
      }
    ],
    "patterns": [
      {
        "name": "Low Income Mortgage up to G$10m",
        "type": "variable",
        "termYears": 30,
        "regex": "Up to \\$10M\\s*(\\d+(?:\\.\\d+)?)%",
        "maxLtv": 90,
        "min": 2,
        "max": 12
      },
      {
        "name": "Starter Home Mortgage up to G$20m",
        "type": "variable",
        "termYears": 30,
        "regex": "Up to \\$20M\\s*(\\d+(?:\\.\\d+)?)%",
        "maxLtv": 90,
        "min": 2,
        "max": 12
      },
      {
        "name": "Residential Mortgage up to G$30m",
        "type": "variable",
        "termYears": 30,
        "regex": "Up to \\$30M\\s*(\\d+(?:\\.\\d+)?)%",
        "maxLtv": 90,
        "min": 2,
        "max": 12
      },
      {
        "name": "Residential Mortgage up to G$50m",
        "type": "variable",
        "termYears": 30,
        "regex": "Up to \\$50M\\s*(\\d+(?:\\.\\d+)?)%",
        "maxLtv": 90,
        "min": 2,
        "max": 12
      }
    ]
  },
  {
    "lender": "Demerara Bank",
    "url": "https://demerarabank.com/home-loans/",
    "method": "http",
    "starter": [
      {
        "name": "Residential Loan (G$15m-40m tier)",
        "type": "variable",
        "termYears": 30,
        "rate": 5,
        "maxLtv": 80
      }
    ],
    "patterns": [
      {
        "name": "Residential Loan up to G$4m",
        "type": "variable",
        "termYears": 30,
        "regex": "Interest Rates\\s*Up to G\\$4,000,000\\s*(\\d+(?:\\.\\d+)?)%",
        "maxLtv": 90,
        "min": 2,
        "max": 15
      },
      {
        "name": "Residential Loan G$4m-9m",
        "type": "variable",
        "termYears": 30,
        "regex": "G\\$4,000,001 to G\\$9,000,000\\s*(\\d+(?:\\.\\d+)?)%",
        "maxLtv": 90,
        "min": 2,
        "max": 15
      },
      {
        "name": "Residential Loan G$9m-15m",
        "type": "variable",
        "termYears": 30,
        "regex": "G\\$9,000,001 to G\\$15,000,000\\s*(\\d+(?:\\.\\d+)?)%",
        "maxLtv": 90,
        "min": 2,
        "max": 15
      },
      {
        "name": "Residential Loan G$15m-40m",
        "type": "variable",
        "termYears": 30,
        "regex": "G\\$15,000,001 to G\\$40,000,000\\s*(\\d+(?:\\.\\d+)?)%",
        "maxLtv": 90,
        "min": 2,
        "max": 15
      },
      {
        "name": "Residential Loan above G$40m",
        "type": "variable",
        "termYears": 30,
        "regex": "Above G\\$40,000,000\\s*(\\d+(?:\\.\\d+)?)%",
        "maxLtv": 90,
        "min": 2,
        "max": 15
      }
    ]
  },
  {
    "lender": "Republic Bank (Guyana) - Easy Home",
    "url": "https://www.rfhl.com/guyana/en/bank/personal/mortgages/easy-home-mortgages",
    "method": "http",
    "starter": [
      {
        "name": "Easy Home Mortgage (LTV up to 75%)",
        "type": "variable",
        "termYears": 25,
        "rate": 6,
        "maxLtv": 80
      }
    ],
    "patterns": [
      {
        "name": "Easy Home Mortgage (LTV up to 75%)",
        "type": "variable",
        "termYears": 25,
        "regex": "Interest rate\\s*(\\d+(?:\\.\\d+)?)%\\s*per annum\\s*-\\s*Maximum loan to cost",
        "maxLtv": 75,
        "min": 2,
        "max": 15
      },
      {
        "name": "Easy Home Mortgage (LTV 75%-85%)",
        "type": "variable",
        "termYears": 25,
        "regex": "(\\d+(?:\\.\\d+)?)%\\s*per annum\\s*-\\s*Loan to cost or loan to value above 75%",
        "maxLtv": 85,
        "min": 2,
        "max": 15
      },
      {
        "name": "Easy Home Mortgage (LTV above 85%)",
        "type": "variable",
        "termYears": 25,
        "regex": "(\\d+(?:\\.\\d+)?)%\\s*per annum\\s*-\\s*Loan to cost or loan to value above 85%",
        "maxLtv": 95,
        "min": 2,
        "max": 15
      }
    ]
  },
  {
    "lender": "Republic Bank (Guyana) - Low Cost",
    "url": "https://rfhl.com/guyana/en/bank/personal/mortgages/low-cost-mortgages",
    "method": "http",
    "starter": [
      {
        "name": "Low Cost Mortgage (up to G$9m)",
        "type": "variable",
        "termYears": 25,
        "rate": 3.5,
        "maxLtv": 95
      }
    ],
    "patterns": [
      {
        "name": "Low Cost Mortgage up to G$9m",
        "type": "variable",
        "termYears": 25,
        "regex": "Up to GYD\\$9M:\\s*(\\d+(?:\\.\\d+)?)%",
        "maxLtv": 95,
        "min": 2,
        "max": 15
      },
      {
        "name": "Low Cost Mortgage G$9m-20m",
        "type": "variable",
        "termYears": 25,
        "regex": "Over GYD\\$9M up to \\$20M:\\s*(\\d+(?:\\.\\d+)?)%",
        "maxLtv": 95,
        "min": 2,
        "max": 15
      },
      {
        "name": "Low Cost Mortgage G$20m-30m",
        "type": "variable",
        "termYears": 25,
        "regex": "Over GYD\\$20M up to \\$30M:\\s*(\\d+(?:\\.\\d+)?)%",
        "maxLtv": 95,
        "min": 2,
        "max": 15
      }
    ]
  },
  {
    "lender": "New Building Society (NBS)",
    "url": "https://www.nbsgy.com/",
    "method": "http",
    "starter": [
      {
        "name": "Regular Mortgage (up to G$20m)",
        "type": "variable",
        "termYears": 30,
        "rate": 5.7,
        "maxLtv": 80
      }
    ],
    "patterns": [
      {
        "name": "Regular Mortgage (up to G$20m)",
        "type": "variable",
        "termYears": 30,
        "regex": "regular Mortgage rate of\\s*(\\d+(?:\\.\\d+)?)%\\s*p\\.a\\.",
        "maxLtv": 90,
        "min": 2,
        "max": 15
      }
    ]
  },
  {
    "lender": "Bank of Baroda (Guyana)",
    "url": "https://www.bankofbaroda.gy/products/financing-facilities/housing-loans",
    "method": "http",
    "starter": [
      {
        "name": "Housing Loan (from)",
        "type": "variable",
        "termYears": 25,
        "rate": 6,
        "maxLtv": 90
      }
    ],
    "patterns": [
      {
        "name": "Housing Loan (from)",
        "type": "variable",
        "termYears": 25,
        "regex": "Rate of interest:\\s*(\\d+(?:\\.\\d+)?)%\\s*to\\s*\\d+(?:\\.\\d+)?%",
        "maxLtv": 90,
        "min": 2,
        "max": 15
      },
      {
        "name": "Low Income Group Housing Loan",
        "type": "variable",
        "termYears": 25,
        "regex": "Rate of Interest Presently\\s*(\\d+(?:\\.\\d+)?)%\\s*p\\.a\\.",
        "maxLtv": 90,
        "min": 2,
        "max": 15
      }
    ]
  },
  {
    "lender": "Scotiabank (Guyana)",
    "url": "https://gy.scotiabank.com/personal/borrowing/mortgages.html",
    "method": "http",
    "starter": [
      {
        "name": "Residential Mortgage (as low as, loyalty/new homeowner offer)",
        "type": "variable",
        "termYears": 25,
        "rate": 4,
        "maxLtv": 80
      }
    ],
    "patterns": [
      {
        "name": "Residential Mortgage (as low as, new homeowner / switch offer)",
        "type": "variable",
        "termYears": 25,
        "regex": "benefit from rates as low as\\s*(\\d+(?:\\.\\d+)?)\\s*%",
        "maxLtv": 90,
        "min": 2,
        "max": 15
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
