// Jordan (JO) residential mortgage rate scraper (JOD)
import { closeBrowser } from "../browser-helper.mjs";
import fs from "fs";
import os from "os";
import path from "path";
import { execFileSync } from "child_process";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function cleanHtml(html) {
  return String(html || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&gt;/gi, ">")
    .replace(/&lt;/gi, "<")
    .replace(/&amp;/gi, "&")
    .replace(/&#43;/g, "+").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&euml;/gi, "ë")
    .replace(/&ccedil;/gi, "ç")
    .replace(/\s+/g, " ")
    .trim();
}

async function fetchHttp(url, timeoutMs = 13000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": UA, "Accept-Language": "ar-JO,ar;q=0.9,en;q=0.8" },
      redirect: "follow",
      signal: ctrl.signal,
    });
    if (!res.ok) return { ok: false, text: "" };
    return { ok: true, text: cleanHtml(await res.text()) };
  } catch {
    return { ok: false, text: "" };
  } finally {
    clearTimeout(t);
  }
}

function parseNum(s) {
  const v = parseFloat(String(s || "").replace(",", "."));
  return Number.isFinite(v) ? v : null;
}

function validRate(v, min = 4, max = 14) {
  return v !== null && v >= min && v <= max;
}

function extractRate(text, pattern, min = 4, max = 14) {
  const m = text.match(pattern);
  if (!m) return null;
  const v = parseNum(m[1]);
  return validRate(v, min, max) ? v : null;
}

async function fetchPdfText(url, timeoutMs = 15000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  const tmp = path.join(os.tmpdir(), "pdf_" + Math.random().toString(36).slice(2) + ".pdf");
  try {
    const res = await fetch(url, { headers: { "User-Agent": UA }, redirect: "follow", signal: ctrl.signal });
    if (!res.ok) return { ok: false, text: "" };
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 500 || !buf.slice(0, 8).toString("latin1").includes("%PDF")) return { ok: false, text: "" };
    fs.writeFileSync(tmp, buf);
    const out = execFileSync("pdftotext", ["-layout", tmp, "-"], { maxBuffer: 10 * 1024 * 1024, timeout: 10000 }).toString("utf8");
    return { ok: out.length > 50, text: out.replace(/[ \t]+/g, " ").trim() };
  } catch {
    return { ok: false, text: "" };
  } finally {
    clearTimeout(t);
    try { fs.unlinkSync(tmp); } catch {}
  }
}

const STARTER = [
  [
    "Arab Bank Jordan",
    "https://www.arabbank.com.jo/",
    [
      [
        "Housing Loan (JOD)",
        "variable",
        0,
        80,
        7.25
      ]
    ]
  ],
  [
    "Housing Bank (HBTF)",
    "https://hbtf.com/en/retail/loans/housing-loans",
    [
      [
        "Housing Loan (JOD)",
        "variable",
        0,
        80,
        7.15
      ]
    ]
  ],
  [
    "Bank al Etihad",
    "https://www.bankaletihad.com/en/personal/loans/housing-loan/",
    [
      [
        "Housing Loan (JOD)",
        "variable",
        0,
        80,
        7.25
      ]
    ]
  ],
  [
    "Jordan Kuwait Bank",
    "https://www.jkb.com/ar/interests-fees",
    [
      [
        "Housing Loan (JOD)",
        "variable",
        0,
        80,
        6.85
      ]
    ]
  ],
  [
    "Bank ABC Jordan",
    "https://www.bank-abc.com/en/CountrySites/Jordan/Products/Retail-Banking/Documents/Loan_Interest_Rates_1-3-2026-Eng.pdf",
    [
      [
        "Home Loan (JOD)",
        "variable",
        0,
        80,
        7.25
      ]
    ]
  ],
  [
    "Bank of Jordan",
    "https://bankofjordan.com/",
    [
      [
        "Housing Loan (JOD)",
        "variable",
        0,
        80,
        7.35
      ]
    ]
  ],
  [
    "Cairo Amman Bank",
    "https://www.cab.jo/",
    [
      [
        "Housing Loan (JOD)",
        "variable",
        0,
        80,
        7.4
      ]
    ]
  ],
  [
    "Capital Bank of Jordan",
    "https://www.capitalbank.jo/",
    [
      [
        "Housing Loan (JOD)",
        "variable",
        0,
        80,
        7.5
      ]
    ]
  ],
  [
    "Jordan Islamic Bank",
    "https://www.jordanislamicbank.com/",
    [
      [
        "Islamic Home Finance (Murabaha / Ijarah)",
        "fixed",
        10,
        80,
        7.2
      ]
    ]
  ],
  [
    "Islamic International Arab Bank",
    "https://iiabank.com.jo/",
    [
      [
        "Islamic Home Finance (Murabaha)",
        "fixed",
        10,
        80,
        7.3
      ]
    ]
  ]
];

const HTTP_SPECS = [
  {
    lender: "Bank al Etihad",
    url: "https://www.bankaletihad.com/en/personal/loans/housing-loan/",
    method: "http",
    rules: [
      { name: "Housing Loan (Representative APR)", type: "variable", termYears: 0, maxLtv: 80, fee: "0 JOD", re: /JOD\s+(\d{1,2}\.\d{1,2})\s*%\s*APR/i }
    ],
  },
  {
    lender: "Jordan Kuwait Bank",
    url: "https://www.jkb.com/ar/interests-fees",
    method: "http",
    rules: [
      { name: "Housing Loan (JOD)", type: "variable", termYears: 0, maxLtv: 80, fee: "0 JOD", re: /قروض\s+الإسكان\s+(\d{1,2}\.\d{1,2})\s*%/i }
    ],
  },
  {
    lender: "Bank ABC Jordan",
    url: "https://www.bank-abc.com/en/CountrySites/Jordan/Products/Retail-Banking/Documents/Loan_Interest_Rates_1-3-2026-Eng.pdf",
    method: "pdf",
    rules: [
      { name: "Home Loan (JOD, from)", type: "variable", termYears: 0, maxLtv: 80, fee: "0 JOD", re: /Home\s+Loan\s+From\s+(\d{1,2}\.\d{1,2})\s*%/i },
      { name: "Mortgage Loan Against Property (JOD)", type: "variable", termYears: 0, maxLtv: 80, fee: "0 JOD", re: /against\s+mortgage\s+(\d{1,2}\.\d{1,2})\s*%/i }
    ],
  }
];

function applyRules(lender, url, text, rules) {
  const rows = [];
  const seen = new Set();
  for (const rule of rules) {
    const r = extractRate(text, rule.re);
    if (r !== null && !seen.has(rule.name)) {
      seen.add(rule.name);
      rows.push({ lender, name: rule.name, type: rule.type, termYears: rule.termYears, fixedYears: rule.termYears, rate: r, fee: rule.fee, feeNum: 0, maxLtv: rule.maxLtv, url, source: "live" });
    }
  }
  return rows;
}

export async function scrape() {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const lenders = [];
  const products = [];
  const liveSet = new Set();

  const addLive = (lender, url, method, rows) => {
    if (!rows.length) return;
    liveSet.add(lender);
    products.push(...rows);
    lenders.push({ lender, status: "ok", source: "live", scrapeMethod: method, lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
  };

  if (HTTP_SPECS.length) {
    const resList = await Promise.all(HTTP_SPECS.map(s => s.method === "pdf" ? fetchPdfText(s.url) : fetchHttp(s.url)));
    for (let i = 0; i < HTTP_SPECS.length; i++) {
      const s = HTTP_SPECS[i];
      const res = resList[i];
      if (!res.ok) continue;
      addLive(s.lender, s.url, s.method, applyRules(s.lender, s.url, res.text, s.rules));
    }
  }

  for (const [lender, url, items] of STARTER) {
    if (liveSet.has(lender)) continue;
    const rows = items.map(([name, type, termYears, maxLtv, rate]) => ({
      lender, name, type, termYears, fixedYears: termYears, rate, fee: "0 JOD", feeNum: 0, maxLtv, url, source: "starter",
    }));
    products.push(...rows);
    lenders.push({ lender, status: "starter", source: "starter", scrapeMethod: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.lender.localeCompare(b.lender));
  return {
    country: "JO",
    currency: "JOD",
    lastChecked: nowIso,
    lenderSummary: { total: lenders.length, live: lenders.filter(l => l.source === "live").length, starter: lenders.filter(l => l.source === "starter").length },
    lenders,
    products,
  };
}

if (import.meta.url === "file://" + process.argv[1]) {
  scrape().then(d => console.log(JSON.stringify(d, null, 2))).finally(() => closeBrowser());
}
