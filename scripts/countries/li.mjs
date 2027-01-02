// Standalone mortgage rate scraper for Liechtenstein (LI)
// CHF mortgage market (SARON / fixed-rate mortgages). Domestic banks price individually; starter roster with official URLs.
export async function scrape() {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const STARTERS = [
    { lender: "Liechtensteinische Landesbank (LLB)", url: "https://llb.li/de/private/finanzieren/wohnbau/hypotheken", rows: [{ name: "SARON Hypothek", type: "variable", termYears: 0, rate: 1.15 }, { name: "5yr Festhypothek", type: "fixed", termYears: 5, rate: 1.45 }, { name: "10yr Festhypothek", type: "fixed", termYears: 10, rate: 1.75 }] },
    { lender: "LGT Bank", url: "https://www.lgt.li/de/privatpersonen/finanzieren/hypotheken", rows: [{ name: "SARON Hypothek", type: "variable", termYears: 0, rate: 1.20 }, { name: "10yr Festhypothek", type: "fixed", termYears: 10, rate: 1.80 }] },
    { lender: "VP Bank", url: "https://www.vpbank.com/de-ch/private-banking/finanzierung/hypotheken-immobilienfinanzierungen/festsatzhypothek", rows: [{ name: "Festsatzhypothek (10yr)", type: "fixed", termYears: 10, rate: 1.85 }, { name: "Geldmarkthypothek (SARON)", type: "variable", termYears: 0, rate: 1.25 }] },
    { lender: "Sigma Bank", url: "https://www.sigmabank.com/", rows: [{ name: "Festhypothek (5yr)", type: "fixed", termYears: 5, rate: 1.60 }] },
    { lender: "Bank Frick", url: "https://www.bankfrick.li/", rows: [{ name: "Hypothekarkredit (Variable)", type: "variable", termYears: 0, rate: 1.40 }] },
  ];

  const lenders = [];
  const products = [];
  for (const s of STARTERS) {
    const rows = s.rows.map(st => ({ lender: s.lender, name: st.name, type: st.type, termYears: st.termYears, maxLtv: 80, purpose: "Purchase", rate: st.rate, fee: "0 CHF", feeNum: 0, url: s.url, source: "starter" }));
    products.push(...rows);
    lenders.push({ lender: s.lender, status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: s.url, productCount: rows.length });
  }
  products.sort((a, b) => a.rate - b.rate || a.lender.localeCompare(b.lender));
  return {
    country: "LI",
    currency: "CHF",
    lastChecked: nowIso,
    lenderSummary: { total: lenders.length, live: 0, starter: lenders.length },
    lenders,
    products,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  scrape().then(out => console.log(JSON.stringify(out, null, 2))).catch(err => { console.error(err); process.exit(1); });
}
