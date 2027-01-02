// Thailand (TH) — Residential Home Loan (สินเชื่อบ้าน) Scraper (1 HTTP + 1 PDF + 8 Starter)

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
  ["Kasikornbank (KBank)", "https://www.kasikornbank.com/en/rate/Pages/lending.aspx", 3.55, 6.95, "MRR - spread"],
  ["Siam Commercial Bank (SCB)", "https://www.scb.co.th/en/personal-banking/rates-fees/loan-interest-rates.html", 3.60, 7.05, "MRR - spread"],
  ["Krungthai Bank (KTB)", "https://krungthai.com/en/rates/lending-rates", 3.50, 7.02, "MRR - spread"],
  ["Krungsri (Bank of Ayudhya)", "https://www.krungsri.com/en/personal/loans/home-loans", 3.65, 7.10, "MRR - spread"],
  ["Government Housing Bank (GHB)", "https://www.ghbank.co.th/en/interest-rate", 3.15, 6.40, "GHB MRR - spread"],
  ["Government Savings Bank (GSB)", "https://www.gsb.or.th/en/", 3.25, 6.50, "GSB MRR - spread"],
  ["UOB Thailand", "https://www.uob.co.th/personal/loans/home-loan/home-loan.page", 3.75, 7.35, "MRR - spread"],
  ["CIMB Thai", "https://www.cimbthai.com/en/personal/products/loans/home-loan.html", 3.60, 7.20, "MRR - spread"],
];

export async function scrape() {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const lenders = [];
  const products = [];

  // 1. Plain HTTP: Bangkok Bank
  {
    const url = "https://www.bangkokbank.com/en/Personal/My-Home/Home-Loan";
    const res = await fetchText(url);
    const rates = res.ok ? extractRates(cleanText(res.text), 2.5, 9.5) : [];
    if (rates.length > 0) {
      const low = Math.min(...rates);
      const high = Math.max(...rates);
      const rows = [
        { lender: "Bangkok Bank", name: "Bualuang Home Loan (Effective Rate Range)", type: "floating", termYears: 3, maxLtv: 90, rate: low, apr: high, benchmark: `Published effective rate ${low.toFixed(2)}%–${high.toFixed(2)}% p.a.`, fee: "THB 0–3,000 appraisal", feeNum: 3000, url, source: "live", method: "http" },
      ];
      products.push(...rows);
      lenders.push({ lender: "Bangkok Bank", status: "ok", source: "live", method: "http", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
    } else {
      const rows = [{ lender: "Bangkok Bank", name: "Bualuang Home Loan", type: "floating", termYears: 3, maxLtv: 90, rate: 4.25, benchmark: "MRR - spread", fee: "THB 3,000", feeNum: 3000, url, source: "starter", method: "starter" }];
      products.push(...rows);
      lenders.push({ lender: "Bangkok Bank", status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
    }
  }

  // 2. PDF: TTB (TMBThanachart) Official Lending Rates PDF
  {
    const pdfUrl = "https://media.ttbbank.com/1/loan_interest_rates/329-th.pdf";
    const pdfRes = await fetchPdfText(pdfUrl);
    let mrr = null;
    if (pdfRes.ok) {
      const m = pdfRes.text.match(/MRR[^0-9]{0,20}(\d\.\d{2,3})/);
      if (m) {
        const v = parseFloat(m[1]);
        if (v >= 4.0 && v <= 10.5) mrr = v;
      }
    }
    if (mrr) {
      const rows = [
        { lender: "TTB (TMBThanachart)", name: "Home Loan Floating (Published MRR Reference)", type: "floating", termYears: 0, maxLtv: 90, rate: Number(mrr.toFixed(2)), benchmark: `Published PDF MRR ${mrr.toFixed(2)}%`, fee: "THB 0", feeNum: 0, url: pdfUrl, source: "live", method: "pdf" },
      ];
      products.push(...rows);
      lenders.push({ lender: "TTB (TMBThanachart)", status: "ok", source: "live", method: "pdf", lastSuccessDate: today, sourceUrl: pdfUrl, productCount: rows.length });
    } else {
      const rows = [{ lender: "TTB (TMBThanachart)", name: "Home Loan Floating", type: "floating", termYears: 0, maxLtv: 90, rate: 7.08, benchmark: "MRR", fee: "THB 0", feeNum: 0, url: pdfUrl, source: "starter", method: "starter" }];
      products.push(...rows);
      lenders.push({ lender: "TTB (TMBThanachart)", status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: pdfUrl, productCount: rows.length });
    }
  }

  for (const [lender, url, intro, mrr, benchmark] of STARTER) {
    const rows = [
      { lender, name: "3yr Introductory Fixed Home Loan", type: "fixed", termYears: 3, maxLtv: 90, rate: intro, benchmark: "3yr promo then MRR", fee: "THB 3,000", feeNum: 3000, url, source: "starter", method: "starter" },
      { lender, name: "Standard Floating Home Loan (MRR)", type: "floating", termYears: 0, maxLtv: 90, rate: mrr, benchmark, fee: "THB 3,000", feeNum: 3000, url, source: "starter", method: "starter" },
    ];
    products.push(...rows);
    lenders.push({ lender, status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.lender.localeCompare(b.lender));
  return { country: "TH", currency: "THB", lastChecked: nowIso, ...buildSummary(lenders), lenders, products };
}
