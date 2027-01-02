// Germany (DE) residential mortgage rate scraper
// Plain HTTP: ING Germany, Commerzbank, 1822direkt, Sparda-Bank Baden-Württemberg
// Selective headless Chrome: Wüstenrot Bausparkasse
import { fetchPageTextHeadless, closeBrowser } from "../browser-helper.mjs";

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
      headers: { "User-Agent": UA, "Accept-Language": "de-DE,de;q=0.9,en;q=0.8" },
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

const DE_STARTER = [
  ["ING Germany", "https://www.ing.de/baufinanzierung/zinsen-aktionen/", [["15yr Fixed Baufinanzierung", "fixed", 15, 80, 4.55, 4.67]]],
  ["Commerzbank", "https://www.commerzbank.de/privatkunden/immobilienkredite/baufinanzierung/", [["10yr Fixed Baufinanzierung", "fixed", 10, 80, 4.10, 4.18]]],
  ["Deutsche Bank", "https://www.deutsche-bank.de/pk/kredit-und-immobilien/baufinanzierung.html", [["10yr Fixed Baufinanzierung", "fixed", 10, 80, 3.95, 4.05], ["15yr Fixed Baufinanzierung", "fixed", 15, 80, 4.15, 4.25]]],
  ["Postbank", "https://www.postbank.de/privatkunden/produkte/immobilien-finanzierung/baufinanzierung.html", [["10yr Fixed Baufinanzierung", "fixed", 10, 80, 3.92, 4.01], ["15yr Fixed Baufinanzierung", "fixed", 15, 80, 4.12, 4.22]]],
  ["Allianz Baufinanzierung", "https://www.allianz.de/recht-und-eigentum/baufinanzierung/zinstabelle/", [["10yr Fixed Baufinanzierung", "fixed", 10, 80, 3.98, 4.08], ["20yr Fixed Baufinanzierung", "fixed", 20, 80, 4.25, 4.35]]],
  ["DKB", "https://www.dkb.de/privatkunden/immobilienfinanzierung", [["10yr Fixed Immobilienfinanzierung", "fixed", 10, 80, 3.90, 3.99], ["15yr Fixed Immobilienfinanzierung", "fixed", 15, 80, 4.10, 4.20]]],
  ["1822direkt", "https://www.1822direkt.de/baufinanzierung/", [["10yr Fixed Baufinanzierung (ab)", "fixed", 10, 80, 3.89, 3.98]]],
  ["Santander Germany", "https://www.santander.de/privatkunden/baufinanzierung/", [["10yr Fixed Baufinanzierung", "fixed", 10, 80, 3.99, 4.09]]],
  ["TARGOBANK", "https://www.targobank.de/de/baufinanzierung/index.html", [["10yr Fixed Baufinanzierung", "fixed", 10, 80, 4.05, 4.15]]],
  ["HypoVereinsbank (UniCredit)", "https://www.hypovereinsbank.de/hvb/privatkunden/kredite-und-finanzierung/baufinanzierung", [["10yr Fixed Baufinanzierung", "fixed", 10, 80, 4.02, 4.12]]],
  ["DSL Bank", "https://www.dslbank.de/baufinanzierung", [["10yr Fixed Baufinanzierung", "fixed", 10, 80, 3.96, 4.05]]],
  ["Sparda-Bank Baden-Württemberg", "https://www.sparda-bw.de/baufinanzierung-konditionen", [["10yr Fixed Baufinanzierung", "fixed", 10, 80, 3.80, 3.88], ["15yr Fixed Baufinanzierung", "fixed", 15, 80, 3.91, 4.00]]],
  ["Berliner Sparkasse", "https://www.berliner-sparkasse.de/de/home/privatkunden/kredite-und-finanzierungen/baufinanzierung.html", [["10yr Fixed Baufinanzierung", "fixed", 10, 80, 4.05, 4.14]]],
  ["GLS Bank", "https://www.gls.de/privatkunden/finanzieren/baufinanzierung/", [["10yr Fixed Ökologische Baufinanzierung", "fixed", 10, 80, 4.10, 4.20]]],
  ["PSD Bank Rhein-Ruhr", "https://www.psd-rhein-ruhr.de/privatkunden/baufinanzierung.html", [["10yr Fixed Baufinanzierung", "fixed", 10, 80, 3.94, 4.03]]],
  ["Wüstenrot Bausparkasse", "https://www.wuestenrot.de/baufinanzierung", [["10yr Fixed Baufinanzierung", "fixed", 10, 80, 5.05, 5.17]]],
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

  // 1. Plain HTTP scrapers (4 lenders)
  const [ing, cmz, d1822, sparda] = await Promise.all([
    fetchHttp("https://www.ing.de/baufinanzierung/zinsen-aktionen/"),
    fetchHttp("https://www.commerzbank.de/privatkunden/immobilienkredite/baufinanzierung/"),
    fetchHttp("https://www.1822direkt.de/baufinanzierung/"),
    fetchHttp("https://www.sparda-bw.de/baufinanzierung-konditionen"),
  ]);

  if (ing.ok) {
    const url = "https://www.ing.de/baufinanzierung/zinsen-aktionen/";
    const m = ing.text.match(/Zinsbindung\s+(\d+)\s+Jahre[\s\S]{0,60}?Gebundener\s+Sollzinssatz\s+(\d[.,]\d{2})%[\s\S]{0,40}?Effektiver\s+Jahreszins\s+(\d[.,]\d{2})%/i);
    if (m && validRate(parseEuNum(m[2]))) {
      const yr = parseInt(m[1], 10) || 15;
      addLive("ING Germany", url, "http", [{ lender: "ING Germany", name: `${yr}yr Fixed Baufinanzierung`, type: "fixed", termYears: yr, fixedYears: yr, rate: parseEuNum(m[2]), apr: parseEuNum(m[3]), fee: "€0", feeNum: 0, maxLtv: 80, url, source: "live" }]);
    }
  }

  if (cmz.ok) {
    const url = "https://www.commerzbank.de/privatkunden/immobilienkredite/baufinanzierung/";
    const m = cmz.text.match(/Effektiver\s+Jahreszins\s+(\d[.,]\d{2})%\s*p\.a\.,\s*fester\s+Sollzins\s+(\d[.,]\d{2})%\s*p\.a\.,\s*Laufzeit\/Zinsbindung\s+(\d+)\s+Jahre/i);
    if (m && validRate(parseEuNum(m[2]))) {
      const yr = parseInt(m[3], 10) || 10;
      addLive("Commerzbank", url, "http", [{ lender: "Commerzbank", name: `${yr}yr Fixed Baufinanzierung`, type: "fixed", termYears: yr, fixedYears: yr, rate: parseEuNum(m[2]), apr: parseEuNum(m[1]), fee: "€0", feeNum: 0, maxLtv: 80, url, source: "live" }]);
    }
  }

  if (d1822.ok) {
    const url = "https://www.1822direkt.de/baufinanzierung/";
    const m = d1822.text.match(/Ab\s+(\d[.,]\d{2})\s*%\*?\s*Sollzins/i);
    if (m && validRate(parseEuNum(m[1]))) {
      addLive("1822direkt", url, "http", [{ lender: "1822direkt", name: "10yr Fixed Baufinanzierung (from)", type: "fixed", termYears: 10, fixedYears: 10, rate: parseEuNum(m[1]), fee: "€0", feeNum: 0, maxLtv: 80, url, source: "live" }]);
    }
  }

  if (sparda.ok) {
    const url = "https://www.sparda-bw.de/baufinanzierung-konditionen";
    const mSoll = [...sparda.text.matchAll(/Sollzinssatz\s+p\.a\.\s*\(fest\)\s+(\d[.,]\d{2})%/gi)].map(x => parseEuNum(x[1])).filter(v => validRate(v));
    const mEff = [...sparda.text.matchAll(/Effektiver\s+Jahreszins\s+(\d[.,]\d{2})%/gi)].map(x => parseEuNum(x[1])).filter(v => validRate(v));
    const rows = [];
    if (mSoll[0]) rows.push({ lender: "Sparda-Bank Baden-Württemberg", name: "10yr Fixed Baufinanzierung (<=60% LTV)", type: "fixed", termYears: 10, fixedYears: 10, rate: mSoll[0], apr: mEff[0], fee: "€0", feeNum: 0, maxLtv: 60, url, source: "live" });
    if (mSoll[1]) rows.push({ lender: "Sparda-Bank Baden-Württemberg", name: "10yr Fixed Baufinanzierung (<=80% LTV)", type: "fixed", termYears: 10, fixedYears: 10, rate: mSoll[1], apr: mEff[1], fee: "€0", feeNum: 0, maxLtv: 80, url, source: "live" });
    addLive("Sparda-Bank Baden-Württemberg", url, "http", rows);
  }

  // 2. Selective headless Chrome: Wüstenrot Bausparkasse
  const wUrl = "https://www.wuestenrot.de/baufinanzierung";
  const wRes = await fetchPageTextHeadless(wUrl, { timeoutMs: 22000, waitMs: 2500, locale: "de-DE" });
  if (wRes.ok) {
    const m = wRes.text.match(/Effektiver\s+Jahreszins:\s*(\d[.,]\d{2})\s*%[\s\S]{0,60}?Sollzinsbindung:\s*(\d+)\s+Jahre/i);
    if (m && validRate(parseEuNum(m[1]))) {
      const apr = parseEuNum(m[1]);
      const yr = parseInt(m[2], 10) || 10;
      addLive("Wüstenrot Bausparkasse", wUrl, "headless", [{ lender: "Wüstenrot Bausparkasse", name: `${yr}yr Fixed Baufinanzierung`, type: "fixed", termYears: yr, fixedYears: yr, rate: apr, apr, fee: "€0", feeNum: 0, maxLtv: 80, url: wUrl, source: "live" }]);
    }
  }

  // 3. Starter fallback
  for (const [lender, url, items] of DE_STARTER) {
    if (liveSet.has(lender)) continue;
    const rows = items.map(([name, type, termYears, maxLtv, rate, apr]) => ({
      lender, name, type, termYears, fixedYears: termYears, rate, apr, fee: "€0", feeNum: 0, maxLtv, url, source: "starter",
    }));
    products.push(...rows);
    lenders.push({ lender, status: "starter", source: "starter", scrapeMethod: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.lender.localeCompare(b.lender));
  return {
    country: "DE",
    currency: "EUR",
    lastChecked: nowIso,
    lenderSummary: { total: lenders.length, live: lenders.filter(l => l.source === "live").length, starter: lenders.filter(l => l.source === "starter").length },
    lenders,
    products,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  scrape().then(d => console.log(JSON.stringify(d, null, 2))).finally(() => closeBrowser());
}
