// Cyprus (CY) residential mortgage rate scraper
// Plain HTTP: Ancoria Bank (other Cypriot banks publish rates inside PDFs)
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function cleanHtml(html) {
  return String(html || "").replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/gi, " ").replace(/\s+/g, " ").trim();
}
async function fetchHttp(url, timeoutMs = 12000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers: { "User-Agent": UA, "Accept-Language": "el-CY,el;q=0.9,en;q=0.8" }, redirect: "follow", signal: ctrl.signal });
    if (!res.ok) return { ok: false, text: "" };
    return { ok: true, text: cleanHtml(await res.text()) };
  } catch { return { ok: false, text: "" }; } finally { clearTimeout(t); }
}
function parseNum(s) { const v = parseFloat(String(s || "").replace(",", ".")); return Number.isFinite(v) ? Number(v.toFixed(2)) : null; }
function validRate(v, min = 2.0, max = 7.5) { return v !== null && v >= min && v <= max; }

const CY_STARTER = [
  ["Bank of Cyprus", "https://www.bankofcyprus.com/en-gb/Personal/loans/housing-loans/", [["3yr Fixed Housing Loan", "fixed", 3, 80, 3.10, 3.85], ["Variable Housing Loan (ECB + margin)", "variable", 30, 80, 3.95, 4.20]]],
  ["Hellenic Bank (Eurobank Group)", "https://www.hellenicbank.com/en/personal/loans/housing-loans", [["3yr Fixed Housing Loan", "fixed", 3, 80, 3.15, 3.90], ["Variable Housing Loan", "variable", 30, 80, 4.00, 4.25]]],
  ["Eurobank Cyprus", "https://www.eurobank.com.cy/en-us/retail/loans/housing-loans", [["Variable Housing Loan", "variable", 30, 80, 3.95, 4.20]]],
  ["Alpha Bank Cyprus", "https://www.alphabank.com.cy/en/individuals/loans/housing-loans", [["3yr Fixed Housing Loan", "fixed", 3, 80, 3.25, 4.00]]],
  ["AstroBank", "https://www.astrobank.com/personal/loans/housing-loans/", [["Variable Housing Loan", "variable", 30, 80, 4.10, 4.35]]],
  ["Ancoria Bank", "https://ancoriabank.com/el/personal-banking/housing-loans/first-residence-loan", [["First Residence Variable Housing Loan (3M Euribor)", "variable", 35, 80, 4.20, 4.28]]],
  ["Housing Finance Corporation (HFC)", "https://www.hfc.com.cy/", [["Variable Housing Loan", "variable", 30, 80, 3.80, 4.05]]],
];

export async function scrape() {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const lenders = [];
  const products = [];
  const liveSet = new Set();

  const uAnc = "https://ancoriabank.com/el/personal-banking/housing-loans/first-residence-loan";
  const anc = await fetchHttp(uAnc);
  if (anc.ok) {
    const mRate = anc.text.match(/ΕΠΙΤΟΚΙΟ\s+(\d[.,]\d{2,3})%/i);
    const mApr = anc.text.match(/ΣΕΠΕ\s+(\d[.,]\d{2,3})%/i);
    if (mRate && validRate(parseNum(mRate[1]))) {
      liveSet.add("Ancoria Bank");
      const apr = mApr && validRate(parseNum(mApr[1])) ? parseNum(mApr[1]) : undefined;
      const rows = [{ lender: "Ancoria Bank", name: "First Residence Variable Housing Loan (3M Euribor)", type: "variable", termYears: 35, fixedYears: 0, rate: parseNum(mRate[1]), apr, fee: "€0", feeNum: 0, maxLtv: 80, url: uAnc, source: "live" }];
      products.push(...rows);
      lenders.push({ lender: "Ancoria Bank", status: "ok", source: "live", scrapeMethod: "http", lastSuccessDate: today, sourceUrl: uAnc, productCount: 1 });
    }
  }

  for (const [lender, url, items] of CY_STARTER) {
    if (liveSet.has(lender)) continue;
    const rows = items.map(([name, type, termYears, maxLtv, rate, apr]) => ({ lender, name, type, termYears, fixedYears: type === "fixed" ? termYears : 0, rate, apr, fee: "€0", feeNum: 0, maxLtv, url, source: "starter" }));
    products.push(...rows);
    lenders.push({ lender, status: "starter", source: "starter", scrapeMethod: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.lender.localeCompare(b.lender));
  return {
    country: "CY", currency: "EUR", lastChecked: nowIso,
    lenderSummary: { total: lenders.length, live: lenders.filter(l => l.source === "live").length, starter: lenders.filter(l => l.source === "starter").length },
    lenders, products,
  };
}
if (import.meta.url === `file://${process.argv[1]}`) { scrape().then(d => console.log(JSON.stringify(d, null, 2))); }
