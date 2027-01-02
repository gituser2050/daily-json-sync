// Mongolia (MN) residential mortgage rates — standalone research scraper.
// Mongolia: subsidised 6% mortgage programme ( ипотекийн зээл ) plus market-rate private housing loans. Mongolian language.
import { runCountry, main, isMain, fetchHttp, fetchPdf, fetchRaw, fetchHeadless, htmlToText, applyRules, num } from "./_b3b_engine.mjs";



const cfg = {
  "country": "MN",
  "currency": "MNT",
  "fee": "1% of loan amount",
  "defaultStarterName": "Mortgage loan (rate on enquiry)",
  "lenders": [
    {
      "lender": "Golomt Bank",
      "url": "https://www.golomtbank.com/en/loans/8662/",
      "sources": [
        {
          "method": "http",
          "url": "https://www.golomtbank.com/en/loans/8662/",
          "rules": [
            {
              "name": "Subsidised mortgage loan (6% programme)",
              "type": "fixed",
              "termYears": 30,
              "maxLtv": 70,
              "re": "Interest rate \\(annual\\) \\|? ?(\\d+(?:\\.\\d+)?)%",
              "group": 1,
              "min": 2,
              "max": 25
            }
          ]
        }
      ]
    },
    {
      "lender": "Trade and Development Bank (TDB)",
      "url": "https://www.tdbm.mn/en/retail/loans/oron-suutsnii-zeel/ipotek-6",
      "sources": [
        {
          "method": "http",
          "url": "https://www.tdbm.mn/en/retail/loans/oron-suutsnii-zeel/ipotek-6",
          "rules": [
            {
              "name": "6% Mortgage loan (subsidised)",
              "type": "fixed",
              "termYears": 30,
              "maxLtv": 70,
              "re": "Interest rate \\(annual\\) \\|? ?(\\d+(?:\\.\\d+)?)%",
              "group": 1,
              "min": 2,
              "max": 25
            }
          ]
        },
        {
          "method": "http",
          "url": "https://www.tdbm.mn/en/retail/loans/oron-suutsnii-zeel/khuviyn-oron-suuc-khudaldan-avakh-barikh-zeel",
          "rules": [
            {
              "name": "Private housing loan (market rate, from)",
              "type": "variable",
              "termYears": 20,
              "maxLtv": 70,
              "re": "Interest rate\\*\\* (\\d+(?:\\.\\d+)?)%",
              "group": 1,
              "min": 5,
              "max": 30
            }
          ]
        }
      ]
    },
    {
      "lender": "Khan Bank",
      "url": "https://www.khanbank.com/en/personal/product/377",
      "sources": []
    },
    {
      "lender": "State Bank",
      "url": "https://www.statebank.mn/en",
      "sources": []
    },
    {
      "lender": "XacBank",
      "url": "https://www.xacbank.mn/en/personal",
      "sources": []
    },
    {
      "lender": "Capitron Bank",
      "url": "https://www.capitronbank.mn/en",
      "sources": []
    },
    {
      "lender": "Bogd Bank",
      "url": "https://www.bogdbank.com/en",
      "sources": []
    },
    {
      "lender": "TransBank",
      "url": "https://www.transbank.mn/",
      "sources": []
    }
  ]
};

export async function scrape() { return runCountry(cfg); }

if (isMain(import.meta.url)) main(scrape);
