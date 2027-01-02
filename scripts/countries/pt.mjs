// Portugal (PT) residential mortgage rate scraper
// Plain HTTP: Santander Portugal, Banco Montepio, ActivoBank
// Selective headless Chrome: Bankinter Portugal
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
      headers: { "User-Agent": UA, "Accept-Language": "pt-PT,pt;q=0.9,en;q=0.8" },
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
function validRate(v, min = 1.5, max = 7.5) {
  return v !== null && v >= min && v <= max;
}

const PT_STARTER = [
  ["Caixa Geral de Depósitos (CGD)", "https://www.cgd.pt/Particulares/Credito/Habitacao/Pages/Credito-Habitacao.aspx", [["Taxa Mista 2 anos", "mixed", 30, 85, 3.10, 4.50], ["Taxa Variável (Euribor 6M + 0.75%)", "variable", 30, 85, 3.80, 4.85]]],
  ["Millennium bcp", "https://ind.millenniumbcp.pt/pt/Particulares/Credito/Habitacao/Pages/credito-habitacao.aspx", [["Taxa Mista 2 anos", "mixed", 30, 85, 3.15, 4.55], ["Taxa Variável", "variable", 30, 85, 3.85, 4.90]]],
  ["Santander Portugal", "https://www.santander.pt/credito-habitacao", [["Taxa Mista 2 anos", "mixed", 30, 85, 3.15, 4.20], ["Taxa Fixa 10 anos", "fixed", 10, 85, 4.85, 5.70]]],
  ["Banco BPI", "https://www.bancobpi.pt/particulares/credito/credito-habitacao", [["Taxa Mista 2 anos", "mixed", 30, 85, 3.15, 4.50], ["Taxa Variável", "variable", 30, 85, 3.85, 4.85]]],
  ["Novobanco", "https://www.novobanco.pt/particulares/credito", [["Taxa Mista 2 anos", "mixed", 30, 85, 3.20, 4.60]]],
  ["Banco Montepio", "https://www.bancomontepio.pt/particulares/credito/credito-habitacao", [["Taxa Mista 2 anos", "mixed", 30, 85, 2.75, 5.10], ["Taxa Variável", "variable", 30, 85, 4.53, 5.20]]],
  ["Crédito Agrícola", "https://www.creditoagricola.pt/para-mim/credito/credito-habitacao", [["Taxa Mista 2 anos", "mixed", 30, 85, 3.20, 4.65]]],
  ["Bankinter Portugal", "https://www.bankinter.pt/credito-habitacao", [["Taxa Mista 1 ano", "mixed", 30, 85, 2.50, 5.10], ["Taxa Variável", "variable", 30, 85, 4.36, 5.10]]],
  ["ActivoBank", "https://www.activobank.pt/credito-habitacao", [["Taxa Variável Bonificada", "variable", 30, 85, 4.01, 4.10], ["Taxa Variável Base", "variable", 30, 85, 4.55, 4.70]]],
  ["ABANCA Portugal", "https://www.abanca.pt/pt/", [["Taxa Mista 2 anos", "mixed", 30, 85, 3.10, 4.55]]],
  ["EuroBic Abanca", "https://www.eurobic.pt/particulares/credito/credito-habitacao", [["Taxa Mista 2 anos", "mixed", 30, 85, 3.15, 4.60]]],
  ["UCI Portugal", "https://www.uci.pt/credito-habitacao/", [["Taxa Mista 5 anos", "mixed", 30, 85, 3.45, 4.80]]],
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

  const uSant = "https://www.santander.pt/credito-habitacao";
  const uMont = "https://www.bancomontepio.pt/particulares/credito/credito-habitacao";
  const uAct = "https://www.activobank.pt/credito-habitacao";
  const [sant, mont, act] = await Promise.all([fetchHttp(uSant), fetchHttp(uMont), fetchHttp(uAct)]);

  if (sant.ok) {
    const rows = [];
    const m2 = sant.text.match(/TAEG\s+desde\s+(\d[.,]\d{1,2})%\s+e\s+TAN\s+de\s+(\d[.,]\d{2,3})%/i);
    if (m2 && validRate(parseNum(m2[2]))) rows.push({ lender: "Santander Portugal", name: "Taxa Mista 2 anos", type: "mixed", termYears: 30, fixedYears: 2, rate: parseNum(m2[2]), apr: parseNum(m2[1]), fee: "€0", feeNum: 0, maxLtv: 85, url: uSant, source: "live" });
    const m3 = sant.text.match(/primeiros\s+3\s+anos:\s*TAN\s+de\s+(\d[.,]\d{2,3})%\s+TAEG\s+de\s+(\d[.,]\d{1,2})%/i);
    if (m3 && validRate(parseNum(m3[1]))) rows.push({ lender: "Santander Portugal", name: "Taxa Mista 3 anos", type: "mixed", termYears: 30, fixedYears: 3, rate: parseNum(m3[1]), apr: parseNum(m3[2]), fee: "€0", feeNum: 0, maxLtv: 85, url: uSant, source: "live" });
    const m10 = sant.text.match(/Para\s+10\s+anos:\s*TAN\s+de\s+(\d[.,]\d{2,3})%\s+TAEG\s+de\s+(\d[.,]\d{1,2})%/i);
    if (m10 && validRate(parseNum(m10[1]))) rows.push({ lender: "Santander Portugal", name: "Taxa Fixa 10 anos", type: "fixed", termYears: 10, fixedYears: 10, rate: parseNum(m10[1]), apr: parseNum(m10[2]), fee: "€0", feeNum: 0, maxLtv: 85, url: uSant, source: "live" });
    addLive("Santander Portugal", uSant, "http", rows);
  }

  if (mont.ok) {
    const rows = [];
    const mFix = mont.text.match(/Taxa\s+fixa\s+de\s+(\d[.,]\d{2})%\s*\(2\s+anos\)\s+e\s+(\d[.,]\d{2})%\s*\(3\s+anos\)/i);
    if (mFix && validRate(parseNum(mFix[1]))) {
      rows.push({ lender: "Banco Montepio", name: "Taxa Mista 2 anos", type: "mixed", termYears: 30, fixedYears: 2, rate: parseNum(mFix[1]), fee: "€0", feeNum: 0, maxLtv: 85, url: uMont, source: "live" });
      if (validRate(parseNum(mFix[2]))) rows.push({ lender: "Banco Montepio", name: "Taxa Mista 3 anos", type: "mixed", termYears: 30, fixedYears: 3, rate: parseNum(mFix[2]), fee: "€0", feeNum: 0, maxLtv: 85, url: uMont, source: "live" });
    }
    const mVar = mont.text.match(/(\d[.,]\d{1,2})%\s*[–-]\s*TAN\s+vari[áa]vel\s+de\s+(\d[.,]\d{2,3})%/i);
    if (mVar && validRate(parseNum(mVar[2]))) rows.push({ lender: "Banco Montepio", name: "Taxa Variável (6M Euribor)", type: "variable", termYears: 30, fixedYears: 0, rate: parseNum(mVar[2]), apr: parseNum(mVar[1]), fee: "€0", feeNum: 0, maxLtv: 85, url: uMont, source: "live" });
    addLive("Banco Montepio", uMont, "http", rows);
  }

  if (act.ok) {
    const matches = [...act.text.matchAll(/(\d[.,]\d{1,2})%\s*-\s*TAN\s+vari[áa]vel\s+de\s+(\d[.,]\d{2,3})%/gi)];
    const rows = [];
    if (matches[0] && validRate(parseNum(matches[0][2]))) rows.push({ lender: "ActivoBank", name: "Taxa Variável Base (12M Euribor)", type: "variable", termYears: 30, fixedYears: 0, rate: parseNum(matches[0][2]), apr: parseNum(matches[0][1]), fee: "€0", feeNum: 0, maxLtv: 85, url: uAct, source: "live" });
    if (matches[1] && validRate(parseNum(matches[1][2]))) rows.push({ lender: "ActivoBank", name: "Taxa Variável Bonificada (12M Euribor)", type: "variable", termYears: 30, fixedYears: 0, rate: parseNum(matches[1][2]), apr: parseNum(matches[1][1]), fee: "€0", feeNum: 0, maxLtv: 85, url: uAct, source: "live" });
    addLive("ActivoBank", uAct, "http", rows);
  }

  // Selective headless Chrome: Bankinter Portugal
  const uBk = "https://www.bankinter.pt/credito-habitacao";
  const bk = await fetchPageTextHeadless(uBk, { timeoutMs: 22000, waitMs: 2500, locale: "pt-PT" });
  if (bk.ok) {
    const rows = [];
    const mFix = bk.text.match(/Taxa\s+Fixa\s+a\s+1\s+ano\s+de\s+(\d[.,]\d{2})%/i);
    if (mFix && validRate(parseNum(mFix[1]))) rows.push({ lender: "Bankinter Portugal", name: "Taxa Mista 1 ano (Bonificada)", type: "mixed", termYears: 30, fixedYears: 1, rate: parseNum(mFix[1]), fee: "€0", feeNum: 0, maxLtv: 85, url: uBk, source: "live" });
    const mVar = bk.text.match(/(\d[.,]\d{1,2})%\s*-\s*TAN\s+fixa\s+de\s+(\d[.,]\d{2,3})%\s+nos\s+primeiros\s+12\s+meses\s+e\s+TAN\s+Vari[áa]vel\s+de\s+(\d[.,]\d{2,3})%/i);
    if (mVar && validRate(parseNum(mVar[3]))) rows.push({ lender: "Bankinter Portugal", name: "Taxa Variável (12M Euribor)", type: "variable", termYears: 30, fixedYears: 0, rate: parseNum(mVar[3]), apr: parseNum(mVar[1]), fee: "€0", feeNum: 0, maxLtv: 85, url: uBk, source: "live" });
    addLive("Bankinter Portugal", uBk, "headless", rows);
  }

  for (const [lender, url, items] of PT_STARTER) {
    if (liveSet.has(lender)) continue;
    const rows = items.map(([name, type, termYears, maxLtv, rate, apr]) => ({
      lender, name, type, termYears, fixedYears: type === "fixed" ? termYears : (type === "mixed" ? 2 : 0), rate, apr, fee: "€0", feeNum: 0, maxLtv, url, source: "starter",
    }));
    products.push(...rows);
    lenders.push({ lender, status: "starter", source: "starter", scrapeMethod: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.lender.localeCompare(b.lender));
  return {
    country: "PT",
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
