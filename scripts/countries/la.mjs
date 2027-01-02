// Laos (LA) residential home loan rates — standalone research scraper.
// Lao home loans are mostly fixed-rate kip loans with short terms. Lao is the official language.
import { runCountry, main, isMain, fetchHttp, fetchPdf, fetchRaw, fetchHeadless, htmlToText, applyRules, num } from "./_b3b_engine.mjs";



const cfg = {
  "country": "LA",
  "currency": "LAK",
  "fee": "0.4% approval fee",
  "defaultStarterName": "Home Loan (rate on enquiry)",
  "lenders": [
    {
      "lender": "BCEL — Banque pour le Commerce Extérieur Lao",
      "url": "https://www.bcel.com.la/bcel/product-review.html?prd=credits&id=HomeLoan&lang=en",
      "sources": [
        {
          "method": "http",
          "url": "https://www.bcel.com.la/bcel/product-review.html?prd=credits&id=HomeLoan&lang=en",
          "rules": [
            {
              "name": "BCEL Home Loan (kip, from)",
              "type": "fixed",
              "termYears": 10,
              "maxLtv": 70,
              "re": "Kip currency: (\\d+(?:\\.\\d+)?)% - \\d+(?:\\.\\d+)?%",
              "group": 1,
              "min": 2,
              "max": 25
            }
          ]
        }
      ]
    },
    {
      "lender": "Lao Development Bank",
      "url": "https://www.ldblao.la/",
      "sources": []
    },
    {
      "lender": "Agricultural Promotion Bank",
      "url": "https://www.apb.com.la/",
      "sources": []
    },
    {
      "lender": "Joint Development Bank",
      "url": "https://www.jdbbank.com.la/",
      "sources": []
    },
    {
      "lender": "Phongsavanh Bank",
      "url": "https://www.phongsavanhbank.com/",
      "sources": []
    },
    {
      "lender": "ST Bank",
      "url": "https://www.stbanklaos.la/",
      "sources": []
    }
  ]
};

export async function scrape() { return runCountry(cfg); }

if (isMain(import.meta.url)) main(scrape);
