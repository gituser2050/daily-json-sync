// Morocco (MA) residential mortgage rate scraper (MAD)
import { closeBrowser } from "../browser-helper.mjs";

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
      headers: { "User-Agent": UA, "Accept-Language": "fr-MA,fr;q=0.9,ar;q=0.8,en;q=0.7" },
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

function validRate(v, min = 3, max = 9) {
  return v !== null && v >= min && v <= max;
}

function extractRate(text, pattern, min = 3, max = 9) {
  const m = text.match(pattern);
  if (!m) return null;
  const v = parseNum(m[1]);
  return validRate(v, min, max) ? v : null;
}

const STARTER = [
  [
    "Attijariwafa Bank",
    "https://www.attijariwafabank.com/",
    [
      [
        "Fixed Rate Home Loan (20yr, MAD)",
        "fixed",
        20,
        80,
        4.65
      ],
      [
        "Variable Rate Home Loan (MAD)",
        "variable",
        0,
        80,
        4.45
      ]
    ]
  ],
  [
    "Banque Populaire (BCP)",
    "https://www.gbp.ma/",
    [
      [
        "Fixed Rate Home Loan (20yr, MAD)",
        "fixed",
        20,
        80,
        4.6
      ]
    ]
  ],
  [
    "Bank of Africa (BMCE)",
    "https://www.bankofafrica.ma/fr/particuliers/credit-immobilier/salaf-imtilak",
    [
      [
        "Salaf Imtilak Convention Home Loan (MAD)",
        "fixed",
        25,
        80,
        4.2
      ]
    ]
  ],
  [
    "CIH Bank",
    "https://www.cihbank.ma/credit-immobilier/fr/",
    [
      [
        "Fixed Rate Home Loan (20yr, MAD)",
        "fixed",
        20,
        80,
        4.5
      ],
      [
        "Variable Rate Home Loan (MAD)",
        "variable",
        0,
        80,
        4.35
      ]
    ]
  ],
  [
    "Crédit du Maroc",
    "https://immobilier.creditdumaroc.ma/fr/offre-du-moment",
    [
      [
        "Fixed Rate Home Loan (20yr, MAD)",
        "fixed",
        20,
        80,
        4.7
      ]
    ]
  ],
  [
    "BMCI",
    "https://www.bmci.ma/",
    [
      [
        "Fixed Rate Home Loan (20yr, MAD)",
        "fixed",
        20,
        80,
        4.75
      ]
    ]
  ],
  [
    "Saham Bank (ex-Société Générale Maroc)",
    "https://www.sahambank.com/",
    [
      [
        "Fixed Rate Home Loan (20yr, MAD)",
        "fixed",
        20,
        80,
        4.7
      ]
    ]
  ],
  [
    "Crédit Agricole du Maroc",
    "https://www.creditagricole.ma/",
    [
      [
        "Fixed Rate Home Loan (20yr, MAD)",
        "fixed",
        20,
        80,
        4.65
      ]
    ]
  ],
  [
    "Bank Assafa (Participative / Islamic)",
    "https://www.bankassafa.com/",
    [
      [
        "Mourabaha Immobilière (Islamic Fixed, MAD)",
        "fixed",
        20,
        80,
        4.85
      ]
    ]
  ],
  [
    "Umnia Bank (Participative / Islamic)",
    "https://www.umniabank.ma/",
    [
      [
        "Mourabaha Immobilière (Islamic Fixed, MAD)",
        "fixed",
        20,
        80,
        4.9
      ]
    ]
  ]
];

const HTTP_SPECS = [
  {
    lender: "Bank of Africa (BMCE)",
    url: "https://www.bankofafrica.ma/fr/particuliers/credit-immobilier/salaf-imtilak",
    method: "http",
    rules: [
      { name: "Salaf Imtilak Convention Home Loan (Fixed, MAD)", type: "fixed", termYears: 25, maxLtv: 80, fee: "0 MAD", re: /300\s*000\s+(\d[.,]\d{1,2})\s*%/i }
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

  for (const [lender, url, items] of STARTER) {
    if (liveSet.has(lender)) continue;
    const rows = items.map(([name, type, termYears, maxLtv, rate]) => ({
      lender, name, type, termYears, fixedYears: termYears, rate, fee: "0 MAD", feeNum: 0, maxLtv, url, source: "starter",
    }));
    products.push(...rows);
    lenders.push({ lender, status: "starter", source: "starter", scrapeMethod: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.lender.localeCompare(b.lender));
  return {
    country: "MA",
    currency: "MAD",
    lastChecked: nowIso,
    lenderSummary: { total: lenders.length, live: lenders.filter(l => l.source === "live").length, starter: lenders.filter(l => l.source === "starter").length },
    lenders,
    products,
  };
}

if (import.meta.url === "file://" + process.argv[1]) {
  scrape().then(d => console.log(JSON.stringify(d, null, 2))).finally(() => closeBrowser());
}
