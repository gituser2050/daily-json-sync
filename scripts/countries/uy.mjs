// Uruguay (UY) residential mortgage rates — standalone research scraper.
// Uruguay mortgages: fixed rate in pesos, or UI (unidad indexada) / USD loans. Spanish.
import { runCountry, main, isMain, fetchHttp, fetchPdf, fetchRaw, fetchHeadless, htmlToText, applyRules, num } from "./_b3b_engine.mjs";



const cfg = {
  "country": "UY",
  "currency": "UYU",
  "fee": "0 UYU",
  "defaultStarterName": "Préstamo hipotecario (rate on enquiry)",
  "lenders": [
    {
      "lender": "BBVA Uruguay",
      "url": "https://www.bbva.com.uy/personas/productos/prestamos/hipotecariospesos.html",
      "sources": [
        {
          "method": "http",
          "url": "https://www.bbva.com.uy/personas/productos/prestamos/hipotecariospesos.html",
          "rules": [
            {
              "name": "Préstamo hipotecario en pesos — tasa fija (desde)",
              "type": "fixed",
              "termYears": 10,
              "maxLtv": 90,
              "re": "Con una tasa fija Desde (\\d+(?:,\\d+)?)%",
              "group": 1,
              "min": 3,
              "max": 25
            },
            {
              "name": "Préstamo hipotecario en UI / USD (desde)",
              "type": "fixed",
              "termYears": 25,
              "maxLtv": 80,
              "re": "hasta 25 años en Unidades Indexadas y Dólares, con tasas desde el (\\d+(?:,\\d+)?)%",
              "group": 1,
              "min": 1,
              "max": 15
            }
          ]
        }
      ]
    },
    {
      "lender": "Banco Hipotecario del Uruguay (BHU)",
      "url": "https://www.bhu.com.uy/",
      "sources": []
    },
    {
      "lender": "BROU — Banco República",
      "url": "https://www.brou.com.uy/",
      "sources": []
    },
    {
      "lender": "Santander Uruguay",
      "url": "https://www.santander.com.uy/personas/prestamos/credito-hipotecario",
      "sources": []
    },
    {
      "lender": "Itaú Uruguay",
      "url": "https://www.itau.com.uy/",
      "sources": []
    },
    {
      "lender": "Scotiabank Uruguay",
      "url": "https://www.scotiabank.com.uy/",
      "sources": []
    }
  ]
};

export async function scrape() { return runCountry(cfg); }

if (isMain(import.meta.url)) main(scrape);
