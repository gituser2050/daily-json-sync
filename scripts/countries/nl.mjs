// Netherlands (NL) residential mortgage rate scraper
// Plain HTTP: Florius, Lloyds Bank NL, Lot Hypotheken, MUNT Hypotheken, Argenta NL
// Selective headless Chrome: Rabobank, ASN Bank, Nationale-Nederlanden (NN), a.s.r. Hypotheken
import { fetchPageTextHeadless, runHeadlessBatch, closeBrowser } from "../browser-helper.mjs";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function cleanHtml(html) {
  return String(html || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&gt;/gi, ">")
    .replace(/&lt;/gi, "<")
    .replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ")
    .trim();
}

async function fetchHttp(url, timeoutMs = 12000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": UA, "Accept-Language": "nl-NL,nl;q=0.9,en;q=0.8" },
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

function extractPeriodRate(text, pattern) {
  const m = text.match(pattern);
  if (!m) return null;
  const v = parseEuNum(m[1]);
  return validRate(v) ? v : null;
}

const NL_STARTER = [
  ["ABN AMRO", "https://www.abnamro.nl/nl/prive/hypotheken/actuele-hypotheekrente/index.html", [["5yr Fixed Annuity (NHG)", "fixed", 5, 100, 3.85], ["10yr Fixed Annuity (NHG)", "fixed", 10, 100, 3.95], ["20yr Fixed Annuity (NHG)", "fixed", 20, 100, 4.30]]],
  ["Rabobank", "https://www.rabobank.nl/particulieren/hypotheek/hypotheekrente", [["5yr Fixed Annuity (NHG)", "fixed", 5, 100, 4.06], ["10yr Fixed Annuity (NHG)", "fixed", 10, 100, 4.15], ["20yr Fixed Annuity (NHG)", "fixed", 20, 100, 4.45]]],
  ["ING Netherlands", "https://www.ing.nl/particulier/hypotheek/actuele-hypotheekrente", [["5yr Fixed Annuity (NHG)", "fixed", 5, 100, 3.90], ["10yr Fixed Annuity (NHG)", "fixed", 10, 100, 4.00], ["20yr Fixed Annuity (NHG)", "fixed", 20, 100, 4.35]]],
  ["ASN Bank", "https://www.asnbank.nl/hypotheek/hypotheekrentes.html", [["10yr Fixed Annuity (NHG)", "fixed", 10, 100, 3.95], ["10yr Fixed Annuity (Standard)", "fixed", 10, 100, 4.16]]],
  ["Florius", "https://www.florius.nl/hypotheekrente", [["5yr Fixed Annuity (NHG)", "fixed", 5, 100, 3.92], ["10yr Fixed Annuity (NHG)", "fixed", 10, 100, 4.06], ["20yr Fixed Annuity (NHG)", "fixed", 20, 100, 4.40]]],
  ["Obvion", "https://www.obvion.nl/hypotheekrente", [["5yr Fixed Annuity (NHG)", "fixed", 5, 100, 3.95], ["10yr Fixed Annuity (NHG)", "fixed", 10, 100, 4.08], ["20yr Fixed Annuity (NHG)", "fixed", 20, 100, 4.42]]],
  ["Nationale-Nederlanden (NN)", "https://www.nn.nl/hypotheken/hypotheekrente", [["Variable Rate (NHG)", "variable", 0, 100, 4.40], ["10yr Fixed Annuity (NHG)", "fixed", 10, 100, 4.05], ["20yr Fixed Annuity (NHG)", "fixed", 20, 100, 4.38]]],
  ["Aegon", "https://www.aegon.nl/particulier/hypotheek/hypotheekrente", [["10yr Fixed Annuity (NHG)", "fixed", 10, 100, 4.04], ["20yr Fixed Annuity (NHG)", "fixed", 20, 100, 4.38]]],
  ["Lloyds Bank NL", "https://www.lloydsbank.nl/hypotheken/actuele-rentes-hypotheken", [["Variable Rate (NHG)", "variable", 0, 100, 3.70], ["5yr Fixed Annuity (NHG)", "fixed", 5, 100, 4.08], ["10yr Fixed Annuity (NHG)", "fixed", 10, 100, 4.15]]],
  ["MUNT Hypotheken", "https://www.munthypotheken.nl/rente/", [["Variable Rate (NHG)", "variable", 0, 100, 3.90], ["5yr Fixed Annuity (NHG)", "fixed", 5, 100, 4.01], ["10yr Fixed Annuity (NHG)", "fixed", 10, 100, 4.10]]],
  ["Triodos Bank", "https://www.triodos.nl/hypotheek", [["10yr Fixed Green Mortgage (NHG)", "fixed", 10, 100, 4.02], ["20yr Fixed Green Mortgage (NHG)", "fixed", 20, 100, 4.35]]],
  ["BLG Wonen", "https://www.blgwonen.nl/hypotheek/actuele-hypotheekrente.html", [["10yr Fixed Annuity (NHG)", "fixed", 10, 100, 4.05], ["20yr Fixed Annuity (NHG)", "fixed", 20, 100, 4.39]]],
  ["a.s.r. Hypotheken", "https://www.asr.nl/hypotheek/hypotheekrente", [["Variable Rate (NHG)", "variable", 0, 100, 4.21], ["10yr Fixed Annuity (NHG)", "fixed", 10, 100, 4.31], ["20yr Fixed Annuity (NHG)", "fixed", 20, 100, 4.44]]],
  ["Argenta NL", "https://www.argenta.nl/hypotheek-argenta/hypotheekrente-overzicht", [["1yr Fixed Annuity (NHG)", "fixed", 1, 100, 4.03], ["12yr Fixed Annuity (NHG)", "fixed", 12, 100, 4.17]]],
  ["Lot Hypotheken", "https://www.lothypotheken.nl/rentes", [["10yr Fixed Annuity (NHG)", "fixed", 10, 100, 4.23], ["10yr Fixed Annuity (<=80% LTV)", "fixed", 10, 80, 4.47]]],
  ["Vista Hypotheken", "https://www.vistahypotheken.nl/hypotheekrente", [["10yr Fixed Annuity (NHG)", "fixed", 10, 100, 4.04], ["20yr Fixed Annuity (NHG)", "fixed", 20, 100, 4.38]]],
  ["RegioBank", "https://www.regiobank.nl/hypotheken/hypotheekrente.html", [["10yr Fixed Annuity (NHG)", "fixed", 10, 100, 4.05], ["20yr Fixed Annuity (NHG)", "fixed", 20, 100, 4.40]]],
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

  // 1. Plain HTTP scrapers (5 lenders)
  const [florius, lloyds, lot, munt, argenta] = await Promise.all([
    fetchHttp("https://www.florius.nl/hypotheekrente"),
    fetchHttp("https://www.lloydsbank.nl/hypotheken/actuele-rentes-hypotheken"),
    fetchHttp("https://www.lothypotheken.nl/rentes"),
    fetchHttp("https://www.munthypotheken.nl/rente/"),
    fetchHttp("https://www.argenta.nl/hypotheek-argenta/hypotheekrente-overzicht"),
  ]);

  if (florius.ok) {
    const url = "https://www.florius.nl/hypotheekrente";
    const rows = [];
    for (const [yr, label] of [[5, "5yr Fixed Annuity (NHG)"], [10, "10yr Fixed Annuity (NHG)"], [15, "15yr Fixed Annuity (NHG)"], [20, "20yr Fixed Annuity (NHG)"]]) {
      const r = extractPeriodRate(florius.text, new RegExp(`Rentevastperiode\\s+${yr}\\s+jaar:\\s*(\\d[.,]\\d{2})\\s*%`, "i"));
      if (r !== null) rows.push({ lender: "Florius", name: label, type: "fixed", termYears: yr, fixedYears: yr, rate: r, fee: "€0", feeNum: 0, maxLtv: 100, url, source: "live" });
    }
    addLive("Florius", url, "http", rows);
  }

  if (lloyds.ok) {
    const url = "https://www.lloydsbank.nl/hypotheken/actuele-rentes-hypotheken";
    const rows = [];
    const rVar = extractPeriodRate(lloyds.text, /Variabel\s+(\d[.,]\d{2})%/i);
    if (rVar !== null) rows.push({ lender: "Lloyds Bank NL", name: "Variable Rate (NHG)", type: "variable", termYears: 0, fixedYears: 0, rate: rVar, fee: "€0", feeNum: 0, maxLtv: 100, url, source: "live" });
    for (const yr of [1, 5, 10, 20]) {
      const r = extractPeriodRate(lloyds.text, new RegExp(`\\b${yr}\\s+jaar\\s+(\\d[.,]\\d{2})%`, "i"));
      if (r !== null) rows.push({ lender: "Lloyds Bank NL", name: `${yr}yr Fixed Annuity (NHG)`, type: "fixed", termYears: yr, fixedYears: yr, rate: r, fee: "€0", feeNum: 0, maxLtv: 100, url, source: "live" });
    }
    addLive("Lloyds Bank NL", url, "http", rows);
  }

  if (lot.ok) {
    const url = "https://www.lothypotheken.nl/rentes";
    const m = lot.text.match(/106\s*%\s*MW\s+(\d[.,]\d{2})%\s+(\d[.,]\d{2})%/i);
    const rows = [];
    if (m) {
      const r1 = parseEuNum(m[1]), r2 = parseEuNum(m[2]);
      if (validRate(r1)) rows.push({ lender: "Lot Hypotheken", name: "Fixed Annuity (NHG)", type: "fixed", termYears: 10, fixedYears: 10, rate: r1, fee: "€0", feeNum: 0, maxLtv: 100, url, source: "live" });
      if (validRate(r2)) rows.push({ lender: "Lot Hypotheken", name: "Fixed Annuity (<=80% LTV)", type: "fixed", termYears: 10, fixedYears: 10, rate: r2, fee: "€0", feeNum: 0, maxLtv: 80, url, source: "live" });
    }
    addLive("Lot Hypotheken", url, "http", rows);
  }

  if (munt.ok) {
    const url = "https://www.munthypotheken.nl/rente/";
    const rows = [];
    const rVar = extractPeriodRate(munt.text, /Variabel\s+(\d[.,]\d{2})%/i);
    if (rVar !== null) rows.push({ lender: "MUNT Hypotheken", name: "Variable Rate (NHG)", type: "variable", termYears: 0, fixedYears: 0, rate: rVar, fee: "€0", feeNum: 0, maxLtv: 100, url, source: "live" });
    for (const yr of [5, 10, 20]) {
      const r = extractPeriodRate(munt.text, new RegExp(`\\b${yr}\\s+jaar\\s+(\\d[.,]\\d{2})%`, "i"));
      if (r !== null) rows.push({ lender: "MUNT Hypotheken", name: `${yr}yr Fixed Annuity (NHG)`, type: "fixed", termYears: yr, fixedYears: yr, rate: r, fee: "€0", feeNum: 0, maxLtv: 100, url, source: "live" });
    }
    addLive("MUNT Hypotheken", url, "http", rows);
  }

  if (argenta.ok) {
    const url = "https://www.argenta.nl/hypotheek-argenta/hypotheekrente-overzicht";
    const rows = [];
    for (const yr of [1, 5, 10, 12, 20]) {
      const r = extractPeriodRate(argenta.text, new RegExp(`\\b${yr}\\s+jaar\\s+(\\d[.,]\\d{2})%`, "i"));
      if (r !== null) rows.push({ lender: "Argenta NL", name: `${yr}yr Fixed Annuity (NHG)`, type: "fixed", termYears: yr, fixedYears: yr, rate: r, fee: "€0", feeNum: 0, maxLtv: 100, url, source: "live" });
    }
    addLive("Argenta NL", url, "http", rows);
  }

  // 2. Selective headless Chrome (4 JS-rendered lenders)
  const hlSpecs = [
    { lender: "Rabobank", url: "https://www.rabobank.nl/particulieren/hypotheek/hypotheekrente" },
    { lender: "ASN Bank", url: "https://www.asnbank.nl/hypotheek/hypotheekrentes.html" },
    { lender: "Nationale-Nederlanden (NN)", url: "https://www.nn.nl/hypotheken/hypotheekrente" },
    { lender: "a.s.r. Hypotheken", url: "https://www.asr.nl/hypotheek/hypotheekrente" },
  ];
  await runHeadlessBatch(hlSpecs, async spec => {
    const res = await fetchPageTextHeadless(spec.url, { timeoutMs: 22000, waitMs: 2500, locale: "nl-NL" });
    if (!res.ok) return;
    const t = res.text;
    const rows = [];
    if (spec.lender === "Rabobank") {
      for (const yr of [1, 5, 10, 20]) {
        const r = extractPeriodRate(t, new RegExp(`\\b${yr}\\s+jaar\\s+(\\d[.,]\\d{2})%`, "i"));
        if (r !== null) rows.push({ lender: spec.lender, name: `${yr}yr Fixed Annuity (NHG)`, type: "fixed", termYears: yr, fixedYears: yr, rate: r, fee: "€0", feeNum: 0, maxLtv: 100, url: spec.url, source: "live" });
      }
    } else if (spec.lender === "ASN Bank") {
      const r1 = extractPeriodRate(t, /ASN\s+Bespaarhypotheek\s+(\d[.,]\d{2})%/i);
      const r2 = extractPeriodRate(t, /ASN\s+Hypotheek\s+(\d[.,]\d{2})%/i);
      if (r1 !== null) rows.push({ lender: spec.lender, name: "10yr Fixed ASN Bespaarhypotheek (NHG)", type: "fixed", termYears: 10, fixedYears: 10, rate: r1, fee: "€0", feeNum: 0, maxLtv: 100, url: spec.url, source: "live" });
      if (r2 !== null) rows.push({ lender: spec.lender, name: "10yr Fixed ASN Hypotheek (NHG)", type: "fixed", termYears: 10, fixedYears: 10, rate: r2, fee: "€0", feeNum: 0, maxLtv: 100, url: spec.url, source: "live" });
    } else if (spec.lender === "Nationale-Nederlanden (NN)") {
      const rVar = extractPeriodRate(t, /Variabel\s+(\d[.,]\d{2})%/i);
      if (rVar !== null) rows.push({ lender: spec.lender, name: "Variable Rate (NHG)", type: "variable", termYears: 0, fixedYears: 0, rate: rVar, fee: "€0", feeNum: 0, maxLtv: 100, url: spec.url, source: "live" });
      for (const yr of [1, 5, 10, 20]) {
        const r = extractPeriodRate(t, new RegExp(`\\b${yr}\\s+jaar\\s+(\\d[.,]\\d{2})%`, "i"));
        if (r !== null) rows.push({ lender: spec.lender, name: `${yr}yr Fixed Annuity (NHG)`, type: "fixed", termYears: yr, fixedYears: yr, rate: r, fee: "€0", feeNum: 0, maxLtv: 100, url: spec.url, source: "live" });
      }
    } else if (spec.lender === "a.s.r. Hypotheken") {
      const rVar = extractPeriodRate(t, /Maandvariabel\s+(\d[.,]\d{2})%/i);
      if (rVar !== null) rows.push({ lender: spec.lender, name: "Monthly Variable Rate (NHG)", type: "variable", termYears: 0, fixedYears: 0, rate: rVar, fee: "€0", feeNum: 0, maxLtv: 100, url: spec.url, source: "live" });
      const m = t.match(/Rentepercentage\s+(\d[.,]\d{2})%\s+(\d[.,]\d{2})%/i);
      if (m) {
        const r10 = parseEuNum(m[1]), r20 = parseEuNum(m[2]);
        if (validRate(r10)) rows.push({ lender: spec.lender, name: "10yr Fixed Annuity (NHG)", type: "fixed", termYears: 10, fixedYears: 10, rate: r10, fee: "€0", feeNum: 0, maxLtv: 100, url: spec.url, source: "live" });
        if (validRate(r20)) rows.push({ lender: spec.lender, name: "20yr Fixed Annuity (NHG)", type: "fixed", termYears: 20, fixedYears: 20, rate: r20, fee: "€0", feeNum: 0, maxLtv: 100, url: spec.url, source: "live" });
      }
    }
    addLive(spec.lender, spec.url, "headless", rows);
  }, 4);

  // 3. Starter fallback
  for (const [lender, url, items] of NL_STARTER) {
    if (liveSet.has(lender)) continue;
    const rows = items.map(([name, type, termYears, maxLtv, rate]) => ({
      lender, name, type, termYears, fixedYears: termYears, rate, fee: "€0", feeNum: 0, maxLtv, url, source: "starter",
    }));
    products.push(...rows);
    lenders.push({ lender, status: "starter", source: "starter", scrapeMethod: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.lender.localeCompare(b.lender));
  return {
    country: "NL",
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
