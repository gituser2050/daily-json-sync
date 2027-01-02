// Switzerland (CH) residential mortgage rate scraper (CHF)
// Plain HTTP (8 live): ZKB, Migros Bank, PostFinance, SGKB, BCGE, Valiant Bank, LUKB, Bank Cler
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function cleanHtml(html) {
  return String(html || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/&shy;/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}

async function fetchHttp(url, lang = "de-CH,de;q=0.9,fr-CH;q=0.8", timeoutMs = 12000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": UA, "Accept-Language": lang },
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

function parseNum(s) {
  const v = parseFloat(String(s || "").replace(",", "."));
  return Number.isFinite(v) ? Number(v.toFixed(2)) : null;
}
function validRate(v, min = 0.5, max = 4.5) {
  return v !== null && v >= min && v <= max;
}

const CH_STARTER = [
  ["UBS Switzerland", "https://www.ubs.com/ch/de/services/mortgages-and-financing/mortgages/interest-rates.html", [["5yr Fixed Mortgage", "fixed", 5, 80, 1.75], ["10yr Fixed Mortgage", "fixed", 10, 80, 1.95]]],
  ["Raiffeisen Switzerland", "https://www.raiffeisen.ch/rch/de/privatkunden/wohnen-und-hypotheken/hypothekarzinsen.html", [["5yr Fixed Mortgage", "fixed", 5, 80, 1.72], ["10yr Fixed Mortgage", "fixed", 10, 80, 1.92]]],
  ["Zürcher Kantonalbank (ZKB)", "https://www.zkb.ch/de/private/hypotheken-immobilien/hypotheken-zinsen/aktuelle-hypothekarzinsen.html", [["2yr Fixed Mortgage", "fixed", 2, 80, 1.76], ["5yr Fixed Mortgage", "fixed", 5, 80, 1.88], ["10yr Fixed Mortgage", "fixed", 10, 80, 2.05]]],
  ["PostFinance", "https://www.postfinance.ch/de/privat/finanzieren/hypotheken/zinssaetze-hypotheken.html", [["2yr Fixed Mortgage", "fixed", 2, 80, 1.49], ["5yr Fixed Mortgage", "fixed", 5, 80, 1.66], ["10yr Fixed Mortgage", "fixed", 10, 80, 1.90]]],
  ["Migros Bank", "https://migrosbank.ch/de/privatpersonen/hypotheken/aktuelle-hypothekarzinsen.html", [["2yr Fixed Online Mortgage", "fixed", 2, 80, 1.17], ["5yr Fixed Online Mortgage", "fixed", 5, 80, 1.45], ["10yr Fixed Online Mortgage", "fixed", 10, 80, 1.75]]],
  ["Bank Cler", "https://www.cler.ch/fr/hypotheken-und-kredite/hypotheken/aktuelle-hypothekarzinsen", [["2yr Fixed Mortgage", "fixed", 2, 80, 1.65], ["5yr Fixed Mortgage", "fixed", 5, 80, 1.83], ["Variable Mortgage", "variable", 0, 80, 3.00]]],
  ["BCV (Banque Cantonale Vaudoise)", "https://www.bcv.ch/fr/home/particuliers/financements/hypotheques.html", [["5yr Fixed Mortgage", "fixed", 5, 80, 1.78], ["10yr Fixed Mortgage", "fixed", 10, 80, 1.98]]],
  ["BCGE (Banque Cantonale de Genève)", "https://www.bcge.ch/en/taux-hypo", [["2yr Fixed Mortgage", "fixed", 2, 80, 1.70], ["5yr Fixed Mortgage", "fixed", 5, 80, 1.89], ["10yr Fixed Mortgage", "fixed", 10, 80, 2.05], ["Variable Mortgage (1st rank)", "variable", 0, 67, 2.50]]],
  ["BEKB (Berner Kantonalbank)", "https://www.bekb.ch/privatkunden/hypotheken-und-kredite/hypotheken", [["5yr Fixed Mortgage", "fixed", 5, 80, 1.76], ["10yr Fixed Mortgage", "fixed", 10, 80, 1.96]]],
  ["Luzerner Kantonalbank (LUKB)", "https://www.lukb.ch/private/immobilienfinanzierung/hypotheken/festhypothek", [["2yr Fixed Mortgage", "fixed", 2, 80, 1.67], ["5yr Fixed Mortgage", "fixed", 5, 80, 1.85], ["10yr Fixed Mortgage", "fixed", 10, 80, 2.05]]],
  ["Basler Kantonalbank (BKB)", "https://www.bkb.ch/de/privatkunden/hypotheken", [["5yr Fixed Mortgage", "fixed", 5, 80, 1.75], ["10yr Fixed Mortgage", "fixed", 10, 80, 1.95]]],
  ["St.Galler Kantonalbank (SGKB)", "https://www.sgkb.ch/de/privatkunden/finanzieren/hypotheken/aktuelle-hypothekarzinsen", [["2yr Fixed Mortgage", "fixed", 2, 80, 1.70], ["5yr Fixed Mortgage", "fixed", 5, 80, 1.85], ["10yr Fixed Mortgage", "fixed", 10, 80, 2.05]]],
  ["Valiant Bank", "https://www.valiant.ch/fr/clients-prives/financement-taux-dinteret-hypotheques", [["2yr Fixed Mortgage", "fixed", 2, 80, 1.66], ["5yr Fixed Mortgage", "fixed", 5, 80, 1.84], ["10yr Fixed Mortgage", "fixed", 10, 80, 2.04]]],
  ["Swissquote / Key4", "https://www.swissquote.com/en-ch/private/bank/mortgages", [["5yr Fixed Mortgage", "fixed", 5, 80, 1.65], ["10yr Fixed Mortgage", "fixed", 10, 80, 1.85]]],
];

export async function scrape() {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const lenders = [];
  const products = [];
  const liveSet = new Set();

  const addLive = (lender, url, method, rows) => {
    if (!rows.length) return;
    liveSet.add(lender);
    products.push(...rows);
    lenders.push({ lender, status: "ok", source: "live", scrapeMethod: method, lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
  };

  const urls = {
    zkb: "https://www.zkb.ch/de/private/hypotheken-immobilien/hypotheken-zinsen/aktuelle-hypothekarzinsen.html",
    migros: "https://migrosbank.ch/de/privatpersonen/hypotheken/aktuelle-hypothekarzinsen.html",
    post: "https://www.postfinance.ch/de/privat/finanzieren/hypotheken/zinssaetze-hypotheken.html",
    sgkb: "https://www.sgkb.ch/de/privatkunden/finanzieren/hypotheken/aktuelle-hypothekarzinsen",
    bcge: "https://www.bcge.ch/en/taux-hypo",
    valiant: "https://www.valiant.ch/fr/clients-prives/financement-taux-dinteret-hypotheques",
    lukb: "https://www.lukb.ch/private/immobilienfinanzierung/hypotheken/festhypothek",
    cler: "https://www.cler.ch/fr/hypotheken-und-kredite/hypotheken/aktuelle-hypothekarzinsen",
  };
  const [zkb, migros, post, sgkb, bcge, valiant, lukb, cler] = await Promise.all(Object.values(urls).map(u => fetchHttp(u)));

  if (zkb.ok) {
    const rows = [];
    for (const yr of [2, 3, 5, 10]) {
      const m = zkb.text.match(new RegExp(`\\b${yr}\\s+Jahre\\s+(\\d[.,]\\d{2,3})\\s*%`, "i"));
      const r = m ? parseNum(m[1]) : null;
      if (validRate(r)) rows.push({ lender: "Zürcher Kantonalbank (ZKB)", name: `${yr}yr Fixed Mortgage`, type: "fixed", termYears: yr, fixedYears: yr, rate: r, fee: "CHF 0", feeNum: 0, maxLtv: 80, url: urls.zkb, source: "live" });
    }
    addLive("Zürcher Kantonalbank (ZKB)", urls.zkb, "http", rows);
  }

  if (migros.ok) {
    const rows = [];
    for (const yr of [2, 3, 5, 10]) {
      const m = migros.text.match(new RegExp(`\\b${yr}\\s+Jahre\\s+(\\d[.,]\\d{2,3})\\s*%`, "i"));
      const r = m ? parseNum(m[1]) : null;
      if (validRate(r)) rows.push({ lender: "Migros Bank", name: `${yr}yr Fixed Online Mortgage`, type: "fixed", termYears: yr, fixedYears: yr, rate: r, fee: "CHF 0", feeNum: 0, maxLtv: 80, url: urls.migros, source: "live" });
    }
    addLive("Migros Bank", urls.migros, "http", rows);
  }

  if (post.ok) {
    const rows = [];
    for (const yr of [2, 3, 5, 10]) {
      const m = post.text.match(new RegExp(`Laufzeit\\s+${yr}\\s+Jahre\\s+Zinssatz\\s+ab\\s+(\\d[.,]\\d{2,3})\\s*%`, "i"));
      const r = m ? parseNum(m[1]) : null;
      if (validRate(r)) rows.push({ lender: "PostFinance", name: `${yr}yr Fixed Mortgage`, type: "fixed", termYears: yr, fixedYears: yr, rate: r, fee: "CHF 0", feeNum: 0, maxLtv: 80, url: urls.post, source: "live" });
    }
    addLive("PostFinance", urls.post, "http", rows);
  }

  if (sgkb.ok) {
    const rows = [];
    for (const yr of [2, 3, 5, 10]) {
      const m = sgkb.text.match(new RegExp(`Fest-Hypothek\\s+${yr}\\s+Jahre\\s+(\\d[.,]\\d{2,3})\\s*%`, "i"));
      const r = m ? parseNum(m[1]) : null;
      if (validRate(r)) rows.push({ lender: "St.Galler Kantonalbank (SGKB)", name: `${yr}yr Fixed Mortgage`, type: "fixed", termYears: yr, fixedYears: yr, rate: r, fee: "CHF 0", feeNum: 0, maxLtv: 80, url: urls.sgkb, source: "live" });
    }
    addLive("St.Galler Kantonalbank (SGKB)", urls.sgkb, "http", rows);
  }

  if (bcge.ok) {
    const rows = [];
    for (const yr of [2, 5, 10]) {
      const m = bcge.text.match(new RegExp(`\\b${yr}\\s+ans\\s+(\\d[.,]\\d{2,3})\\s*%`, "i"));
      const r = m ? parseNum(m[1]) : null;
      if (validRate(r)) rows.push({ lender: "BCGE (Banque Cantonale de Genève)", name: `${yr}yr Fixed Mortgage (1st rank)`, type: "fixed", termYears: yr, fixedYears: yr, rate: r, fee: "CHF 0", feeNum: 0, maxLtv: 67, url: urls.bcge, source: "live" });
    }
    const mv = bcge.text.match(/1er\s+rang\s*:\s*(\d[.,]\d{2,3})\s*%/i);
    if (mv && validRate(parseNum(mv[1]))) rows.push({ lender: "BCGE (Banque Cantonale de Genève)", name: "Variable Mortgage (1st rank)", type: "variable", termYears: 0, fixedYears: 0, rate: parseNum(mv[1]), fee: "CHF 0", feeNum: 0, maxLtv: 67, url: urls.bcge, source: "live" });
    addLive("BCGE (Banque Cantonale de Genève)", urls.bcge, "http", rows);
  }

  if (valiant.ok) {
    const rows = [];
    for (const yr of [2, 3, 5, 10]) {
      const m = valiant.text.match(new RegExp(`(\\d[.,]\\d{2,3})%\\s+par\\s+an\\s+pour\\s+${yr}\\s+ans`, "i"));
      const r = m ? parseNum(m[1]) : null;
      if (validRate(r)) rows.push({ lender: "Valiant Bank", name: `${yr}yr Fixed Mortgage`, type: "fixed", termYears: yr, fixedYears: yr, rate: r, fee: "CHF 0", feeNum: 0, maxLtv: 80, url: urls.valiant, source: "live" });
    }
    addLive("Valiant Bank", urls.valiant, "http", rows);
  }

  if (lukb.ok) {
    const rows = [];
    for (const yr of [2, 3, 5, 10]) {
      const m = lukb.text.match(new RegExp(`\\b${yr}\\s+Jahre\\s+(\\d[.,]\\d{2,3})%`, "i"));
      const r = m ? parseNum(m[1]) : null;
      if (validRate(r)) rows.push({ lender: "Luzerner Kantonalbank (LUKB)", name: `${yr}yr Fixed Mortgage`, type: "fixed", termYears: yr, fixedYears: yr, rate: r, fee: "CHF 0", feeNum: 0, maxLtv: 80, url: urls.lukb, source: "live" });
    }
    addLive("Luzerner Kantonalbank (LUKB)", urls.lukb, "http", rows);
  }

  if (cler.ok) {
    const rows = [];
    for (const [yr, unit] of [[1, "an"], [2, "ans"], [5, "ans"], [10, "ans"]]) {
      const m = cler.text.match(new RegExp(`\\b${yr}\\s+${unit}\\s+(\\d[.,]\\d{2})\\s*%`, "i"));
      const r = m ? parseNum(m[1]) : null;
      if (validRate(r)) rows.push({ lender: "Bank Cler", name: `${yr}yr Fixed Mortgage`, type: "fixed", termYears: yr, fixedYears: yr, rate: r, fee: "CHF 0", feeNum: 0, maxLtv: 80, url: urls.cler, source: "live" });
    }
    const mv = cler.text.match(/illimit[ée]\s+(\d[.,]\d{2})\s*%/i);
    if (mv && validRate(parseNum(mv[1]))) rows.push({ lender: "Bank Cler", name: "Variable Mortgage", type: "variable", termYears: 0, fixedYears: 0, rate: parseNum(mv[1]), fee: "CHF 0", feeNum: 0, maxLtv: 80, url: urls.cler, source: "live" });
    addLive("Bank Cler", urls.cler, "http", rows);
  }

  for (const [lender, url, items] of CH_STARTER) {
    if (liveSet.has(lender)) continue;
    const rows = items.map(([name, type, termYears, maxLtv, rate]) => ({
      lender, name, type, termYears, fixedYears: termYears, rate, fee: "CHF 0", feeNum: 0, maxLtv, url, source: "starter",
    }));
    products.push(...rows);
    lenders.push({ lender, status: "starter", source: "starter", scrapeMethod: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.lender.localeCompare(b.lender));
  return {
    country: "CH",
    currency: "CHF",
    lastChecked: nowIso,
    lenderSummary: { total: lenders.length, live: lenders.filter(l => l.source === "live").length, starter: lenders.filter(l => l.source === "starter").length },
    lenders,
    products,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  scrape().then(d => console.log(JSON.stringify(d, null, 2)));
}
