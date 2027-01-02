// Philippines (PH) — Residential Housing Loan Scraper (2 HTTP + 1 Calculator-Feed + 1 Headless + 7 Starter)
import { fetchPageTextHeadless } from "../browser-helper.mjs";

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
  ["Pag-IBIG Fund", "https://www.pagibigfund.gov.ph/Availmentofnewloan.html", [[1, 5.75], [3, 6.25], [5, 6.50], [10, 7.125]]],
  ["Security Bank", "https://www.securitybank.com/personal/loans/home-loan/", [[1, 7.00], [3, 7.75], [5, 8.25]]],
  ["RCBC", "https://www.rcbc.com/home-loans", [[1, 7.00], [3, 7.75], [5, 8.25]]],
  ["UnionBank of the Philippines", "https://www.unionbankph.com/loans/home-loan", [[1, 7.25], [3, 8.00], [5, 8.50]]],
  ["PNB (Philippine National Bank)", "https://www.pnb.com.ph/index.php/housing-loan", [[1, 7.00], [3, 7.75], [5, 8.25]]],
  ["China Bank (Chinabank)", "https://www.chinabank.ph/personal-loans-homeplus", [[1, 7.00], [3, 7.50], [5, 8.00]]],
  ["PSBank", "https://www.psbank.com.ph/personal/loans/home-loan/", [[1, 7.25], [3, 8.00], [5, 8.50]]],
];

export async function scrape() {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const lenders = [];
  const products = [];

  // 1. Plain HTTP: BPI & EastWest Bank + BDO Calculator Form Feed
  const [bpiRes, ewRes, bdoRes] = await Promise.all([
    fetchText("https://www.bpi.com.ph/personal/loans/housing-loan/buy"),
    fetchText("https://www.eastwestbanker.com/loans/home-loan"),
    fetchText("https://www.bdo.com.ph/content/bdounibank/en-ph/personal/loans/home-loan/home-loan-calculator/jcr:content/root/responsivegrid/aemform.iframe.en.html?dataRef=&wcmmode=DISABLED"),
  ]);

  // BPI
  {
    const url = "https://www.bpi.com.ph/personal/loans/housing-loan/buy";
    const rates = bpiRes.ok ? extractRates(cleanText(bpiRes.text), 5.5, 13.0) : [];
    if (rates.length >= 3) {
      const terms = [1, 2, 3, 5];
      const rows = terms.map((yr, i) => ({
        lender: "BPI (Bank of the Philippine Islands)", name: `Housing Loan (${yr}yr Fixed)`, type: "fixed", termYears: yr, maxLtv: 80, rate: rates[i] || rates[rates.length - 1], benchmark: `${yr}-year fixing period (repricing thereafter)`, fee: "PHP 3,500 appraisal", feeNum: 3500, url, source: "live", method: "http",
      }));
      products.push(...rows);
      lenders.push({ lender: "BPI (Bank of the Philippine Islands)", status: "ok", source: "live", method: "http", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
    } else {
      const rows = [{ lender: "BPI (Bank of the Philippine Islands)", name: "Housing Loan (3yr Fixed)", type: "fixed", termYears: 3, maxLtv: 80, rate: 7.75, benchmark: "3-year fixing period", fee: "PHP 3,500", feeNum: 3500, url, source: "starter", method: "starter" }];
      products.push(...rows);
      lenders.push({ lender: "BPI (Bank of the Philippine Islands)", status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
    }
  }

  // EastWest Bank
  {
    const url = "https://www.eastwestbanker.com/loans/home-loan";
    const rates = ewRes.ok ? extractRates(cleanText(ewRes.text), 5.5, 13.0) : [];
    if (rates.length >= 2) {
      const rows = [
        { lender: "EastWest Bank", name: "Home Loan (1yr Fixed)", type: "fixed", termYears: 1, maxLtv: 80, rate: rates[0], benchmark: "1-year fixing period", fee: "PHP 3,500 appraisal", feeNum: 3500, url, source: "live", method: "http" },
        { lender: "EastWest Bank", name: "Home Loan (2–3yr Fixed)", type: "fixed", termYears: 3, maxLtv: 80, rate: rates[1], benchmark: "2–3 year fixing period", fee: "PHP 3,500 appraisal", feeNum: 3500, url, source: "live", method: "http" },
        ...(rates[2] ? [{ lender: "EastWest Bank", name: "Home Loan (4–5yr Fixed)", type: "fixed", termYears: 5, maxLtv: 80, rate: rates[2], benchmark: "4–5 year fixing period", fee: "PHP 3,500 appraisal", feeNum: 3500, url, source: "live", method: "http" }] : []),
      ];
      products.push(...rows);
      lenders.push({ lender: "EastWest Bank", status: "ok", source: "live", method: "http", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
    } else {
      const rows = [{ lender: "EastWest Bank", name: "Home Loan (3yr Fixed)", type: "fixed", termYears: 3, maxLtv: 80, rate: 7.75, benchmark: "3-year fixing period", fee: "PHP 3,500", feeNum: 3500, url, source: "starter", method: "starter" }];
      products.push(...rows);
      lenders.push({ lender: "EastWest Bank", status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
    }
  }

  // BDO Unibank (live calculator rate table feed)
  {
    const url = "https://www.bdo.com.ph/personal/loans/home-loan";
    const calcUrl = "https://www.bdo.com.ph/content/bdounibank/en-ph/personal/loans/home-loan/home-loan-calculator/jcr:content/root/responsivegrid/aemform.iframe.en.html?dataRef=&wcmmode=DISABLED";
    const txt = bdoRes.ok ? cleanText(bdoRes.text) : "";
    const matches = [...txt.matchAll(/(\d{1,2}\.\d{2})%\s*fixed for\s*(\d{1,2})\s*year/gi)];
    if (matches.length >= 2) {
      const rows = matches.map(m => ({
        lender: "BDO Unibank", name: `Home Loan (${m[2]}yr Fixed)`, type: "fixed", termYears: parseInt(m[2], 10), maxLtv: 80, rate: parseFloat(m[1]), benchmark: `${m[2]}-year fixing period (BDO calculator feed)`, fee: "PHP 5,000 appraisal", feeNum: 5000, url, source: "live", method: "calculator-feed",
      }));
      products.push(...rows);
      lenders.push({ lender: "BDO Unibank", status: "ok", source: "live", method: "calculator-feed", lastSuccessDate: today, sourceUrl: calcUrl, productCount: rows.length });
    } else {
      const rows = [{ lender: "BDO Unibank", name: "Home Loan (3yr Fixed)", type: "fixed", termYears: 3, maxLtv: 80, rate: 7.75, benchmark: "3-year fixing period", fee: "PHP 5,000", feeNum: 5000, url, source: "starter", method: "starter" }];
      products.push(...rows);
      lenders.push({ lender: "BDO Unibank", status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
    }
  }

  // 2. Selective Headless: Metrobank
  {
    const url = "https://www.metrobank.com.ph/loans/home-loan";
    const hl = await fetchPageTextHeadless(url, { timeoutMs: 16000, waitMs: 2000 });
    const rates = hl.ok && hl.text ? extractRates(hl.text, 5.5, 13.0) : [];
    if (rates.length >= 3) {
      const rows = [
        { lender: "Metrobank", name: "Home Loan (1yr Fixed)", type: "fixed", termYears: 1, maxLtv: 80, rate: rates[0], benchmark: "1-year fixing period", fee: "PHP 3,500 appraisal", feeNum: 3500, url, source: "live", method: "headless" },
        { lender: "Metrobank", name: "Home Loan (3yr Fixed)", type: "fixed", termYears: 3, maxLtv: 80, rate: rates[2] || rates[1], benchmark: "3-year fixing period", fee: "PHP 3,500 appraisal", feeNum: 3500, url, source: "live", method: "headless" },
        ...(rates[4] ? [{ lender: "Metrobank", name: "Home Loan (5yr Fixed)", type: "fixed", termYears: 5, maxLtv: 80, rate: rates[4], benchmark: "5-year fixing period", fee: "PHP 3,500 appraisal", feeNum: 3500, url, source: "live", method: "headless" }] : []),
      ];
      products.push(...rows);
      lenders.push({ lender: "Metrobank", status: "ok", source: "live", method: "headless", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
    } else {
      const rows = [{ lender: "Metrobank", name: "Home Loan (3yr Fixed)", type: "fixed", termYears: 3, maxLtv: 80, rate: 8.25, benchmark: "3-year fixing period", fee: "PHP 3,500", feeNum: 3500, url, source: "starter", method: "starter" }];
      products.push(...rows);
      lenders.push({ lender: "Metrobank", status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
    }
  }

  for (const [lender, url, items] of STARTER) {
    const rows = items.map(([yr, rate]) => ({
      lender, name: `Housing Loan (${yr}yr Fixed)`, type: "fixed", termYears: yr, maxLtv: 80, rate, benchmark: `${yr}-year fixing period`, fee: "PHP 3,500 appraisal", feeNum: 3500, url, source: "starter", method: "starter",
    }));
    products.push(...rows);
    lenders.push({ lender, status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.lender.localeCompare(b.lender));
  return { country: "PH", currency: "PHP", lastChecked: nowIso, ...buildSummary(lenders), lenders, products };
}
