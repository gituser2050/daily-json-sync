// Italy (IT) residential mortgage rate scraper
// Plain HTTP: BNL BNP Paribas (most Italian banks publish rates only inside interactive simulators / PDF fogli informativi)
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function cleanHtml(html) {
  return String(html || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

async function fetchHttp(url, timeoutMs = 12000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": UA, "Accept-Language": "it-IT,it;q=0.9,en;q=0.8" },
      redirect: "follow",
      signal: ctrl.signal,
    });
    if (!res.ok) return { ok: false, text: "" };
    return { ok: true, text: cleanHtml(await res.text()) };
  } catch {
    return { ok: false, text: "" };
  } finally {
    clearTimeout(t);
  }
}

function parseEuNum(s) {
  const v = parseFloat(String(s || "").replace(",", "."));
  return Number.isFinite(v) ? v : null;
}
function validRate(v, min = 2.0, max = 7.5) {
  return v !== null && v >= min && v <= max;
}

const IT_STARTER = [
  ["BNL BNP Paribas", "https://bnl.it/it/Individui-e-Famiglie/Mutui", [["20yr Mutuo Spensierato Tasso Fisso", "fixed", 20, 80, 4.20, 4.70]]],
  ["Intesa Sanpaolo", "https://www.intesasanpaolo.com/it/persone-e-famiglie/prodotti/mutui.html", [["20yr Mutuo Domus Tasso Fisso", "fixed", 20, 80, 3.35, 3.65], ["20yr Mutuo Domus Tasso Variabile", "variable", 20, 80, 3.85, 4.15]]],
  ["UniCredit", "https://www.unicredit.it/it/privati/mutui.html", [["20yr Mutuo Sostenibilità Energetica Fisso", "fixed", 20, 80, 3.40, 3.70], ["20yr Mutuo Tasso Variabile", "variable", 20, 80, 3.90, 4.20]]],
  ["BPER Banca", "https://www.bper.it/privati/mutui", [["20yr Mutuo Casa Tasso Fisso", "fixed", 20, 80, 3.45, 3.75], ["20yr Mutuo Casa Tasso Variabile", "variable", 20, 80, 3.95, 4.25]]],
  ["Banco BPM", "https://www.bancobpm.it/privati/mutui/", [["20yr Mutuo Promo Tasso Fisso", "fixed", 20, 80, 3.40, 3.72], ["20yr Mutuo Tasso Variabile", "variable", 20, 80, 3.90, 4.20]]],
  ["Crédit Agricole Italia", "https://www.credit-agricole.it/privati/mutui", [["20yr Mutuo CA Greenback Fisso", "fixed", 20, 80, 3.30, 3.60], ["20yr Mutuo Tasso Variabile", "variable", 20, 80, 3.85, 4.15]]],
  ["ING Italia", "https://www.ing.it/mutuo-arancio.html", [["20yr Mutuo Arancio Tasso Fisso", "fixed", 20, 80, 3.40, 3.68], ["20yr Mutuo Arancio Tasso Variabile", "variable", 20, 80, 3.85, 4.12]]],
  ["Webank", "https://www.webank.it/webankpub/wb/mutuo-casa.html", [["20yr Mutuo Tasso Fisso", "fixed", 20, 80, 3.38, 3.62], ["20yr Mutuo Tasso Variabile", "variable", 20, 80, 3.88, 4.10]]],
  ["Credem", "https://www.credem.it/content/credem/it/privati-e-famiglie/mutui.html", [["20yr Mutuo Tasso Fisso", "fixed", 20, 80, 3.35, 3.68]]],
  ["Banca MPS", "https://www.mps.it/persone/mutui.html", [["20yr Mutuo Mio Acquisto Fisso", "fixed", 20, 80, 3.45, 3.78]]],
  ["Banca Mediolanum", "https://www.bancamediolanum.it/", [["20yr Mutuo Mediolanum Tasso Variabile", "variable", 20, 80, 3.85, 4.15]]],
  ["Banca Sella", "https://www.sella.it/banca-on-line/privati/mutui", [["20yr Mutuo Tasso Fisso", "fixed", 20, 80, 3.45, 3.75]]],
  ["Banco di Desio", "https://www.bancodesio.it/it/privati", [["20yr Mutuo Tasso Fisso", "fixed", 20, 80, 3.48, 3.80]]],
  ["Mediobanca Premier (CheBanca!)", "https://www.mediobancapremier.com/public/prodotti/mutui", [["20yr Mutuo Tasso Fisso", "fixed", 20, 80, 3.42, 3.72]]],
  ["Widiba", "https://www.widiba.it/banca/online/it/prodotti/mutui", [["20yr Mutuo Tasso Fisso", "fixed", 20, 80, 3.40, 3.70]]],
];

export async function scrape() {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const lenders = [];
  const products = [];
  const liveSet = new Set();

  const bnlUrl = "https://bnl.it/it/Individui-e-Famiglie/Mutui";
  const bnl = await fetchHttp(bnlUrl);
  if (bnl.ok) {
    const m = bnl.text.match(/TAN\s+(\d[.,]\d{2})%,\s*TAEG\s+(\d[.,]\d{2})%/i);
    if (m && validRate(parseEuNum(m[1]))) {
      liveSet.add("BNL BNP Paribas");
      const rows = [{ lender: "BNL BNP Paribas", name: "20yr Mutuo Tasso Fisso", type: "fixed", termYears: 20, fixedYears: 20, rate: parseEuNum(m[1]), apr: parseEuNum(m[2]), fee: "€0", feeNum: 0, maxLtv: 80, url: bnlUrl, source: "live" }];
      products.push(...rows);
      lenders.push({ lender: "BNL BNP Paribas", status: "ok", source: "live", scrapeMethod: "http", lastSuccessDate: today, sourceUrl: bnlUrl, productCount: rows.length });
    }
  }

  for (const [lender, url, items] of IT_STARTER) {
    if (liveSet.has(lender)) continue;
    const rows = items.map(([name, type, termYears, maxLtv, rate, apr]) => ({
      lender, name, type, termYears, fixedYears: type === "fixed" ? termYears : 0, rate, apr, fee: "€0", feeNum: 0, maxLtv, url, source: "starter",
    }));
    products.push(...rows);
    lenders.push({ lender, status: "starter", source: "starter", scrapeMethod: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.lender.localeCompare(b.lender));
  return {
    country: "IT",
    currency: "EUR",
    lastChecked: nowIso,
    lenderSummary: { total: lenders.length, live: lenders.filter(l => l.source === "live").length, starter: lenders.filter(l => l.source === "starter").length },
    lenders,
    products,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  scrape().then(d => console.log(JSON.stringify(d, null, 2)));
}
