// Standalone mortgage rate scraper for Faroe Islands (FO)
// Plain HTTP (Betri Banki) + official PDF rate sheets (Føroya Banki, Suðuroyar Sparikassi).
import { execFileSync } from "child_process";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function parseNum(s) {
  if (!s) return null;
  const v = parseFloat(String(s).replace(",", "."));
  return Number.isFinite(v) ? Number(v.toFixed(3)) : null;
}

function htmlToText(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&")
    .replace(/&aacute;/gi, "á").replace(/&uacute;/gi, "ú").replace(/&eth;/gi, "ð")
    .replace(/&oslash;/gi, "ø").replace(/&iacute;/gi, "í").replace(/&oacute;/gi, "ó")
    .replace(/\s+/g, " ").trim();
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

  // 1. Betri Banki (plain HTTP)
  try {
    const url = "https://www.betri.fo/fo/banki/snarvegir/rentur";
    const r = await fetch(url, { headers: { "User-Agent": UA }, redirect: "follow" });
    if (r.ok) {
      const txt = htmlToText(await r.text());
      const rows = [];
      const mGreen = txt.match(/Bústaðarlán\s*-\s*elorka\/fjarhiti\s+(\d[.,]\d{1,2})%\s+(\d[.,]\d{1,2})%\s+(\d[.,]\d{1,2})%/i);
      if (mGreen) {
        const rate = parseNum(mGreen[1]), apr = parseNum(mGreen[3]);
        if (rate >= 2 && rate <= 12) rows.push({ lender: "Betri Banki", name: "Variable Green Home Loan (Bústaðarlán elorka/fjarhiti)", type: "variable", termYears: 0, maxLtv: 80, purpose: "Purchase", rate, ...(apr ? { apr } : {}), fee: "0 kr", feeNum: 0, url, source: "live" });
      }
      const mStd = txt.match(/Bústaðarlán\s+(\d[.,]\d{1,2})%\s+\d[.,]\d{1,2}%\s+(\d[.,]\d{1,2})%\s+\d[.,]\d{1,2}%\s+(\d[.,]\d{1,2})%/i);
      if (mStd) {
        const rate = parseNum(mStd[1]), apr = parseNum(mStd[3]);
        if (rate >= 2 && rate <= 12) rows.push({ lender: "Betri Banki", name: "Variable Home Loan (Bústaðarlán)", type: "variable", termYears: 0, maxLtv: 80, purpose: "Purchase", rate, ...(apr ? { apr } : {}), fee: "0 kr", feeNum: 0, url, source: "live" });
      }
      if (rows.length > 0) {
        liveSet.add("Betri Banki");
        products.push(...rows);
        lenders.push({ lender: "Betri Banki", status: "ok", source: "live", method: "http", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
      }
    }
  } catch {}

  // 2. Føroya Banki (official PDF rate sheet)
  try {
    const pUrl = "https://www.bankin.fo/-/media/banknordik/files/priser-og-vilkaar/fo/rentuyvirlit/rentuyvirlit_fo.pdf";
    const homeUrl = "https://www.bankin.fo/privat/taenastur/lan/lan-til-bustad";
    const txt = await fetchPdfText(pUrl);
    if (txt) {
      const flat = txt.replace(/\s+/g, " ");
      const rows = [];
      const mStd = flat.match(/Bústaðarlán\s+C\s+\d+\s+Áljóðandi renta\s+(\d[.,]\d{1,2})%[\s\S]{0,120}?ÁKP\s+(\d[.,]\d{1,2})%/i);
      if (mStd) {
        const rate = parseNum(mStd[1]), apr = parseNum(mStd[2]);
        if (rate >= 2 && rate <= 12) rows.push({ lender: "Føroya Banki", name: "Variable Home Loan (Bústaðarlán)", type: "variable", termYears: 0, maxLtv: 80, purpose: "Purchase", rate, ...(apr ? { apr } : {}), fee: "2% + 1,500 kr", feeNum: 1500, url: homeUrl, source: "live" });
      }
      const mOrk = flat.match(/Orkulán\s+\d+\s+Áljóðandi renta\s+(\d[.,]\d{1,2})%[\s\S]{0,120}?ÁKP\s+(\d[.,]\d{1,2})%/i);
      if (mOrk) {
        const rate = parseNum(mOrk[1]), apr = parseNum(mOrk[2]);
        if (rate >= 2 && rate <= 12) rows.push({ lender: "Føroya Banki", name: "Variable Energy Home Loan (Orkulán)", type: "variable", termYears: 0, maxLtv: 80, purpose: "Purchase", rate, ...(apr ? { apr } : {}), fee: "2% + 1,500 kr", feeNum: 1500, url: homeUrl, source: "live" });
      }
      if (rows.length > 0) {
        liveSet.add("Føroya Banki");
        products.push(...rows);
        lenders.push({ lender: "Føroya Banki", status: "ok", source: "live", method: "pdf", lastSuccessDate: today, sourceUrl: pUrl, productCount: rows.length });
      }
    }
  } catch {}

  // 3. Suðuroyar Sparikassi (official PDF rate sheet discovered from homepage)
  try {
    const homeUrl = "https://www.ss.fo/";
    let pUrl = "https://www.ss.fo/-/media/suduroyarsparikassi/rentutalvur/rentutalva-ssfo-pr-26-oktober-2026.pdf";
    const hRes = await fetch(homeUrl, { headers: { "User-Agent": UA } }).catch(() => null);
    if (hRes && hRes.ok) {
      const h = await hRes.text();
      const m = h.match(/href="([^"]*rentutalv[^"]*\.pdf[^"]*)"/i);
      if (m) pUrl = m[1].startsWith("http") ? m[1] : "https://www.ss.fo" + m[1].replace(/&amp;/g, "&");
    }
    const txt = await fetchPdfText(pUrl);
    if (txt) {
      const flat = txt.replace(/\s+/g, " ");
      const rows = [];
      const mGreen = flat.match(/Grønt\s+Bústaðarlán1\s+(\d[.,]\d{1,2})\s+\d[.,]\d{1,2}\s+(\d[.,]\d{1,2})\s+\d[.,]\d{1,2}\s+(\d[.,]\d{1,2})/i);
      if (mGreen) {
        const rate = parseNum(mGreen[1]), apr = parseNum(mGreen[3]);
        if (rate >= 2 && rate <= 12) rows.push({ lender: "Suðuroyar Sparikassi", name: "Variable Green Home Loan (Grønt Bústaðarlán)", type: "variable", termYears: 0, maxLtv: 80, purpose: "Purchase", rate, ...(apr ? { apr } : {}), fee: "0 kr", feeNum: 0, url: "https://www.ss.fo/lan/bustad", source: "live" });
      }
      const mStd = flat.match(/Hybrid\s+Bústaðarlán\s+(\d[.,]\d{1,2})\s+\d[.,]\d{1,2}\s+(\d[.,]\d{1,2})\s+\d[.,]\d{1,2}\s+(\d[.,]\d{1,2})/i)
        || flat.match(/(?<!Grønt\s)Bústaðarlán\s+(\d[.,]\d{1,2})\s+\d[.,]\d{1,2}\s+(\d[.,]\d{1,2})\s+\d[.,]\d{1,2}\s+(\d[.,]\d{1,2})/i);
      if (mStd) {
        const rate = parseNum(mStd[1]), apr = parseNum(mStd[3]);
        if (rate >= 2 && rate <= 12) rows.push({ lender: "Suðuroyar Sparikassi", name: "Variable Home Loan (Bústaðarlán)", type: "variable", termYears: 0, maxLtv: 80, purpose: "Purchase", rate, ...(apr ? { apr } : {}), fee: "0 kr", feeNum: 0, url: "https://www.ss.fo/lan/bustad", source: "live" });
      }
      if (rows.length > 0) {
        liveSet.add("Suðuroyar Sparikassi");
        products.push(...rows);
        lenders.push({ lender: "Suðuroyar Sparikassi", status: "ok", source: "live", method: "pdf", lastSuccessDate: today, sourceUrl: pUrl, productCount: rows.length });
      }
    }
  } catch {}

  const STARTERS = [
    { lender: "Betri Banki", url: "https://www.betri.fo/fo/banki/snarvegir/rentur", rows: [{ name: "Variable Home Loan (Bústaðarlán)", type: "variable", termYears: 0, rate: 4.65, apr: 5.25 }] },
    { lender: "Føroya Banki", url: "https://www.bankin.fo/privat/taenastur/lan/lan-til-bustad", rows: [{ name: "Variable Home Loan (Bústaðarlán)", type: "variable", termYears: 0, rate: 4.65, apr: 5.35 }] },
    { lender: "Suðuroyar Sparikassi", url: "https://www.ss.fo/lan/bustad", rows: [{ name: "Variable Home Loan (Bústaðarlán)", type: "variable", termYears: 0, rate: 5.00, apr: 5.61 }] },
    { lender: "Norðoya Sparikassi", url: "https://www.ns.fo/privat/tanastur/lan/bustadarlan", rows: [{ name: "Variable Home Loan (Bústaðarlán)", type: "variable", termYears: 0, rate: 4.85 }] },
  ];

  for (const s of STARTERS) {
    if (liveSet.has(s.lender)) continue;
    const rows = s.rows.map(st => ({ lender: s.lender, name: st.name, type: st.type, termYears: st.termYears, maxLtv: 80, purpose: "Purchase", rate: st.rate, ...(st.apr ? { apr: st.apr } : {}), fee: "0 kr", feeNum: 0, url: s.url, source: "starter" }));
    products.push(...rows);
    lenders.push({ lender: s.lender, status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: s.url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.feeNum - b.feeNum || a.lender.localeCompare(b.lender));
  return {
    country: "FO",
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
