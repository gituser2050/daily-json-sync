// Greece (GR) residential mortgage rate scraper
// Plain HTTP: Piraeus Bank, Alpha Bank Greece (zero headless needed)
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function cleanHtml(html) {
  return String(html || "").replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/gi, " ").replace(/\s+/g, " ").trim();
}
async function fetchHttp(url, timeoutMs = 12000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers: { "User-Agent": UA, "Accept-Language": "en-GR,en;q=0.9,el;q=0.8" }, redirect: "follow", signal: ctrl.signal });
    if (!res.ok) return { ok: false, text: "" };
    return { ok: true, text: cleanHtml(await res.text()) };
  } catch { return { ok: false, text: "" }; } finally { clearTimeout(t); }
}
function parseNum(s) { const v = parseFloat(String(s || "").replace(",", ".")); return Number.isFinite(v) ? Number(v.toFixed(2)) : null; }
function validRate(v, min = 1.5, max = 7.5) { return v !== null && v >= min && v <= max; }

const GR_STARTER = [
  ["Piraeus Bank", "https://www.piraeusbank.gr/en/individuals/banking-products-and-services/mortgages/fixed-rate-loan", [["Fixed-Rate Mortgage (from)", "fixed", 3, 80, 2.40, 4.30]]],
  ["Alpha Bank Greece", "https://www.alpha.gr/en/retail/daneia/mortgages-and-home-loans/stegastiko-daneio-alpha-proti-katoikia", [["1yr Fixed First Home Mortgage", "fixed", 1, 80, 2.40, 4.50], ["3yr Fixed First Home Mortgage", "fixed", 3, 80, 2.50, 4.50]]],
  ["Eurobank Greece", "https://www.eurobank.gr/en/retail", [["3yr Fixed Mortgage Loan", "fixed", 3, 80, 2.60, 4.35], ["10yr Fixed Mortgage Loan", "fixed", 10, 80, 3.60, 4.45]]],
  ["National Bank of Greece (NBG)", "https://www.nbg.gr/en/individuals/loans", [["3yr Fixed Estia Mortgage", "fixed", 3, 80, 2.50, 4.30], ["10yr Fixed Estia Mortgage", "fixed", 10, 80, 3.55, 4.40]]],
  ["Attica Bank", "https://www.atticabank.gr/", [["3yr Fixed Housing Loan", "fixed", 3, 80, 2.80, 4.50]]],
  ["Optima bank", "https://www.optimabank.gr/", [["3yr Fixed Housing Loan", "fixed", 3, 80, 2.75, 4.45]]],
  ["CrediaBank / Pancreta", "https://www.pancretabank.gr/", [["3yr Fixed Housing Loan", "fixed", 3, 80, 2.85, 4.55]]],
  ["Cooperative Bank of Thessaly", "https://www.bankofthessaly.gr/", [["Variable Housing Loan", "variable", 25, 80, 4.10, 4.45]]],
];

export async function scrape() {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const lenders = [];
  const products = [];
  const liveSet = new Set();

  const uPir = "https://www.piraeusbank.gr/en/individuals/banking-products-and-services/mortgages/fixed-rate-loan";
  const uAlp = "https://www.alpha.gr/en/retail/daneia/mortgages-and-home-loans/stegastiko-daneio-alpha-proti-katoikia";
  const [pir, alp] = await Promise.all([fetchHttp(uPir), fetchHttp(uAlp)]);

  if (pir.ok) {
    const m = pir.text.match(/INTEREST\s+RATE\s+From\s+(\d[.,]\d{2})%/i);
    if (m && validRate(parseNum(m[1]))) {
      liveSet.add("Piraeus Bank");
      const rows = [{ lender: "Piraeus Bank", name: "Fixed-Rate Mortgage Loan (from)", type: "fixed", termYears: 3, fixedYears: 3, rate: parseNum(m[1]), fee: "€0", feeNum: 0, maxLtv: 80, url: uPir, source: "live" }];
      products.push(...rows);
      lenders.push({ lender: "Piraeus Bank", status: "ok", source: "live", scrapeMethod: "http", lastSuccessDate: today, sourceUrl: uPir, productCount: 1 });
    }
  }

  if (alp.ok) {
    const m1 = alp.text.match(/(\d[.,]\d{2})%\s+fixed\s+interest\s+rate\s+for\s+1\s+year/i);
    const m3 = alp.text.match(/(\d[.,]\d{2})%\s+for\s+the\s+first\s+3\s+years/i);
    const mApr = alp.text.match(/APRC\)\s+is\s+(\d[.,]\d{2})%/i);
    const apr = mApr && validRate(parseNum(mApr[1])) ? parseNum(mApr[1]) : undefined;
    const rows = [];
    if (m1 && validRate(parseNum(m1[1]))) rows.push({ lender: "Alpha Bank Greece", name: "1yr Fixed First Home Mortgage", type: "fixed", termYears: 1, fixedYears: 1, rate: parseNum(m1[1]), apr, fee: "€0", feeNum: 0, maxLtv: 80, url: uAlp, source: "live" });
    if (m3 && validRate(parseNum(m3[1]))) rows.push({ lender: "Alpha Bank Greece", name: "3yr Fixed First Home Mortgage", type: "fixed", termYears: 3, fixedYears: 3, rate: parseNum(m3[1]), apr, fee: "€0", feeNum: 0, maxLtv: 80, url: uAlp, source: "live" });
    if (rows.length) {
      liveSet.add("Alpha Bank Greece");
      products.push(...rows);
      lenders.push({ lender: "Alpha Bank Greece", status: "ok", source: "live", scrapeMethod: "http", lastSuccessDate: today, sourceUrl: uAlp, productCount: rows.length });
    }
  }

  for (const [lender, url, items] of GR_STARTER) {
    if (liveSet.has(lender)) continue;
    const rows = items.map(([name, type, termYears, maxLtv, rate, apr]) => ({ lender, name, type, termYears, fixedYears: type === "fixed" ? termYears : 0, rate, apr, fee: "€0", feeNum: 0, maxLtv, url, source: "starter" }));
    products.push(...rows);
    lenders.push({ lender, status: "starter", source: "starter", scrapeMethod: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.lender.localeCompare(b.lender));
  return {
    country: "GR", currency: "EUR", lastChecked: nowIso,
    lenderSummary: { total: lenders.length, live: lenders.filter(l => l.source === "live").length, starter: lenders.filter(l => l.source === "starter").length },
    lenders, products,
  };
}
if (import.meta.url === `file://${process.argv[1]}`) { scrape().then(d => console.log(JSON.stringify(d, null, 2))); }
