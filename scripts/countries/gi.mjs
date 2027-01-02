// Gibraltar (GI) residential mortgage rate scraper (GIP / GBP)
import { closeBrowser } from "../browser-helper.mjs";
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
      headers: { "User-Agent": UA, "Accept-Language": "en-GB,en;q=0.9" },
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
    "NatWest International (Gibraltar)",
    "https://www.natwestinternational.com/mortgages/mortgage-rates.html",
    [
      [
        "2yr Fixed (60% LTV)",
        "fixed",
        2,
        60,
        5.24
      ]
    ]
  ],
  [
    "Gibraltar International Bank",
    "https://www.gibintbank.gi/personal/mortgages/",
    [
      [
        "2yr Fixed Residential Mortgage",
        "fixed",
        2,
        85,
        5.15
      ],
      [
        "5yr Fixed Residential Mortgage",
        "fixed",
        5,
        85,
        5.05
      ],
      [
        "Standard Variable Rate",
        "variable",
        0,
        85,
        6.25
      ]
    ]
  ],
  [
    "Trusted Novus Bank",
    "https://www.trustednovusbank.gi/personal-banking/mortgages",
    [
      [
        "Variable Residential Mortgage (BoE + margin)",
        "variable",
        0,
        75,
        5.75
      ]
    ]
  ],
  [
    "Jyske Bank (Gibraltar)",
    "https://www.jyskebank.gi/",
    [
      [
        "Private Banking Residential Mortgage",
        "variable",
        0,
        70,
        5.65
      ]
    ]
  ]
];

const HTTP_SPECS = [
  {
    lender: "NatWest International (Gibraltar)",
    url: "https://www.natwestinternational.com/content/dam/natwestinternational_com/assets/docs/personal/mortgage-rates-existing-gibraltar-nwi.pdf.coredownload.pdf",
    method: "pdf",
    rules: [
      { name: "2yr Fixed (60% LTV, £499 fee)", type: "fixed", termYears: 2, maxLtv: 60, fee: "£499", re: /2\s+Year\s+Fixed\s+Rate\s+(\d\.\d{2})\s*%[^\n]{0,40}£499/i },
      { name: "2yr Fixed (60% LTV, Fee Free)", type: "fixed", termYears: 2, maxLtv: 60, fee: "£0", re: /2\s+Year\s+Fixed\s+Rate\s+(\d\.\d{2})\s*%[^\n]{0,40}£0/i },
      { name: "5yr Fixed (60% LTV)", type: "fixed", termYears: 5, maxLtv: 60, fee: "£499", re: /5\s+Year\s+Fixed\s+Rate\s+(\d\.\d{2})\s*%/i }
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

  for (const [lender, url, items] of STARTER) {
    if (liveSet.has(lender)) continue;
    const rows = items.map(([name, type, termYears, maxLtv, rate]) => ({
      lender, name, type, termYears, fixedYears: termYears, rate, fee: "£0", feeNum: 0, maxLtv, url, source: "starter",
    }));
    products.push(...rows);
    lenders.push({ lender, status: "starter", source: "starter", scrapeMethod: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.lender.localeCompare(b.lender));
  return {
    country: "GI",
    currency: "GIP",
    lastChecked: nowIso,
    lenderSummary: { total: lenders.length, live: lenders.filter(l => l.source === "live").length, starter: lenders.filter(l => l.source === "starter").length },
    lenders,
    products,
  };
}

if (import.meta.url === "file://" + process.argv[1]) {
  scrape().then(d => console.log(JSON.stringify(d, null, 2))).finally(() => closeBrowser());
}
