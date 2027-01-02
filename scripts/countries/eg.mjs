// Egypt (EG) residential mortgage rate scraper (EGP; includes CBE state-subsidised initiatives & commercial rates)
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
      headers: { "User-Agent": UA, "Accept-Language": "en-US,en;q=0.9,ar;q=0.8" },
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

function validRate(v, min = 3, max = 32) {
  return v !== null && v >= min && v <= max;
}

function extractRate(text, pattern, min = 3, max = 32) {
  const m = text.match(pattern);
  if (!m) return null;
  const v = parseNum(m[1]);
  return validRate(v, min, max) ? v : null;
}

const STARTER = [
  [
    "National Bank of Egypt (NBE)",
    "https://www.nbe.com.eg/",
    [
      [
        "CBE State-Subsidised Initiative (Middle Income, EGP)",
        "fixed",
        20,
        80,
        12
      ],
      [
        "Commercial Mortgage Finance (EGP)",
        "variable",
        0,
        80,
        23.5
      ]
    ]
  ],
  [
    "Banque Misr",
    "https://www.banquemisr.com/en/SMEs/Retail-Banking/Pages/The-Mortgage-Loan/Mid-income-citizens",
    [
      [
        "CBE State-Subsidised Initiative (EGP)",
        "fixed",
        20,
        80,
        8
      ]
    ]
  ],
  [
    "CIB Egypt",
    "https://www.cibeg.com/en/personal/mortgages/mortgage-and-cbe-initiatives",
    [
      [
        "CBE State-Subsidised Initiative (Middle Income, EGP)",
        "fixed",
        20,
        80,
        12
      ],
      [
        "Commercial Mortgage Finance (EGP)",
        "variable",
        0,
        80,
        24
      ]
    ]
  ],
  [
    "QNB Egypt",
    "https://www.qnb.com.eg/sites/qnb/qnbegypt/page/en/ennewmortgagecbeinitiativeforlow.html",
    [
      [
        "CBE State-Subsidised Initiative (EGP)",
        "fixed",
        20,
        85,
        8
      ]
    ]
  ],
  [
    "Banque du Caire",
    "https://www.bdc.com.eg/bdcwebsite/personal/loans/mortgage-loans.html",
    [
      [
        "Commercial Residential Mortgage (EGP)",
        "fixed",
        15,
        80,
        23
      ]
    ]
  ],
  [
    "AAIB (Arab African International Bank)",
    "https://www.aaib.com/mortgage-finance",
    [
      [
        "Commercial Mortgage Finance (EGP)",
        "variable",
        0,
        80,
        23.75
      ]
    ]
  ],
  [
    "ALEXBANK",
    "https://www.alexbank.com/",
    [
      [
        "CBE State-Subsidised Initiative (Middle Income, EGP)",
        "fixed",
        20,
        80,
        12
      ]
    ]
  ],
  [
    "Housing and Development Bank (HDB)",
    "https://www.hdb-egy.com/",
    [
      [
        "CBE State-Subsidised Initiative (Low/Middle Income, EGP)",
        "fixed",
        20,
        85,
        8
      ],
      [
        "Commercial Mortgage Finance (EGP)",
        "variable",
        0,
        80,
        23
      ]
    ]
  ],
  [
    "Faisal Islamic Bank of Egypt",
    "https://www.faisalbank.com.eg/",
    [
      [
        "Islamic Home Finance (Murabaha, EGP)",
        "fixed",
        15,
        80,
        22.5
      ]
    ]
  ],
  [
    "Tamweel Mortgage Finance",
    "https://www.tamweel-mortgage.com/",
    [
      [
        "Commercial Mortgage Finance (EGP)",
        "variable",
        0,
        80,
        24.5
      ]
    ]
  ]
];

const HTTP_SPECS = [
  {
    lender: "Banque du Caire",
    url: "https://www.bdc.com.eg/bdcwebsite/personal/loans/mortgage-loans.html",
    method: "http",
    rules: [
      { name: "Commercial Residential Mortgage (Fixed Decreasing, EGP)", type: "fixed", termYears: 15, maxLtv: 80, fee: "0 EGP", re: /fixed\s+decreasing\s+rate\s+(\d{1,2}(?:\.\d{1,2})?)\s*%/i },
      { name: "CBE State-Subsidised Initiative (Low/Middle Income, 8% decreasing)", type: "fixed", termYears: 20, maxLtv: 85, fee: "0 EGP", re: /7\.5%,\s*(\d{1,2})\s*%\s+and\s+12%/i },
      { name: "CBE State-Subsidised Initiative (Middle Income, 12% decreasing)", type: "fixed", termYears: 20, maxLtv: 85, fee: "0 EGP", re: /8%\s+and\s+(\d{1,2})\s*%\s+decreasing/i }
    ],
  },
  {
    lender: "Banque Misr",
    url: "https://www.banquemisr.com/en/SMEs/Retail-Banking/Pages/The-Mortgage-Loan/Mid-income-citizens",
    method: "http",
    rules: [
      { name: "CBE State-Subsidised Mortgage Initiative (Middle Income, EGP)", type: "fixed", termYears: 20, maxLtv: 80, fee: "0 EGP", re: /real\s+estate\s+financing\s+at\s+(\d{1,2}(?:\.\d{1,2})?)\s*%/i }
    ],
  }
];
const HL_SPECS = [
  {
    lender: "QNB Egypt",
    url: "https://www.qnb.com.eg/sites/qnb/qnbegypt/page/en/ennewmortgagecbeinitiativeforlow.html",
    method: "headless",
    rules: [
      { name: "CBE State-Subsidised Mortgage Initiative (Low & Middle Income, EGP)", type: "fixed", termYears: 20, maxLtv: 85, fee: "0 EGP", re: /Subsidized\s+decreasing\s+interest\s+rate\s+of\s+(\d{1,2}(?:\.\d{1,2})?)\s*%/i }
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
      const res = await fetchPageTextHeadless(s.url, { timeoutMs: 20000, waitMs: 2200, locale: "en-US" });
      if (!res.ok) return;
      addLive(s.lender, s.url, s.method, applyRules(s.lender, s.url, res.text, s.rules));
    }, 4);
  }

  for (const [lender, url, items] of STARTER) {
    if (liveSet.has(lender)) continue;
    const rows = items.map(([name, type, termYears, maxLtv, rate]) => ({
      lender, name, type, termYears, fixedYears: termYears, rate, fee: "0 EGP", feeNum: 0, maxLtv, url, source: "starter",
    }));
    products.push(...rows);
    lenders.push({ lender, status: "starter", source: "starter", scrapeMethod: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.lender.localeCompare(b.lender));
  return {
    country: "EG",
    currency: "EGP",
    lastChecked: nowIso,
    lenderSummary: { total: lenders.length, live: lenders.filter(l => l.source === "live").length, starter: lenders.filter(l => l.source === "starter").length },
    lenders,
    products,
  };
}

if (import.meta.url === "file://" + process.argv[1]) {
  scrape().then(d => console.log(JSON.stringify(d, null, 2))).finally(() => closeBrowser());
}
