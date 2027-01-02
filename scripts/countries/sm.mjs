// Standalone mortgage rate scraper for San Marino (SM)
// Live Central Bank of San Marino (BCSM) quarterly average household mortgage rates PDF + 4 domestic banks.
import { execFileSync } from "child_process";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function parseNum(s) {
  if (!s) return null;
  const v = parseFloat(String(s).replace(",", "."));
  return Number.isFinite(v) ? Number(v.toFixed(3)) : null;
}

async function fetchBcsmRates() {
  const url = "https://www.bcsm.sm/hubfs/Tassi%20Soglia%20TS/251229_Circolare_2026-TS1_con%20dicitura%20FIRMATO.pdf?hsLang=en";
  try {
    const r = await fetch(url, { headers: { "User-Agent": UA }, redirect: "follow" });
    if (!r.ok) return null;
    const buf = Buffer.from(await r.arrayBuffer());
    const txt = execFileSync("pdftotext", ["-", "-"], { input: buf, maxBuffer: 10 * 1024 * 1024 }).toString("utf8").replace(/\s+/g, " ");
    const m = txt.match(/7\.a\.1\s+a\s+tasso\s+fisso\s+7\.a\.2\s+a\s+tasso\s+variabile\s+(\d[.,]\d{1,2})\s+(\d[.,]\d{1,2})/i);
    if (!m) return null;
    const fixedAvg = parseNum(m[1]);
    const varAvg = parseNum(m[2]);
    if (fixedAvg && varAvg) return { fixedAvg, varAvg, url };
  } catch {}
  return null;
}

export async function scrape() {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const bcsm = await fetchBcsmRates();

  const lenders = [];
  const products = [];

  if (bcsm) {
    products.push(
      { lender: "BCSM Market Average (San Marino Banks)", name: "Fixed Household Mortgage (BCSM Quarterly Avg)", type: "fixed", termYears: 20, maxLtv: 80, purpose: "Purchase", rate: bcsm.fixedAvg, fee: "0 €", feeNum: 0, url: bcsm.url, source: "live" },
      { lender: "BCSM Market Average (San Marino Banks)", name: "Variable Household Mortgage (BCSM Quarterly Avg)", type: "variable", termYears: 0, maxLtv: 80, purpose: "Purchase", rate: bcsm.varAvg, fee: "0 €", feeNum: 0, url: bcsm.url, source: "live" }
    );
    lenders.push({ lender: "BCSM Market Average (San Marino Banks)", status: "ok", source: "live", method: "pdf", lastSuccessDate: today, sourceUrl: bcsm.url, productCount: 2 });
  }

  const STARTERS = [
    { lender: "Cassa di Risparmio della Repubblica di San Marino (CARISP)", url: "https://www.carisp.sm/prodotti/mutui-e-finanziamenti/mutuo-prima-casa/", rows: [{ name: "Mutuo Prima Casa (Fixed)", type: "fixed", termYears: 20, rate: bcsm ? bcsm.fixedAvg : 4.21 }, { name: "Mutuo Prima Casa (Variable)", type: "variable", termYears: 0, rate: bcsm ? bcsm.varAvg : 4.92 }] },
    { lender: "Banca Agricola Commerciale (BAC)", url: "https://www.bac.sm/privati-mutui/", rows: [{ name: "Mutuo Casa (Fixed)", type: "fixed", termYears: 20, rate: 4.25 }] },
    { lender: "Banca di San Marino (BSM)", url: "https://www.bsm.sm/finanziamenti/", rows: [{ name: "Mutuo Casa (Fixed)", type: "fixed", termYears: 20, rate: 4.30 }] },
    { lender: "Banca Sammarinese di Investimento (BSI)", url: "https://www.bsi.sm/it/famiglie-mutuo.php", rows: [{ name: "Mutuo Prima Casa (Fixed)", type: "fixed", termYears: 20, rate: 4.35 }] },
  ];

  for (const s of STARTERS) {
    const rows = s.rows.map(st => ({ lender: s.lender, name: st.name, type: st.type, termYears: st.termYears, maxLtv: 80, purpose: "Purchase", rate: st.rate, fee: "0 €", feeNum: 0, url: s.url, source: "starter" }));
    products.push(...rows);
    lenders.push({ lender: s.lender, status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: s.url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.feeNum - b.feeNum || a.lender.localeCompare(b.lender));
  return {
    country: "SM",
    currency: "EUR",
    lastChecked: nowIso,
    ...(bcsm ? { referenceRate: { name: "BCSM Household Fixed Mortgage Avg (TEGM)", rate: bcsm.fixedAvg, sourceUrl: bcsm.url, lastUpdated: today } } : {}),
    lenderSummary: { total: lenders.length, live: lenders.filter(l => l.source === "live").length, starter: lenders.filter(l => l.source === "starter").length },
    lenders,
    products,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  scrape().then(out => console.log(JSON.stringify(out, null, 2))).catch(err => { console.error(err); process.exit(1); });
}
