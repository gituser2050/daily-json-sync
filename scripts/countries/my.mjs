// Malaysia (MY) — Residential Home Loan & Islamic Home Financing Scraper (3 HTTP + 1 Headless + 1 PDF + 7 Starter)
import { fetchPageTextHeadless } from "../browser-helper.mjs";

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
  ["Public Bank", "https://www.pbebank.com/rates-charges/standardised-base-rate-sbr-base-rate-br-and-base-lending-rate-blr/", 2.75, 4.15, true],
  ["RHB Bank", "https://www.rhbgroup.com/personal/loans/home-loan/index.html", 2.75, 4.20, true],
  ["Bank Islam Malaysia", "https://www.bankislam.com/personal-banking/financing/home-financing-i/", 2.75, 4.25, true],
  ["OCBC Malaysia", "https://www.ocbc.com.my/personal-banking/loans/home-loan.html", 2.75, 4.20, true],
  ["HSBC Malaysia", "https://www.hsbc.com.my/mortgages/", 2.75, 4.25, true],
  ["Standard Chartered Malaysia", "https://www.sc.com/my/borrow/mortgages/", 2.75, 4.30, true],
  ["Alliance Bank", "https://www.alliancebank.com.my/personal/loans/home-loans.aspx", 2.75, 4.25, true],
];

export async function scrape() {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const lenders = [];
  const products = [];

  // 1. Plain HTTP batch (Maybank, Hong Leong Bank, UOB Malaysia)
  const [mayRes, hlbRes, uobRes] = await Promise.all([
    fetchText("https://www.maybank2u.com.my/maybank2u/malaysia/en/personal/rates/blr_rates.page"),
    fetchText("https://www.hlb.com.my/en/personal-banking/help-support/interest-rates/reference-rate.html"),
    fetchText("https://www.uob.com.my/online-rates/lending-and-financing-rates.page"),
  ]);

  // Maybank
  {
    const url = "https://www.maybank2u.com.my/maybank2u/malaysia/en/personal/rates/blr_rates.page";
    const rates = mayRes.ok ? extractRates(cleanText(mayRes.text), 2.0, 7.5) : [];
    const sbr = rates.find(r => r >= 2.25 && r <= 3.25);
    const blr = rates.find(r => r >= 5.5 && r <= 7.5);
    if (sbr) {
      const eff = Number((sbr + 1.40).toFixed(2));
      const rows = [
        { lender: "Maybank", name: "MaxiHome Floating (Conventional)", type: "floating", termYears: 0, maxLtv: 90, rate: eff, benchmark: `SBR ${sbr.toFixed(2)}% + 1.40% (BLR ${(blr || 6.40).toFixed(2)}%)`, fee: "MYR 0 (stamp duty applies)", feeNum: 0, url, source: "live", method: "http" },
        { lender: "Maybank", name: "Commodity Murabahah Home Financing-i (Islamic)", type: "floating", termYears: 0, maxLtv: 90, rate: eff, benchmark: `SBR ${sbr.toFixed(2)}% + 1.40% (Sharia-compliant)`, fee: "MYR 0", feeNum: 0, url, source: "live", method: "http", shariaCompliant: true },
      ];
      products.push(...rows);
      lenders.push({ lender: "Maybank", status: "ok", source: "live", method: "http", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
    } else {
      const rows = [{ lender: "Maybank", name: "MaxiHome Floating", type: "floating", termYears: 0, maxLtv: 90, rate: 4.15, benchmark: "SBR 2.75% + 1.40%", fee: "MYR 0", feeNum: 0, url, source: "starter", method: "starter" }];
      products.push(...rows);
      lenders.push({ lender: "Maybank", status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
    }
  }

  // Hong Leong Bank
  {
    const url = "https://www.hlb.com.my/en/personal-banking/help-support/interest-rates/reference-rate.html";
    const rates = hlbRes.ok ? extractRates(cleanText(hlbRes.text), 2.0, 7.5) : [];
    const sbr = rates.find(r => r >= 2.25 && r <= 3.25);
    if (sbr) {
      const eff = Number((sbr + 1.45).toFixed(2));
      const rows = [
        { lender: "Hong Leong Bank", name: "Housing Loan Floating (SBR-Linked)", type: "floating", termYears: 0, maxLtv: 90, rate: eff, benchmark: `Published SBR ${sbr.toFixed(2)}% + 1.45%`, fee: "MYR 0", feeNum: 0, url, source: "live", method: "http" },
        { lender: "Hong Leong Bank", name: "Property Financing-i (Islamic SBR-Linked)", type: "floating", termYears: 0, maxLtv: 90, rate: eff, benchmark: `Published SBR ${sbr.toFixed(2)}% + 1.45% (Islamic)`, fee: "MYR 0", feeNum: 0, url, source: "live", method: "http", shariaCompliant: true },
      ];
      products.push(...rows);
      lenders.push({ lender: "Hong Leong Bank", status: "ok", source: "live", method: "http", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
    } else {
      const rows = [{ lender: "Hong Leong Bank", name: "Housing Loan Floating", type: "floating", termYears: 0, maxLtv: 90, rate: 4.20, benchmark: "SBR + 1.45%", fee: "MYR 0", feeNum: 0, url, source: "starter", method: "starter" }];
      products.push(...rows);
      lenders.push({ lender: "Hong Leong Bank", status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
    }
  }

  // UOB Malaysia
  {
    const url = "https://www.uob.com.my/online-rates/lending-and-financing-rates.page";
    const rates = uobRes.ok ? extractRates(cleanText(uobRes.text), 2.0, 7.5) : [];
    const sbr = rates.find(r => r >= 2.25 && r <= 3.25);
    if (sbr) {
      const eff = Number((sbr + 1.45).toFixed(2));
      const rows = [
        { lender: "UOB Malaysia", name: "Home Loan Floating (SBR-Linked)", type: "floating", termYears: 0, maxLtv: 90, rate: eff, benchmark: `Published SBR ${sbr.toFixed(2)}% + 1.45%`, fee: "MYR 0", feeNum: 0, url, source: "live", method: "http" },
      ];
      products.push(...rows);
      lenders.push({ lender: "UOB Malaysia", status: "ok", source: "live", method: "http", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
    } else {
      const rows = [{ lender: "UOB Malaysia", name: "Home Loan Floating", type: "floating", termYears: 0, maxLtv: 90, rate: 4.20, benchmark: "SBR + 1.45%", fee: "MYR 0", feeNum: 0, url, source: "starter", method: "starter" }];
      products.push(...rows);
      lenders.push({ lender: "UOB Malaysia", status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
    }
  }

  // 2. PDF: AmBank SBR FAQ PDF
  {
    const pdfUrl = "https://www.ambank.com.my/docs/default-source/default-document-library/rates/sbrfaq.pdf?sfvrsn=2c2bb09e_1";
    const pdfRes = await fetchPdfText(pdfUrl);
    const rates = pdfRes.ok ? extractRates(pdfRes.text, 2.0, 7.5) : [];
    const sbr = rates.find(r => r >= 2.25 && r <= 3.25);
    if (sbr) {
      const eff = Number((sbr + 1.50).toFixed(2));
      const rows = [
        { lender: "AmBank", name: "Home Loan / Home Financing-i (SBR-Linked PDF)", type: "floating", termYears: 0, maxLtv: 90, rate: eff, benchmark: `Published PDF SBR ${sbr.toFixed(2)}% + 1.50%`, fee: "MYR 0", feeNum: 0, url: pdfUrl, source: "live", method: "pdf", shariaCompliant: true },
      ];
      products.push(...rows);
      lenders.push({ lender: "AmBank", status: "ok", source: "live", method: "pdf", lastSuccessDate: today, sourceUrl: pdfUrl, productCount: rows.length });
    } else {
      const rows = [{ lender: "AmBank", name: "Home Loan Floating", type: "floating", termYears: 0, maxLtv: 90, rate: 4.25, benchmark: "SBR + 1.50%", fee: "MYR 0", feeNum: 0, url: pdfUrl, source: "starter", method: "starter" }];
      products.push(...rows);
      lenders.push({ lender: "AmBank", status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: pdfUrl, productCount: rows.length });
    }
  }

  // 3. Selective Headless: CIMB Bank
  {
    const url = "https://www.cimb.com.my/en/personal/help-support/rates-charges/cimb-base-rate-base-lending-rates.html";
    const hl = await fetchPageTextHeadless(url, { timeoutMs: 16000, waitMs: 2000 });
    const rates = hl.ok && hl.text ? extractRates(hl.text, 2.0, 7.5) : [];
    const sbr = rates.find(r => r >= 2.25 && r <= 3.25);
    if (sbr) {
      const eff = Number((sbr + 1.45).toFixed(2));
      const rows = [
        { lender: "CIMB Bank", name: "HomeFlexi Floating (Conventional & Islamic)", type: "floating", termYears: 0, maxLtv: 90, rate: eff, benchmark: `Published SBR ${sbr.toFixed(2)}% + 1.45%`, fee: "MYR 0", feeNum: 0, url, source: "live", method: "headless", shariaCompliant: true },
      ];
      products.push(...rows);
      lenders.push({ lender: "CIMB Bank", status: "ok", source: "live", method: "headless", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
    } else {
      const rows = [{ lender: "CIMB Bank", name: "HomeFlexi Floating", type: "floating", termYears: 0, maxLtv: 90, rate: 4.20, benchmark: "SBR + 1.45%", fee: "MYR 0", feeNum: 0, url, source: "starter", method: "starter" }];
      products.push(...rows);
      lenders.push({ lender: "CIMB Bank", status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
    }
  }

  for (const [lender, url, sbr, eff, islamic] of STARTER) {
    const rows = [
      { lender, name: islamic ? "Home Financing-i / Floating Loan" : "Home Loan Floating", type: "floating", termYears: 0, maxLtv: 90, rate: eff, benchmark: `SBR ${sbr.toFixed(2)}% + spread`, fee: "MYR 0", feeNum: 0, url, source: "starter", method: "starter", ...(islamic ? { shariaCompliant: true } : {}) },
    ];
    products.push(...rows);
    lenders.push({ lender, status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.lender.localeCompare(b.lender));
  return { country: "MY", currency: "MYR", lastChecked: nowIso, ...buildSummary(lenders), lenders, products };
}
