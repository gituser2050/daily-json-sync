// Armenia (AM) residential mortgage rate scraper (AMD / USD / EUR)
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
    .replace(/&#43;/g, "+")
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
      headers: { "User-Agent": UA, "Accept-Language": "en-US,en;q=0.9,hy;q=0.8" },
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

function validRate(v, min = 6, max = 20) {
  return v !== null && v >= min && v <= max;
}

function extractRate(text, pattern, min = 6, max = 20) {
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
    "Ameriabank",
    "https://ameriabank.am/en/personal/loans/mortgage/online",
    [
      [
        "Online Mortgage Loan (AMD)",
        "fixed",
        10,
        85,
        12.9
      ]
    ]
  ],
  [
    "Ardshinbank",
    "https://ardshinbank.am/",
    [
      [
        "Fixed Mortgage (AMD)",
        "fixed",
        10,
        80,
        12.7
      ]
    ]
  ],
  [
    "Acba Bank",
    "https://acba.am/en/individual/loan/161",
    [
      [
        "Home Purchase Mortgage (AMD)",
        "fixed",
        5,
        85,
        12.5
      ]
    ]
  ],
  [
    "Converse Bank",
    "https://www.conversebank.am/en/mortgage/",
    [
      [
        "Adjustable Mortgage (AMD)",
        "variable",
        0,
        80,
        12.74
      ]
    ]
  ],
  [
    "Araratbank",
    "https://www.araratbank.am/en/mortgage-loans/249",
    [
      [
        "Real Estate Acquisition Mortgage (AMD)",
        "variable",
        0,
        80,
        14.36
      ]
    ]
  ],
  [
    "Inecobank",
    "https://www.inecobank.am/",
    [
      [
        "Mortgage Loan (AMD)",
        "fixed",
        10,
        85,
        13
      ]
    ]
  ],
  [
    "IDBank",
    "https://www.idbank.am/",
    [
      [
        "Mortgage Loan (AMD)",
        "fixed",
        10,
        85,
        13.25
      ]
    ]
  ],
  [
    "Evocabank",
    "https://www.evoca.am/",
    [
      [
        "Mortgage Loan (AMD)",
        "fixed",
        10,
        85,
        13.5
      ]
    ]
  ],
  [
    "Unibank Armenia",
    "https://www.unibank.am/",
    [
      [
        "Mortgage Loan (AMD)",
        "fixed",
        10,
        80,
        13.75
      ]
    ]
  ],
  [
    "Armeconombank",
    "https://www.aeb.am/",
    [
      [
        "Mortgage Loan (AMD)",
        "fixed",
        10,
        80,
        13.5
      ]
    ]
  ]
];

const HTTP_SPECS = [
  {
    lender: "Acba Bank",
    url: "https://acba.am/en/individual/loan/161",
    method: "http",
    rules: [
      { name: "Home Purchase Mortgage (AMD, from)", type: "fixed", termYears: 5, maxLtv: 85, fee: "0 AMD", re: /starts\s+here\s+from\s+(\d{1,2}[.,]\d{1,2})\s*%/i },
      { name: "Fixed Annual Interest Rate Mortgage (AMD)", type: "fixed", termYears: 5, maxLtv: 85, fee: "0 AMD", re: /Fixed\s+annual\s+interest\s+rate\s+(\d{1,2}[.,]\d{1,2})\s*-/i }
    ],
  },
  {
    lender: "Araratbank",
    url: "https://www.araratbank.am/en/mortgage-loans/249",
    method: "http",
    rules: [
      { name: "Real Estate Acquisition Mortgage (AMD, from)", type: "variable", termYears: 0, maxLtv: 80, fee: "0 AMD", re: /Annual\s+interest\s+rate\s+(\d{1,2}[.,]\d{1,2})\s*%/i }
    ],
  },
  {
    lender: "Converse Bank",
    url: "https://www.conversebank.am/en/mortgage/",
    method: "http",
    rules: [
      { name: "Adjustable Mortgage (AMD, current)", type: "variable", termYears: 0, maxLtv: 80, fee: "0 AMD", re: /CBFR\s*\+\s*5\.01\)\s*%\s*currently\s*-\s*(\d{1,2}[.,]\d{1,2})\s*%/i },
      { name: "Adjustable Mortgage (USD, current)", type: "variable", termYears: 0, maxLtv: 80, fee: "0 AMD", re: /CBFR\s*4\s*\+\s*9\.17\)\s*%\s*currently\s*-\s*(\d{1,2}[.,]\d{1,2})\s*%/i }
    ],
  },
  {
    lender: "Ameriabank",
    url: "https://ameriabank.am/Portals/0/files/Personal/Loans/mortgage_personal_purchase_eng.pdf",
    method: "pdf",
    rules: [
      { name: "Fixed Rate Home Purchase Mortgage (AMD)", type: "fixed", termYears: 10, maxLtv: 85, fee: "0 AMD", re: /Nominal\s+annual\s+interest\s+rate[^0-9]{0,10}(\d{1,2}[.,]\d{1,2})\s*%/i }
    ],
  },
  {
    lender: "Ardshinbank",
    url: "https://ardshinbank.am/api/files/documents/ENG_%D5%80%D5%AB%D6%83%D5%B8%D5%A9%D5%A5%D6%84%20_%D5%B1%D5%A5%D5%BC%D6%84%D5%A2%D5%A5%D6%80%D5%B8%D6%82%D5%B4_03.pdf",
    method: "pdf",
    rules: [
      { name: "Fixed Mortgage (AMD, <=35M AMD)", type: "fixed", termYears: 10, maxLtv: 80, fee: "0 AMD", re: /1\.\s*(\d{1,2}[.,]\d{1,2})\s*%,\s*for\s+loans\s+worth\s+up\s+to\s+AMD/i },
      { name: "Fixed Mortgage (AMD, >=50% down payment)", type: "fixed", termYears: 10, maxLtv: 50, fee: "0 AMD", re: /1\.\s*(\d{1,2}[.,]\d{1,2})\s*%\s+for\s+50%\s+and\s+more/i }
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
      lender, name, type, termYears, fixedYears: termYears, rate, fee: "0 AMD", feeNum: 0, maxLtv, url, source: "starter",
    }));
    products.push(...rows);
    lenders.push({ lender, status: "starter", source: "starter", scrapeMethod: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.lender.localeCompare(b.lender));
  return {
    country: "AM",
    currency: "AMD",
    lastChecked: nowIso,
    lenderSummary: { total: lenders.length, live: lenders.filter(l => l.source === "live").length, starter: lenders.filter(l => l.source === "starter").length },
    lenders,
    products,
  };
}

if (import.meta.url === "file://" + process.argv[1]) {
  scrape().then(d => console.log(JSON.stringify(d, null, 2))).finally(() => closeBrowser());
}
