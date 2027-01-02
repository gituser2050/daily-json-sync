// Montenegro (ME) residential mortgage rate scraper (EUR)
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
      headers: { "User-Agent": UA, "Accept-Language": "sr-ME,sr;q=0.9,en;q=0.8" },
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

function validRate(v, min = 2.5, max = 9.5) {
  return v !== null && v >= min && v <= max;
}

function extractRate(text, pattern, min = 2.5, max = 9.5) {
  const m = text.match(pattern);
  if (!m) return null;
  const v = parseNum(m[1]);
  return validRate(v, min, max) ? v : null;
}

const STARTER = [
  [
    "NLB Banka Podgorica",
    "https://www.nlb.me/stanovnistvo/krediti/nlb-stambeni-kredit",
    [
      [
        "Fixed Rate Housing Loan (up to 25yr)",
        "fixed",
        25,
        80,
        5.19
      ]
    ]
  ],
  [
    "Hipotekarna Banka",
    "https://hipotekarnabanka.com/stanovnistvo/krediti/opste-informacije-stambeni-kredit/",
    [
      [
        "Fixed Rate Housing Loan (from)",
        "fixed",
        20,
        80,
        4.99
      ]
    ]
  ],
  [
    "Erste Bank Montenegro",
    "https://www.erstebank.me/sr_ME/stanovnistvo/Krediti/kuca_stan_apartman/stambeni-krediti/stambni-kredit-sa-fiksnom-i-promjenljivom-kamatnom-stopom",
    [
      [
        "Fixed Rate Housing Loan (from)",
        "fixed",
        20,
        80,
        4.49
      ]
    ]
  ],
  [
    "CKB Banka",
    "https://www.ckb.me/gradjani/krediti/ckb-stambeni-kredit",
    [
      [
        "Fixed Rate Housing Loan (up to 25yr)",
        "fixed",
        25,
        80,
        4.99
      ]
    ]
  ],
  [
    "Lovćen Banka",
    "https://www.lovcenbanka.me/en/stanovnistvo/loan/stambeni-kredit",
    [
      [
        "Fixed Rate Housing Loan (up to 20yr)",
        "fixed",
        20,
        80,
        5.45
      ]
    ]
  ],
  [
    "Prva Banka Crne Gore",
    "https://www.prvabankacg.com/",
    [
      [
        "Fixed Rate Housing Loan",
        "fixed",
        20,
        80,
        5.49
      ]
    ]
  ],
  [
    "Addiko Bank Montenegro",
    "https://www.addiko.me/",
    [
      [
        "Fixed Rate Housing Loan",
        "fixed",
        20,
        80,
        5.39
      ]
    ]
  ],
  [
    "Universal Capital Bank",
    "https://www.ucbank.me/",
    [
      [
        "Fixed Rate Housing Loan",
        "fixed",
        20,
        80,
        5.65
      ]
    ]
  ],
  [
    "Adriatic Bank Montenegro",
    "https://www.adriaticbank.com/",
    [
      [
        "Fixed Rate Housing Loan",
        "fixed",
        20,
        80,
        5.5
      ]
    ]
  ]
];

const HTTP_SPECS = [
  {
    lender: "NLB Banka Podgorica",
    url: "https://www.nlb.me/stanovnistvo/krediti/nlb-stambeni-kredit",
    method: "http",
    rules: [
      { name: "Fixed Rate Housing Loan (up to 25yr)", type: "fixed", termYears: 25, maxLtv: 80, fee: "€0", re: /Fiksna\s+kamatna\s+stopa\s+od\s+(\d[.,]\d{1,2})\s*%/i },
      { name: "10yr Fixed Combined Housing Loan", type: "fixed", termYears: 10, maxLtv: 80, fee: "€0", re: /fiksna\s+kamata\s+od\s+(\d[.,]\d{1,2})\s*%\s+tokom\s+prvih\s+10\s+godina/i }
    ],
  },
  {
    lender: "Hipotekarna Banka",
    url: "https://hipotekarnabanka.com/stanovnistvo/krediti/opste-informacije-stambeni-kredit/",
    method: "http",
    rules: [
      { name: "Fixed Rate Housing Loan (from)", type: "fixed", termYears: 20, maxLtv: 80, fee: "€0", re: /Fiksna\s+kamatna\s+stopa:[^0-9]{0,20}od\s+(\d[.,]\d{1,2})\s*%/i }
    ],
  },
  {
    lender: "Lovćen Banka",
    url: "https://www.lovcenbanka.me/en/stanovnistvo/loan/stambeni-kredit",
    method: "http",
    rules: [
      { name: "Fixed Rate Housing Loan (up to 20yr)", type: "fixed", termYears: 20, maxLtv: 80, fee: "0.5%", re: /Fiksna\s+nominalna\s+kamatna\s+stopa\s+od\s+(\d[.,]\d{1,2})\s*%/i }
    ],
  },
  {
    lender: "Erste Bank Montenegro",
    url: "https://www.erstebank.me/sr_ME/stanovnistvo/Krediti/kuca_stan_apartman/stambeni-krediti/stambni-kredit-sa-fiksnom-i-promjenljivom-kamatnom-stopom",
    method: "http",
    rules: [
      { name: "Fixed Rate Housing Loan (from)", type: "fixed", termYears: 20, maxLtv: 80, fee: "€0", re: /Fiksna\s+nominalna\s+kamatna\s+stopa\s+od\s+(\d[.,]\d{1,2})\s*%/i }
    ],
  }
];
const HL_SPECS = [
  {
    lender: "CKB Banka",
    url: "https://www.ckb.me/gradjani/krediti/ckb-stambeni-kredit",
    method: "headless",
    rules: [
      { name: "Fixed Rate Housing Loan (up to 25yr)", type: "fixed", termYears: 25, maxLtv: 80, fee: "€0", re: /NKS\s*\(godišnja\)\s+(\d[.,]\d{1,2})\s*%/i }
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
      const res = await fetchPageTextHeadless(s.url, { timeoutMs: 20000, waitMs: 2200, locale: "sr-ME" });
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
    country: "ME",
    currency: "EUR",
    lastChecked: nowIso,
    lenderSummary: { total: lenders.length, live: lenders.filter(l => l.source === "live").length, starter: lenders.filter(l => l.source === "starter").length },
    lenders,
    products,
  };
}

if (import.meta.url === "file://" + process.argv[1]) {
  scrape().then(d => console.log(JSON.stringify(d, null, 2))).finally(() => closeBrowser());
}
