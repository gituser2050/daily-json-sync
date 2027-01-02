// Ukraine (UA) residential mortgage rate scraper (UAH; includes state-subsidised eOselya & commercial)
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
      headers: { "User-Agent": UA, "Accept-Language": "uk-UA,uk;q=0.9,en;q=0.8" },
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

function validRate(v, min = 2.5, max = 26) {
  return v !== null && v >= min && v <= max;
}

function extractRate(text, pattern, min = 2.5, max = 26) {
  const m = text.match(pattern);
  if (!m) return null;
  const v = parseNum(m[1]);
  return validRate(v, min, max) ? v : null;
}

const STARTER = [
  [
    "Oschadbank",
    "https://www.oschadbank.ua/credit/eoselia",
    [
      [
        "eOselya State-Subsidised Mortgage (7% base)",
        "fixed",
        10,
        80,
        7
      ],
      [
        "Commercial Mortgage (UAH)",
        "fixed",
        10,
        70,
        18.5
      ]
    ]
  ],
  [
    "PrivatBank",
    "https://privatbank.ua/kredyty/eoselya",
    [
      [
        "eOselya State-Subsidised Mortgage (3% preferential)",
        "fixed",
        10,
        80,
        3
      ],
      [
        "eOselya State-Subsidised Mortgage (7% standard)",
        "fixed",
        10,
        80,
        7
      ]
    ]
  ],
  [
    "Ukrgasbank (UGB)",
    "https://ugb.ua/private-clients/kredyty/e-oselia/",
    [
      [
        "eOselya State-Subsidised Mortgage (7% standard)",
        "fixed",
        10,
        80,
        7
      ]
    ]
  ],
  [
    "Sense Bank",
    "https://sensebank.ua/ipotecnij-kredit",
    [
      [
        "eOselya State-Subsidised Mortgage (7% standard)",
        "fixed",
        10,
        80,
        7
      ]
    ]
  ],
  [
    "Radabank",
    "https://www.radabank.com.ua/krediti/e-oselya",
    [
      [
        "eOselya State-Subsidised Mortgage (7% standard)",
        "fixed",
        10,
        80,
        7
      ]
    ]
  ],
  [
    "Globus Bank",
    "https://globusbank.com.ua/ua/eoselya.html",
    [
      [
        "eOselya State-Subsidised Mortgage (7% standard)",
        "fixed",
        10,
        80,
        7
      ],
      [
        "Commercial Primary-Market Mortgage (UAH)",
        "fixed",
        10,
        70,
        17.9
      ]
    ]
  ],
  [
    "Sky Bank",
    "https://sky.bank/uk/ipoteka-yeoselya",
    [
      [
        "eOselya State-Subsidised Mortgage (7% standard)",
        "fixed",
        10,
        80,
        7
      ]
    ]
  ],
  [
    "Bank Credit Dnipro",
    "https://creditdnepr.com.ua/",
    [
      [
        "eOselya State-Subsidised Mortgage (7% standard)",
        "fixed",
        10,
        80,
        7
      ]
    ]
  ],
  [
    "TAScombank",
    "https://tascombank.ua/",
    [
      [
        "eOselya State-Subsidised Mortgage (7% standard)",
        "fixed",
        10,
        80,
        7
      ]
    ]
  ],
  [
    "BISBANK",
    "https://www.bisbank.com.ua/",
    [
      [
        "eOselya State-Subsidised Mortgage (7% standard)",
        "fixed",
        10,
        80,
        7
      ]
    ]
  ]
];

const HTTP_SPECS = [
  {
    lender: "Radabank",
    url: "https://www.radabank.com.ua/krediti/e-oselya",
    method: "http",
    rules: [
      { name: "eOselya State-Subsidised Mortgage (3% category, real APR from)", type: "fixed", termYears: 10, maxLtv: 80, fee: "0 UAH", re: /Компенсаційна\s+(\d{1,2}[.,]\d{1,2})\s*%/i },
      { name: "eOselya State-Subsidised Mortgage (7% base, real APR from)", type: "fixed", termYears: 10, maxLtv: 80, fee: "0 UAH", re: /Базова\s+(\d{1,2}[.,]\d{1,2})\s*%/i }
    ],
  }
];
const HL_SPECS = [
  {
    lender: "Oschadbank",
    url: "https://www.oschadbank.ua/credit/eoselia",
    method: "headless",
    rules: [
      { name: "eOselya State-Subsidised Mortgage (Real APR)", type: "fixed", termYears: 10, maxLtv: 80, fee: "0 UAH", re: /Реальна\s+річна\s+процентна\s+ставка\s+(\d{1,2}[.,]\d{1,2})\s*%/i }
    ],
  },
  {
    lender: "Sense Bank",
    url: "https://sensebank.ua/ipotecnij-kredit",
    method: "headless",
    rules: [
      { name: "eOselya State-Subsidised Mortgage (Real APR from)", type: "fixed", termYears: 10, maxLtv: 80, fee: "0 UAH", re: /складати\s+від\s+(\d{1,2}[.,]\d{1,2})\s*%/i },
      { name: "eOselya State-Subsidised Mortgage (Representative Real APR)", type: "fixed", termYears: 10, maxLtv: 80, fee: "0 UAH", re: /Реальна\s+процентна\s+ставка\s+(\d{1,2}[.,]\d{1,2})\s*%/i }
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
      const res = await fetchPageTextHeadless(s.url, { timeoutMs: 20000, waitMs: 2200, locale: "uk-UA" });
      if (!res.ok) return;
      addLive(s.lender, s.url, s.method, applyRules(s.lender, s.url, res.text, s.rules));
    }, 4);
  }

  for (const [lender, url, items] of STARTER) {
    if (liveSet.has(lender)) continue;
    const rows = items.map(([name, type, termYears, maxLtv, rate]) => ({
      lender, name, type, termYears, fixedYears: termYears, rate, fee: "0 UAH", feeNum: 0, maxLtv, url, source: "starter",
    }));
    products.push(...rows);
    lenders.push({ lender, status: "starter", source: "starter", scrapeMethod: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.lender.localeCompare(b.lender));
  return {
    country: "UA",
    currency: "UAH",
    lastChecked: nowIso,
    lenderSummary: { total: lenders.length, live: lenders.filter(l => l.source === "live").length, starter: lenders.filter(l => l.source === "starter").length },
    lenders,
    products,
  };
}

if (import.meta.url === "file://" + process.argv[1]) {
  scrape().then(d => console.log(JSON.stringify(d, null, 2))).finally(() => closeBrowser());
}
