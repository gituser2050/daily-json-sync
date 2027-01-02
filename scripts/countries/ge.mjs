// Georgia (GE) residential mortgage rate scraper (GEL / USD / EUR)
import { fetchPageTextHeadless, runHeadlessBatch, closeBrowser } from "../browser-helper.mjs";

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
      headers: { "User-Agent": UA, "Accept-Language": "ka-GE,ka;q=0.9,en;q=0.8" },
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

function validRate(v, min = 5, max = 20) {
  return v !== null && v >= min && v <= max;
}

function extractRate(text, pattern, min = 5, max = 20) {
  const m = text.match(pattern);
  if (!m) return null;
  const v = parseNum(m[1]);
  return validRate(v, min, max) ? v : null;
}

const STARTER = [
  [
    "TBC Bank",
    "https://tbcbank.ge/en/loans/mortgage",
    [
      [
        "Mortgage Loan (GEL)",
        "variable",
        0,
        85,
        13.4
      ],
      [
        "Mortgage Loan (EUR)",
        "variable",
        0,
        70,
        8
      ]
    ]
  ],
  [
    "Bank of Georgia",
    "https://bankofgeorgia.ge/en/retail/loans/mortgage-loan",
    [
      [
        "Mortgage Loan (GEL)",
        "variable",
        0,
        85,
        12.9
      ],
      [
        "Mortgage Loan (USD)",
        "variable",
        0,
        70,
        9.5
      ]
    ]
  ],
  [
    "Liberty Bank",
    "https://libertybank.ge/en/produqtebi/chemtvis/sesxebi/ipotekuri-sesxi",
    [
      [
        "Indexed Mortgage Loan (GEL)",
        "variable",
        0,
        85,
        10.9
      ]
    ]
  ],
  [
    "Credo Bank",
    "https://credobank.ge/en/products/mortgage-loan",
    [
      [
        "Mortgage Loan (GEL)",
        "variable",
        0,
        85,
        13.5
      ]
    ]
  ],
  [
    "Basisbank",
    "https://basisbank.ge/",
    [
      [
        "Mortgage Loan (GEL)",
        "variable",
        0,
        85,
        12.75
      ]
    ]
  ],
  [
    "Terabank",
    "https://terabank.ge/ka/retail/loans/1031-sainvestitsio-ipotekuri-seskhi",
    [
      [
        "Mortgage Loan (GEL)",
        "variable",
        0,
        85,
        13.2
      ]
    ]
  ],
  [
    "ProCredit Bank Georgia",
    "https://www.procreditbank.ge/",
    [
      [
        "Mortgage Loan (GEL)",
        "variable",
        0,
        85,
        12.5
      ]
    ]
  ],
  [
    "Cartu Bank",
    "https://www.cartubank.ge/",
    [
      [
        "Mortgage Loan (GEL)",
        "variable",
        0,
        80,
        13.5
      ]
    ]
  ],
  [
    "Halyk Bank Georgia",
    "https://halykbank.ge/",
    [
      [
        "Mortgage Loan (GEL)",
        "variable",
        0,
        85,
        13
      ]
    ]
  ],
  [
    "VTB / Pasha / Isbank Georgia",
    "https://www.isbank.ge/",
    [
      [
        "Mortgage Loan (GEL)",
        "variable",
        0,
        80,
        13.5
      ]
    ]
  ]
];

const HTTP_SPECS = [
  {
    lender: "Liberty Bank",
    url: "https://libertybank.ge/en/produqtebi/chemtvis/sesxebi/ipotekuri-sesxi",
    method: "http",
    rules: [
      { name: "Indexed Mortgage Loan (GEL, from)", type: "variable", termYears: 0, maxLtv: 85, fee: "0 GEL", re: /Indexed\*\*\s+rate:\s*GEL\s+from\s+(\d{1,2}[.,]\d{1,2})\s*%/i },
      { name: "Fixed/Personal Banking Mortgage (GEL, from)", type: "fixed", termYears: 5, maxLtv: 85, fee: "0 GEL", re: /Mortgage\s+Loans\s+in\s+GEL:\s*from\s+(\d{1,2}[.,]\d{1,2})\s*%/i },
      { name: "Indexed Mortgage Loan (USD, from)", type: "variable", termYears: 0, maxLtv: 70, fee: "0 GEL", re: /USD\s+from\s+(\d{1,2}[.,]\d{1,2})\s*%/i },
      { name: "Indexed Mortgage Loan (EUR, from)", type: "variable", termYears: 0, maxLtv: 70, fee: "0 GEL", re: /EUR\s+from\s+(\d{1,2}[.,]\d{1,2})\s*%/i }
    ],
  }
];
const HL_SPECS = [
  {
    lender: "TBC Bank",
    url: "https://tbcbank.ge/ka/loans/mortgage/simplified-mortgage",
    method: "headless",
    rules: [
      { name: "Simplified Mortgage Loan (GEL, from)", type: "variable", termYears: 0, maxLtv: 85, fee: "0 GEL", re: /წლიური\s+საპროცენტო\s+განაკვეთი\s+(\d{1,2}[.,]\d{1,2})\s*%/i }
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
    const resList = await Promise.all(HTTP_SPECS.map(s => fetchHttp(s.url)));
    for (let i = 0; i < HTTP_SPECS.length; i++) {
      const s = HTTP_SPECS[i];
      const res = resList[i];
      if (!res.ok) continue;
      addLive(s.lender, s.url, s.method, applyRules(s.lender, s.url, res.text, s.rules));
    }
  }
  if (HL_SPECS.length) {
    await runHeadlessBatch(HL_SPECS, async s => {
      const res = await fetchPageTextHeadless(s.url, { timeoutMs: 20000, waitMs: 2200, locale: "ka-GE" });
      if (!res.ok) return;
      addLive(s.lender, s.url, s.method, applyRules(s.lender, s.url, res.text, s.rules));
    }, 4);
  }

  for (const [lender, url, items] of STARTER) {
    if (liveSet.has(lender)) continue;
    const rows = items.map(([name, type, termYears, maxLtv, rate]) => ({
      lender, name, type, termYears, fixedYears: termYears, rate, fee: "0 GEL", feeNum: 0, maxLtv, url, source: "starter",
    }));
    products.push(...rows);
    lenders.push({ lender, status: "starter", source: "starter", scrapeMethod: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.lender.localeCompare(b.lender));
  return {
    country: "GE",
    currency: "GEL",
    lastChecked: nowIso,
    lenderSummary: { total: lenders.length, live: lenders.filter(l => l.source === "live").length, starter: lenders.filter(l => l.source === "starter").length },
    lenders,
    products,
  };
}

if (import.meta.url === "file://" + process.argv[1]) {
  scrape().then(d => console.log(JSON.stringify(d, null, 2))).finally(() => closeBrowser());
}
