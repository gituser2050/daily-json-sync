// Ghana (GH) residential mortgage / home loan rates — standalone research scraper.
// Most Ghanaian banks quote mortgages on application. Ghana Reference Rate (GRR) captured from FNB Ghana page.
import { runCountry, main, isMain, fetchHttp, fetchPdf, fetchRaw, fetchHeadless, htmlToText, applyRules, num } from "./_b3b_engine.mjs";


const reference = async () => { const r = await fetchHttp('https://www.firstnationalbank.com.gh/'); if (!r.ok) return null; const m = r.text.replace(/\s+/g,' ').match(/Ghana Reference Rates?[ |]*(\d+(?:\.\d+)?)%/i); return m ? { name: 'Ghana Reference Rate (GRR)', rate: num(m[1]), sourceUrl: 'https://www.firstnationalbank.com.gh/' } : null; };

const cfg = {
  "country": "GH",
  "currency": "GHS",
  "fee": "0 GHS",
  "defaultStarterName": "Home Loan / Mortgage (rate on enquiry)",
  "lenders": [
    {
      "lender": "Republic Bank Ghana",
      "url": "https://www.republicghana.com/",
      "sources": []
    },
    {
      "lender": "First National Bank Ghana",
      "url": "https://www.firstnationalbank.com.gh/downloads/Ghana/FNBGH_HomeLoans_Pricing_Guide.pdf",
      "sources": []
    },
    {
      "lender": "Absa Bank Ghana",
      "url": "https://www.absa.com.gh/personal/borrow/home-loans/",
      "sources": []
    },
    {
      "lender": "Stanbic Bank Ghana",
      "url": "https://www.stanbicbank.com.gh/ghana/personal/products-and-services/borrow/home-loans",
      "sources": []
    },
    {
      "lender": "CalBank",
      "url": "https://calbank.net/personal-banking/mortgage/",
      "sources": []
    },
    {
      "lender": "Fidelity Bank Ghana",
      "url": "https://fidelitybank.com.gh/retail/mortgage/",
      "sources": []
    },
    {
      "lender": "GCB Bank",
      "url": "https://www.gcbbank.com.gh/",
      "sources": []
    },
    {
      "lender": "National Housing Fund / Republic Bank (state-backed National Mortgage Scheme)",
      "url": "https://nhf.gov.gh/national-mortgage-scheme-nms/",
      "sources": []
    }
  ]
};
cfg.reference = reference;

export async function scrape() { return runCountry(cfg); }

if (isMain(import.meta.url)) main(scrape);
