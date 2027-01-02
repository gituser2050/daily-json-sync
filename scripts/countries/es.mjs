// Spain (ES) residential mortgage rate scraper
// Plain HTTP: Banco Santander, Banco Sabadell, Ibercaja, ABANCA, Unicaja Banco, CaixaBank, Openbank
// Selective headless Chrome: Bankinter
import { fetchPageTextHeadless, closeBrowser } from "../browser-helper.mjs";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function cleanHtml(html) {
  return String(html || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&oacute;/gi, "ó").replace(/&aacute;/gi, "á").replace(/&eacute;/gi, "é").replace(/&iacute;/gi, "í").replace(/&uacute;/gi, "ú").replace(/&ntilde;/gi, "ñ")
    .replace(/\s+/g, " ")
    .trim();
}

async function fetchHttp(url, timeoutMs = 12000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": UA, "Accept-Language": "es-ES,es;q=0.9,en;q=0.8" },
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
function validRate(v, min = 1.5, max = 7.5) {
  return v !== null && v >= min && v <= max;
}

const ES_STARTER = [
  ["Banco Santander", "https://www.bancosantander.es/particulares/hipotecas/hipoteca-fija", [["Hipoteca Fija Bonificada", "fixed", 25, 80, 2.96, 3.65], ["Hipoteca Fija Sin Bonificar", "fixed", 25, 80, 3.96, 4.16]]],
  ["BBVA", "https://www.bbva.es/personas/productos/hipotecas/hipoteca-fija.html", [["Hipoteca Fija Bonificada", "fixed", 25, 80, 2.85, 3.55], ["Hipoteca Variable (Euríbor + 0.60%)", "variable", 25, 80, 3.10, 3.70]]],
  ["CaixaBank", "https://www.caixabank.es/particular/hipotecas/casafacil.html", [["CasaFácil Fijo Bonificada", "fixed", 25, 80, 2.80, 4.40], ["CasaFácil Fijo Sin Bonificar", "fixed", 25, 80, 3.80, 4.34]]],
  ["Banco Sabadell", "https://www.bancsabadell.com/bsnacional/es/particulares/hipotecas/hipoteca-fija/", [["Hipoteca Fija Bonificada", "fixed", 25, 80, 2.75, 3.67], ["Hipoteca Fija Sin Bonificar", "fixed", 25, 80, 3.75, 4.23]]],
  ["Bankinter", "https://www.bankinter.com/banca/hipotecas-prestamos/hipotecas/hipoteca-fija", [["Hipoteca Fija Bonificada", "fixed", 25, 80, 3.50, 4.09], ["Hipoteca Fija Sin Bonificar", "fixed", 25, 80, 4.80, 5.16]]],
  ["ING Spain", "https://www.ing.es/hipotecas/hipoteca-fija", [["Hipoteca NARANJA Fija", "fixed", 25, 80, 3.25, 3.85], ["Hipoteca NARANJA Mixta (10yr fijo)", "mixed", 25, 80, 2.95, 3.60]]],
  ["Openbank", "https://www.openbank.es/hipoteca-fija", [["Hipoteca Open Fija Bonificada", "fixed", 25, 80, 2.80, 3.41], ["Hipoteca Open Fija Sin Bonificar", "fixed", 25, 80, 3.30, 3.60]]],
  ["Unicaja Banco", "https://www.unicajabanco.es/es/particulares/hipotecas-y-prestamos/hipotecas/hipoteca-tipo-fijo", [["Hipoteca Fija Bonificada", "fixed", 25, 80, 3.20, 4.19], ["Hipoteca Fija Estándar", "fixed", 25, 80, 3.40, 4.39]]],
  ["Ibercaja", "https://www.ibercaja.es/particulares/hipotecas-prestamos/hipotecas/hipoteca-vamos-fija/", [["Hipoteca Vamos Fija Bonificada", "fixed", 25, 80, 2.75, 3.69], ["Hipoteca Vamos Fija Sin Bonificar", "fixed", 25, 80, 3.75, 4.00]]],
  ["ABANCA", "https://www.abanca.com/es/hipotecas/hipoteca-maricarmen-fija/", [["Hipoteca Mari Carmen Fija Bonificada", "fixed", 25, 80, 3.35, 5.84], ["Hipoteca Mari Carmen Fija Sin Bonificar", "fixed", 25, 80, 4.35, 5.02]]],
  ["Kutxabank", "https://portal.kutxabank.es/cs/Satellite/kb/es/particulares/productos/hipotecas/hipoteca_fija/generico", [["Hipoteca Fija Bonificada", "fixed", 25, 80, 2.85, 3.45], ["Hipoteca Variable (Euríbor + 0.55%)", "variable", 25, 80, 3.05, 3.60]]],
  ["EVO Banco", "https://www.evobanco.com/hipotecas/", [["Hipoteca Inteligente Fija", "fixed", 25, 80, 2.90, 3.40], ["Hipoteca Inteligente Mixta", "mixed", 25, 80, 2.70, 3.35]]],
  ["MyInvestor", "https://myinvestor.es/hipotecas", [["Hipoteca Fija Sin Vinculaciones", "fixed", 25, 80, 3.10, 3.35], ["Hipoteca Mixta", "mixed", 25, 80, 2.80, 3.30]]],
  ["Pibank", "https://www.pibank.es/hipoteca-mixta/", [["Hipoteca Mixta Pibank", "mixed", 25, 80, 2.95, 3.55]]],
  ["Cajamar", "https://www.cajamar.es/es/particulares/productos-y-servicios/financiacion/hipotecas/", [["Hipoteca Fija Cajamar", "fixed", 25, 80, 2.95, 3.65], ["Hipoteca Variable Cajamar", "variable", 25, 80, 3.15, 3.80]]],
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

  // 1. Plain HTTP scrapers (7 lenders)
  const urls = {
    santander: "https://www.bancosantander.es/particulares/hipotecas/hipoteca-fija",
    sabadell: "https://www.bancsabadell.com/bsnacional/es/particulares/hipotecas/hipoteca-fija/",
    ibercaja: "https://www.ibercaja.es/particulares/hipotecas-prestamos/hipotecas/hipoteca-vamos-fija/",
    abanca: "https://www.abanca.com/es/hipotecas/hipoteca-maricarmen-fija/",
    unicaja: "https://www.unicajabanco.es/es/particulares/hipotecas-y-prestamos/hipotecas/hipoteca-tipo-fijo",
    caixabank: "https://www.caixabank.es/particular/hipotecas/casafacil.html",
    openbank: "https://www.openbank.es/hipoteca-fija",
  };
  const [sant, sab, iber, aban, uni, caixa, open] = await Promise.all(Object.values(urls).map(u => fetchHttp(u)));

  if (sant.ok) {
    const m = sant.text.match(/Tipo\s+Fijo\s+(\d[.,]\d{2})%\s*TIN[\s\S]{0,60}?(\d[.,]\d{2})%\s*TIN[\s\S]{0,80}?TAE\s+(\d[.,]\d{2})%[\s\S]{0,160}?TAE\s+(\d[.,]\d{2})%/i);
    if (m) {
      const rBon = parseEuNum(m[1]), rNoBon = parseEuNum(m[2]), taeNoBon = parseEuNum(m[3]), taeBon = parseEuNum(m[4]);
      const rows = [];
      if (validRate(rBon)) rows.push({ lender: "Banco Santander", name: "Hipoteca Fija Bonificada", type: "fixed", termYears: 25, fixedYears: 25, rate: rBon, apr: validRate(taeBon) ? taeBon : undefined, fee: "€0", feeNum: 0, maxLtv: 80, url: urls.santander, source: "live" });
      if (validRate(rNoBon)) rows.push({ lender: "Banco Santander", name: "Hipoteca Fija Sin Bonificar", type: "fixed", termYears: 25, fixedYears: 25, rate: rNoBon, apr: validRate(taeNoBon) ? taeNoBon : undefined, fee: "€0", feeNum: 0, maxLtv: 80, url: urls.santander, source: "live" });
      addLive("Banco Santander", urls.santander, "http", rows);
    }
  }

  if (sab.ok) {
    const matches = [...sab.text.matchAll(/(\d[.,]\d{2})%\s*TIN\s+(\d[.,]\d{2})%\s*TAE/gi)];
    const rows = [];
    if (matches[0]) {
      const r = parseEuNum(matches[0][1]), a = parseEuNum(matches[0][2]);
      if (validRate(r)) rows.push({ lender: "Banco Sabadell", name: "Hipoteca Fija Bonificada", type: "fixed", termYears: 25, fixedYears: 25, rate: r, apr: validRate(a) ? a : undefined, fee: "€0", feeNum: 0, maxLtv: 80, url: urls.sabadell, source: "live" });
    }
    if (matches[1]) {
      const r = parseEuNum(matches[1][1]), a = parseEuNum(matches[1][2]);
      if (validRate(r)) rows.push({ lender: "Banco Sabadell", name: "Hipoteca Fija Sin Bonificar", type: "fixed", termYears: 25, fixedYears: 25, rate: r, apr: validRate(a) ? a : undefined, fee: "€0", feeNum: 0, maxLtv: 80, url: urls.sabadell, source: "live" });
    }
    addLive("Banco Sabadell", urls.sabadell, "http", rows);
  }

  if (iber.ok) {
    const mNoBon = iber.text.match(/Sin\s+cumplir\s+condiciones[\s\S]{0,60}?TAE\s+(\d[.,]\d{2})\s*%[\s\S]{0,80}?resto\s+(\d[.,]\d{2})\s*%/i);
    const mBon = iber.text.match(/Con\s+bonificaci[óo]n[\s\S]{0,80}?TAE\s+(\d[.,]\d{2})\s*%[\s\S]{0,80}?resto\s+(\d[.,]\d{2})\s*%/i);
    const rows = [];
    if (mBon && validRate(parseEuNum(mBon[2]))) rows.push({ lender: "Ibercaja", name: "Hipoteca Vamos Fija Bonificada", type: "fixed", termYears: 25, fixedYears: 25, rate: parseEuNum(mBon[2]), apr: parseEuNum(mBon[1]), fee: "€0", feeNum: 0, maxLtv: 80, url: urls.ibercaja, source: "live" });
    if (mNoBon && validRate(parseEuNum(mNoBon[2]))) rows.push({ lender: "Ibercaja", name: "Hipoteca Vamos Fija Sin Bonificar", type: "fixed", termYears: 25, fixedYears: 25, rate: parseEuNum(mNoBon[2]), apr: parseEuNum(mNoBon[1]), fee: "€0", feeNum: 0, maxLtv: 80, url: urls.ibercaja, source: "live" });
    addLive("Ibercaja", urls.ibercaja, "http", rows);
  }

  if (aban.ok) {
    const mNoBon = aban.text.match(/Sin\s+Bonificaci[óo]n[\s\S]{0,60}?TIN\s+(\d[.,]\d{2})%\s*TAE\s+(\d[.,]\d{2})%/i);
    const mBon = aban.text.match(/M[áa]xima\s+Bonificaci[óo]n[\s\S]{0,60}?TIN\s+(\d[.,]\d{2})%\s*TAE\s+(\d[.,]\d{2})%/i);
    const rows = [];
    if (mBon && validRate(parseEuNum(mBon[1]))) rows.push({ lender: "ABANCA", name: "Hipoteca Mari Carmen Fija Bonificada", type: "fixed", termYears: 25, fixedYears: 25, rate: parseEuNum(mBon[1]), apr: parseEuNum(mBon[2]), fee: "€0", feeNum: 0, maxLtv: 80, url: urls.abanca, source: "live" });
    if (mNoBon && validRate(parseEuNum(mNoBon[1]))) rows.push({ lender: "ABANCA", name: "Hipoteca Mari Carmen Fija Sin Bonificar", type: "fixed", termYears: 25, fixedYears: 25, rate: parseEuNum(mNoBon[1]), apr: parseEuNum(mNoBon[2]), fee: "€0", feeNum: 0, maxLtv: 80, url: urls.abanca, source: "live" });
    addLive("ABANCA", urls.abanca, "http", rows);
  }

  if (uni.ok) {
    const matches = [...uni.text.matchAll(/despu[ée]s\s+(\d[.,]\d{2})%\s*TAE\s+(\d[.,]\d{2})%/gi)];
    const rows = [];
    if (matches[0] && validRate(parseEuNum(matches[0][1]))) rows.push({ lender: "Unicaja Banco", name: "Hipoteca Fija Bonificada (>=€2,000/mo)", type: "fixed", termYears: 25, fixedYears: 25, rate: parseEuNum(matches[0][1]), apr: parseEuNum(matches[0][2]), fee: "€0", feeNum: 0, maxLtv: 80, url: urls.unicaja, source: "live" });
    if (matches[1] && validRate(parseEuNum(matches[1][1]))) rows.push({ lender: "Unicaja Banco", name: "Hipoteca Fija Bonificada Estándar", type: "fixed", termYears: 25, fixedYears: 25, rate: parseEuNum(matches[1][1]), apr: parseEuNum(matches[1][2]), fee: "€0", feeNum: 0, maxLtv: 80, url: urls.unicaja, source: "live" });
    addLive("Unicaja Banco", urls.unicaja, "http", rows);
  }

  if (caixa.ok) {
    const matches = [...caixa.text.matchAll(/(\d[.,]\d{2})\s*%\s*TIN\s+y\s+un\s+(\d[.,]\d{2,3})\s*%\s*TAE/gi)];
    const rows = [];
    if (matches[0] && validRate(parseEuNum(matches[0][1]))) rows.push({ lender: "CaixaBank", name: "CasaFácil Fijo Bonificada", type: "fixed", termYears: 25, fixedYears: 25, rate: parseEuNum(matches[0][1]), apr: Number(parseEuNum(matches[0][2]).toFixed(2)), fee: "€0", feeNum: 0, maxLtv: 80, url: urls.caixabank, source: "live" });
    if (matches[1] && validRate(parseEuNum(matches[1][1]))) rows.push({ lender: "CaixaBank", name: "CasaFácil Fijo Sin Bonificar", type: "fixed", termYears: 25, fixedYears: 25, rate: parseEuNum(matches[1][1]), apr: Number(parseEuNum(matches[1][2]).toFixed(2)), fee: "€0", feeNum: 0, maxLtv: 80, url: urls.caixabank, source: "live" });
    addLive("CaixaBank", urls.caixabank, "http", rows);
  }

  if (open.ok) {
    const matches = [...open.text.matchAll(/Desde\s+(\d[.,]\d{2})%\s*TIN[\s\S]{0,12}?\((\d[.,]\d{2})%\s*TAE/gi)];
    const rows = [];
    if (matches[0] && validRate(parseEuNum(matches[0][1]))) rows.push({ lender: "Openbank", name: "Hipoteca Open Fija Bonificada", type: "fixed", termYears: 25, fixedYears: 25, rate: parseEuNum(matches[0][1]), apr: parseEuNum(matches[0][2]), fee: "€0", feeNum: 0, maxLtv: 80, url: urls.openbank, source: "live" });
    if (matches[1] && validRate(parseEuNum(matches[1][1]))) rows.push({ lender: "Openbank", name: "Hipoteca Open Fija Sin Bonificar", type: "fixed", termYears: 25, fixedYears: 25, rate: parseEuNum(matches[1][1]), apr: parseEuNum(matches[1][2]), fee: "€0", feeNum: 0, maxLtv: 80, url: urls.openbank, source: "live" });
    addLive("Openbank", urls.openbank, "http", rows);
  }

  // 2. Selective headless Chrome: Bankinter
  const bkUrl = "https://www.bankinter.com/banca/hipotecas-prestamos/hipotecas/hipoteca-fija";
  const bkRes = await fetchPageTextHeadless(bkUrl, { timeoutMs: 22000, waitMs: 2500, locale: "es-ES" });
  if (bkRes.ok) {
    const mBon = bkRes.text.match(/Con\s+bonificaci[óo]n\s+(\d[.,]\d{2})%\s*TIN\s*\|\s*(\d[.,]\d{2})%\s*TAE/i);
    const mNoBon = bkRes.text.match(/Sin\s+bonificaci[óo]n\s+(\d[.,]\d{2})%\s*TIN\s*\|\s*(\d[.,]\d{2})%\s*TAE/i);
    const rows = [];
    if (mBon && validRate(parseEuNum(mBon[1]))) rows.push({ lender: "Bankinter", name: "Hipoteca Fija Bonificada", type: "fixed", termYears: 25, fixedYears: 25, rate: parseEuNum(mBon[1]), apr: parseEuNum(mBon[2]), fee: "€0", feeNum: 0, maxLtv: 80, url: bkUrl, source: "live" });
    if (mNoBon && validRate(parseEuNum(mNoBon[1]))) rows.push({ lender: "Bankinter", name: "Hipoteca Fija Sin Bonificar", type: "fixed", termYears: 25, fixedYears: 25, rate: parseEuNum(mNoBon[1]), apr: parseEuNum(mNoBon[2]), fee: "€0", feeNum: 0, maxLtv: 80, url: bkUrl, source: "live" });
    addLive("Bankinter", bkUrl, "headless", rows);
  }

  // 3. Starter fallback
  for (const [lender, url, items] of ES_STARTER) {
    if (liveSet.has(lender)) continue;
    const rows = items.map(([name, type, termYears, maxLtv, rate, apr]) => ({
      lender, name, type, termYears, fixedYears: type === "fixed" ? termYears : (type === "mixed" ? 10 : 0), rate, apr, fee: "€0", feeNum: 0, maxLtv, url, source: "starter",
    }));
    products.push(...rows);
    lenders.push({ lender, status: "starter", source: "starter", scrapeMethod: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.lender.localeCompare(b.lender));
  return {
    country: "ES",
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
