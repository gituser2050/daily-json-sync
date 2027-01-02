// Kazakhstan (KZ) residential mortgage rate scraper (KZT; includes state-subsidised 7-20-25 & Otbasy Bank)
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
      headers: { "User-Agent": UA, "Accept-Language": "ru-KZ,ru;q=0.9,kk;q=0.8,en;q=0.7" },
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

function validRate(v, min = 3, max = 26) {
  return v !== null && v >= min && v <= max;
}

function extractRate(text, pattern, min = 3, max = 26) {
  const m = text.match(pattern);
  if (!m) return null;
  const v = parseNum(m[1]);
  return validRate(v, min, max) ? v : null;
}

const STARTER = [
  [
    "Otbasy Bank",
    "https://otbasybank.kz/",
    [
      [
        "Umay State-Backed Housing Mortgage (KZT)",
        "fixed",
        10,
        85,
        14.4
      ],
      [
        "Housing Savings Loan (KZT)",
        "fixed",
        15,
        50,
        3.5
      ]
    ]
  ],
  [
    "Halyk Bank",
    "https://halykbank.kz/kz/credits/ipoteka",
    [
      [
        "7-20-25 State-Subsidised Mortgage (KZT)",
        "fixed",
        25,
        80,
        7
      ],
      [
        "Commercial Mortgage (KZT)",
        "fixed",
        20,
        80,
        18
      ]
    ]
  ],
  [
    "Bank CenterCredit (BCC)",
    "https://www.bcc.kz/personal/ipoteka/",
    [
      [
        "Commercial Fixed Mortgage (KZT)",
        "fixed",
        15,
        80,
        21.4
      ]
    ]
  ],
  [
    "ForteBank",
    "https://bank.forte.kz/ru/ipoteka",
    [
      [
        "Commercial Residential Mortgage (KZT)",
        "fixed",
        15,
        80,
        21.5
      ]
    ]
  ],
  [
    "Freedom Bank Kazakhstan",
    "https://bankffin.kz/",
    [
      [
        "Digital Mortgage (KZT)",
        "fixed",
        15,
        80,
        19.5
      ],
      [
        "7-20-25 State-Subsidised Mortgage (KZT)",
        "fixed",
        25,
        80,
        7
      ]
    ]
  ],
  [
    "Altyn Bank",
    "https://altynbank.kz/",
    [
      [
        "Commercial Mortgage (KZT)",
        "fixed",
        15,
        80,
        19
      ]
    ]
  ],
  [
    "Bank RBK",
    "https://www.bankrbk.kz/",
    [
      [
        "7-20-25 State-Subsidised Mortgage (KZT)",
        "fixed",
        25,
        80,
        7
      ],
      [
        "Commercial Mortgage (KZT)",
        "fixed",
        15,
        80,
        20
      ]
    ]
  ],
  [
    "Eurasian Bank",
    "https://eubank.kz/",
    [
      [
        "7-20-25 State-Subsidised Mortgage (KZT)",
        "fixed",
        25,
        80,
        7
      ]
    ]
  ],
  [
    "Bereke Bank",
    "https://berekebank.kz/",
    [
      [
        "Commercial Mortgage (KZT)",
        "fixed",
        15,
        80,
        19.5
      ]
    ]
  ],
  [
    "Nurbank",
    "https://www.nurbank.kz/",
    [
      [
        "Commercial Mortgage (KZT)",
        "fixed",
        15,
        80,
        20
      ]
    ]
  ]
];

const HTTP_SPECS = [
  {
    lender: "Halyk Bank",
    url: "https://halykbank.kz/kz/credits/ipoteka",
    method: "http",
    rules: [
      { name: "7-20-25 State-Subsidised Mortgage (KZT)", type: "fixed", termYears: 25, maxLtv: 80, fee: "0 KZT", re: /Мөлшерлемесі\s+(\d{1,2})\s*%\s*\(ЖТСМ\s+7,24/i },
      { name: "Commercial Housing Mortgage (KZT, up to)", type: "fixed", termYears: 20, maxLtv: 80, fee: "0 KZT", re: /жылдық\s+(\d{1,2}[.,]\d{1,2})\s*%-ға\s+дейін/i }
    ],
  },
  {
    lender: "ForteBank",
    url: "https://bank.forte.kz/ru/ipoteka",
    method: "http",
    rules: [
      { name: "Commercial Residential Mortgage (KZT)", type: "fixed", termYears: 15, maxLtv: 80, fee: "0 KZT", re: /Ставка\s+вознаграждения\s+(\d{1,2}[.,]\d{1,2})\s*%\s+годовых/i }
    ],
  },
  {
    lender: "Otbasy Bank",
    url: "https://otbasybank.kz/programm-bank/umay",
    method: "http",
    rules: [
      { name: "Umay State-Backed Housing Mortgage (KZT, initial)", type: "fixed", termYears: 10, maxLtv: 85, fee: "0 KZT", re: /Несие\s+мөлшерлемесі\s+жылдық\s+(\d{1,2}[.,]\d{1,2})\s*%/i },
      { name: "Housing Savings Reduced Rate (KZT, after 50% savings)", type: "fixed", termYears: 15, maxLtv: 50, fee: "0 KZT", re: /(\d[.,]\d)\s*%\s+Несиелік\s+мөлшерлемені\s+төмендету/i }
    ],
  },
  {
    lender: "Bank CenterCredit (BCC)",
    url: "https://www.bcc.kz/personal/ipoteka/",
    method: "http",
    rules: [
      { name: "Commercial Fixed Mortgage (KZT, from)", type: "fixed", termYears: 15, maxLtv: 80, fee: "0 KZT", re: /пользование\s+Займом\s*\(фиксированная\)\s+(\d{1,2}[.,]\d{1,2})/i }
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
      lender, name, type, termYears, fixedYears: termYears, rate, fee: "0 KZT", feeNum: 0, maxLtv, url, source: "starter",
    }));
    products.push(...rows);
    lenders.push({ lender, status: "starter", source: "starter", scrapeMethod: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.lender.localeCompare(b.lender));
  return {
    country: "KZ",
    currency: "KZT",
    lastChecked: nowIso,
    lenderSummary: { total: lenders.length, live: lenders.filter(l => l.source === "live").length, starter: lenders.filter(l => l.source === "starter").length },
    lenders,
    products,
  };
}

if (import.meta.url === "file://" + process.argv[1]) {
  scrape().then(d => console.log(JSON.stringify(d, null, 2))).finally(() => closeBrowser());
}
