// Moldova (MD) residential mortgage rate scraper (MDL)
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
      headers: { "User-Agent": UA, "Accept-Language": "ro-MD,ro;q=0.9,en;q=0.8" },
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

function validRate(v, min = 5, max = 18) {
  return v !== null && v >= min && v <= max;
}

function extractRate(text, pattern, min = 5, max = 18) {
  const m = text.match(pattern);
  if (!m) return null;
  const v = parseNum(m[1]);
  return validRate(v, min, max) ? v : null;
}

const STARTER = [
  [
    "maib (Moldova Agroindbank)",
    "https://www.maib.md/ro/persoane-fizice/ipoteca/credit-ipotecar-rata-fixa",
    [
      [
        "Fixed Rate Mortgage (MDL)",
        "fixed",
        2,
        80,
        9
      ]
    ]
  ],
  [
    "FinComBank",
    "https://fincombank.com/ro/ipoteca-locativa",
    [
      [
        "Floating Rate Housing Mortgage (MDL)",
        "variable",
        0,
        80,
        9.41
      ]
    ]
  ],
  [
    "Moldindconbank",
    "https://www.micb.md/credite-imobiliare/",
    [
      [
        "Floating Rate Mortgage (MDL)",
        "variable",
        0,
        80,
        9.35
      ],
      [
        "Prima Casă Plus (State-Guaranteed, MDL)",
        "variable",
        0,
        95,
        8.95
      ]
    ]
  ],
  [
    "Victoriabank",
    "https://www.victoriabank.md/credite/imobiliar-rata-flotanta",
    [
      [
        "Floating Rate Mortgage (MDL)",
        "variable",
        0,
        80,
        9.4
      ]
    ]
  ],
  [
    "OTP Bank Moldova",
    "https://otpbank.md/persoane-fizice/credite/credit-ipotecar",
    [
      [
        "Floating Rate Mortgage (MDL)",
        "variable",
        0,
        80,
        9.5
      ]
    ]
  ],
  [
    "Eximbank Moldova",
    "https://eximbank.md/en/credit-ipotecare",
    [
      [
        "Fixed Rate Mortgage (MDL)",
        "fixed",
        3,
        80,
        9.25
      ]
    ]
  ],
  [
    "ProCredit Bank Moldova",
    "https://procreditbank.md/en/credit_ipotecar",
    [
      [
        "Floating Rate Mortgage (MDL)",
        "variable",
        0,
        80,
        9.45
      ]
    ]
  ],
  [
    "Energbank",
    "https://energbank.com/",
    [
      [
        "Floating Rate Mortgage (MDL)",
        "variable",
        0,
        80,
        9.6
      ]
    ]
  ],
  [
    "Moldova-Agroindbank / EuroCreditBank",
    "https://www.ecb.md/",
    [
      [
        "Floating Rate Mortgage (MDL)",
        "variable",
        0,
        80,
        9.8
      ]
    ]
  ]
];

const HTTP_SPECS = [
  {
    lender: "maib (Moldova Agroindbank)",
    url: "https://www.maib.md/ro/persoane-fizice/ipoteca/credit-ipotecar-rata-fixa",
    method: "http",
    rules: [
      { name: "Fixed Rate Mortgage (Promo, MDL)", type: "fixed", termYears: 2, maxLtv: 80, fee: "0 MDL", re: /rata\s+dobânzii\s+anuală\s+fixă\s+de\s+la\s+(\d{1,2}[.,]\d{1,2})\s*%/i },
      { name: "Floating Rate Mortgage (after promo, MDL)", type: "variable", termYears: 0, maxLtv: 80, fee: "0 MDL", re: /rata\s+dob&acirc;nzii\s+va\s+fi\s+de\s+(\d{1,2}[.,]\d{1,2})\s*%/i }
    ],
  },
  {
    lender: "FinComBank",
    url: "https://fincombank.com/ro/ipoteca-locativa",
    method: "http",
    rules: [
      { name: "Floating Rate Housing Mortgage (MDL)", type: "variable", termYears: 0, maxLtv: 80, fee: "0 MDL", re: /Rata\s+dobânzii\s+flotantă\s*[–-]\s*(\d{1,2}[.,]\d{1,2})\s*%/i }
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
      lender, name, type, termYears, fixedYears: termYears, rate, fee: "0 MDL", feeNum: 0, maxLtv, url, source: "starter",
    }));
    products.push(...rows);
    lenders.push({ lender, status: "starter", source: "starter", scrapeMethod: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.lender.localeCompare(b.lender));
  return {
    country: "MD",
    currency: "MDL",
    lastChecked: nowIso,
    lenderSummary: { total: lenders.length, live: lenders.filter(l => l.source === "live").length, starter: lenders.filter(l => l.source === "starter").length },
    lenders,
    products,
  };
}

if (import.meta.url === "file://" + process.argv[1]) {
  scrape().then(d => console.log(JSON.stringify(d, null, 2))).finally(() => closeBrowser());
}
