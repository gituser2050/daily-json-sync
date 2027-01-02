// Luxembourg (LU) residential mortgage rate scraper
// Plain HTTP: Spuerkeess (BCEE)
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function cleanHtml(html) {
  return String(html || "").replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/gi, " ").replace(/\s+/g, " ").trim();
}
async function fetchHttp(url, timeoutMs = 12000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers: { "User-Agent": UA, "Accept-Language": "fr-LU,fr;q=0.9,de-LU;q=0.8" }, redirect: "follow", signal: ctrl.signal });
    if (!res.ok) return { ok: false, text: "" };
    return { ok: true, text: cleanHtml(await res.text()) };
  } catch { return { ok: false, text: "" }; } finally { clearTimeout(t); }
}
function parseNum(s) { const v = parseFloat(String(s || "").replace(",", ".")); return Number.isFinite(v) ? Number(v.toFixed(2)) : null; }
function validRate(v, min = 2.0, max = 7.5) { return v !== null && v >= min && v <= max; }

const LU_STARTER = [
  ["Spuerkeess (BCEE)", "https://www.spuerkeess.lu/fr/particuliers/financer/pret-au-logement/", [["25yr Prêt Logement Taux Fixe", "fixed", 25, 80, 4.00, 4.12]]],
  ["BGL BNP Paribas", "https://www.bgl.lu/fr/particuliers/prets-et-credits.html", [["25yr Prêt Immobilier Taux Fixe", "fixed", 25, 80, 3.85, 4.10], ["Prêt Immobilier Taux Variable", "variable", 25, 80, 4.25, 4.45]]],
  ["BIL (Banque Internationale à Luxembourg)", "https://www.bil.com/fr/particuliers/financements/pret-immobilier/Pages/index.aspx", [["25yr Prêt Immobilier Taux Fixe", "fixed", 25, 80, 3.90, 4.15]]],
  ["Banque Raiffeisen Luxembourg", "https://www.raiffeisen.lu/fr/faq-pret-immobilier", [["25yr Prêt Immobilier Taux Fixe", "fixed", 25, 80, 3.85, 4.12]]],
  ["ING Luxembourg", "https://www.ing.lu/webing/content/siteing/fr/Individuals/our-products/loans/home-loan.html", [["25yr Prêt Logement Taux Fixe", "fixed", 25, 80, 3.95, 4.20]]],
  ["Banque BCP Luxembourg", "https://www.banquebcp.lu/", [["25yr Prêt Immobilier Taux Fixe", "fixed", 25, 80, 3.95, 4.22]]],
  ["BHW Bausparkasse Luxembourg", "https://www.bhw.lu/", [["20yr Bauspar Prêt Immobilier", "fixed", 20, 80, 3.80, 4.05]]],
  ["Wüstenrot Luxembourg", "https://www.wuestenrot.lu/", [["20yr Bauspar Prêt Immobilier", "fixed", 20, 80, 3.85, 4.10]]],
];

export async function scrape() {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const lenders = [];
  const products = [];
  const liveSet = new Set();

  const uSp = "https://www.spuerkeess.lu/fr/particuliers/financer/pret-au-logement/";
  const sp = await fetchHttp(uSp);
  if (sp.ok) {
    const mRate = sp.text.match(/Taux\s+nominal\s+(\d[.,]\d{2})\s*%/i);
    const mTaeg = sp.text.match(/TAEG[\s\S]{0,60}?(\d[.,]\d{2})\s*%/i);
    if (mRate && validRate(parseNum(mRate[1]))) {
      liveSet.add("Spuerkeess (BCEE)");
      const apr = mTaeg && validRate(parseNum(mTaeg[1])) ? parseNum(mTaeg[1]) : undefined;
      const rows = [{ lender: "Spuerkeess (BCEE)", name: "25yr Prêt Logement Taux Fixe", type: "fixed", termYears: 25, fixedYears: 25, rate: parseNum(mRate[1]), apr, fee: "€0", feeNum: 0, maxLtv: 80, url: uSp, source: "live" }];
      products.push(...rows);
      lenders.push({ lender: "Spuerkeess (BCEE)", status: "ok", source: "live", scrapeMethod: "http", lastSuccessDate: today, sourceUrl: uSp, productCount: 1 });
    }
  }

  for (const [lender, url, items] of LU_STARTER) {
    if (liveSet.has(lender)) continue;
    const rows = items.map(([name, type, termYears, maxLtv, rate, apr]) => ({ lender, name, type, termYears, fixedYears: type === "fixed" ? termYears : 0, rate, apr, fee: "€0", feeNum: 0, maxLtv, url, source: "starter" }));
    products.push(...rows);
    lenders.push({ lender, status: "starter", source: "starter", scrapeMethod: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.lender.localeCompare(b.lender));
  return {
    country: "LU", currency: "EUR", lastChecked: nowIso,
    lenderSummary: { total: lenders.length, live: lenders.filter(l => l.source === "live").length, starter: lenders.filter(l => l.source === "starter").length },
    lenders, products,
  };
}
if (import.meta.url === `file://${process.argv[1]}`) { scrape().then(d => console.log(JSON.stringify(d, null, 2))); }
