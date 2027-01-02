// Bangladesh (BD) residential home loan rates — standalone research scraper.
// Bangladesh home loans are mostly floating, linked to the bank's reference / SMART rate. Bengali (English widely used by banks). Bangladesh Bank's lending-rate pages are behind an image captcha, so they are not used.
import { runCountry, main, isMain, fetchHttp, fetchPdf, fetchRaw, fetchHeadless, htmlToText, applyRules, num } from "./_b3b_engine.mjs";



const cfg = {
  "country": "BD",
  "currency": "BDT",
  "fee": "0 BDT",
  "defaultStarterName": "Home Loan (rate on enquiry)",
  "lenders": [
    {
      "lender": "BRAC Bank",
      "url": "https://www.bracbank.com/en/retail/loan/home-loan",
      "sources": []
    },
    {
      "lender": "Eastern Bank (EBL)",
      "url": "https://www.ebl.com.bd/retail/home-loan",
      "sources": []
    },
    {
      "lender": "City Bank",
      "url": "https://www.thecitybank.com/home-loan",
      "sources": []
    },
    {
      "lender": "IDLC Finance",
      "url": "https://idlc.com/home-loan",
      "sources": []
    },
    {
      "lender": "Delta Brac Housing Finance (DBH)",
      "url": "https://www.dbhfinance.com/",
      "sources": []
    },
    {
      "lender": "Standard Chartered Bangladesh",
      "url": "https://www.sc.com/bd/borrow/home-loans/",
      "sources": []
    }
  ]
};

export async function scrape() { return runCountry(cfg); }

if (isMain(import.meta.url)) main(scrape);
