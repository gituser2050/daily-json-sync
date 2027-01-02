// Indonesia (ID) — Residential Mortgage (KPR) Scraper (1 HTTP + 1 Headless + 9 Starter)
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
  ["Bank Central Asia (BCA)", "https://www.bca.co.id/id/Individu/produk/pinjaman/KPR", 5.95, 9.50, false],
  ["Bank Rakyat Indonesia (BRI)", "https://bri.co.id/suku-bunga-dasar-kredit", 5.50, 9.25, false],
  ["Bank Tabungan Negara (BTN)", "https://www.btn.co.id/id/Conventional/Product-Links/Produk-BTN/Kredit-Konsumer/KPR-BTN-Platinum", 5.99, 9.75, false],
  ["CIMB Niaga", "https://www.cimbniaga.co.id/id/tentang-kami/berita/suku-bunga-dasar-kredit", 5.88, 9.50, false],
  ["Bank Danamon", "https://www.danamon.co.id/id/Personal/Pinjaman/KPR", 6.25, 9.80, false],
  ["Bank Permata", "https://www.permatabank.com/id/kpr-retail/permatakpr", 6.15, 9.75, false],
  ["OCBC Indonesia", "https://www.ocbc.id/id/individu/pinjaman/kpr-easy-start", 6.00, 9.50, false],
  ["Bank Syariah Indonesia (BSI)", "https://www.bankbsi.co.id/produk&layanan/produk/bsi-griya-hasanah", 6.50, 9.25, true],
  ["Maybank Indonesia", "https://www.maybank.co.id/individual/loan/kpr", 6.10, 9.60, false],
];

export async function scrape() {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const lenders = [];
  const products = [];

  // 1. Plain HTTP: Bank Mandiri SBDK
  {
    const url = "https://www.bankmandiri.co.id/suku-bunga-dasar-kredit";
    const res = await fetchText(url, { "Accept-Language": "id-ID,id;q=0.9" });
    const rates = res.ok ? extractRates(cleanText(res.text), 6.0, 13.5, true) : [];
    const sbdk = rates.find(r => r >= 7.0 && r <= 12.5);
    if (sbdk) {
      const rows = [
        { lender: "Bank Mandiri", name: "KPR Floating (Published SBDK Prime Lending Rate)", type: "floating", termYears: 0, maxLtv: 85, rate: sbdk, benchmark: `Published SBDK ${sbdk.toFixed(2)}%`, fee: "1% provisi", feeNum: 1, url, source: "live", method: "http" },
      ];
      products.push(...rows);
      lenders.push({ lender: "Bank Mandiri", status: "ok", source: "live", method: "http", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
    } else {
      const rows = [{ lender: "Bank Mandiri", name: "KPR Floating (SBDK)", type: "floating", termYears: 0, maxLtv: 85, rate: 8.75, benchmark: "SBDK KPR", fee: "1% provisi", feeNum: 1, url, source: "starter", method: "starter" }];
      products.push(...rows);
      lenders.push({ lender: "Bank Mandiri", status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
    }
  }

  // 2. Selective Headless: Bank Negara Indonesia (BNI) SBDK KPR/KPA
  {
    const url = "https://www.bni.co.id/id-id/beranda/suku-bunga-dasar-kredit";
    const hl = await fetchPageTextHeadless(url, { timeoutMs: 16000, waitMs: 2500, locale: "id-ID" });
    let kprRate = null;
    if (hl.ok && hl.text) {
      const m = hl.text.match(/Suku Bunga Dasar Kredit \(SBDK\)[^\n]*?(\d{1,2},\d{2})\s+(\d{1,2},\d{2})\s+(\d{1,2},\d{2})\s+(\d{1,2},\d{2})\s+(\d{1,2},\d{2})\s+(\d{1,2},\d{2})/i);
      if (m) {
        const v = parseFloat(m[6].replace(",", "."));
        if (v >= 5.0 && v <= 14.0) kprRate = v;
      }
    }
    if (kprRate) {
      const rows = [
        { lender: "Bank Negara Indonesia (BNI)", name: "BNI Griya Floating (Published SBDK KPR/KPA)", type: "floating", termYears: 0, maxLtv: 85, rate: Number(kprRate.toFixed(2)), benchmark: `Published SBDK KPR/KPA ${kprRate.toFixed(2)}%`, fee: "1% provisi", feeNum: 1, url, source: "live", method: "headless" },
      ];
      products.push(...rows);
      lenders.push({ lender: "Bank Negara Indonesia (BNI)", status: "ok", source: "live", method: "headless", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
    } else {
      const rows = [{ lender: "Bank Negara Indonesia (BNI)", name: "BNI Griya Floating (SBDK)", type: "floating", termYears: 0, maxLtv: 85, rate: 8.75, benchmark: "SBDK KPR/KPA", fee: "1% provisi", feeNum: 1, url, source: "starter", method: "starter" }];
      products.push(...rows);
      lenders.push({ lender: "Bank Negara Indonesia (BNI)", status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
    }
  }

  for (const [lender, url, fixed3, sbdk, islamic] of STARTER) {
    const rows = [
      { lender, name: islamic ? "KPR Syariah (Fixed Margin 3yr)" : "KPR Fixed 3 Tahun", type: "fixed", termYears: 3, maxLtv: 85, rate: fixed3, benchmark: "3yr fixed promo", fee: "1% provisi", feeNum: 1, url, source: "starter", method: "starter", ...(islamic ? { shariaCompliant: true } : {}) },
      { lender, name: islamic ? "KPR Syariah (Floating / Tiered)" : "KPR Floating (SBDK)", type: "floating", termYears: 0, maxLtv: 85, rate: sbdk, benchmark: "SBDK KPR", fee: "1% provisi", feeNum: 1, url, source: "starter", method: "starter", ...(islamic ? { shariaCompliant: true } : {}) },
    ];
    products.push(...rows);
    lenders.push({ lender, status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.lender.localeCompare(b.lender));
  return { country: "ID", currency: "IDR", lastChecked: nowIso, ...buildSummary(lenders), lenders, products };
}
