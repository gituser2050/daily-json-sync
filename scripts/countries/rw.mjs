// Rwanda (RW) residential mortgage rates — standalone research scraper.
// Rwandan banks publish mortgage features but generally not rates.
import { runCountry, main, isMain, fetchHttp, fetchPdf, fetchRaw, fetchHeadless, htmlToText, applyRules, num } from "./_b3b_engine.mjs";



const cfg = {
  "country": "RW",
  "currency": "RWF",
  "fee": "0 RWF",
  "defaultStarterName": "Mortgage / Housing Loan (rate on enquiry)",
  "lenders": [
    {
      "lender": "Bank of Kigali",
      "url": "https://www.bk.rw/personal/loans/mortgage",
      "sources": []
    },
    {
      "lender": "BPR Bank Rwanda",
      "url": "https://www.bpr.rw/",
      "sources": []
    },
    {
      "lender": "I&M Bank Rwanda",
      "url": "https://www.imbank.com/rwanda/personal/loans/mortgage",
      "sources": []
    },
    {
      "lender": "NCBA Bank Rwanda",
      "url": "https://rw.ncbagroup.com/rw/loan/residential-mortgage/",
      "sources": []
    },
    {
      "lender": "Equity Bank Rwanda",
      "url": "https://equitygroupholdings.com/rw/",
      "sources": []
    },
    {
      "lender": "Cogebanque",
      "url": "https://www.cogebanque.co.rw/",
      "sources": []
    },
    {
      "lender": "Development Bank of Rwanda (BRD)",
      "url": "https://www.brd.rw/",
      "sources": []
    }
  ]
};

export async function scrape() { return runCountry(cfg); }

if (isMain(import.meta.url)) main(scrape);
