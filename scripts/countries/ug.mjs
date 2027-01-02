// Uganda (UG) residential mortgage rates — standalone research scraper.
// Mortgage pricing in Uganda is prime-linked and mostly quoted on application; lender sites are largely behind bot protection.
import { runCountry, main, isMain, fetchHttp, fetchPdf, fetchRaw, fetchHeadless, htmlToText, applyRules, num } from "./_b3b_engine.mjs";



const cfg = {
  "country": "UG",
  "currency": "UGX",
  "fee": "0 UGX",
  "defaultStarterName": "Mortgage / Home Loan (rate on enquiry)",
  "lenders": [
    {
      "lender": "Housing Finance Bank",
      "url": "https://www.housingfinance.co.ug/",
      "sources": []
    },
    {
      "lender": "Stanbic Bank Uganda",
      "url": "https://www.stanbicbank.co.ug/uganda/personal/products-and-services/borrow/home-loans",
      "sources": []
    },
    {
      "lender": "Centenary Bank",
      "url": "https://www.centenarybank.co.ug/mortgage",
      "sources": []
    },
    {
      "lender": "dfcu Bank",
      "url": "https://www.dfcugroup.com/mortgage",
      "sources": []
    },
    {
      "lender": "Absa Bank Uganda",
      "url": "https://www.absa.co.ug/",
      "sources": []
    },
    {
      "lender": "Standard Chartered Bank Uganda",
      "url": "https://www.sc.com/ug/",
      "sources": []
    },
    {
      "lender": "KCB Bank Uganda",
      "url": "https://ug.kcbgroup.com/",
      "sources": []
    },
    {
      "lender": "Equity Bank Uganda",
      "url": "https://equitygroupholdings.com/ug/",
      "sources": []
    }
  ]
};

export async function scrape() { return runCountry(cfg); }

if (isMain(import.meta.url)) main(scrape);
