// Bahamas (BS) residential mortgage rates — standalone research scraper.
// Bahamas mortgages are mostly variable, BSD-denominated. English.
import { runCountry, main, isMain, fetchHttp, fetchPdf, fetchRaw, fetchHeadless, htmlToText, applyRules, num } from "./_b3b_engine.mjs";



const cfg = {
  "country": "BS",
  "currency": "BSD",
  "fee": "0 BSD",
  "defaultStarterName": "Mortgage (rate on enquiry)",
  "lenders": [
    {
      "lender": "Scotiabank Bahamas",
      "url": "https://bs.scotiabank.com/personal/mortgages.html",
      "sources": [
        {
          "method": "http",
          "url": "https://bs.scotiabank.com/personal/fees/borrowing-rates.html",
          "rules": [
            {
              "name": "Mortgages (BSD, as low as)",
              "type": "variable",
              "termYears": 0,
              "maxLtv": 80,
              "re": "Mortgages\\(BSD\\) \\| Rate as low as (\\d+(?:\\.\\d+)?)%",
              "group": 1,
              "min": 2,
              "max": 15
            },
            {
              "name": "Mortgage (USD, as low as)",
              "type": "variable",
              "termYears": 0,
              "maxLtv": 80,
              "re": "Mortgage \\(USD\\)-New \\| Rate as low as (\\d+(?:\\.\\d+)?)%",
              "group": 1,
              "min": 2,
              "max": 15
            }
          ]
        }
      ]
    },
    {
      "lender": "RBC Royal Bank Bahamas",
      "url": "https://www.rbcroyalbank.com/caribbean/bahamas-personal.html",
      "sources": []
    },
    {
      "lender": "CIBC Caribbean Bahamas",
      "url": "https://www.cibccaribbean.com/bahamas",
      "sources": []
    },
    {
      "lender": "Bank of The Bahamas",
      "url": "https://www.bankbahamas.com/",
      "sources": []
    },
    {
      "lender": "Commonwealth Bank Bahamas",
      "url": "https://www.combankltd.com/",
      "sources": []
    },
    {
      "lender": "Fidelity Bank Bahamas",
      "url": "https://www.fidelitybankbahamas.com/",
      "sources": []
    }
  ]
};

export async function scrape() { return runCountry(cfg); }

if (isMain(import.meta.url)) main(scrape);
