// Serbia (RS) residential mortgage rate scraper (EUR-indexed & RSD home loans)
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
      headers: { "User-Agent": UA, "Accept-Language": "sr-RS,sr;q=0.9,en;q=0.8" },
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

function validRate(v, min = 2.5, max = 10) {
  return v !== null && v >= min && v <= max;
}

function extractRate(text, pattern, min = 2.5, max = 10) {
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
    "Banca Intesa",
    "https://www.bancaintesa.rs/stanovnistvo/stambeni-krediti/stambeni-krediti-kupovina",
    [
      [
        "Fixed Rate Housing Loan (EUR-indexed)",
        "fixed",
        15,
        80,
        4.99
      ],
      [
        "Variable Rate Housing Loan (EUR-indexed)",
        "variable",
        0,
        80,
        5.15
      ]
    ]
  ],
  [
    "OTP banka Srbija",
    "https://www.otpbanka.rs/stanovnistvo/stambeni-krediti/",
    [
      [
        "Fixed Rate Housing Loan (EUR-indexed)",
        "fixed",
        15,
        80,
        4.95
      ],
      [
        "Combined 3yr Fixed Housing Loan (EUR-indexed)",
        "fixed",
        3,
        80,
        4.55
      ]
    ]
  ],
  [
    "Raiffeisen banka",
    "https://www.raiffeisenbank.rs/sr/stanovnistvo/krediti/stambeni-krediti.html",
    [
      [
        "Variable Rate Housing Loan (EUR-indexed)",
        "variable",
        0,
        80,
        5.13
      ]
    ]
  ],
  [
    "UniCredit Bank Srbija",
    "https://nadugme.unicreditbank.rs/aktuelna-ponuda/stambeni-kredit.60.html",
    [
      [
        "Combined Fixed/Variable Housing Loan (EUR-indexed)",
        "fixed",
        3,
        80,
        4.6
      ],
      [
        "Variable Rate Housing Loan (EUR-indexed)",
        "variable",
        0,
        80,
        4.64
      ]
    ]
  ],
  [
    "NLB Komercijalna banka",
    "https://www.nlbkb.rs/stanovnistvo/krediti/stambeni-krediti",
    [
      [
        "3yr Fixed Combined Housing Loan (EUR-indexed)",
        "fixed",
        3,
        80,
        4.2
      ],
      [
        "Variable Rate Housing Loan (EUR-indexed)",
        "variable",
        0,
        80,
        5.28
      ]
    ]
  ],
  [
    "AikBank",
    "https://www.aikbank.rs/stanovnistvo/krediti/stambeni-kredit/",
    [
      [
        "3yr Fixed Combined Housing Loan (EUR-indexed)",
        "fixed",
        3,
        80,
        4
      ],
      [
        "Variable Rate Housing Loan (EUR-indexed)",
        "variable",
        0,
        80,
        5.1
      ]
    ]
  ],
  [
    "Erste Bank Srbija",
    "https://www.erstebank.rs/sr/Stanovnistvo/Krediti/stambeni-krediti",
    [
      [
        "Fixed Rate Housing Loan (EUR-indexed)",
        "fixed",
        15,
        80,
        5.05
      ],
      [
        "Variable Rate Housing Loan (EUR-indexed)",
        "variable",
        0,
        80,
        5.15
      ]
    ]
  ],
  [
    "Banka Poštanska štedionica",
    "https://www.posted.co.rs/krediti/stambeni-krediti.html",
    [
      [
        "Fixed Rate Housing Loan (EUR-indexed)",
        "fixed",
        15,
        80,
        4.85
      ],
      [
        "Variable Rate Housing Loan (EUR-indexed)",
        "variable",
        0,
        80,
        5.05
      ]
    ]
  ],
  [
    "ProCredit Bank Srbija",
    "https://www.procreditbank.rs/stanovnistvo/krediti/stambeni-krediti",
    [
      [
        "Fixed Rate Housing Loan (EUR-indexed)",
        "fixed",
        12,
        80,
        4.99
      ]
    ]
  ],
  [
    "Halkbank Srbija",
    "https://www.halkbank.rs/stanovnistvo/krediti/stambeni-krediti.123.html",
    [
      [
        "5yr Fixed Combined Housing Loan (EUR-indexed)",
        "fixed",
        5,
        80,
        4.7
      ]
    ]
  ],
  [
    "Addiko Bank Srbija",
    "https://www.addiko.rs/stanovnistvo/krediti/",
    [
      [
        "Fixed Rate Housing Loan (EUR-indexed)",
        "fixed",
        15,
        80,
        5.15
      ]
    ]
  ],
  [
    "Alta Banka",
    "https://www.altabanka.rs/stanovnistvo/krediti/stambeni-krediti/",
    [
      [
        "Fixed Rate Housing Loan (EUR-indexed)",
        "fixed",
        15,
        80,
        5.1
      ]
    ]
  ]
];

const HTTP_SPECS = [
  {
    lender: "ProCredit Bank Srbija",
    url: "https://www.procreditbank.rs/stanovnistvo/krediti/stambeni-krediti",
    method: "http",
    rules: [
      { name: "Fixed Rate Housing Loan (EUR-indexed)", type: "fixed", termYears: 12, maxLtv: 80, fee: "€0", re: /NKS\s*\(godišnja,\s*fiksna\):\s*(\d[.,]\d{1,2})\s*%/i }
    ],
  },
  {
    lender: "AikBank",
    url: "https://www.aikbank.rs/stanovnistvo/krediti/stambeni-kredit/",
    method: "http",
    rules: [
      { name: "3yr Fixed Combined Housing Loan (EUR-indexed)", type: "fixed", termYears: 3, maxLtv: 80, fee: "€0", re: /(\d[.,]\d{1,2})\s*%\s*fiksna,\s*godišnja\s*\(prve\s*3\s*godine\)/i },
      { name: "Variable Rate Housing Loan (EUR-indexed)", type: "variable", termYears: 0, maxLtv: 80, fee: "€0", re: /(\d[.,]\d{1,2})\s*%\s*promenljiva/i }
    ],
  },
  {
    lender: "Halkbank Srbija",
    url: "https://www.halkbank.rs/stanovnistvo/krediti/stambeni-krediti.123.html",
    method: "http",
    rules: [
      { name: "5yr Fixed Combined Housing Loan (EUR-indexed)", type: "fixed", termYears: 5, maxLtv: 80, fee: "€0", re: /(\d[.,]\d{1,2})\s*%\s*fiksn[oa]\s*prvih\s*5\s*godina/i }
    ],
  },
  {
    lender: "Raiffeisen banka",
    url: "https://www.raiffeisenbank.rs/content/dam/rbi/retail/eu/rs/common/opste-informacije-o-proizvodima/stanovnistvo/krediti/stambeni-krediti/opste-informacije-stambeni-kredit-indeksiran-u-evrima-sa-promenljivom-kamatnom-stopom-standard-tarifa/oi-stambeni-indeksiran-eur-promenljiva-ks-standard-v6.pdf.coredownload.pdf",
    method: "pdf",
    rules: [
      { name: "Variable Rate Housing Loan (EUR-indexed)", type: "variable", termYears: 0, maxLtv: 80, fee: "€0", re: /Nominalna\s+kamatna\s+stopa\s*\(godišnja,\s*promenljiva\)\s*(\d[.,]\d{1,2})\s*%/i }
    ],
  }
];
const HL_SPECS = [
  {
    lender: "UniCredit Bank Srbija",
    url: "https://nadugme.unicreditbank.rs/aktuelna-ponuda/stambeni-kredit.60.html",
    method: "headless",
    rules: [
      { name: "Combined Fixed/Variable Housing Loan (EUR-indexed)", type: "fixed", termYears: 3, maxLtv: 80, fee: "€0", re: /KOMBINOVANA\s+KAMATNA\s+STOPA\s+(\d[.,]\d{1,2})\s*\|/i },
      { name: "Variable Rate Housing Loan (EUR-indexed)", type: "variable", termYears: 0, maxLtv: 80, fee: "€0", re: /VARIJABILNA\s+KAMATNA\s+STOPA\s+(\d[.,]\d{1,2})\s*%\s*NKS/i }
    ],
  },
  {
    lender: "NLB Komercijalna banka",
    url: "https://www.nlbkb.rs/stanovnistvo/krediti/stambeni-krediti",
    method: "headless",
    rules: [
      { name: "3yr Fixed Combined Housing Loan (EUR-indexed)", type: "fixed", termYears: 3, maxLtv: 80, fee: "€0", re: /Kamatna\s+stopa\s+prvih\s+36\s+meseci:\s*(\d[.,]\d{1,2})\s*%/i },
      { name: "Variable Rate Housing Loan (after 3yr, EUR-indexed)", type: "variable", termYears: 0, maxLtv: 80, fee: "€0", re: /Kamatna\s+stopa\s+nakon\s+36\s+meseci:\s*(\d[.,]\d{1,2})\s*%/i }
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
      const res = await fetchPageTextHeadless(s.url, { timeoutMs: 20000, waitMs: 2200, locale: "sr-RS" });
      if (!res.ok) return;
      addLive(s.lender, s.url, s.method, applyRules(s.lender, s.url, res.text, s.rules));
    }, 4);
  }

  for (const [lender, url, items] of STARTER) {
    if (liveSet.has(lender)) continue;
    const rows = items.map(([name, type, termYears, maxLtv, rate]) => ({
      lender, name, type, termYears, fixedYears: termYears, rate, fee: "€0", feeNum: 0, maxLtv, url, source: "starter",
    }));
    products.push(...rows);
    lenders.push({ lender, status: "starter", source: "starter", scrapeMethod: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.lender.localeCompare(b.lender));
  return {
    country: "RS",
    currency: "RSD",
    lastChecked: nowIso,
    lenderSummary: { total: lenders.length, live: lenders.filter(l => l.source === "live").length, starter: lenders.filter(l => l.source === "starter").length },
    lenders,
    products,
  };
}

if (import.meta.url === "file://" + process.argv[1]) {
  scrape().then(d => console.log(JSON.stringify(d, null, 2))).finally(() => closeBrowser());
}
