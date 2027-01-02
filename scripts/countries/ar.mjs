// Argentina (AR) residential mortgage rates — standalone research scraper.
// Argentina mortgages are mostly UVA-adjusted (crédito hipotecario UVA) with a fixed TNA on top of inflation indexation. Spanish.
import { runCountry, main, isMain, fetchHttp, fetchPdf, fetchRaw, fetchHeadless, htmlToText, applyRules, num } from "./_b3b_engine.mjs";



const cfg = {
  "country": "AR",
  "currency": "ARS",
  "fee": "0 ARS",
  "defaultStarterName": "Crédito hipotecario UVA (rate on enquiry)",
  "lenders": [
    {
      "lender": "Banco de la Nación Argentina",
      "url": "https://www.bna.com.ar/Personas/CreditosHipotecarios",
      "sources": [
        {
          "method": "http",
          "url": "https://www.bna.com.ar/Personas/CreditosHipotecarios",
          "rules": [
            {
              "name": "Crédito hipotecario UVA — vivienda única, salary clients (TNA fija)",
              "type": "fixed",
              "termYears": 30,
              "maxLtv": 75,
              "re": "210\\.000 UVAS: (\\d+(?:,\\d+)?)% TNA fija",
              "group": 1,
              "min": 1,
              "max": 30
            },
            {
              "name": "Crédito hipotecario UVA — other cases (TNA fija)",
              "type": "fixed",
              "termYears": 30,
              "maxLtv": 75,
              "re": "350\\.000 uvas: (\\d+(?:,\\d+)?)% TNA fija",
              "group": 1,
              "min": 1,
              "max": 30
            }
          ]
        }
      ]
    },
    {
      "lender": "Banco Hipotecario",
      "url": "https://www.hipotecario.com.ar/personas/prestamos/hipotecarios/",
      "sources": []
    },
    {
      "lender": "Banco Galicia",
      "url": "https://www.galicia.ar/personas/prestamos/hipotecarios",
      "sources": []
    },
    {
      "lender": "BBVA Argentina",
      "url": "https://www.bbva.com.ar/personas/productos/prestamos/hipotecarios.html",
      "sources": []
    },
    {
      "lender": "Banco Santander Argentina",
      "url": "https://www.santander.com.ar/personas/prestamos/hipotecarios",
      "sources": []
    },
    {
      "lender": "Banco Macro",
      "url": "https://www.macro.com.ar/prestamos-hipotecarios",
      "sources": []
    },
    {
      "lender": "Banco de la Provincia de Buenos Aires",
      "url": "https://www.bancoprovincia.com.ar/web/productos/hipotecarios",
      "sources": []
    },
    {
      "lender": "Banco Ciudad",
      "url": "https://www.bancociudad.com.ar/institucional/personas/prestamos/hipotecarios",
      "sources": []
    },
    {
      "lender": "ICBC Argentina",
      "url": "https://www.icbc.com.ar/personas/prestamos/hipotecarios",
      "sources": []
    }
  ]
};

export async function scrape() { return runCountry(cfg); }

if (isMain(import.meta.url)) main(scrape);
