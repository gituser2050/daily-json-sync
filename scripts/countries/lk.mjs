// Sri Lanka (LK) residential housing loan rates — standalone research scraper.
// Sri Lanka housing loans: fixed for a tenure then reviewed, or floating (AWPLR-linked). Sinhala, Tamil, English.
import { runCountry, main, isMain, fetchHttp, fetchPdf, fetchRaw, fetchHeadless, htmlToText, applyRules, num } from "./_b3b_engine.mjs";



const cfg = {
  "country": "LK",
  "currency": "LKR",
  "fee": "0 LKR",
  "defaultStarterName": "Housing Loan (rate on enquiry)",
  "lenders": [
    {
      "lender": "Bank of Ceylon",
      "url": "https://www.boc.lk/rates-tariff",
      "sources": [
        {
          "method": "http",
          "url": "https://www.boc.lk/rates-tariff",
          "rules": [
            {
              "name": "Housing Loan up to Rs. 5.0 Mn — up to 10 years (fixed)",
              "type": "fixed",
              "termYears": 10,
              "maxLtv": 80,
              "re": "Aggregate Housing Loan amount up to Rs\\. 5\\.0 Mn.{0,200}?Up to 10 years.{0,40}?(\\d+\\.\\d+)%",
              "group": 1,
              "min": 5,
              "max": 30
            },
            {
              "name": "Housing Loan up to Rs. 5.0 Mn — above 10 years (fixed)",
              "type": "fixed",
              "termYears": 0,
              "maxLtv": 80,
              "re": "Aggregate Housing Loan amount up to Rs\\. 5\\.0 Mn.{0,300}?Above 10 years.{0,40}?(\\d+\\.\\d+)%",
              "group": 1,
              "min": 5,
              "max": 30
            }
          ]
        }
      ]
    },
    {
      "lender": "Seylan Bank",
      "url": "https://www.seylan.lk/interest-rates",
      "sources": [
        {
          "method": "http",
          "url": "https://www.seylan.lk/interest-rates",
          "rules": [
            {
              "name": "Housing Loan — 1 year fixed (best tier, salary assignment)",
              "type": "fixed",
              "termYears": 1,
              "maxLtv": 80,
              "re": "Tenure \\(fixed\\).{0,700}?01 Year \\| (\\d+\\.\\d+)",
              "group": 1,
              "min": 5,
              "max": 30
            }
          ]
        }
      ]
    },
    {
      "lender": "Commercial Bank of Ceylon",
      "url": "https://www.combank.lk/personal-banking/loans/home-loans",
      "sources": []
    },
    {
      "lender": "Hatton National Bank",
      "url": "https://www.hnb.net/personal/loans/housing-loans",
      "sources": []
    },
    {
      "lender": "Sampath Bank",
      "url": "https://www.sampath.lk/personal-banking/loans/housing-loans",
      "sources": []
    },
    {
      "lender": "DFCC Bank",
      "url": "https://www.dfcc.lk/personal/loans/home-loans",
      "sources": []
    },
    {
      "lender": "National Development Bank (NDB)",
      "url": "https://www.ndbbank.com/personal/loans/housing-loans",
      "sources": []
    },
    {
      "lender": "National Savings Bank",
      "url": "https://www.nsb.lk/personal/loans/housing-loan/",
      "sources": []
    },
    {
      "lender": "People's Bank",
      "url": "https://www.peoplesbank.lk/personal-banking/loans/housing-loans/",
      "sources": []
    },
    {
      "lender": "HDFC Bank Sri Lanka",
      "url": "https://www.hdfc.lk/",
      "sources": []
    },
    {
      "lender": "State Mortgage & Investment Bank (SMIB)",
      "url": "https://www.smib.lk/",
      "sources": []
    }
  ]
};

export async function scrape() { return runCountry(cfg); }

if (isMain(import.meta.url)) main(scrape);
