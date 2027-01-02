// Nigeria (NG) residential mortgage / home loan rates — standalone research scraper.
// Commercial banks + primary mortgage banks (PMBs). Stanbic IBTC MREIF 9.75% and Infinity Trust NHF 6% are published on the lender pages.
import { runCountry, main, isMain, fetchHttp, fetchPdf, fetchRaw, fetchHeadless, htmlToText, applyRules, num } from "./_b3b_engine.mjs";



const cfg = {
  "country": "NG",
  "currency": "NGN",
  "fee": "0 NGN",
  "defaultStarterName": "Home Loan / Mortgage (rate on enquiry)",
  "lenders": [
    {
      "lender": "Stanbic IBTC Bank",
      "url": "https://www.stanbicibtcbank.com/nigeriabank/personal/products-and-services/all-loans/stanbic-ibtc-mreif-home-loans",
      "sources": [
        {
          "method": "http",
          "url": "https://www.stanbicibtcbank.com/nigeriabank/personal/products-and-services/all-loans/stanbic-ibtc-mreif-home-loans",
          "rules": [
            {
              "name": "MREIF Home Loan (fixed)",
              "type": "fixed",
              "termYears": 20,
              "maxLtv": 90,
              "re": "MREIF Interest rate: (\\d+(?:\\.\\d+)?)% p\\.a",
              "min": 3,
              "max": 35
            }
          ]
        }
      ]
    },
    {
      "lender": "Infinity Trust Mortgage Bank",
      "url": "https://infinitytrustmortgagebank.com/",
      "sources": [
        {
          "method": "http",
          "url": "https://infinitytrustmortgagebank.com/",
          "rules": [
            {
              "name": "National Housing Fund (NHF) Loan",
              "type": "fixed",
              "termYears": 30,
              "maxLtv": 90,
              "re": "National housing funds[^%]{0,120}?at (\\d+(?:\\.\\d+)?)% interest rate",
              "min": 2,
              "max": 35
            }
          ]
        }
      ]
    },
    {
      "lender": "Access Bank",
      "url": "https://www.accessbankplc.com/personal/loans/mortgage",
      "sources": []
    },
    {
      "lender": "Zenith Bank",
      "url": "https://www.zenithbank.com/personal-banking/loans/mortgage/",
      "sources": []
    },
    {
      "lender": "Guaranty Trust Bank (GTBank)",
      "url": "https://www.gtbank.com/personal-banking/loans/mortgage",
      "sources": []
    },
    {
      "lender": "Fidelity Bank",
      "url": "https://www.fidelitybank.ng/mortgage/",
      "sources": []
    },
    {
      "lender": "Abbey Mortgage Bank",
      "url": "https://abbeybank.com/",
      "sources": []
    },
    {
      "lender": "FirstTrust Mortgage Bank",
      "url": "https://firsttrustmortgagebank.com/",
      "sources": []
    },
    {
      "lender": "Federal Mortgage Bank of Nigeria (FMBN, NHF)",
      "url": "https://fmbn.gov.ng/",
      "sources": []
    }
  ]
};

export async function scrape() { return runCountry(cfg); }

if (isMain(import.meta.url)) main(scrape);
