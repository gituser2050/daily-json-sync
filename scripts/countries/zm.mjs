// Zambia (ZM) residential mortgage rates — standalone research scraper.
// Zambian mortgage rates are policy-rate/MPR linked; lender pages rarely publish a headline mortgage rate.
import { runCountry, main, isMain, fetchHttp, fetchPdf, fetchRaw, fetchHeadless, htmlToText, applyRules, num } from "./_b3b_engine.mjs";



const cfg = {
  "country": "ZM",
  "currency": "ZMW",
  "fee": "0 ZMW",
  "defaultStarterName": "Mortgage / Home Loan (rate on enquiry)",
  "lenders": [
    {
      "lender": "Zambia National Building Society (ZNBS)",
      "url": "https://www.znbs.co.zm/",
      "sources": []
    },
    {
      "lender": "Zambia National Commercial Bank (Zanaco)",
      "url": "https://www.zanaco.co.zm/",
      "sources": []
    },
    {
      "lender": "Stanbic Bank Zambia",
      "url": "https://www.stanbicbank.co.zm/zambia/personal",
      "sources": []
    },
    {
      "lender": "Standard Chartered Bank Zambia",
      "url": "https://www.sc.com/zm/",
      "sources": []
    },
    {
      "lender": "Absa Bank Zambia",
      "url": "https://www.absa.co.zm/",
      "sources": []
    },
    {
      "lender": "FNB Zambia",
      "url": "https://www.fnbzambia.co.zm/",
      "sources": []
    },
    {
      "lender": "Zambian Home Loans (ZHL)",
      "url": "https://www.zambianhomeloans.com/",
      "sources": []
    },
    {
      "lender": "Indo Zambia Bank",
      "url": "https://www.izb.co.zm/",
      "sources": []
    }
  ]
};

export async function scrape() { return runCountry(cfg); }

if (isMain(import.meta.url)) main(scrape);
