// Oman (OM) — Residential Home Finance Scraper (HTTP + PDF fallback + Starter)

import fs from "fs";
import os from "os";
import path from "path";
import { execFileSync } from "child_process";

async function fetchPdfText(url, timeoutMs = 15000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers: { "User-Agent": UA }, signal: ctrl.signal, redirect: "follow" });
    if (!res.ok) return { ok: false, status: res.status, text: "" };
    const buf = Buffer.from(await res.arrayBuffer());
    if (!buf.subarray(0, 5).toString().includes("%PDF")) return { ok: false, status: res.status, text: "" };
    const tmp = path.join(os.tmpdir(), "rate_pdf_" + Math.random().toString(36).slice(2) + ".pdf");
    fs.writeFileSync(tmp, buf);
    try {
      const txt = execFileSync("pdftotext", ["-layout", tmp, "-"], { encoding: "utf8", maxBuffer: 8 * 1024 * 1024 });
      return { ok: true, status: res.status, text: txt };
    } finally {
      try { fs.unlinkSync(tmp); } catch {}
    }
  } catch (e) {
    return { ok: false, status: 0, text: "", error: String(e) };
  } finally {
    clearTimeout(t);
  }
}


const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

async function fetchText(url, headers = {}, timeoutMs = 12000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": UA, "Accept": "text/html,application/json;q=0.9,*/*;q=0.8", ...headers },
      signal: ctrl.signal,
      redirect: "follow",
    });
    const text = await res.text();
    const blocked = !res.ok || /access denied|just a moment|attention required|verify you are human|captcha|incapsula/i.test(text.slice(0, 1500));
    return { ok: res.ok && !blocked, status: res.status, text };
  } catch (e) {
    return { ok: false, status: 0, text: "", error: String(e) };
  } finally {
    clearTimeout(t);
  }
}

function cleanText(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

function extractRates(text, minR, maxR, allowComma = false) {
  const re = allowComma
    ? /(?<![0-9])(%\s*\d{1,2}[.,]\d{1,3}|\d{1,2}[.,]\d{1,3}\s*[%％])/g
    : /(?<![0-9])(\d{1,2}\.\d{1,3})\s*[%％]/g;
  const out = [];
  const seen = new Set();
  let m;
  while ((m = re.exec(text)) !== null) {
    const v = parseFloat(m[0].replace(/[%％]/g, "").replace(",", ".").trim());
    if (!Number.isFinite(v) || v < minR || v > maxR) continue;
    const k = v.toFixed(3);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(Number(v.toFixed(2)));
  }
  return out;
}

function buildSummary(lenders) {
  const methodCounts = { http: 0, headless: 0, pdf: 0, "calculator-feed": 0, "calculator-example": 0, starter: 0 };
  for (const l of lenders) {
    const m = l.method || (l.source === "live" ? "http" : "starter");
    if (m in methodCounts) methodCounts[m]++;
  }
  return {
    lenderSummary: {
      total: lenders.length,
      live: lenders.filter(l => l.source === "live").length,
      starter: lenders.filter(l => l.source === "starter").length,
    },
    methodCounts,
  };
}


const STARTER = [
  ["Bank Dhofar", "https://www.bankdhofar.com/loans/housing-loan", [
    ["Housing Loan", "fixed", 3, 80, "Fixed introductory rate", 4.75, false],
    ["Housing Loan Variable", "variable", 0, 80, "Variable base + spread", 5.50, false],
  ]],
  ["National Bank of Oman (NBO)", "https://nbo.om/en/Pages/Personal-Banking/Products/Loans/Iskan-Home-Financing-Program.aspx", [
    ["Iskan Home Financing", "fixed", 3, 80, "Fixed introductory rate", 4.95, false],
  ]],
  ["Sohar International", "https://www.soharinternational.com/personal/loans/housing-loan", [
    ["Housing Loan", "fixed", 3, 80, "Fixed introductory rate", 5.00, false],
  ]],
  ["Oman Arab Bank", "https://www.oman-arabbank.com/personal-banking/loans/housing-loan/", [
    ["Housing Loan", "fixed", 3, 80, "Fixed introductory rate", 5.10, false],
  ]],
  ["Ahli Bank Oman", "https://ahlibank.om/en/personal-banking/loans/home-loan", [
    ["MyHome Loan", "fixed", 3, 80, "Fixed introductory rate", 5.05, false],
  ]],
  ["Bank Nizwa", "https://www.banknizwa.om/personal-banking/financing/property-finance/", [
    ["Islamic Property Finance (Diminishing Musharakah / Ijara)", "fixed", 3, 80, "Fixed profit rate (Sharia-compliant)", 5.15, true],
  ]],
  ["Alizz Islamic Bank", "https://alizzislamic.com/personal-banking/financing/home-finance", [
    ["Islamic Home Finance (Ijara)", "fixed", 3, 80, "Fixed profit rate (Sharia-compliant)", 5.10, true],
  ]],
  ["Meethaq Islamic Banking", "https://www.meethaq.om/en/financing/Pages/home-finance.aspx", [
    ["Meethaq Islamic Home Finance (Diminishing Musharakah)", "fixed", 3, 80, "Fixed profit rate (Sharia-compliant)", 4.95, true],
  ]],
];

export async function scrape() {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const lenders = [];
  const products = [];

  // Live HTTP (primary) + PDF (secondary): Bank Muscat
  const bmUrl = "https://bankmuscat.com/en/loans/Pages/details.aspx";
  const bmPdfUrl = "https://www.bankmuscat.com/en/Documents/pdf/Personal_Home_Loans.pdf";
  const bmRes = await fetchText(bmUrl);
  let bmRate = null;
  let bmMethod = "starter";
  let bmSourceUrl = bmUrl;

  if (bmRes.ok) {
    const txt = cleanText(bmRes.text);
    const m = txt.match(/interest rates? starting from\s*(\d{1,2}(?:\.\d{1,2})?)\s*%/i);
    if (m) {
      const v = parseFloat(m[1]);
      if (v >= 3.5 && v <= 9.0) { bmRate = v; bmMethod = "http"; }
    }
  }
  if (!bmRate) {
    const pdfRes = await fetchPdfText(bmPdfUrl);
    const rates = pdfRes.ok ? extractRates(pdfRes.text, 3.5, 9.0) : [];
    if (rates.length > 0) {
      bmRate = Math.min(...rates);
      bmMethod = "pdf";
      bmSourceUrl = bmPdfUrl;
    }
  }

  if (bmRate) {
    const rows = [
      { lender: "Bank Muscat", name: "Baituna Home Loan (Starting Rate)", type: "fixed", termYears: 3, maxLtv: 80, rate: bmRate, benchmark: "Published Baituna starting rate", fee: "OMR 50–100", feeNum: 75, url: bmSourceUrl, source: "live", method: bmMethod },
    ];
    products.push(...rows);
    lenders.push({ lender: "Bank Muscat", status: "ok", source: "live", method: bmMethod, lastSuccessDate: today, sourceUrl: bmSourceUrl, productCount: rows.length });
  } else {
    const rows = [
      { lender: "Bank Muscat", name: "Baituna Home Loan", type: "fixed", termYears: 3, maxLtv: 80, rate: 4.50, benchmark: "Fixed introductory rate", fee: "OMR 50–100", feeNum: 75, url: bmUrl, source: "starter", method: "starter" },
    ];
    products.push(...rows);
    lenders.push({ lender: "Bank Muscat", status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: bmUrl, productCount: rows.length });
  }

  for (const [lender, url, items] of STARTER) {
    const rows = items.map(([name, type, termYears, maxLtv, benchmark, rate, shariaCompliant]) => ({
      lender, name, type, termYears, maxLtv, rate, benchmark, fee: "OMR 50–100", feeNum: 75, url, source: "starter", method: "starter", ...(shariaCompliant ? { shariaCompliant: true } : {}),
    }));
    products.push(...rows);
    lenders.push({ lender, status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.lender.localeCompare(b.lender));
  return { country: "OM", currency: "OMR", lastChecked: nowIso, ...buildSummary(lenders), lenders, products };
}
