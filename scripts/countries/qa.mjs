// Qatar (QA) — Residential Home Finance Scraper (PDF + Starter)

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
  ["QNB", "https://www.qnb.com/sites/qnb/qnbqatar/page/en/enmortgageloans.html", [
    ["Fixed Home Mortgage", "fixed", 3, 70, "Fixed introductory (then QCB + spread)", 5.25, false],
    ["Variable Home Mortgage", "variable", 0, 70, "QCB Lending Rate + spread", 5.75, false],
  ]],
  ["Qatar Islamic Bank (QIB)", "https://www.qib.com.qa/en/personal/financing/type/home-finance", [
    ["Islamic Home Finance (Murabaha)", "fixed", 3, 70, "Fixed profit rate (Sharia-compliant)", 5.15, true],
    ["Islamic Home Finance (Ijara)", "variable", 0, 70, "Variable profit rate (Ijara)", 5.65, true],
  ]],
  ["Masraf Al Rayan", "https://www.alrayan.com/english/personal-banking/finance/home-finance", [
    ["Islamic Home Finance (Murabaha)", "fixed", 3, 70, "Fixed profit rate (Sharia-compliant)", 5.20, true],
  ]],
  ["Dukhan Bank", "https://www.dukhanbank.com/personal-banking/finance/home-finance", [
    ["Islamic Home Finance (Ijara)", "fixed", 3, 70, "Fixed profit rate (Sharia-compliant)", 5.25, true],
  ]],
  ["Doha Bank", "https://dohabank.com.qa/personal/loans/housing-loan/", [
    ["Housing Loan Fixed", "fixed", 3, 70, "Fixed introductory rate", 5.35, false],
    ["Housing Loan Variable", "variable", 0, 70, "Variable base rate + spread", 5.85, false],
  ]],
  ["Qatar International Islamic Bank (QIIB)", "https://www.qiib.com.qa/Page/Details/125", [
    ["Islamic Home Finance (Murabaha)", "fixed", 3, 70, "Fixed profit rate (Sharia-compliant)", 5.20, true],
  ]],
  ["Ahlibank Qatar", "https://www.ahlibank.com.qa/en/personal/loans/home-loan", [
    ["Home Loan Fixed", "fixed", 3, 70, "Fixed introductory rate", 5.40, false],
  ]],
  ["HSBC Qatar", "https://www.hsbc.com.qa/mortgages/", [
    ["Expat / Resident Home Mortgage", "variable", 0, 70, "Variable QMR + spread", 5.80, false],
  ]],
];

export async function scrape() {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const lenders = [];
  const products = [];

  // Live PDF: Commercial Bank of Qatar (CBQ) Key to Home PDF
  const cbqPdfUrl = "https://www.cbq.qa/-/media/project/cbq/cbqwebsite/documents/terms-and-conditions/key-to-home---terms-and-conditions.pdf";
  const cbqPageUrl = "https://www.cbq.qa/EN/Personal/Loans/Pages/Home-Loan.aspx";
  const pdfRes = await fetchPdfText(cbqPdfUrl);
  const pdfRates = pdfRes.ok ? extractRates(pdfRes.text, 3.0, 9.5) : [];
  if (pdfRates.length > 0) {
    const r0 = pdfRates[0];
    const rows = [
      { lender: "Commercial Bank of Qatar (CBQ)", name: "Key to Home Mortgage (Published PDF Rate)", type: "fixed", termYears: 3, maxLtv: 70, rate: r0, benchmark: "Published Key to Home T&C rate", fee: "1% arrangement", feeNum: 1, url: cbqPdfUrl, source: "live", method: "pdf" },
    ];
    products.push(...rows);
    lenders.push({ lender: "Commercial Bank of Qatar (CBQ)", status: "ok", source: "live", method: "pdf", lastSuccessDate: today, sourceUrl: cbqPdfUrl, productCount: rows.length });
  } else {
    const rows = [
      { lender: "Commercial Bank of Qatar (CBQ)", name: "Key to Home Mortgage", type: "fixed", termYears: 3, maxLtv: 70, rate: 5.30, benchmark: "Fixed introductory rate", fee: "1% arrangement", feeNum: 1, url: cbqPageUrl, source: "starter", method: "starter" },
    ];
    products.push(...rows);
    lenders.push({ lender: "Commercial Bank of Qatar (CBQ)", status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: cbqPageUrl, productCount: rows.length });
  }

  for (const [lender, url, items] of STARTER) {
    const rows = items.map(([name, type, termYears, maxLtv, benchmark, rate, shariaCompliant]) => ({
      lender, name, type, termYears, maxLtv, rate, benchmark, fee: "1% arrangement", feeNum: 1, url, source: "starter", method: "starter", ...(shariaCompliant ? { shariaCompliant: true } : {}),
    }));
    products.push(...rows);
    lenders.push({ lender, status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.lender.localeCompare(b.lender));
  return { country: "QA", currency: "QAR", lastChecked: nowIso, ...buildSummary(lenders), lenders, products };
}
