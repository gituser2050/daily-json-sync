// Timor-Leste (TL) residential housing loan rates — standalone research scraper.
// Timor-Leste has no dedicated mortgage market; BNCTL's multi-purpose loan can be used to build or repair a house. Portuguese, Tetum, English. Included because a public bank offers housing-purpose lending.
import { runCountry, main, isMain, fetchHttp, fetchPdf, fetchRaw, fetchHeadless, htmlToText, applyRules, num } from "./_b3b_engine.mjs";



const cfg = {
  "country": "TL",
  "currency": "USD",
  "fee": "per BNCTL price list",
  "defaultStarterName": "Housing loan (rate on enquiry)",
  "lenders": [
    {
      "lender": "BNCTL — Banco Nacional de Comércio de Timor-Leste",
      "url": "https://bnctl.tl/en/consumtive-loan",
      "sources": [
        {
          "method": "http",
          "url": "https://bnctl.tl/en/consumtive-loan",
          "rules": [
            {
              "name": "Multi-purpose loan (may finance building/repairing a house)",
              "type": "fixed",
              "termYears": 20,
              "maxLtv": 80,
              "re": "MULTI-PURPOSE LOAN[\\s\\S]{0,2500}?INTEREST RATE: (\\d+(?:\\.\\d+)?)% per year",
              "group": 1,
              "min": 2,
              "max": 25
            }
          ]
        }
      ]
    },
    {
      "lender": "BNU Timor (Caixa Geral de Depósitos)",
      "url": "https://www.bnu.tl/Particulares/Credito/Paginas/default.aspx",
      "sources": []
    }
  ]
};

export async function scrape() { return runCountry(cfg); }

if (isMain(import.meta.url)) main(scrape);
