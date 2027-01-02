// Panama (PA) residential mortgage rates — standalone research scraper.
// Panama: préstamo hipotecario, USD, variable; preferential-interest law subsidises first homes. Spanish.
import { runCountry, main, isMain, fetchHttp, fetchPdf, fetchRaw, fetchHeadless, htmlToText, applyRules, num } from "./_b3b_engine.mjs";



const cfg = {
  "country": "PA",
  "currency": "USD",
  "fee": "0 USD",
  "defaultStarterName": "Préstamo hipotecario (rate on enquiry)",
  "lenders": [
    {
      "lender": "Banco Aliado",
      "url": "https://bancoaliado.com/",
      "sources": [
        {
          "method": "pdf",
          "url": "https://bancoaliado.com/sites/files/tarifario/bancoaliado_tarifario.pdf",
          "rules": [
            {
              "name": "Hipoteca residencial principal (desde)",
              "type": "variable",
              "termYears": 30,
              "maxLtv": 80,
              "re": "Hipoteca residencial principal \\(hasta 30 años\\) Desde (\\d+(?:\\.\\d+)?)%",
              "group": 1,
              "min": 2,
              "max": 20
            }
          ]
        }
      ]
    },
    {
      "lender": "St. Georges Bank",
      "url": "https://www.stgeorgesbank.com/st-georges-bank/tarifarios-tasas-y-contratos/",
      "sources": [
        {
          "method": "pdf",
          "url": "https://www.stgeorgesbank.com/media/zorpyjzu/sgb-tasas-de-interes-ver31-ago26.pdf",
          "rules": [
            {
              "name": "Préstamos hipotecarios (desde)",
              "type": "variable",
              "termYears": 0,
              "maxLtv": 80,
              "re": "Préstamos Hipotecarios Desde (\\d+(?:\\.\\d+)?)%",
              "group": 1,
              "min": 2,
              "max": 20
            }
          ]
        }
      ]
    },
    {
      "lender": "Banco General",
      "url": "https://www.bgeneral.com/personas/prestamos/hipotecario/",
      "sources": []
    },
    {
      "lender": "Banistmo",
      "url": "https://www.banistmo.com/personas/prestamos/hipotecario",
      "sources": []
    },
    {
      "lender": "BAC Credomatic Panamá",
      "url": "https://www.baccredomatic.com/es-pa",
      "sources": []
    },
    {
      "lender": "Global Bank",
      "url": "https://www.globalbank.com.pa/",
      "sources": []
    },
    {
      "lender": "Caja de Ahorros",
      "url": "https://www.cajadeahorros.com.pa/",
      "sources": []
    },
    {
      "lender": "Banco Nacional de Panamá",
      "url": "https://www.banconal.com.pa/",
      "sources": []
    },
    {
      "lender": "La Hipotecaria",
      "url": "https://www.lahipotecaria.com/",
      "sources": []
    },
    {
      "lender": "Metrobank",
      "url": "https://www.metrobanksa.com/",
      "sources": []
    },
    {
      "lender": "Banesco Panamá",
      "url": "https://www.banesco.com.pa/",
      "sources": []
    },
    {
      "lender": "Credicorp Bank",
      "url": "https://www.credicorpbank.com/",
      "sources": []
    }
  ]
};

export async function scrape() { return runCountry(cfg); }

if (isMain(import.meta.url)) main(scrape);
