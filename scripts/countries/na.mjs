// Namibia (NA) residential home loan rates — standalone research scraper.
// Namibian home loans are prime-linked (variable). Bank Windhoek publishes the market 'BW Mortgage Lending Rate' indicator.
import { runCountry, main, isMain, fetchHttp, fetchPdf, fetchRaw, fetchHeadless, htmlToText, applyRules, num } from "./_b3b_engine.mjs";

const cfg = {
  "country": "NA",
  "currency": "NAD",
  "fee": "0 NAD",
  "defaultStarterName": "Home Loan (prime-linked, rate on enquiry)",
  "reference": async () => {
    const r = await fetchPdf("https://www.bankwindhoek.com.na/MarketIndicators/Market_Indicators.pdf");
    if (!r.ok) return null;
    const t = r.text.replace(/\s+/g, " ");
    const m = t.match(/Namibia Repo Rate\s+(\d{2}-\w{3}-\d{2})\s+(\d+(?:\.\d+)?)%/i);
    if (!m) return null;
    return { name: "Bank of Namibia repo rate", rate: num(m[2]), sourceUrl: "https://www.bankwindhoek.com.na/MarketIndicators/Market_Indicators.pdf", lastUpdated: m[1] };
  },
  "lenders": [
    {
      "lender": "FNB Namibia",
      "url": "https://www.fnbnamibia.com.na/rates-pricing/lendingRates.html",
      "sources": [
        { "method": "http", "url": "https://www.fnbnamibia.com.na/rates-pricing/lendingRates.html", "rules": [
          { "name": "Existing Home Loans (published rate, prime-linked)", "type": "variable", "termYears": 0, "maxLtv": 90, "re": "Prime \\| Existing Home Loans \\| (\\d+(?:\\.\\d+)?)% \\| (\\d+(?:\\.\\d+)?)%", "group": 2, "min": 5, "max": 25 },
          { "name": "Prime lending rate (reference for new home loans)", "type": "variable", "termYears": 0, "maxLtv": 90, "re": "Prime \\| Existing Home Loans \\| (\\d+(?:\\.\\d+)?)% \\| (\\d+(?:\\.\\d+)?)%", "group": 1, "min": 5, "max": 25 }
        ] }
      ]
    },
    {
      "lender": "Bank Windhoek",
      "url": "https://www.bankwindhoek.com.na/",
      "sources": [
        { "method": "pdf", "url": "https://www.bankwindhoek.com.na/MarketIndicators/Market_Indicators.pdf", "rules": [
          { "name": "BW Mortgage Lending Rate (published market indicator)", "type": "variable", "termYears": 0, "maxLtv": 90, "re": "BW Mortgage Lending Rate\\s+\\d{2}-\\w{3}-\\d{2}\\s+(\\d+(?:\\.\\d+)?)%", "min": 5, "max": 25 }
        ] }
      ]
    },
    {
      "lender": "Standard Bank Namibia",
      "url": "https://www.standardbank.com.na/",
      "sources": [
        { "method": "pdf", "url": "https://www.standardbank.com.na/static_file/Namibia/Personal/pdfs/2026/Lending%20Rate%20Reduction%20%20Frequently%20Asked%20Questions%20(faqs).pdf", "rules": [
          { "name": "Home Loan Base Rate (published)", "type": "variable", "termYears": 0, "maxLtv": 90, "re": "SBN Home Loan Base Rate:\\s*\\d+(?:\\.\\d+)?%\\s*(?:→|->)\\s*(\\d+(?:\\.\\d+)?)%", "min": 5, "max": 25 }
        ] }
      ]
    },
    { "lender": "Nedbank Namibia", "url": "https://www.nedbank.com.na/personal/borrow/home-loans.html", "sources": [] },
    { "lender": "Letshego Bank Namibia", "url": "https://www.letshego.com/namibia", "sources": [] }
  ]
};

export async function scrape() { return runCountry(cfg); }

if (isMain(import.meta.url)) main(scrape);
