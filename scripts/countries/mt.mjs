// Malta (MT) residential mortgage rate scraper
// Plain HTTP: HSBC Bank Malta
// Selective headless Chrome: APS Bank
import { fetchPageTextHeadless, closeBrowser } from "../browser-helper.mjs";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function cleanHtml(html) {
  return String(html || "").replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/gi, " ").replace(/\s+/g, " ").trim();
}
async function fetchHttp(url, timeoutMs = 12000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers: { "User-Agent": UA, "Accept-Language": "en-MT,en;q=0.9" }, redirect: "follow", signal: ctrl.signal });
    if (!res.ok) return { ok: false, text: "" };
    return { ok: true, text: cleanHtml(await res.text()) };
  } catch { return { ok: false, text: "" }; } finally { clearTimeout(t); }
}
function parseNum(s) { const v = parseFloat(String(s || "").replace(",", ".")); return Number.isFinite(v) ? Number(v.toFixed(2)) : null; }
function validRate(v, min = 1.5, max = 7.0) { return v !== null && v >= min && v <= max; }

const MT_STARTER = [
  ["Bank of Valletta (BOV)", "https://www.bov.com/personal/home-loans", [["First-Time Buyer Variable Home Loan", "variable", 30, 90, 2.95, 3.05], ["Standard Variable Home Loan", "variable", 30, 80, 3.45, 3.55]]],
  ["HSBC Bank Malta", "https://www.hsbc.com.mt/home-loans/products/", [["Classic Home Loan Variable", "variable", 30, 90, 2.85, 2.90], ["Buy-to-Let Variable Home Loan", "variable", 25, 75, 3.50, 3.60]]],
  ["APS Bank", "https://www.apsbank.com.mt/personal/borrowing/home-loans/", [["5yr Fixed Home Loan", "fixed", 5, 90, 2.45, 2.81], ["Standard Variable Home Loan", "variable", 35, 90, 2.90, 2.81]]],
  ["BNF Bank", "https://www.bnf.bank/", [["First-Time Buyer Home Loan", "variable", 30, 90, 3.10, 3.20]]],
  ["MeDirect Bank Malta", "https://www.medirect.com.mt/home-loans/", [["3yr Fixed Home Loan", "fixed", 3, 90, 2.85, 3.15], ["Variable Home Loan", "variable", 30, 90, 3.25, 3.35]]],
  ["Lombard Bank Malta", "https://www.lombardmalta.com/en/home-loans", [["Variable Home Loan", "variable", 30, 80, 3.40, 3.50]]],
  ["FCM Bank", "https://www.fcmbank.com.mt/", [["Variable Home Loan", "variable", 30, 80, 3.50, 3.60]]],
];

export async function scrape() {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const lenders = [];
  const products = [];
  const liveSet = new Set();

  const uHsbc = "https://www.hsbc.com.mt/home-loans/products/";
  const hsbc = await fetchHttp(uHsbc);
  if (hsbc.ok) {
    const matches = [...hsbc.text.matchAll(/Variable\s+interest\s+rate\s+(\d[.,]\d{2})%\s*pa\s+Overall\s+cost\s*\(APRC\)\s*(\d[.,]\d{1,2})%\s*pa/gi)];
    const names = ["Classic Home Loan (Variable)", "Standard / BTL Home Loan (Variable)", "Non-Resident / Equity Release (Variable)"];
    const ltvs = [90, 75, 70];
    const rows = [];
    matches.slice(0, 3).forEach((m, i) => {
      const r = parseNum(m[1]), a = parseNum(m[2]);
      if (validRate(r)) rows.push({ lender: "HSBC Bank Malta", name: names[i], type: "variable", termYears: 30, fixedYears: 0, rate: r, apr: validRate(a) ? a : undefined, fee: "€0", feeNum: 0, maxLtv: ltvs[i], url: uHsbc, source: "live" });
    });
    if (rows.length) {
      liveSet.add("HSBC Bank Malta");
      products.push(...rows);
      lenders.push({ lender: "HSBC Bank Malta", status: "ok", source: "live", scrapeMethod: "http", lastSuccessDate: today, sourceUrl: uHsbc, productCount: rows.length });
    }
  }

  const uAps = "https://www.apsbank.com.mt/personal/borrowing/home-loans/";
  const aps = await fetchPageTextHeadless(uAps, { timeoutMs: 22000, waitMs: 2500, locale: "en-MT" });
  if (aps.ok) {
    const mFix = aps.text.match(/fixed\s+borrowing\s+interest\s+rate\s+of\s+(\d[.,]\d{2})%/i);
    const mVar = aps.text.match(/variable\s+borrowing\s+interest\s+rate\s+of\s+(\d[.,]\d{2})%/i);
    const mApr = aps.text.match(/APRC\)\s+will\s+be\s+(\d[.,]\d{2})%/i);
    const apr = mApr && validRate(parseNum(mApr[1])) ? parseNum(mApr[1]) : undefined;
    const rows = [];
    if (mFix && validRate(parseNum(mFix[1]))) rows.push({ lender: "APS Bank", name: "5yr Fixed Home Loan", type: "fixed", termYears: 5, fixedYears: 5, rate: parseNum(mFix[1]), apr, fee: "€0", feeNum: 0, maxLtv: 90, url: uAps, source: "live" });
    if (mVar && validRate(parseNum(mVar[1]))) rows.push({ lender: "APS Bank", name: "Variable Home Loan (Follow-on)", type: "variable", termYears: 35, fixedYears: 0, rate: parseNum(mVar[1]), apr, fee: "€0", feeNum: 0, maxLtv: 90, url: uAps, source: "live" });
    if (rows.length) {
      liveSet.add("APS Bank");
      products.push(...rows);
      lenders.push({ lender: "APS Bank", status: "ok", source: "live", scrapeMethod: "headless", lastSuccessDate: today, sourceUrl: uAps, productCount: rows.length });
    }
  }

  for (const [lender, url, items] of MT_STARTER) {
    if (liveSet.has(lender)) continue;
    const rows = items.map(([name, type, termYears, maxLtv, rate, apr]) => ({ lender, name, type, termYears, fixedYears: type === "fixed" ? termYears : 0, rate, apr, fee: "€0", feeNum: 0, maxLtv, url, source: "starter" }));
    products.push(...rows);
    lenders.push({ lender, status: "starter", source: "starter", scrapeMethod: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.lender.localeCompare(b.lender));
  return {
    country: "MT", currency: "EUR", lastChecked: nowIso,
    lenderSummary: { total: lenders.length, live: lenders.filter(l => l.source === "live").length, starter: lenders.filter(l => l.source === "starter").length },
    lenders, products,
  };
}
if (import.meta.url === `file://${process.argv[1]}`) { scrape().then(d => console.log(JSON.stringify(d, null, 2))).finally(() => closeBrowser()); }
