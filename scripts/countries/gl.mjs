// Standalone mortgage rate scraper for Greenland (GL)
// Official PDF rate sheets for both commercial banks in Greenland: GrønlandsBANKEN & Føroya Banki Grønland.
import { execFileSync } from "child_process";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function parseNum(s) {
  if (!s) return null;
  const v = parseFloat(String(s).replace(",", "."));
  return Number.isFinite(v) ? Number(v.toFixed(3)) : null;
}

async function fetchPdfText(url) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 15000);
  try {
    const r = await fetch(url, { headers: { "User-Agent": UA }, redirect: "follow", signal: ctrl.signal });
    if (!r.ok) return null;
    const buf = Buffer.from(await r.arrayBuffer());
    return execFileSync("pdftotext", ["-layout", "-", "-"], { input: buf, maxBuffer: 10 * 1024 * 1024 }).toString("utf8");
  } catch { return null; } finally { clearTimeout(t); }
}

export async function scrape() {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const lenders = [];
  const products = [];
  const liveSet = new Set();

  // 1. GrønlandsBANKEN (dynamically discover latest Prisbog PDF from priser-og-vilkaar page)
  try {
    const pageUrl = "https://www.banken.gl/da/om-os/priser-og-vilkaar/";
    let pUrl = "https://www.banken.gl/media/glqjoyam/prisbog-28-12-2026-dk.pdf";
    const hRes = await fetch(pageUrl, { headers: { "User-Agent": UA } }).catch(() => null);
    if (hRes && hRes.ok) {
      const h = await hRes.text();
      const m = h.match(/href="([^"]*prisbog[^"]*\.pdf[^"]*)"/i);
      if (m) pUrl = m[1].startsWith("http") ? m[1] : "https://www.banken.gl" + m[1];
    }
    const txt = await fetchPdfText(pUrl);
    if (txt) {
      const flat = txt.replace(/\s+/g, " ");
      const rows = [];
      const mBolig = flat.match(/Boliglån\s+Pålydende rente\s+(\d[.,]\d{1,3})\s*[–-]\s*\d[.,]\d{1,3}\s*%/i);
      if (mBolig) {
        const rate = parseNum(mBolig[1]);
        if (rate >= 2 && rate <= 15) rows.push({ lender: "GrønlandsBANKEN", name: "Variable Home Loan (Boliglån)", type: "variable", termYears: 0, maxLtv: 80, purpose: "Purchase", rate, fee: "2% + 1,500 kr", feeNum: 1500, url: "https://www.banken.gl/da/mit-liv/bolig/", source: "live" });
      }
      const mAndel = flat.match(/Andelsboliglån\s+Pålydende rente\s+(\d[.,]\d{1,3})\s*[–-]\s*\d[.,]\d{1,3}\s*%/i);
      if (mAndel) {
        const rate = parseNum(mAndel[1]);
        if (rate >= 2 && rate <= 15) rows.push({ lender: "GrønlandsBANKEN", name: "Variable Co-op Home Loan (Andelsboliglån)", type: "variable", termYears: 0, maxLtv: 80, purpose: "Purchase", rate, fee: "2% + 1,500 kr", feeNum: 1500, url: "https://www.banken.gl/da/mit-liv/bolig/", source: "live" });
      }
      const mNut = flat.match(/Nutarsaaneq[^%]{0,80}?Beløb\s*0\s*[–-]\s*300\.000\s*kr\.\s+(\d[.,]\d{1,3})\s*%/i);
      if (mNut) {
        const rate = parseNum(mNut[1]);
        if (rate >= 2 && rate <= 15) rows.push({ lender: "GrønlandsBANKEN", name: "Variable Green Renovation Loan (Nutarsaaneq)", type: "variable", termYears: 0, maxLtv: 80, purpose: "Purchase", rate, fee: "2% + 1,500 kr", feeNum: 1500, url: "https://www.banken.gl/da/mit-liv/bolig/", source: "live" });
      }
      if (rows.length > 0) {
        liveSet.add("GrønlandsBANKEN");
        products.push(...rows);
        lenders.push({ lender: "GrønlandsBANKEN", status: "ok", source: "live", method: "pdf", lastSuccessDate: today, sourceUrl: pUrl, productCount: rows.length });
      }
    }
  } catch {}

  // 2. Føroya Banki Grønland (formerly BankNordik Grønland)
  try {
    const pUrl = "https://www.bankin.fo/-/media/banknordik/files/priser-og-vilkaar/gl/renteoversigt/renteoversigt_gl.pdf";
    const homeUrl = "https://www.bankin.fo/";
    const txt = await fetchPdfText(pUrl);
    if (txt) {
      const flat = txt.replace(/\s+/g, " ");
      const rows = [];
      const mBolig = flat.match(/Boliglån\s+C\s+\d+\s+Pålydende rente\s+(\d[.,]\d{1,2})%[\s\S]{0,140}?ÅOP\s+(\d[.,]\d{1,2})%/i);
      if (mBolig) {
        const rate = parseNum(mBolig[1]), apr = parseNum(mBolig[2]);
        if (rate >= 2 && rate <= 15) rows.push({ lender: "Føroya Banki Grønland", name: "Variable Home Loan (Boliglån)", type: "variable", termYears: 0, maxLtv: 80, purpose: "Purchase", rate, ...(apr ? { apr } : {}), fee: "2% + 1,500 kr", feeNum: 1500, url: homeUrl, source: "live" });
      }
      const mAndel = flat.match(/Andelsboliglån\s+\d+\s+Pålydende rente\s+(\d[.,]\d{1,2})%[\s\S]{0,140}?ÅOP\s+(\d[.,]\d{1,2})%/i);
      if (mAndel) {
        const rate = parseNum(mAndel[1]), apr = parseNum(mAndel[2]);
        if (rate >= 2 && rate <= 15) rows.push({ lender: "Føroya Banki Grønland", name: "Variable Co-op Home Loan (Andelsboliglån)", type: "variable", termYears: 0, maxLtv: 80, purpose: "Purchase", rate, ...(apr ? { apr } : {}), fee: "2% + 1,500 kr", feeNum: 1500, url: homeUrl, source: "live" });
      }
      const mEn = flat.match(/Energilån\s+\d+\s+Pålydende rente\s+(\d[.,]\d{1,2})%[\s\S]{0,140}?ÅOP\s+(\d[.,]\d{1,2})%/i);
      if (mEn) {
        const rate = parseNum(mEn[1]), apr = parseNum(mEn[2]);
        if (rate >= 2 && rate <= 15) rows.push({ lender: "Føroya Banki Grønland", name: "Variable Energy Loan (Energilån)", type: "variable", termYears: 0, maxLtv: 80, purpose: "Purchase", rate, ...(apr ? { apr } : {}), fee: "2% + 1,500 kr", feeNum: 1500, url: homeUrl, source: "live" });
      }
      if (rows.length > 0) {
        liveSet.add("Føroya Banki Grønland");
        products.push(...rows);
        lenders.push({ lender: "Føroya Banki Grønland", status: "ok", source: "live", method: "pdf", lastSuccessDate: today, sourceUrl: pUrl, productCount: rows.length });
      }
    }
  } catch {}

  const STARTERS = [
    { lender: "GrønlandsBANKEN", url: "https://www.banken.gl/da/mit-liv/bolig/", rows: [{ name: "Variable Home Loan (Boliglån)", type: "variable", termYears: 0, rate: 5.70 }] },
    { lender: "Føroya Banki Grønland", url: "https://www.bankin.fo/", rows: [{ name: "Variable Home Loan (Boliglån)", type: "variable", termYears: 0, rate: 5.70, apr: 6.44 }] },
  ];

  for (const s of STARTERS) {
    if (liveSet.has(s.lender)) continue;
    const rows = s.rows.map(st => ({ lender: s.lender, name: st.name, type: st.type, termYears: st.termYears, maxLtv: 80, purpose: "Purchase", rate: st.rate, ...(st.apr ? { apr: st.apr } : {}), fee: "2% + 1,500 kr", feeNum: 1500, url: s.url, source: "starter" }));
    products.push(...rows);
    lenders.push({ lender: s.lender, status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: s.url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.feeNum - b.feeNum || a.lender.localeCompare(b.lender));
  return {
    country: "GL",
    currency: "DKK",
    lastChecked: nowIso,
    lenderSummary: { total: lenders.length, live: lenders.filter(l => l.source === "live").length, starter: lenders.filter(l => l.source === "starter").length },
    lenders,
    products,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  scrape().then(out => console.log(JSON.stringify(out, null, 2))).catch(err => { console.error(err); process.exit(1); });
}
