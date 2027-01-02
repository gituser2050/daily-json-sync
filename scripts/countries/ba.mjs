// Bosnia and Herzegovina (BA) residential mortgage rate scraper (BAM)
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
      headers: { "User-Agent": UA, "Accept-Language": "bs-BA,bs;q=0.9,hr;q=0.8,en;q=0.7" },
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
    "UniCredit Bank Mostar",
    "https://www.unicredit.ba/ba/stanovnistvo/kreditiranje/stambeni.html",
    [
      [
        "10yr Fixed Housing Loan",
        "fixed",
        10,
        80,
        3.39
      ]
    ]
  ],
  [
    "Raiffeisen Bank BiH",
    "https://raiffeisenbank.ba/stanovnistvo/krediti/stambeni-krediti",
    [
      [
        "Fixed Rate Housing Loan (up to 20yr)",
        "fixed",
        20,
        80,
        3.69
      ],
      [
        "Variable Rate Housing Loan",
        "variable",
        0,
        80,
        3.29
      ]
    ]
  ],
  [
    "Intesa Sanpaolo Banka BiH",
    "https://www.intesasanpaolobanka.ba/stanovnistvo/krediti/pregled-kamatnih-stopa.html",
    [
      [
        "10yr Fixed Housing Loan",
        "fixed",
        10,
        80,
        3.39
      ]
    ]
  ],
  [
    "NLB Banka Sarajevo",
    "https://www.nlb-fbih.ba/stanovnistvo/krediti/stambeni-krediti/nlb-stambeni-krediti-bez-hipoteke",
    [
      [
        "Variable Rate Housing Loan (up to 10yr)",
        "variable",
        0,
        80,
        5.09
      ]
    ]
  ],
  [
    "ASA Banka",
    "https://www.asabanka.ba/wp-content/uploads/2026/08/Reprezentativni-info.list_Stamb-kredit-Komb.pdf",
    [
      [
        "10yr Fixed Housing Loan",
        "fixed",
        10,
        80,
        3.54
      ]
    ]
  ],
  [
    "Nova Banka",
    "https://www.novabanka.com/",
    [
      [
        "20yr Fixed Housing Loan",
        "fixed",
        20,
        80,
        4.49
      ]
    ]
  ],
  [
    "NLB Banka Banja Luka",
    "https://www.nlb-rs.ba/",
    [
      [
        "10yr Fixed Housing Loan",
        "fixed",
        10,
        80,
        4.39
      ],
      [
        "Variable Rate Housing Loan",
        "variable",
        0,
        80,
        4.65
      ]
    ]
  ],
  [
    "Sparkasse Bank BiH",
    "https://www.sparkasse.ba/",
    [
      [
        "10yr Fixed Housing Loan",
        "fixed",
        10,
        80,
        4.19
      ],
      [
        "Variable Rate Housing Loan",
        "variable",
        0,
        80,
        4.49
      ]
    ]
  ],
  [
    "BBI Bank (Bosna Bank International)",
    "https://www.bbi.ba/",
    [
      [
        "Islamic Home Financing (Fixed Profit Rate)",
        "fixed",
        10,
        80,
        4.29
      ]
    ]
  ],
  [
    "Addiko Bank Sarajevo",
    "https://www.addiko-fbih.ba/",
    [
      [
        "10yr Fixed Housing Loan",
        "fixed",
        10,
        80,
        4.45
      ]
    ]
  ],
  [
    "ProCredit Bank BiH",
    "https://www.procreditbank.ba/",
    [
      [
        "10yr Fixed Housing Loan",
        "fixed",
        10,
        80,
        4.15
      ]
    ]
  ],
  [
    "ZiraatBank BH",
    "https://www.ziraatbank.ba/",
    [
      [
        "10yr Fixed Housing Loan",
        "fixed",
        10,
        80,
        4.35
      ]
    ]
  ]
];

const HTTP_SPECS = [
  {
    lender: "Raiffeisen Bank BiH",
    url: "https://raiffeisenbank.ba/stanovnistvo/krediti/stambeni-krediti",
    method: "http",
    rules: [
      { name: "Fixed Rate Housing Loan (up to 20yr)", type: "fixed", termYears: 20, maxLtv: 80, fee: "0 BAM", re: /FIKSNA\s+kamatna\s+stopa\s+već\s+od\s+(\d[.,]\d{1,2})\s*%/i },
      { name: "Variable Rate Housing Loan", type: "variable", termYears: 0, maxLtv: 80, fee: "0 BAM", re: /PROMJENJIVA\s+kamatna\s+stopa\s+već\s+od\s+(\d[.,]\d{1,2})\s*%/i }
    ],
  },
  {
    lender: "Intesa Sanpaolo Banka BiH",
    url: "https://www.intesasanpaolobanka.ba/stanovnistvo/krediti/pregled-kamatnih-stopa.html",
    method: "http",
    rules: [
      { name: "10yr Fixed Housing Loan", type: "fixed", termYears: 10, maxLtv: 80, fee: "0 BAM", re: /Stambeni\s+kredit\s+120\s+mjeseci\s+(\d[.,]\d{1,2})\s*%/i }
    ],
  },
  {
    lender: "NLB Banka Sarajevo",
    url: "https://www.nlb-fbih.ba/stanovnistvo/krediti/stambeni-krediti/nlb-stambeni-krediti-bez-hipoteke",
    method: "http",
    rules: [
      { name: "Variable Rate Housing Loan (up to 10yr)", type: "variable", termYears: 0, maxLtv: 80, fee: "0 BAM", re: /do\s+10\s+godina\s+(\d[.,]\d{1,2})\s*%\s+promjenjiva/i }
    ],
  },
  {
    lender: "ASA Banka",
    url: "https://www.asabanka.ba/wp-content/uploads/2026/08/Reprezentativni-info.list_Stamb-kredit-Komb.pdf",
    method: "pdf",
    rules: [
      { name: "10yr Fixed Housing Loan", type: "fixed", termYears: 10, maxLtv: 80, fee: "0 BAM", re: /Do\s+120\s+mjeseci[^%]{0,40}?(\d[.,]\d{1,2})\s*%/i },
      { name: "15yr Combined Housing Loan", type: "fixed", termYears: 15, maxLtv: 80, fee: "0 BAM", re: /121-180\s+mjeseci[^%]{0,120}?(\d[.,]\d{1,2})\s*%/i },
      { name: "20yr Combined Housing Loan", type: "fixed", termYears: 20, maxLtv: 80, fee: "0 BAM", re: /181-240\s+mjeseci[^%]{0,120}?(\d[.,]\d{1,2})\s*%/i }
    ],
  }
];
const HL_SPECS = [
  {
    lender: "UniCredit Bank Mostar",
    url: "https://www.unicredit.ba/ba/stanovnistvo/kreditiranje/stambeni.html",
    method: "headless",
    rules: [
      { name: "10yr Fixed Housing Loan (Promo)", type: "fixed", termYears: 10, maxLtv: 80, fee: "0 BAM", re: /Nominalna\s+kamatna\s+stopa\s+(\d[.,]\d{1,2})\s*%/i }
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
      const res = await fetchPageTextHeadless(s.url, { timeoutMs: 20000, waitMs: 2200, locale: "bs-BA" });
      if (!res.ok) return;
      addLive(s.lender, s.url, s.method, applyRules(s.lender, s.url, res.text, s.rules));
    }, 4);
  }

  for (const [lender, url, items] of STARTER) {
    if (liveSet.has(lender)) continue;
    const rows = items.map(([name, type, termYears, maxLtv, rate]) => ({
      lender, name, type, termYears, fixedYears: termYears, rate, fee: "0 BAM", feeNum: 0, maxLtv, url, source: "starter",
    }));
    products.push(...rows);
    lenders.push({ lender, status: "starter", source: "starter", scrapeMethod: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.lender.localeCompare(b.lender));
  return {
    country: "BA",
    currency: "BAM",
    lastChecked: nowIso,
    lenderSummary: { total: lenders.length, live: lenders.filter(l => l.source === "live").length, starter: lenders.filter(l => l.source === "starter").length },
    lenders,
    products,
  };
}

if (import.meta.url === "file://" + process.argv[1]) {
  scrape().then(d => console.log(JSON.stringify(d, null, 2))).finally(() => closeBrowser());
}
