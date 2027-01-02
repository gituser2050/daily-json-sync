// IN pass 2. Standalone research module.
import { runCountry, lenderResult, fetchText, htmlToText, P } from "../pass2-lib.mjs";

const HDFC = "https://homeloans.hdfc.bank.in/checklist/home-loan-interest-rates";
const KOTAK = "https://www.kotak.com/en/personal-banking/loans/home-loan.html";
const IDFC = "https://www.idfcfirstbank.com/personal-banking/loans/home-loan/home-loan-interest-rates";

async function fromRate(lender, url, patterns, note) {
  const r = await fetchText(url);
  if (!r.ok) return lenderResult(lender, "still fallback", [], [url], "HTTP " + r.status);
  const t = htmlToText(r.body).replace(/\s+/g, " ");
  let rate = null;
  for (const re of patterns) { const m = t.match(re); if (m) { rate = parseFloat(m[1]); break; } }
  const products = rate ? [P(lender, "Home loan starting rate (floating, from)", "floating", rate, { rateKind: "starting from", url })] : [];
  return lenderResult(lender, "plain HTML", products, [url], products.length ? note : "starting rate text not found");
}

const fallback = (lender, urls, note) => async () => lenderResult(lender, "still fallback", [], urls, note);

await runCountry("in", {
  marketEstimate: "about 125 lenders including housing finance companies; site lists 13 major lenders",
  baseline: { lendersListed: 13, liveBefore: 5, liveBeforeBreakdown: { plain: 2, headless: 3 } },
}, [
  { lender: "HDFC Bank", run: () => fromRate("HDFC Bank", HDFC, [/starting @\s*([\d.]+)\s*%/i, /starting from\s*([\d.]+)\s*%/i], "Published 'starting @' floating home loan rate; actual rate depends on credit profile. Repo-linked range also shown (8.60% to 14.05%).") },
  { lender: "Kotak Mahindra Bank", run: () => fromRate("Kotak Mahindra Bank", KOTAK, [/starting @\s*([\d.]+)\s*%/i, /starting from\s*([\d.]+)\s*%/i], "Published 'starting @' home loan rate; actual rate depends on credit profile.") },
  { lender: "IDFC FIRST Bank", run: () => fromRate("IDFC FIRST Bank", IDFC, [/starting from\s*([\d.]+)\s*%/i, /starting @\s*([\d.]+)\s*%/i], "Published 'starting from' home loan rate; actual rate depends on credit profile.") },
  { lender: "Punjab National Bank", run: fallback("Punjab National Bank", [], "fetch failed / empty page") },
  { lender: "Union Bank of India", run: fallback("Union Bank of India", [], "fetch failed / empty page") },
  { lender: "Canara Bank", run: fallback("Canara Bank", [], "403 Access Denied, including headless") },
  { lender: "Bank of India", run: fallback("Bank of India", [], "security verification page; skipped") },
  { lender: "LIC Housing Finance", run: fallback("LIC Housing Finance", [], "published PDF is the interest-rate range for already contracted loans, not current offer rates") },
]);
