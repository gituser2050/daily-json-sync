// Austria (AT) residential mortgage rate scraper
// Plain HTTP: bank99 (Austrian banks price Wohnkredite via advisors/calculators)
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function cleanHtml(html) {
  return String(html || "").replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/gi, " ").replace(/\s+/g, " ").trim();
}
async function fetchHttp(url, timeoutMs = 12000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers: { "User-Agent": UA, "Accept-Language": "de-AT,de;q=0.9,en;q=0.8" }, redirect: "follow", signal: ctrl.signal });
    if (!res.ok) return { ok: false, text: "" };
    return { ok: true, text: cleanHtml(await res.text()) };
  } catch { return { ok: false, text: "" }; } finally { clearTimeout(t); }
}
function parseNum(s) { const v = parseFloat(String(s || "").replace(",", ".")); return Number.isFinite(v) ? Number(v.toFixed(2)) : null; }
function validRate(v, min = 2.0, max = 7.5) { return v !== null && v >= min && v <= max; }

const AT_STARTER = [
  ["Erste Bank und Sparkassen", "https://www.sparkasse.at/erstebank/privatkunden/wohnen-finanzieren", [["15yr Fixed Wohnkredit", "fixed", 15, 80, 3.65, 3.95], ["Variable Wohnkredit (3M Euribor)", "variable", 20, 80, 4.15, 4.45]]],
  ["Raiffeisen Bank Austria", "https://www.raiffeisen.at/noew/rlb/de/privatkunden/kredit-finanzierung/wohnfinanzierung/wohnkredit.html", [["15yr Fixed Wohnkredit", "fixed", 15, 80, 3.70, 4.00]]],
  ["Bank Austria (UniCredit)", "https://www.bankaustria.at/privatkunden-kredite-und-finanzierung.jsp", [["15yr Fixed Wohnkredit", "fixed", 15, 80, 3.68, 3.98]]],
  ["BAWAG", "https://www.bawag.at/bawag/privatkunden/finanzieren/wohnkredit", [["15yr Fixed Wohnkredit", "fixed", 15, 80, 3.75, 4.05]]],
  ["Volksbank Wien", "https://www.volksbankwien.at/privatkunden/wohnen-finanzieren", [["15yr Fixed Wohnkredit", "fixed", 15, 80, 3.72, 4.02]]],
  ["bank99", "https://bank99.at/wohnfinanzierung/wohnkredit99", [["Variable Wohnkredit99 (3M Euribor)", "variable", 20, 80, 4.91, 5.20]]],
  ["Oberbank", "https://www.oberbank.at/privatkunden/finanzieren", [["15yr Fixed Wohnkredit", "fixed", 15, 80, 3.65, 3.95]]],
  ["HYPO NOE", "https://www.hyponoe.at/privatkunden/finanzieren", [["15yr Fixed Wohnkredit", "fixed", 15, 80, 3.68, 3.98]]],
  ["s Bausparkasse", "https://www.sbausparkasse.at/de/finanzieren", [["20yr Fixed Bauspardarlehen", "fixed", 20, 80, 3.85, 4.15]]],
  ["Wüstenrot Österreich", "https://www.wuestenrot.at/de/finanzieren.html", [["20yr Fixed Bauspardarlehen", "fixed", 20, 80, 3.90, 4.20]]],
  ["Raiffeisen Bausparkasse", "https://www.bausparen.at/de/finanzieren.html", [["20yr Fixed Bauspardarlehen", "fixed", 20, 80, 3.85, 4.15]]],
  ["start:bausparkasse", "https://www.startbausparkasse.at/finanzieren/", [["20yr Fixed Bauspardarlehen", "fixed", 20, 80, 3.88, 4.18]]],
];

export async function scrape() {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const lenders = [];
  const products = [];
  const liveSet = new Set();

  const u99 = "https://bank99.at/wohnfinanzierung/wohnkredit99";
  const b99 = await fetchHttp(u99);
  if (b99.ok) {
    const m = b99.text.match(/Sollzinssatz\s+variabel:\s*(\d[.,]\d{2})\s*%/i);
    if (m && validRate(parseNum(m[1]))) {
      liveSet.add("bank99");
      const rows = [{ lender: "bank99", name: "Variable Wohnkredit99 (3M Euribor)", type: "variable", termYears: 20, fixedYears: 0, rate: parseNum(m[1]), fee: "€0", feeNum: 0, maxLtv: 80, url: u99, source: "live" }];
      products.push(...rows);
      lenders.push({ lender: "bank99", status: "ok", source: "live", scrapeMethod: "http", lastSuccessDate: today, sourceUrl: u99, productCount: 1 });
    }
  }

  for (const [lender, url, items] of AT_STARTER) {
    if (liveSet.has(lender)) continue;
    const rows = items.map(([name, type, termYears, maxLtv, rate, apr]) => ({ lender, name, type, termYears, fixedYears: type === "fixed" ? termYears : 0, rate, apr, fee: "€0", feeNum: 0, maxLtv, url, source: "starter" }));
    products.push(...rows);
    lenders.push({ lender, status: "starter", source: "starter", scrapeMethod: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.lender.localeCompare(b.lender));
  return {
    country: "AT", currency: "EUR", lastChecked: nowIso,
    lenderSummary: { total: lenders.length, live: lenders.filter(l => l.source === "live").length, starter: lenders.filter(l => l.source === "starter").length },
    lenders, products,
  };
}
if (import.meta.url === `file://${process.argv[1]}`) { scrape().then(d => console.log(JSON.stringify(d, null, 2))); }
