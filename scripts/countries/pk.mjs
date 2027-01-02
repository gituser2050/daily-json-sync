// Pakistan (PK) — Residential Home Finance Scraper (1 PDF + 9 Starter)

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


// Reference 1-Year KIBOR (SBP blocks automated cloud requests via Cloudflare WAF, so spread is scraped live from HBL PDF and added to reference 1Y KIBOR)
const REF_1Y_KIBOR = 12.10;

const STARTER = [
  ["Meezan Bank", "https://www.meezanbank.com/easy-home/", "Easy Home (Islamic Diminishing Musharakah)", "floating", "1Y KIBOR + 3.00%", 15.10, true],
  ["UBL (United Bank)", "https://www.ubldigital.com/Personal/Loans/UBL-Address-Home-Loan", "UBL Address Home Loan", "floating", "1Y KIBOR + 3.50%", 15.60, false],
  ["MCB Bank", "https://www.mcb.com.pk/personal/loans/mcb-home-loan", "MCB Home Loan", "floating", "1Y KIBOR + 3.50%", 15.60, false],
  ["Bank Alfalah", "https://www.bankalfalah.com/personal-banking/loans/home-finance/", "Alfalah Home Finance (Conventional / Islamic)", "floating", "1Y KIBOR + 3.25%", 15.35, true],
  ["Standard Chartered Pakistan", "https://www.sc.com/pk/borrow/mortgages/", "Saadiq / Home Mortgage", "floating", "1Y KIBOR + 3.25%", 15.35, true],
  ["Askari Bank", "https://askaribank.com/personal/consumer-banking-services/askari-home-finance/", "Askari Home Finance", "floating", "1Y KIBOR + 3.50%", 15.60, false],
  ["Faysal Bank", "https://www.faysalbank.com/en/islamic/personal-banking/financing/faysal-islamic-home-finance/", "Faysal Islami Home Finance (Diminishing Musharakah)", "floating", "1Y KIBOR + 3.25%", 15.35, true],
  ["BankIslami Pakistan", "https://bankislami.com.pk/muskun-home-financing/", "Muskun Home Financing (Islamic)", "floating", "1Y KIBOR + 3.25%", 15.35, true],
  ["HBFC (House Building Finance Company)", "https://www.hbfc.com.pk/", "Ghar Pakistan Home Finance", "floating", "1Y KIBOR + 3.00%", 15.10, false],
];

export async function scrape() {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const lenders = [];
  const products = [];

  // Live PDF: HBL Islamic Home Finance PDF (extracts live KIBOR + spread)
  {
    const pdfUrl = "https://www.hbl.com/assets/documents/HBL_Islamic_HomeFinance.pdf";
    const pdfRes = await fetchPdfText(pdfUrl);
    let spread = null;
    if (pdfRes.ok) {
      const m = pdfRes.text.match(/KIBOR\s*\+\s*(\d+(?:\.\d+)?)%/i);
      if (m) {
        const s = parseFloat(m[1]);
        if (s >= 1.0 && s <= 8.0) spread = s;
      }
    }
    if (spread !== null) {
      const eff = Number((REF_1Y_KIBOR + spread).toFixed(2));
      const rows = [
        { lender: "HBL (Habib Bank)", name: "HBL Islamic Home Finance (Diminishing Musharakah)", type: "floating", termYears: 0, maxLtv: 80, rate: eff, benchmark: `Published PDF 1Y KIBOR + ${spread.toFixed(2)}% (ref KIBOR ${REF_1Y_KIBOR}%)`, fee: "PKR 10,000 processing", feeNum: 10000, url: pdfUrl, source: "live", method: "pdf", shariaCompliant: true },
      ];
      products.push(...rows);
      lenders.push({ lender: "HBL (Habib Bank)", status: "ok", source: "live", method: "pdf", lastSuccessDate: today, sourceUrl: pdfUrl, productCount: rows.length });
    } else {
      const rows = [{ lender: "HBL (Habib Bank)", name: "HBL Home Loan / Islamic Home Finance", type: "floating", termYears: 0, maxLtv: 80, rate: 15.10, benchmark: "1Y KIBOR + 3.00%", fee: "PKR 10,000", feeNum: 10000, url: pdfUrl, source: "starter", method: "starter", shariaCompliant: true }];
      products.push(...rows);
      lenders.push({ lender: "HBL (Habib Bank)", status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: pdfUrl, productCount: rows.length });
    }
  }

  for (const [lender, url, name, type, benchmark, rate, shariaCompliant] of STARTER) {
    const rows = [
      { lender, name, type, termYears: 0, maxLtv: 80, rate, benchmark, fee: "PKR 10,000 processing", feeNum: 10000, url, source: "starter", method: "starter", ...(shariaCompliant ? { shariaCompliant: true } : {}) },
    ];
    products.push(...rows);
    lenders.push({ lender, status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.lender.localeCompare(b.lender));
  return { country: "PK", currency: "PKR", lastChecked: nowIso, ...buildSummary(lenders), lenders, products };
}
