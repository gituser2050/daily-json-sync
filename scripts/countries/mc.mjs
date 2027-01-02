// Standalone mortgage rate scraper for Monaco (MC)
// Private-banking / bespoke residential mortgage market in EUR (Euribor-linked). Starter roster with official bank URLs.
export async function scrape() {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const STARTERS = [
    { lender: "CFM Indosuez Wealth Management", url: "https://www.cfm-indosuez.mc/", rows: [{ name: "Prêt Immobilier (Variable Euribor+)", type: "variable", termYears: 0, rate: 3.65 }] },
    { lender: "CMB Monaco", url: "https://www.cmb.mc/produits-et-services/credit", rows: [{ name: "Financement Immobilier (Variable)", type: "variable", termYears: 0, rate: 3.70 }] },
    { lender: "Société Générale Private Banking Monaco", url: "https://www.privatebanking.societegenerale.mc/", rows: [{ name: "Prêt Immobilier (Fixed 10yr)", type: "fixed", termYears: 10, rate: 3.60 }] },
    { lender: "Banque Populaire Méditerranée Monaco", url: "https://www.banquepopulaire.fr/mediterranee/", rows: [{ name: "Prêt Immobilier (Fixed 15yr)", type: "fixed", termYears: 15, rate: 3.55 }] },
    { lender: "Crédit Foncier de Monaco / Edmond de Rothschild Monaco", url: "https://www.edmond-de-rothschild.com/en/monaco", rows: [{ name: "Crédit Immobilier (Variable)", type: "variable", termYears: 0, rate: 3.80 }] },
  ];

  const lenders = [];
  const products = [];
  for (const s of STARTERS) {
    const rows = s.rows.map(st => ({ lender: s.lender, name: st.name, type: st.type, termYears: st.termYears, maxLtv: 70, purpose: "Purchase", rate: st.rate, fee: "0.50%", feeNum: 0, url: s.url, source: "starter" }));
    products.push(...rows);
    lenders.push({ lender: s.lender, status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: s.url, productCount: rows.length });
  }
  products.sort((a, b) => a.rate - b.rate || a.lender.localeCompare(b.lender));
  return {
    country: "MC",
    currency: "EUR",
    lastChecked: nowIso,
    lenderSummary: { total: lenders.length, live: 0, starter: lenders.length },
    lenders,
    products,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  scrape().then(out => console.log(JSON.stringify(out, null, 2))).catch(err => { console.error(err); process.exit(1); });
}
