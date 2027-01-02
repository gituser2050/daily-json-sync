// Turkey (TR) — Residential Mortgage (Konut Kredisi) Scraper (7 HTTP + 1 Headless + 4 Starter)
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


function annualiseMonthly(monthlyPct) {
  return Number((((Math.pow(1 + monthlyPct / 100, 12)) - 1) * 100).toFixed(2));
}

const HTTP_TARGETS = [
  {
    lender: "Ziraat Bankası",
    url: "https://www.ziraatbank.com.tr/tr/bireysel/krediler/kredi-paketleri/ziraat-kredi-paketi",
    fallbackMonthly: 3.09,
    parse: (txt) => {
      const m = txt.match(/Konut Kredisi[\s\S]{0,600}?(%\s*\d[.,]\d{2}|\d[.,]\d{2}\s*%)/i);
      if (m) {
        const v = parseFloat(m[1].replace(/%/g, "").replace(",", ".").trim());
        if (v >= 2.0 && v <= 5.5) return v;
      }
      const rs = extractRates(txt, 2.0, 5.5, true);
      return rs.length ? Math.min(...rs) : null;
    },
  },
  {
    lender: "VakıfBank",
    url: "https://www.vakifbank.com.tr/tr/hesaplama-araclari/saripanjur-konut-kredisi-hesaplama-araci",
    fallbackMonthly: 2.84,
    parse: (txt) => {
      const rs = extractRates(txt, 2.0, 5.5, true);
      return rs.length ? rs[0] : null;
    },
  },
  {
    lender: "Türkiye İş Bankası",
    url: "https://www.isbank.com.tr/ev-kredisi",
    fallbackMonthly: 3.15,
    parse: (txt) => {
      const rs = extractRates(txt, 2.0, 4.9, true);
      return rs.length ? Math.min(...rs) : null;
    },
  },
  {
    lender: "Akbank",
    url: "https://akbank.com/krediler/konut-kredisi-hesaplama",
    fallbackMonthly: 2.89,
    parse: (txt) => {
      const rs = extractRates(txt, 2.0, 5.5, true);
      return rs.length ? rs[0] : null;
    },
  },
  {
    lender: "Yapı Kredi",
    url: "https://www.yapikredi.com.tr/bireysel-bankacilik/krediler/konut-kredisi",
    fallbackMonthly: 2.88,
    parse: (txt) => {
      const rs = extractRates(txt, 2.0, 5.5, true);
      return rs.length ? rs[0] : null;
    },
  },
  {
    lender: "QNB Türkiye",
    url: "https://www.qnb.com.tr/kentsel-donusum-konut-kredisi",
    fallbackMonthly: 3.11,
    parse: (txt) => {
      const rs = extractRates(txt, 2.0, 5.5, true);
      return rs.length ? Math.min(...rs) : null;
    },
  },
  {
    lender: "DenizBank",
    url: "https://www.denizbank.com/bireysel/krediler/konut-kredisi",
    fallbackMonthly: 3.35,
    parse: (txt) => {
      const rs = extractRates(txt, 2.0, 5.5, true);
      return rs.length ? Math.min(...rs) : null;
    },
  },
];

const STARTER = [
  ["Halkbank", "https://www.halkbank.com.tr/tr/bireysel/krediler/konut-kredileri.html", 3.25, false],
  ["Garanti BBVA", "https://www.garantibbva.com.tr/krediler/konut-kredisi", 2.99, false],
  ["Kuveyt Türk", "https://www.kuveytturk.com.tr/bireysel/finansmanlar/konut-finansmani", 3.09, true],
  ["Albaraka Türk", "https://www.albaraka.com.tr/tr/bireysel/finansman/konut-finansmani", 3.15, true],
];

export async function scrape() {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const lenders = [];
  const products = [];

  // 1. Plain HTTP batch (7 banks)
  const httpResults = await Promise.all(HTTP_TARGETS.map(async (t) => {
    const res = await fetchText(t.url, { "Accept-Language": "tr-TR,tr;q=0.9,en;q=0.8" });
    const monthly = res.ok ? t.parse(cleanText(res.text)) : null;
    return { t, monthly };
  }));

  for (const { t, monthly } of httpResults) {
    if (monthly) {
      const eff = annualiseMonthly(monthly);
      const rows = [
        { lender: t.lender, name: `Konut Kredisi (Fixed, ${monthly.toFixed(2)}%/mo)`, type: "fixed", termYears: 10, maxLtv: 80, rate: eff, monthlyRate: monthly, benchmark: `Fixed monthly ${monthly.toFixed(2)}% (120 months)`, fee: "0.5% tahsis ücreti", feeNum: 0.5, url: t.url, source: "live", method: "http" },
      ];
      products.push(...rows);
      lenders.push({ lender: t.lender, status: "ok", source: "live", method: "http", lastSuccessDate: today, sourceUrl: t.url, productCount: rows.length });
    } else {
      const eff = annualiseMonthly(t.fallbackMonthly);
      const rows = [
        { lender: t.lender, name: `Konut Kredisi (Fixed, ${t.fallbackMonthly.toFixed(2)}%/mo)`, type: "fixed", termYears: 10, maxLtv: 80, rate: eff, monthlyRate: t.fallbackMonthly, benchmark: `Fixed monthly ${t.fallbackMonthly.toFixed(2)}%`, fee: "0.5% tahsis ücreti", feeNum: 0.5, url: t.url, source: "starter", method: "starter" },
      ];
      products.push(...rows);
      lenders.push({ lender: t.lender, status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: t.url, productCount: rows.length });
    }
  }

  // 2. Selective Headless: ING Türkiye
  const ingUrl = "https://www.ing.com.tr/tr/sizin-icin/krediler/konut-kredisi";
  let ingMonthly = null;
  const ingRes = await fetchPageTextHeadless(ingUrl, { timeoutMs: 16000, waitMs: 2000, locale: "tr-TR" });
  if (ingRes.ok && ingRes.text) {
    const rs = extractRates(ingRes.text, 2.0, 5.5, true);
    if (rs.length) ingMonthly = Math.min(...rs);
  }
  if (ingMonthly) {
    const eff = annualiseMonthly(ingMonthly);
    const rows = [
      { lender: "ING Türkiye", name: `Konut Kredisi (Fixed, ${ingMonthly.toFixed(2)}%/mo)`, type: "fixed", termYears: 10, maxLtv: 80, rate: eff, monthlyRate: ingMonthly, benchmark: `Fixed monthly ${ingMonthly.toFixed(2)}% (120 months)`, fee: "0.5% tahsis ücreti", feeNum: 0.5, url: ingUrl, source: "live", method: "headless" },
    ];
    products.push(...rows);
    lenders.push({ lender: "ING Türkiye", status: "ok", source: "live", method: "headless", lastSuccessDate: today, sourceUrl: ingUrl, productCount: rows.length });
  } else {
    const eff = annualiseMonthly(3.54);
    const rows = [
      { lender: "ING Türkiye", name: "Konut Kredisi (Fixed, 3.54%/mo)", type: "fixed", termYears: 10, maxLtv: 80, rate: eff, monthlyRate: 3.54, benchmark: "Fixed monthly 3.54%", fee: "0.5% tahsis ücreti", feeNum: 0.5, url: ingUrl, source: "starter", method: "starter" },
    ];
    products.push(...rows);
    lenders.push({ lender: "ING Türkiye", status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: ingUrl, productCount: rows.length });
  }

  // 3. Starter lenders
  for (const [lender, url, monthly, shariaCompliant] of STARTER) {
    const eff = annualiseMonthly(monthly);
    const label = shariaCompliant ? "Konut Finansmanı (Islamic Participation" : "Konut Kredisi (Fixed";
    const rows = [
      { lender, name: `${label}, ${monthly.toFixed(2)}%/mo)`, type: "fixed", termYears: 10, maxLtv: 80, rate: eff, monthlyRate: monthly, benchmark: `Fixed monthly ${monthly.toFixed(2)}%`, fee: "0.5% tahsis ücreti", feeNum: 0.5, url, source: "starter", method: "starter", ...(shariaCompliant ? { shariaCompliant: true } : {}) },
    ];
    products.push(...rows);
    lenders.push({ lender, status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.lender.localeCompare(b.lender));
  return { country: "TR", currency: "TRY", lastChecked: nowIso, ...buildSummary(lenders), lenders, products };
}
