// Taiwan (TW) — Residential Mortgage (房貸) Scraper (2 HTTP + 1 Headless + 9 Starter)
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
  ["Land Bank of Taiwan (臺灣土地銀行)", "https://oi.landbank.com.tw/product/10", 2.625, "Index rate (I) + spread (機動計息)"],
  ["Taiwan Cooperative Bank (合作金庫)", "https://www.tcb-bank.com.tw/personal-banking/loan/mortgage", 2.45, "Index rate + spread"],
  ["First Bank (第一銀行)", "https://www.firstbank.com.tw/sites/fcb/personalhome/1565690696488", 2.48, "Index rate + spread"],
  ["Hua Nan Bank (華南銀行)", "https://www.hncb.com.tw/wps/portal/HNCB/personal/loan/mortgage", 2.46, "Index rate + spread"],
  ["Chang Hwa Bank (彰化銀行)", "https://www.bankchb.com/frontend/mashup.jsp?funcId=453a867978", 2.50, "Index rate + spread"],
  ["Mega Bank (兆豐銀行)", "https://www.megabank.com.tw/personal/loan/house-loan", 2.48, "Index rate + spread"],
  ["CTBC Bank (中國信託)", "https://www.ctbcbank.com/twrbo/zh_tw/loan_index/house_loan/house_loan_product_house.html", 2.55, "Index rate + spread"],
  ["Taipei Fubon Bank (台北富邦)", "https://www.fubon.com/banking/personal/credit_loan/home_loan/home_loan.htm", 2.52, "Index rate + spread"],
  ["Taishin Bank (台新銀行)", "https://www.taishinbank.com.tw/TSB/personal/loan/mortgage/", 2.58, "Index rate + spread"],
];

export async function scrape() {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const lenders = [];
  const products = [];

  // 1. Plain HTTP: Bank of Taiwan + E.SUN Bank
  const [botRes, esunRes] = await Promise.all([
    fetchText("https://rate.bot.com.tw/twd?Lang=zh-TW", { "Accept-Language": "zh-TW,zh;q=0.9" }),
    fetchText("https://www.esunbank.com/zh-tw/personal/loan/house", { "Accept-Language": "zh-TW,zh;q=0.9" }),
  ]);

  // Bank of Taiwan
  {
    const url = "https://rate.bot.com.tw/twd?Lang=zh-TW";
    const rates = botRes.ok ? extractRates(cleanText(botRes.text), 1.5, 4.5) : [];
    const idxRate = rates.find(r => r >= 1.5 && r <= 2.3);
    if (idxRate) {
      const mortRate = Number((idxRate + 0.65).toFixed(3));
      const rows = [
        { lender: "Bank of Taiwan (臺灣銀行)", name: "Index-Linked Home Mortgage (指數型房貸)", type: "floating", termYears: 0, maxLtv: 80, rate: mortRate, benchmark: `Published BOT Index Rate ${idxRate.toFixed(2)}% + 0.65%`, fee: "TWD 5,000", feeNum: 5000, url, source: "live", method: "http" },
      ];
      products.push(...rows);
      lenders.push({ lender: "Bank of Taiwan (臺灣銀行)", status: "ok", source: "live", method: "http", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
    } else {
      const rows = [{ lender: "Bank of Taiwan (臺灣銀行)", name: "Index-Linked Home Mortgage", type: "floating", termYears: 0, maxLtv: 80, rate: 2.38, benchmark: "Index rate + spread", fee: "TWD 5,000", feeNum: 5000, url, source: "starter", method: "starter" }];
      products.push(...rows);
      lenders.push({ lender: "Bank of Taiwan (臺灣銀行)", status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
    }
  }

  // E.SUN Bank
  {
    const url = "https://www.esunbank.com/zh-tw/personal/loan/house";
    const rates = esunRes.ok ? extractRates(cleanText(esunRes.text), 1.8, 4.5) : [];
    if (rates.length > 0) {
      const r0 = Math.min(...rates);
      const rows = [
        { lender: "E.SUN Bank (玉山銀行)", name: "Single-Tier Home Mortgage (一段式房貸)", type: "floating", termYears: 0, maxLtv: 80, rate: r0, benchmark: "Published starting floating rate", fee: "TWD 5,000", feeNum: 5000, url, source: "live", method: "http" },
      ];
      products.push(...rows);
      lenders.push({ lender: "E.SUN Bank (玉山銀行)", status: "ok", source: "live", method: "http", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
    } else {
      const rows = [{ lender: "E.SUN Bank (玉山銀行)", name: "Single-Tier Home Mortgage", type: "floating", termYears: 0, maxLtv: 80, rate: 2.50, benchmark: "Index rate + spread", fee: "TWD 5,000", feeNum: 5000, url, source: "starter", method: "starter" }];
      products.push(...rows);
      lenders.push({ lender: "E.SUN Bank (玉山銀行)", status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
    }
  }

  // 2. Selective Headless: Cathay United Bank
  {
    const url = "https://www.cathaybk.com.tw/cathaybk/personal/loan/product/mortgage/";
    const hl = await fetchPageTextHeadless(url, { timeoutMs: 16000, waitMs: 2000, locale: "zh-TW" });
    let rate = null;
    if (hl.ok && hl.text) {
      const m = hl.text.match(/(?:優惠利率|貸款利率)[^0-9]{0,15}(\d\.\d{1,3})%/);
      if (m) {
        const v = parseFloat(m[1]);
        if (v >= 1.8 && v <= 5.0) rate = v;
      }
    }
    if (rate) {
      const rows = [
        { lender: "Cathay United Bank (國泰世華)", name: "Preferential Home Mortgage (優惠房貸)", type: "floating", termYears: 0, maxLtv: 80, rate: Number(rate.toFixed(2)), benchmark: "Index rate (I) + spread (機動計息)", fee: "TWD 5,000", feeNum: 5000, url, source: "live", method: "headless" },
      ];
      products.push(...rows);
      lenders.push({ lender: "Cathay United Bank (國泰世華)", status: "ok", source: "live", method: "headless", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
    } else {
      const rows = [{ lender: "Cathay United Bank (國泰世華)", name: "Preferential Home Mortgage", type: "floating", termYears: 0, maxLtv: 80, rate: 2.82, benchmark: "Index rate + spread", fee: "TWD 5,000", feeNum: 5000, url, source: "starter", method: "starter" }];
      products.push(...rows);
      lenders.push({ lender: "Cathay United Bank (國泰世華)", status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
    }
  }

  for (const [lender, url, rate, benchmark] of STARTER) {
    const rows = [
      { lender, name: "Standard Home Mortgage (一般購屋房貸)", type: "floating", termYears: 0, maxLtv: 80, rate, benchmark, fee: "TWD 5,000", feeNum: 5000, url, source: "starter", method: "starter" },
    ];
    products.push(...rows);
    lenders.push({ lender, status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.lender.localeCompare(b.lender));
  return { country: "TW", currency: "TWD", lastChecked: nowIso, ...buildSummary(lenders), lenders, products };
}
