// ZA pass 2. Standalone research module. Research only.
import { runCountry, lenderResult } from "../pass2-lib.mjs";

const fallback = (lender, urls, note) => async () => lenderResult(lender, "still fallback", [], urls, note);

await runCountry("za", {
  marketEstimate: "about 8-10 banks and specialist lenders offering home loans",
  baseline: { lendersListed: 8, liveBefore: 1, liveBeforeBreakdown: { headless: 1 } },
}, [
  { lender: "FNB", run: fallback("FNB", ["https://www.fnb.co.za/home-loans/index.html"], "redirected to a bot-check page; not bypassed") },
  { lender: "Absa", run: fallback("Absa", ["https://www.absa.co.za/rates-and-fees/"], "home loan rates 'vary depending on your credit profile'; pricing guides list fees only") },
  { lender: "Standard Bank", run: fallback("Standard Bank", ["https://www.standardbank.co.za/static_file/South%20Africa/PDF/Personal%20Pricing/2026/Home_Loans_Pricing_Guide_2026.pdf"], "2026 home loans pricing guide lists fees only, no interest rates") },
  { lender: "Capitec", run: fallback("Capitec", ["https://www.capitecbank.co.za/personal/credit/home-loan/"], "rate depends on personal profile; no published rate") },
  { lender: "Investec", run: fallback("Investec", ["https://www.investec.com/en_za/banking/home-loans.html"], "403 plain HTTP; headless 404; bespoke prime-linked pricing") },
  { lender: "SA Home Loans", run: fallback("SA Home Loans", ["https://www.sahomeloans.com/"], "no published rate on plain or headless page") },
  { lender: "African Bank", run: fallback("African Bank", ["https://www.africanbank.co.za/en/home/"], "403 / Cloudflare; not bypassed") },
]);
