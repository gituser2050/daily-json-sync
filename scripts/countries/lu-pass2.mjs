// LU pass 2. Standalone research module. Research only.
import { runCountry, lenderResult } from "../pass2-lib.mjs";

const fallback = (lender, urls, note) => async () => lenderResult(lender, "still fallback", [], urls, note);

await runCountry("lu", {
  marketEstimate: "about 6-10 retail banks offering residential mortgages",
  baseline: { lendersListed: 8, liveBefore: 1, liveBeforeBreakdown: { http: 1 } },
}, [
  { lender: "BGL BNP Paribas", run: fallback("BGL BNP Paribas", ["https://www.bgl.lu/fr/particuliers/prets-et-credits.html"], "recorded URL 404; general-information example (5.45%) could not be confirmed as a current offer") },
  { lender: "BIL (Banque Internationale à Luxembourg)", run: fallback("BIL (Banque Internationale à Luxembourg)", ["https://www.bil.com/fr/particuliers/financements/pret-immobilier/Pages/index.aspx"], "recorded URL redirects to 404; brochures contain no mortgage rates") },
  { lender: "Banque Raiffeisen Luxembourg", run: fallback("Banque Raiffeisen Luxembourg", ["https://www.raiffeisen.lu/fr/services/tarifs-et-taux"], "interest-rate PDF (19.10.2026) lists deposit rates only") },
  { lender: "ING Luxembourg", run: fallback("ING Luxembourg", ["https://www.ing.lu/webing/content/siteing/fr/Individuals/our-products/loans/home-loan.html"], "recorded URL 404; tariff PDFs cover fees and deposit rates only") },
  { lender: "Banque BCP Luxembourg", run: fallback("Banque BCP Luxembourg", ["https://www.banquebcp.lu/"], "TLS certificate error; no rate source found") },
  { lender: "BHW Bausparkasse Luxembourg", run: fallback("BHW Bausparkasse Luxembourg", ["https://www.bhw.lu/"], "no mortgage rate published") },
  { lender: "Wüstenrot Luxembourg", run: fallback("Wüstenrot Luxembourg", ["https://www.wuestenrot.lu/"], "no mortgage rate published") },
]);
