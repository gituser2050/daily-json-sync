// North Macedonia (MK) residential mortgage rate scraper (MKD / EUR-indexed)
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
      headers: { "User-Agent": UA, "Accept-Language": "mk-MK,mk;q=0.9,en;q=0.8" },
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

function validRate(v, min = 2, max = 9) {
  return v !== null && v >= min && v <= max;
}

function extractRate(text, pattern, min = 2, max = 9) {
  const m = text.match(pattern);
  if (!m) return null;
  const v = parseNum(m[1]);
  return validRate(v, min, max) ? v : null;
}

const STARTER = [
  [
    "Stopanska Banka AD Skopje",
    "https://www.stb.com.mk/krediti/stanbeni-krediti/glavni-karakteristiki/",
    [
      [
        "5yr Fixed Housing Loan",
        "fixed",
        5,
        85,
        3.2
      ]
    ]
  ],
  [
    "NLB Banka Skopje",
    "https://www.nlb.mk/fizicki-lica/krediti/stanbeni-krediti/stanbeni-kredit",
    [
      [
        "5yr Fixed Housing Loan",
        "fixed",
        5,
        85,
        3.6
      ]
    ]
  ],
  [
    "Sparkasse Banka Makedonija",
    "https://www.sparkasse.mk/mk/private-clients/krediti/stanbeni-krediti/stanben-kredit-so-5-godini-fiksna-kamatna-stapka",
    [
      [
        "5yr Fixed Housing Loan",
        "fixed",
        5,
        85,
        3.3
      ]
    ]
  ],
  [
    "Halkbank AD Skopje",
    "https://www.halkbank.mk/mk-MK/stanbeniot-kredit-za-prvo-kupuvanje-izgradba-stan-kukja",
    [
      [
        "10yr Fixed Housing Loan",
        "fixed",
        10,
        85,
        3.3
      ]
    ]
  ],
  [
    "ProCredit Bank Macedonia",
    "https://www.pcb.mk/stanben-kredit.nspx",
    [
      [
        "5yr Fixed Housing Loan",
        "fixed",
        5,
        85,
        3.65
      ]
    ]
  ],
  [
    "Komercijalna Banka",
    "https://www.kb.com.mk/stanben.nspx",
    [
      [
        "5yr Fixed Housing Loan",
        "fixed",
        5,
        85,
        3.4
      ],
      [
        "10yr Fixed Housing Loan",
        "fixed",
        10,
        85,
        3.8
      ]
    ]
  ],
  [
    "UNI Banka",
    "https://www.unibank.mk/",
    [
      [
        "5yr Fixed Housing Loan",
        "fixed",
        5,
        85,
        3.6
      ]
    ]
  ],
  [
    "Silk Road Bank",
    "https://www.silkroadbank.com.mk/",
    [
      [
        "5yr Fixed Housing Loan",
        "fixed",
        5,
        85,
        3.75
      ]
    ]
  ],
  [
    "TTK Banka",
    "https://www.ttk.com.mk/",
    [
      [
        "5yr Fixed Housing Loan",
        "fixed",
        5,
        85,
        3.7
      ]
    ]
  ],
  [
    "Centralna Kooperativna Banka",
    "https://www.ccbank.mk/",
    [
      [
        "5yr Fixed Housing Loan",
        "fixed",
        5,
        85,
        3.8
      ]
    ]
  ]
];

const HTTP_SPECS = [
  {
    lender: "Stopanska Banka AD Skopje",
    url: "https://www.stb.com.mk/krediti/stanbeni-krediti/glavni-karakteristiki/",
    method: "http",
    rules: [
      { name: "5yr Fixed Housing Loan (Salary/Life Ins.)", type: "fixed", termYears: 5, maxLtv: 85, fee: "0 MKD", re: /(\d[.,]\d{1,2})\s*%\s*фиксна\s+за\s+првите\s+5\s+год/i },
      { name: "10yr Fixed Housing Loan (Salary/Life Ins.)", type: "fixed", termYears: 10, maxLtv: 85, fee: "0 MKD", re: /(\d[.,]\d{1,2})\s*%\s*фиксна\s+за\s+првите\s+10\s+год/i },
      { name: "3yr Fixed Housing Loan (Non-Salary)", type: "fixed", termYears: 3, maxLtv: 85, fee: "0 MKD", re: /(\d[.,]\d{1,2})\s*%\s*фиксна\s+за\s+3\s+год/i }
    ],
  },
  {
    lender: "NLB Banka Skopje",
    url: "https://www.nlb.mk/fizicki-lica/krediti/stanbeni-krediti/stanbeni-kredit",
    method: "http",
    rules: [
      { name: "5yr Fixed Housing Loan", type: "fixed", termYears: 5, maxLtv: 85, fee: "0 MKD", re: /Фиксни\s+каматни\s+стапки\s+(\d[.,]\d{1,2})\s*%\s+за\s+првите\s+5\s+години/i },
      { name: "10yr Fixed Housing Loan", type: "fixed", termYears: 10, maxLtv: 85, fee: "0 MKD", re: /првите\s+5\s+години\s+и\s+(\d[.,]\d{1,2})\s*%\s+за\s+првите\s+10\s+години/i }
    ],
  },
  {
    lender: "Sparkasse Banka Makedonija",
    url: "https://www.sparkasse.mk/mk/private-clients/krediti/stanbeni-krediti/stanben-kredit-so-5-godini-fiksna-kamatna-stapka",
    method: "http",
    rules: [
      { name: "5yr Fixed Housing Loan", type: "fixed", termYears: 5, maxLtv: 85, fee: "0 MKD", re: /почнувајќи\s+од\s+(\d[.,]\d{1,2})\s*%/i },
      { name: "Variable Rate Housing Loan (after 5yr)", type: "variable", termYears: 0, maxLtv: 85, fee: "0 MKD", re: /по\s+истекот\s+на\s+фиксниот\s+период\s+почнувајќи\s+од\s+(\d[.,]\d{1,2})\s*%/i }
    ],
  },
  {
    lender: "Halkbank AD Skopje",
    url: "https://www.halkbank.mk/mk-MK/stanbeniot-kredit-za-prvo-kupuvanje-izgradba-stan-kukja",
    method: "http",
    rules: [
      { name: "10yr Fixed Housing Loan (First-Time Buyer)", type: "fixed", termYears: 10, maxLtv: 85, fee: "0 MKD", re: /Каматна\s+стапка:\s*(\d[.,]\d{1,2})\s*%\s+фиксна\s+каматна\s+стапка\s+за\s+првите\s+10\s+години/i }
    ],
  }
];
const HL_SPECS = [
  {
    lender: "ProCredit Bank Macedonia",
    url: "https://www.pcb.mk/stanben-kredit.nspx",
    method: "headless",
    rules: [
      { name: "5yr Fixed Housing Loan", type: "fixed", termYears: 5, maxLtv: 85, fee: "1%", re: /(\d[.,]\d{1,2})\s*%\s+фиксна\s+каматна\s+стапка\s+за\s+првите\s+5\s+години/i },
      { name: "10yr Fixed Housing Loan", type: "fixed", termYears: 10, maxLtv: 85, fee: "1%", re: /(\d[.,]\d{1,2})\s*%\s+фиксна\s+каматна\s+стапка\s+за\s+првите\s+10\s+години/i },
      { name: "Variable Rate Housing Loan (min. floor)", type: "variable", termYears: 0, maxLtv: 85, fee: "1%", re: /минимум\s+(\d[.,]\d{1,2})\s*%/i }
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
      const res = await fetchPageTextHeadless(s.url, { timeoutMs: 20000, waitMs: 2200, locale: "mk-MK" });
      if (!res.ok) return;
      addLive(s.lender, s.url, s.method, applyRules(s.lender, s.url, res.text, s.rules));
    }, 4);
  }

  for (const [lender, url, items] of STARTER) {
    if (liveSet.has(lender)) continue;
    const rows = items.map(([name, type, termYears, maxLtv, rate]) => ({
      lender, name, type, termYears, fixedYears: termYears, rate, fee: "0 MKD", feeNum: 0, maxLtv, url, source: "starter",
    }));
    products.push(...rows);
    lenders.push({ lender, status: "starter", source: "starter", scrapeMethod: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.lender.localeCompare(b.lender));
  return {
    country: "MK",
    currency: "MKD",
    lastChecked: nowIso,
    lenderSummary: { total: lenders.length, live: lenders.filter(l => l.source === "live").length, starter: lenders.filter(l => l.source === "starter").length },
    lenders,
    products,
  };
}

if (import.meta.url === "file://" + process.argv[1]) {
  scrape().then(d => console.log(JSON.stringify(d, null, 2))).finally(() => closeBrowser());
}
