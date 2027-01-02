// Albania (AL) residential mortgage rate scraper (ALL / EUR)
import { fetchPageTextHeadless, runHeadlessBatch, closeBrowser } from "../browser-helper.mjs";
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
      headers: { "User-Agent": UA, "Accept-Language": "sq-AL,sq;q=0.9,en;q=0.8" },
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

function validRate(v, min = 2, max = 9.5) {
  return v !== null && v >= min && v <= max;
}

function extractRate(text, pattern, min = 2, max = 9.5) {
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
    "BKT (Banka Kombëtare Tregtare)",
    "https://bkt.com.al/me-duhet-kredi/kredite-hipotekore/kredi-per-shtepi",
    [
      [
        "1yr Fixed Home Loan (ALL)",
        "fixed",
        1,
        85,
        2.5
      ]
    ]
  ],
  [
    "Raiffeisen Bank Albania",
    "https://raiffeisen.al/sq/individet/produktet/kredi-te-siguruara/kredi-per-shtepi.html",
    [
      [
        "10yr Fixed Home Loan",
        "fixed",
        10,
        80,
        4.5
      ]
    ]
  ],
  [
    "Intesa Sanpaolo Bank Albania",
    "https://www.intesasanpaolobank.al/retail/kredi-hipotekore/kredi-per-shtepi-per-te-rinjte.html",
    [
      [
        "Full-Term Fixed Home Loan",
        "fixed",
        25,
        80,
        5.5
      ]
    ]
  ],
  [
    "Union Bank Albania",
    "https://www.unionbank.al/wp-content/uploads/2025/04/Kredi-per-shtepi-03.04.2025.-web.pdf",
    [
      [
        "2yr Fixed Home Loan (EUR)",
        "fixed",
        2,
        80,
        4
      ]
    ]
  ],
  [
    "Credins Bank",
    "https://bankacredins.com/",
    [
      [
        "5yr Fixed Home Loan (ALL)",
        "fixed",
        5,
        80,
        4.4
      ],
      [
        "Variable Home Loan (ALL)",
        "variable",
        0,
        80,
        4.65
      ]
    ]
  ],
  [
    "OTP Bank Albania",
    "https://otpbank.al/sq/landing/kredi-per-shtepi/",
    [
      [
        "5yr Fixed Home Loan (ALL)",
        "fixed",
        5,
        80,
        4.35
      ]
    ]
  ],
  [
    "Tirana Bank",
    "https://www.tiranabank.al/",
    [
      [
        "5yr Fixed Home Loan (ALL)",
        "fixed",
        5,
        80,
        4.45
      ]
    ]
  ],
  [
    "Fibank Albania",
    "https://www.fibank.al/",
    [
      [
        "5yr Fixed Home Loan (ALL)",
        "fixed",
        5,
        80,
        4.5
      ]
    ]
  ],
  [
    "ABI Bank",
    "https://www.abi.al/",
    [
      [
        "5yr Fixed Home Loan (ALL)",
        "fixed",
        5,
        80,
        4.6
      ]
    ]
  ],
  [
    "ProCredit Bank Albania",
    "https://www.procreditbank.com.al/",
    [
      [
        "5yr Fixed Home Loan (EUR)",
        "fixed",
        5,
        80,
        4.3
      ]
    ]
  ]
];

const HTTP_SPECS = [
  {
    lender: "BKT (Banka Kombëtare Tregtare)",
    url: "https://bkt.com.al/me-duhet-kredi/kredite-hipotekore/kredi-per-shtepi",
    method: "http",
    rules: [
      { name: "1yr Fixed Home Loan (ALL, Salary)", type: "fixed", termYears: 1, maxLtv: 85, fee: "0 ALL", re: /Klientë\s+Pagamarrës:\s*(\d(?:[.,]\d{1,2})?)\s*%\s*fiks\s+për\s+vitin\s+e\s+parë,\s+më\s+pas\s+Bono/i },
      { name: "1yr Fixed Home Loan (EUR, Salary)", type: "fixed", termYears: 1, maxLtv: 85, fee: "0 ALL", re: /Klientë\s+Pagamarrës:\s*(\d(?:[.,]\d{1,2})?)\s*%\s*fiks\s+për\s+vitin\s+e\s+parë,\s+më\s+pas\s+Euribor/i }
    ],
  },
  {
    lender: "Intesa Sanpaolo Bank Albania",
    url: "https://www.intesasanpaolobank.al/retail/kredi-hipotekore/kredi-per-shtepi-per-te-rinjte.html",
    method: "http",
    rules: [
      { name: "Full-Term Fixed Home Loan (Youth)", type: "fixed", termYears: 25, maxLtv: 80, fee: "0 ALL", re: /Norma\s+interesi\s+fikse\s+(\d[.,]\d{1,2})\s*%/i },
      { name: "2yr Fixed Home Loan (ALL)", type: "fixed", termYears: 2, maxLtv: 80, fee: "0 ALL", re: /(\d[.,]\d{1,2})\s*%\s+për\s+2\s+vitet\s+e\s+para/i },
      { name: "5yr Fixed Home Loan (ALL)", type: "fixed", termYears: 5, maxLtv: 80, fee: "0 ALL", re: /(\d[.,]\d{1,2})\s*%\s+për\s+5\s+vitet\s+e\s+para/i }
    ],
  },
  {
    lender: "Union Bank Albania",
    url: "https://www.unionbank.al/wp-content/uploads/2025/04/Kredi-per-shtepi-03.04.2025.-web.pdf",
    method: "pdf",
    rules: [
      { name: "2yr Fixed Home Loan (EUR)", type: "fixed", termYears: 2, maxLtv: 80, fee: "0 ALL", re: /EUR\s+Duke\s+filluar\s+nga\s+(\d[.,]\d{1,2})\s*%\s+fiks/i },
      { name: "1yr Fixed Home Loan (ALL)", type: "fixed", termYears: 1, maxLtv: 80, fee: "0 ALL", re: /Duke\s+filluar\s+nga\s+(\d[.,]\d{1,2})\s*%\s+fiks\s+në\s+vitin\s+e\s+parë/i }
    ],
  }
];
const HL_SPECS = [
  {
    lender: "Raiffeisen Bank Albania",
    url: "https://raiffeisen.al/sq/individet/produktet/kredi-te-siguruara/kredi-per-shtepi.html",
    method: "headless",
    rules: [
      { name: "10yr Fixed Home Loan", type: "fixed", termYears: 10, maxLtv: 80, fee: "0 ALL", re: /(\d[.,]\d{1,2})\s*%\s+(?:normë\s+interesi\s+|interes\s+)fiks\s+për\s+10\s+vitet\s+e\s+para/i }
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
  if (HL_SPECS.length) {
    await runHeadlessBatch(HL_SPECS, async s => {
      const res = await fetchPageTextHeadless(s.url, { timeoutMs: 20000, waitMs: 2200, locale: "sq-AL" });
      if (!res.ok) return;
      addLive(s.lender, s.url, s.method, applyRules(s.lender, s.url, res.text, s.rules));
    }, 4);
  }

  for (const [lender, url, items] of STARTER) {
    if (liveSet.has(lender)) continue;
    const rows = items.map(([name, type, termYears, maxLtv, rate]) => ({
      lender, name, type, termYears, fixedYears: termYears, rate, fee: "0 ALL", feeNum: 0, maxLtv, url, source: "starter",
    }));
    products.push(...rows);
    lenders.push({ lender, status: "starter", source: "starter", scrapeMethod: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.lender.localeCompare(b.lender));
  return {
    country: "AL",
    currency: "ALL",
    lastChecked: nowIso,
    lenderSummary: { total: lenders.length, live: lenders.filter(l => l.source === "live").length, starter: lenders.filter(l => l.source === "starter").length },
    lenders,
    products,
  };
}

if (import.meta.url === "file://" + process.argv[1]) {
  scrape().then(d => console.log(JSON.stringify(d, null, 2))).finally(() => closeBrowser());
}
