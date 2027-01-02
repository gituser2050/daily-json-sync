// Japan (JP) — Residential Housing Loan (住宅ローン) Scraper (5 HTTP + 1 Headless + 7 Starter)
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
  ["MUFG Bank (三菱UFJ銀行)", "https://www.bk.mufg.jp/kariru/jutaku/kinri/index.html", [
    ["Variable Housing Loan (変動タイプ)", "floating", 0, 100, "Short-term Prime Rate linked", 0.595],
    ["10yr Fixed Housing Loan (固定10年)", "fixed", 10, 100, "10-year fixed", 1.85],
  ]],
  ["SMBC (三井住友銀行)", "https://www.smbc.co.jp/kojin/jutaku_loan/kinri/", [
    ["Variable Housing Loan (変動金利型)", "floating", 0, 100, "Short-term Prime Rate linked", 0.725],
    ["10yr Fixed Housing Loan (固定10年)", "fixed", 10, 100, "10-year fixed", 1.95],
  ]],
  ["SBI Sumishin Net Bank (住信SBIネット銀行)", "https://www.netbk.co.jp/contents/lineup/home-loan/kinri/", [
    ["Variable Housing Loan (変動金利)", "floating", 0, 100, "Online preferential variable", 0.548],
    ["10yr Fixed Housing Loan (固定10年)", "fixed", 10, 100, "10-year fixed", 1.75],
  ]],
  ["Rakuten Bank (楽天銀行)", "https://www.rakuten-bank.co.jp/home-loan/interest/", [
    ["Variable Housing Loan (変動金利)", "floating", 0, 100, "Online variable", 0.65],
    ["Flat 35 (フラット35)", "fixed", 35, 90, "JHF Flat 35 securitised", 1.95],
  ]],
  ["PayPay Bank (PayPay銀行)", "https://www.paypay-bank.co.jp/mortgage/rate/index.html", [
    ["Variable Housing Loan (変動金利)", "floating", 0, 100, "Online variable", 0.58],
    ["10yr Fixed Housing Loan (固定10年)", "fixed", 10, 100, "10-year fixed", 1.80],
  ]],
  ["SBI Shinsei Bank (SBI新生銀行)", "https://www.sbishinseibank.co.jp/retail/housing/interest/", [
    ["Variable Housing Loan (変動金利)", "floating", 0, 100, "Preferential variable", 0.59],
    ["10yr Fixed Housing Loan (当初固定10年)", "fixed", 10, 100, "10-year fixed", 1.85],
  ]],
  ["AEON Bank (イオン銀行)", "https://www.aeonbank.co.jp/housing_loan/interest/", [
    ["Variable Housing Loan (変動金利)", "floating", 0, 100, "Variable rate", 0.68],
    ["10yr Fixed Housing Loan (当初固定10年)", "fixed", 10, 100, "10-year fixed", 1.89],
  ]],
];

export async function scrape() {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const lenders = [];
  const products = [];

  // 1. Plain HTTP batch (5 banks)
  const [jibunRes, aruhiRes, mizuhoRes, sonyRes, resonaRes] = await Promise.all([
    fetchText("https://www.jibunbank.co.jp/products/homeloan/interest/", { "Accept-Language": "ja-JP,ja;q=0.9" }),
    fetchText("https://www.sbiaruhi.co.jp/rate/", { "Accept-Language": "ja-JP,ja;q=0.9" }),
    fetchText("https://www.mizuhobank.co.jp/loan_housing/index.html", { "Accept-Language": "ja-JP,ja;q=0.9" }),
    fetchText("https://sonybank.jp/products/hl/common/rate1.html", { "Accept-Language": "ja-JP,ja;q=0.9" }),
    fetchText("https://www.resonabank.co.jp/kojin/jutaku/kinri/", { "Accept-Language": "ja-JP,ja;q=0.9" }),
  ]);

  // au Jibun Bank
  {
    const url = "https://www.jibunbank.co.jp/products/homeloan/interest/";
    const txt = jibunRes.ok ? cleanText(jibunRes.text) : "";
    const vMatch = txt.match(/変動金利[\s\S]{0,120}?年\s*(\d\.\d{2,3})\s*[%％]/);
    const fMatch = txt.match(/固定10年[\s\S]{0,120}?年\s*(\d\.\d{2,3})\s*[%％]/);
    const vRate = vMatch ? parseFloat(vMatch[1]) : null;
    const fRate = fMatch ? parseFloat(fMatch[1]) : null;
    if (vRate && vRate >= 0.2 && vRate <= 4.5) {
      const rows = [
        { lender: "au Jibun Bank (auじぶん銀行)", name: "Variable Housing Loan (変動金利 全期間引下げ)", type: "floating", termYears: 0, maxLtv: 100, rate: Number(vRate.toFixed(3)), benchmark: "au Jibun preferential variable", fee: "2.2% loan fee", feeNum: 2.2, url, source: "live", method: "http" },
        ...(fRate && fRate >= 0.5 && fRate <= 5.0 ? [{ lender: "au Jibun Bank (auじぶん銀行)", name: "10yr Fixed Housing Loan (固定10年)", type: "fixed", termYears: 10, maxLtv: 100, rate: Number(fRate.toFixed(3)), benchmark: "10-year initial fixed", fee: "2.2% loan fee", feeNum: 2.2, url, source: "live", method: "http" }] : []),
      ];
      products.push(...rows);
      lenders.push({ lender: "au Jibun Bank (auじぶん銀行)", status: "ok", source: "live", method: "http", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
    } else {
      const rows = [{ lender: "au Jibun Bank (auじぶん銀行)", name: "Variable Housing Loan (変動金利)", type: "floating", termYears: 0, maxLtv: 100, rate: 0.58, benchmark: "Online variable", fee: "2.2% loan fee", feeNum: 2.2, url, source: "starter", method: "starter" }];
      products.push(...rows);
      lenders.push({ lender: "au Jibun Bank (auじぶん銀行)", status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
    }
  }

  // SBI ARUHI (Flat 35 specialist)
  {
    const url = "https://www.sbiaruhi.co.jp/rate/";
    const txt = aruhiRes.ok ? cleanText(aruhiRes.text) : "";
    const m20 = txt.match(/15年～20年[\s\S]{0,60}?年\s*(\d\.\d{2,3})\s*[%％]/);
    const m35 = txt.match(/21年～35年[\s\S]{0,60}?年\s*(\d\.\d{2,3})\s*[%％]/);
    const r20 = m20 ? parseFloat(m20[1]) : null;
    const r35 = m35 ? parseFloat(m35[1]) : null;
    if (r35 && r35 >= 0.5 && r35 <= 5.5) {
      const rows = [
        ...(r20 ? [{ lender: "SBI ARUHI", name: "Flat 20 (15–20yr Fixed, LTV ≤90%)", type: "fixed", termYears: 20, maxLtv: 90, rate: Number(r20.toFixed(3)), benchmark: "JHF Flat 20 (ARUHI)", fee: "2.2% loan fee", feeNum: 2.2, url, source: "live", method: "http" }] : []),
        { lender: "SBI ARUHI", name: "Flat 35 (21–35yr Fixed, LTV ≤90%)", type: "fixed", termYears: 35, maxLtv: 90, rate: Number(r35.toFixed(3)), benchmark: "JHF Flat 35 (ARUHI)", fee: "2.2% loan fee", feeNum: 2.2, url, source: "live", method: "http" },
      ];
      products.push(...rows);
      lenders.push({ lender: "SBI ARUHI", status: "ok", source: "live", method: "http", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
    } else {
      const rows = [{ lender: "SBI ARUHI", name: "Flat 35 (21–35yr Fixed)", type: "fixed", termYears: 35, maxLtv: 90, rate: 2.85, benchmark: "JHF Flat 35", fee: "2.2% loan fee", feeNum: 2.2, url, source: "starter", method: "starter" }];
      products.push(...rows);
      lenders.push({ lender: "SBI ARUHI", status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
    }
  }

  // Mizuho Bank
  {
    const url = "https://www.mizuhobank.co.jp/loan_housing/index.html";
    const txt = mizuhoRes.ok ? cleanText(mizuhoRes.text) : "";
    const m = txt.match(/変動金利[\s\S]{0,120}?年\s*(\d\.\d{2,3})\s*[%％]/);
    const vRate = m ? parseFloat(m[1]) : null;
    if (vRate && vRate >= 0.2 && vRate <= 4.5) {
      const rows = [
        { lender: "Mizuho Bank (みずほ銀行)", name: "Variable Housing Loan (変動金利)", type: "floating", termYears: 0, maxLtv: 100, rate: Number(vRate.toFixed(3)), benchmark: "Short-term Prime Rate linked", fee: "2.2% loan fee", feeNum: 2.2, url, source: "live", method: "http" },
      ];
      products.push(...rows);
      lenders.push({ lender: "Mizuho Bank (みずほ銀行)", status: "ok", source: "live", method: "http", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
    } else {
      const rows = [{ lender: "Mizuho Bank (みずほ銀行)", name: "Variable Housing Loan (変動金利)", type: "floating", termYears: 0, maxLtv: 100, rate: 0.725, benchmark: "Short-term Prime Rate linked", fee: "2.2% loan fee", feeNum: 2.2, url, source: "starter", method: "starter" }];
      products.push(...rows);
      lenders.push({ lender: "Mizuho Bank (みずほ銀行)", status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
    }
  }

  // Sony Bank
  {
    const url = "https://sonybank.jp/products/hl/common/rate1.html";
    const txt = sonyRes.ok ? cleanText(sonyRes.text) : "";
    const rates = extractRates(txt, 0.5, 4.5);
    if (rates.length > 0) {
      const rows = [
        { lender: "Sony Bank (ソニー銀行)", name: "Variable Select Housing Loan (変動セレクト)", type: "floating", termYears: 0, maxLtv: 90, rate: rates[0], benchmark: "Sony Bank base rate - discount", fee: "2.2% loan fee", feeNum: 2.2, url, source: "live", method: "http" },
      ];
      products.push(...rows);
      lenders.push({ lender: "Sony Bank (ソニー銀行)", status: "ok", source: "live", method: "http", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
    } else {
      const rows = [{ lender: "Sony Bank (ソニー銀行)", name: "Variable Select Housing Loan", type: "floating", termYears: 0, maxLtv: 90, rate: 0.65, benchmark: "Sony Bank base rate", fee: "2.2% loan fee", feeNum: 2.2, url, source: "starter", method: "starter" }];
      products.push(...rows);
      lenders.push({ lender: "Sony Bank (ソニー銀行)", status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
    }
  }

  // Resona Bank
  {
    const url = "https://www.resonabank.co.jp/kojin/jutaku/kinri/";
    const txt = resonaRes.ok ? cleanText(resonaRes.text) : "";
    const rates = extractRates(txt, 0.5, 4.5).filter(r => Math.abs(r - 2.2) > 0.01);
    if (rates.length > 0) {
      const vRate = Math.min(...rates);
      const rows = [
        { lender: "Resona Bank (りそな銀行)", name: "Variable Housing Loan (変動金利)", type: "floating", termYears: 0, maxLtv: 100, rate: vRate, benchmark: "Resona preferential variable", fee: "2.2% loan fee", feeNum: 2.2, url, source: "live", method: "http" },
      ];
      products.push(...rows);
      lenders.push({ lender: "Resona Bank (りそな銀行)", status: "ok", source: "live", method: "http", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
    } else {
      const rows = [{ lender: "Resona Bank (りそな銀行)", name: "Variable Housing Loan (変動金利)", type: "floating", termYears: 0, maxLtv: 100, rate: 0.69, benchmark: "Resona variable", fee: "2.2% loan fee", feeNum: 2.2, url, source: "starter", method: "starter" }];
      products.push(...rows);
      lenders.push({ lender: "Resona Bank (りそな銀行)", status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
    }
  }

  // 2. Selective Headless: JHF Flat 35 Official Rate Table
  {
    const url = "https://www.simulation.jhf.go.jp/flat35/kinri/index.php/rates/top";
    const hl = await fetchPageTextHeadless(url, { timeoutMs: 16000, waitMs: 2000, locale: "ja-JP" });
    let r90 = null, rOver90 = null;
    if (hl.ok && hl.text) {
      const m90 = hl.text.match(/９割以下[\s\S]{0,60}?年(\d\.\d{2,3})％/);
      const mOver = hl.text.match(/９割超[\s\S]{0,60}?年(\d\.\d{2,3})％/);
      if (m90) r90 = parseFloat(m90[1]);
      if (mOver) rOver90 = parseFloat(mOver[1]);
    }
    if (r90 && r90 >= 1.0 && r90 <= 6.0) {
      const rows = [
        { lender: "Japan Housing Finance Agency (JHF Flat 35)", name: "Flat 35 Most Common Rate (21–35yr, LTV ≤90%)", type: "fixed", termYears: 35, maxLtv: 90, rate: Number(r90.toFixed(3)), benchmark: "Official JHF Flat 35 modal rate", fee: "Varies by participating lender", feeNum: 0, url, source: "live", method: "headless" },
        ...(rOver90 ? [{ lender: "Japan Housing Finance Agency (JHF Flat 35)", name: "Flat 35 Most Common Rate (21–35yr, LTV >90%)", type: "fixed", termYears: 35, maxLtv: 100, rate: Number(rOver90.toFixed(3)), benchmark: "Official JHF Flat 35 modal rate", fee: "Varies by participating lender", feeNum: 0, url, source: "live", method: "headless" }] : []),
      ];
      products.push(...rows);
      lenders.push({ lender: "Japan Housing Finance Agency (JHF Flat 35)", status: "ok", source: "live", method: "headless", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
    } else {
      const rows = [{ lender: "Japan Housing Finance Agency (JHF Flat 35)", name: "Flat 35 (21–35yr Fixed, LTV ≤90%)", type: "fixed", termYears: 35, maxLtv: 90, rate: 3.85, benchmark: "Official JHF Flat 35", fee: "Varies by lender", feeNum: 0, url, source: "starter", method: "starter" }];
      products.push(...rows);
      lenders.push({ lender: "Japan Housing Finance Agency (JHF Flat 35)", status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
    }
  }

  for (const [lender, url, items] of STARTER) {
    const rows = items.map(([name, type, termYears, maxLtv, benchmark, rate]) => ({
      lender, name, type, termYears, maxLtv, rate, benchmark, fee: "2.2% loan fee", feeNum: 2.2, url, source: "starter", method: "starter",
    }));
    products.push(...rows);
    lenders.push({ lender, status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.lender.localeCompare(b.lender));
  return { country: "JP", currency: "JPY", lastChecked: nowIso, ...buildSummary(lenders), lenders, products };
}
