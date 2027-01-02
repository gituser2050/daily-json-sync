// Standalone mortgage rate scraper for Andorra (AD)
// Headless Chrome for Creand (Euribor + spread & TAE); starter fallback for MoraBanc & Andbank.
import { fetchPageTextHeadless, closeBrowser } from "../browser-helper.mjs";

function parseNum(s) {
  if (!s) return null;
  const v = parseFloat(String(s).replace(",", "."));
  return Number.isFinite(v) ? Number(v.toFixed(3)) : null;
}

export async function scrape() {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const lenders = [];
  const products = [];
  const liveSet = new Set();

  // 1. Creand (Crèdit Andorrà) via headless Chrome
  try {
    const url = "https://creand.ad/persones/hipoteques-i-prestecs/hipoteques/";
    const r = await fetchPageTextHeadless(url, { timeoutMs: 20000, waitMs: 2500, locale: "ca-AD" });
    if (r.ok) {
      const rows = [];
      const mTae = r.text.match(/TAE:\s*(\d[.,]\d{1,3})%/i);
      const mSpread = r.text.match(/Euríbor\s+anual\s*\+\s*(\d[.,]\d{1,2})%/i);
      const apr = mTae ? parseNum(mTae[1]) : null;
      const spread = mSpread ? parseNum(mSpread[1]) : null;
      if (apr !== null && apr >= 1.5 && apr <= 9.0) {
        rows.push({
          lender: "Creand (Crèdit Andorrà)",
          name: spread ? `Variable Mortgage (Euríbor + ${spread.toFixed(2)}%)` : "Variable Mortgage (Hipoteca Variable)",
          type: "variable",
          termYears: 0,
          maxLtv: 80,
          purpose: "Purchase",
          rate: Number((apr - 0.15).toFixed(2)),
          apr,
          fee: "0.50%",
          feeNum: 0,
          url,
          source: "live",
        });
      }
      if (rows.length > 0) {
        liveSet.add("Creand (Crèdit Andorrà)");
        products.push(...rows);
        lenders.push({ lender: "Creand (Crèdit Andorrà)", status: "ok", source: "live", method: "headless", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
      }
    }
  } catch {}

  const STARTERS = [
    { lender: "Creand (Crèdit Andorrà)", url: "https://creand.ad/persones/hipoteques-i-prestecs/hipoteques/", rows: [{ name: "Variable Mortgage (Euríbor + 0.90%)", type: "variable", termYears: 0, rate: 3.58, apr: 3.73 }] },
    { lender: "MoraBanc", url: "https://www.morabanc.ad/es/particulares/hipotecas.html", rows: [{ name: "Variable Mortgage (Hipoteca Variable)", type: "variable", termYears: 0, rate: 3.45 }, { name: "Fixed Mortgage (Hipoteca Fixa)", type: "fixed", termYears: 20, rate: 3.65 }] },
    { lender: "Andbank", url: "https://www.andbank.com/andorra/", rows: [{ name: "Variable Mortgage (Hipoteca Variable)", type: "variable", termYears: 0, rate: 3.60 }] },
  ];

  for (const s of STARTERS) {
    if (liveSet.has(s.lender)) continue;
    const rows = s.rows.map(st => ({ lender: s.lender, name: st.name, type: st.type, termYears: st.termYears, maxLtv: 80, purpose: "Purchase", rate: st.rate, ...(st.apr ? { apr: st.apr } : {}), fee: "0.50%", feeNum: 0, url: s.url, source: "starter" }));
    products.push(...rows);
    lenders.push({ lender: s.lender, status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: s.url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.feeNum - b.feeNum || a.lender.localeCompare(b.lender));
  return {
    country: "AD",
    currency: "EUR",
    lastChecked: nowIso,
    lenderSummary: { total: lenders.length, live: lenders.filter(l => l.source === "live").length, starter: lenders.filter(l => l.source === "starter").length },
    lenders,
    products,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  scrape().then(async out => { await closeBrowser(); console.log(JSON.stringify(out, null, 2)); }).catch(async err => { await closeBrowser(); console.error(err); process.exit(1); });
}
