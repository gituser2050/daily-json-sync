// France (FR) residential mortgage rate scraper
// Plain HTTP: BoursoBank, BNP Paribas (zero headless needed)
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
      headers: { "User-Agent": UA, "Accept-Language": "fr-FR,fr;q=0.9,en;q=0.8" },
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
function validRate(v, min = 2.0, max = 6.5) {
  return v !== null && v >= min && v <= max;
}

const FR_STARTER = [
  ["BoursoBank", "https://www.boursobank.com/credit/credit-immobilier", [["20yr Crédit Immobilier Taux Fixe", "fixed", 20, 80, 3.90, 4.20]]],
  ["BNP Paribas", "https://mabanque.bnpparibas/fr/emprunter/credits-immobiliers", [["20yr Prêt Immobilier Taux Fixe", "fixed", 20, 80, 3.75, 4.52]]],
  ["Crédit Agricole", "https://www.credit-agricole.fr/particulier/emprunter/credit-immobilier.html", [["15yr Prêt Immobilier Taux Fixe", "fixed", 15, 80, 3.45, 4.05], ["20yr Prêt Immobilier Taux Fixe", "fixed", 20, 80, 3.60, 4.20]]],
  ["Société Générale (SG)", "https://particuliers.sg.fr/emprunter", [["20yr Prêt Immobilier Taux Fixe", "fixed", 20, 80, 3.65, 4.25]]],
  ["Caisse d'Épargne", "https://www.caisse-epargne.fr/emprunter/credit-immobilier/", [["20yr Prêt Immobilier Taux Fixe", "fixed", 20, 80, 3.60, 4.22]]],
  ["Banque Populaire", "https://www.banquepopulaire.fr/emprunter/", [["20yr Prêt Immobilier Taux Fixe", "fixed", 20, 80, 3.62, 4.24]]],
  ["Crédit Mutuel", "https://www.creditmutuel.fr/fr/particuliers/credits/credit-immobilier.html", [["20yr Prêt Immobilier Taux Fixe", "fixed", 20, 80, 3.55, 4.15]]],
  ["CIC", "https://www.cic.fr/fr/particuliers/credits/", [["20yr Prêt Immobilier Taux Fixe", "fixed", 20, 80, 3.55, 4.15]]],
  ["La Banque Postale", "https://www.labanquepostale.fr/particulier/emprunter.html", [["20yr Prêt Immobilier Taux Fixe", "fixed", 20, 80, 3.65, 4.25]]],
  ["LCL", "https://www.lcl.fr/emprunter", [["20yr Prêt Immobilier Taux Fixe", "fixed", 20, 80, 3.58, 4.18]]],
  ["Fortuneo", "https://www.fortuneo.fr/credit-immobilier", [["20yr Crédit Immobilier Taux Fixe", "fixed", 20, 80, 3.55, 4.10]]],
  ["Hello bank!", "https://www.hellobank.fr/fr/offre/credits/", [["20yr Prêt Immobilier Taux Fixe", "fixed", 20, 80, 3.65, 4.20]]],
  ["AXA Banque", "https://www.axa.fr/banque.html", [["20yr Crédit Immobilier Taux Fixe", "fixed", 20, 80, 3.65, 4.25]]],
  ["CCF (ex-HSBC France)", "https://www.ccf.fr/particuliers/emprunter/credit-immobilier", [["20yr Crédit Immobilier Taux Fixe", "fixed", 20, 80, 3.60, 4.20]]],
  ["BforBank", "https://www.bforbank.com/", [["20yr Crédit Immobilier Taux Fixe", "fixed", 20, 80, 3.60, 4.18]]],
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

  const [bourso, bnp] = await Promise.all([
    fetchHttp("https://www.boursobank.com/credit/credit-immobilier"),
    fetchHttp("https://mabanque.bnpparibas/fr/emprunter/credits-immobiliers"),
  ]);

  if (bourso.ok) {
    const url = "https://www.boursobank.com/credit/credit-immobilier";
    const m = bourso.text.match(/taux\s+d[ée]biteur\s+fixe\s+de\s+(\d[.,]\d{2})\s*%\)?\s+sur\s+(\d+)\s+ans\s+au\s+TAEG\s+fixe\s+de\s+(\d[.,]\d{2})\s*%/i);
    if (m && validRate(parseEuNum(m[1]))) {
      const yr = parseInt(m[2], 10) || 20;
      addLive("BoursoBank", url, "http", [{ lender: "BoursoBank", name: `${yr}yr Crédit Immobilier Taux Fixe`, type: "fixed", termYears: yr, fixedYears: yr, rate: parseEuNum(m[1]), apr: parseEuNum(m[3]), fee: "€0", feeNum: 0, maxLtv: 80, url, source: "live" }]);
    }
  }

  if (bnp.ok) {
    const url = "https://mabanque.bnpparibas/fr/emprunter/credits-immobiliers";
    const mRate = bnp.text.match(/Taux\s+d['’]int[ée]r[êe]t\s+annuel\s+fixe\s*:\s*(\d[.,]\d{2,3})\s*%/i);
    const mTaeg = bnp.text.match(/TAEG\)\s*:\s*(\d[.,]\d{2,3})\s*%/i);
    if (mRate && validRate(parseEuNum(mRate[1]))) {
      const apr = mTaeg && validRate(parseEuNum(mTaeg[1])) ? Number(parseEuNum(mTaeg[1]).toFixed(2)) : undefined;
      addLive("BNP Paribas", url, "http", [{ lender: "BNP Paribas", name: "20yr Prêt Immobilier Taux Fixe", type: "fixed", termYears: 20, fixedYears: 20, rate: parseEuNum(mRate[1]), apr, fee: "€0", feeNum: 0, maxLtv: 80, url, source: "live" }]);
    }
  }

  for (const [lender, url, items] of FR_STARTER) {
    if (liveSet.has(lender)) continue;
    const rows = items.map(([name, type, termYears, maxLtv, rate, apr]) => ({
      lender, name, type, termYears, fixedYears: termYears, rate, apr, fee: "€0", feeNum: 0, maxLtv, url, source: "starter",
    }));
    products.push(...rows);
    lenders.push({ lender, status: "starter", source: "starter", scrapeMethod: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.lender.localeCompare(b.lender));
  return {
    country: "FR",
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
