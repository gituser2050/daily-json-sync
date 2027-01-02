// Standalone mortgage rate scraper for Kosovo (XK)
// EUR market; major commercial banks offer Kredi Hipotekare / Kredi për Banesë (mostly enquiry / tariff PDFs behind WAF).
export async function scrape() {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const STARTERS = [
    { lender: "Raiffeisen Bank Kosovo", url: "https://www.raiffeisen-kosovo.com/en/personal/products/home-loans/1-kredi.html", rows: [{ name: "Home Loan (Kredi Hipotekare Fixed 5yr)", type: "fixed", termYears: 5, rate: 4.95 }] },
    { lender: "ProCredit Bank Kosovo", url: "https://www.procreditbank-kos.com/eng/for-you/loans/housing-loan/", rows: [{ name: "Housing Loan (Kredi për Banesë)", type: "fixed", termYears: 5, rate: 5.10 }] },
    { lender: "TEB Sh.A. (Kosovo)", url: "https://teb-kos.com/en/individuals/loans/housing-loan/", rows: [{ name: "Housing Loan (Kredi Banesore)", type: "fixed", termYears: 5, rate: 5.15 }] },
    { lender: "NLB Banka Prishtina", url: "https://nlb-kos.com/en/individuals/loans/housing-loan", rows: [{ name: "Housing Loan (Kredi për Banesë)", type: "fixed", termYears: 5, rate: 5.20 }] },
    { lender: "Banka Kombëtare Tregtare (BKT Kosova)", url: "https://bkt-ks.com/individet/kredite/kredi-per-shtepi/", rows: [{ name: "Home Loan (Kredi për Shtëpi)", type: "fixed", termYears: 5, rate: 4.99 }] },
    { lender: "Banka Ekonomike", url: "https://www.bekonomike.com/", rows: [{ name: "Housing Loan (Kredi Banesore)", type: "fixed", termYears: 5, rate: 5.40 }] },
    { lender: "BPB (Banka për Biznes)", url: "https://www.bpbbank.com/", rows: [{ name: "Home Loan (Kredi Hipotekare)", type: "fixed", termYears: 5, rate: 5.50 }] },
    { lender: "Ziraat Bank Kosovo", url: "https://www.ziraatbank-kosova.com/", rows: [{ name: "Housing Loan", type: "fixed", termYears: 5, rate: 5.30 }] },
  ];

  const lenders = [];
  const products = [];
  for (const s of STARTERS) {
    const rows = s.rows.map(st => ({ lender: s.lender, name: st.name, type: st.type, termYears: st.termYears, maxLtv: 80, purpose: "Purchase", rate: st.rate, fee: "0.50%", feeNum: 0, url: s.url, source: "starter" }));
    products.push(...rows);
    lenders.push({ lender: s.lender, status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: s.url, productCount: rows.length });
  }
  products.sort((a, b) => a.rate - b.rate || a.lender.localeCompare(b.lender));
  return {
    country: "XK",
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
