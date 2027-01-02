// Ecuador (EC) residential mortgage rates — standalone research scraper.
// Ecuador: crédito hipotecario, USD, fixed or annually adjustable; subsidised first-home programmes (Miti-Miti 4.87%). Spanish.
import { runCountry, main, isMain, fetchHttp, fetchPdf, fetchRaw, fetchHeadless, htmlToText, applyRules, num } from "./_b3b_engine.mjs";



const cfg = {
  "country": "EC",
  "currency": "USD",
  "fee": "0 USD",
  "defaultStarterName": "Crédito hipotecario (rate on enquiry)",
  "lenders": [
    {
      "lender": "Banco Pichincha",
      "url": "https://www.pichincha.com/detalle-producto/personas-credito-hipotecario-de-vivienda",
      "sources": [
        {
          "method": "http",
          "url": "https://www.pichincha.com/detalle-producto/personas-credito-hipotecario-de-vivienda",
          "rules": [
            {
              "name": "Crédito hipotecario de vivienda (desde)",
              "type": "variable",
              "termYears": 0,
              "maxLtv": 83,
              "re": "tasa desde el (\\d+(?:[.,]\\d+)?)% y hasta el 83%",
              "group": 1,
              "min": 3,
              "max": 20
            }
          ]
        }
      ]
    },
    {
      "lender": "Banco del Pacífico",
      "url": "https://www.bancodelpacifico.com/personas/creditos/creditos-hipotecarios",
      "sources": [
        {
          "method": "http",
          "url": "https://www.bancodelpacifico.com/personas/creditos/creditos-hipotecarios",
          "rules": [
            {
              "name": "Crédito hipotecario (mejor tasa)",
              "type": "variable",
              "termYears": 0,
              "maxLtv": 80,
              "re": "La mejor tasa (\\d+(?:[.,]\\d+)?)%",
              "group": 1,
              "min": 3,
              "max": 20
            },
            {
              "name": "Mi Casa Propia — primera vivienda (subsidised)",
              "type": "variable",
              "termYears": 0,
              "maxLtv": 95,
              "re": "Mi Casa Propia Tasa (\\d+(?:[.,]\\d+)?)%",
              "group": 1,
              "min": 2,
              "max": 20
            }
          ]
        }
      ]
    },
    {
      "lender": "Produbanco",
      "url": "https://www.produbanco.com.ec/personas/creditos/hipotecario",
      "sources": [
        {
          "method": "http",
          "url": "https://www.produbanco.com.ec/personas/creditos/hipotecario",
          "rules": [
            {
              "name": "Crédito hipotecario (desde)",
              "type": "variable",
              "termYears": 20,
              "maxLtv": 80,
              "re": "Tasa desde (\\d+(?:[.,]\\d+)?)% y hasta 20 años",
              "group": 1,
              "min": 3,
              "max": 20
            }
          ]
        }
      ]
    },
    {
      "lender": "Banco Bolivariano",
      "url": "https://www.bolivariano.com/personas/creditos/credimax-hipotecario",
      "sources": [
        {
          "method": "http",
          "url": "https://www.bolivariano.com/personas/creditos/credimax-hipotecario",
          "rules": [
            {
              "name": "Credimax Hipotecario",
              "type": "variable",
              "termYears": 20,
              "maxLtv": 80,
              "re": "Tasa del (\\d+(?:[.,]\\d+)?)%",
              "group": 1,
              "min": 3,
              "max": 20
            }
          ]
        }
      ]
    },
    {
      "lender": "BIESS (social security bank, affiliates)",
      "url": "https://www.biess.fin.ec/hipotecarios/vivienda-premier",
      "sources": [
        {
          "method": "http",
          "url": "https://www.biess.fin.ec/hipotecarios/vivienda-premier",
          "rules": [
            {
              "name": "Vivienda Premier Credicasa (affiliates, subsidised)",
              "type": "fixed",
              "termYears": 0,
              "maxLtv": 100,
              "re": "tasa de interés del (\\d+(?:[.,]\\d+)?)%",
              "group": 1,
              "min": 1,
              "max": 15
            }
          ]
        }
      ]
    },
    {
      "lender": "Banco Guayaquil",
      "url": "https://www.bancoguayaquil.com/",
      "sources": []
    },
    {
      "lender": "Banco Internacional",
      "url": "https://www.bancointernacional.com.ec/producto/credito-hipotecario/",
      "sources": []
    },
    {
      "lender": "Mutualista Pichincha",
      "url": "https://www.mutualistapichincha.com/",
      "sources": []
    }
  ]
};

export async function scrape() { return runCountry(cfg); }

if (isMain(import.meta.url)) main(scrape);
