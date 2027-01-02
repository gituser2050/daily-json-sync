// Guatemala (GT) residential mortgage rates — standalone research scraper.
// Guatemala: crédito hipotecario / crédito de vivienda, fixed or variable, quetzales or USD; FHA-insured housing loans. Spanish.
import { runCountry, main, isMain, fetchHttp, fetchPdf, fetchRaw, fetchHeadless, htmlToText, applyRules, num } from "./_b3b_engine.mjs";



const cfg = {
  "country": "GT",
  "currency": "GTQ",
  "fee": "0 GTQ",
  "defaultStarterName": "Crédito hipotecario (tasa a consultar)",
  "lenders": [
    {
      "lender": "BAM — Banco Agromercantil",
      "url": "https://www.bam.com.gt/personas/prestamos/credito-hipotecario-bamhogar/",
      "sources": [
        {
          "method": "http",
          "url": "https://www.bam.com.gt/personas/prestamos/credito-hipotecario-bamhogar/",
          "rules": [
            {
              "name": "Bam Hogar — crédito de vivienda",
              "type": "variable",
              "termYears": 30,
              "maxLtv": 80,
              "re": "con la mejor tasa (\\d+(?:[.,]\\d+)?)% anual",
              "group": 1,
              "min": 3,
              "max": 25
            }
          ]
        }
      ]
    },
    {
      "lender": "BAC Credomatic Guatemala",
      "url": "https://www.baccredomatic.com/es-gt/personas/prestamos",
      "sources": [
        {
          "method": "http",
          "url": "https://www.baccredomatic.com/es-gt/personas/prestamos",
          "rules": [
            {
              "name": "Préstamo de vivienda (desde, quetzales y dólares)",
              "type": "variable",
              "termYears": 25,
              "maxLtv": 80,
              "re": "Interés y comisión por desembolso: Desde (\\d+(?:[.,]\\d+)?)% en Quetzales y Dólares",
              "group": 1,
              "min": 3,
              "max": 25
            }
          ]
        }
      ]
    },
    {
      "lender": "Banco G&T Continental",
      "url": "https://www.gtc.com.gt/personas/creditos/vivienda/fha",
      "sources": [
        {
          "method": "http",
          "url": "https://www.gtc.com.gt/personas/creditos/vivienda/fha",
          "rules": [
            {
              "name": "Crédito de Vivienda FHA (variable, excl. insurance)",
              "type": "variable",
              "termYears": 30,
              "maxLtv": 95,
              "re": "Tasa de interés anual variable de (\\d+(?:[.,]\\d+)?)%",
              "group": 1,
              "min": 3,
              "max": 25
            }
          ]
        }
      ]
    },
    {
      "lender": "Banco Promerica Guatemala",
      "url": "https://www.bancopromerica.com.gt/banca-de-personas/prestamos-hipotecarios-vivienda/",
      "sources": [
        {
          "method": "http",
          "url": "https://www.bancopromerica.com.gt/banca-de-personas/prestamos-hipotecarios-vivienda/",
          "rules": [
            {
              "name": "Préstamo hipotecario vivienda — quetzales (desde)",
              "type": "variable",
              "termYears": 0,
              "maxLtv": 80,
              "re": "Tasa anual desde Q\\. (\\d+(?:[.,]\\d+)?)%",
              "group": 1,
              "min": 3,
              "max": 25
            },
            {
              "name": "Préstamo hipotecario vivienda — USD (desde)",
              "type": "variable",
              "termYears": 0,
              "maxLtv": 80,
              "re": "desde \\$\\.\\s?(\\d+(?:[.,]\\d+)?)%",
              "group": 1,
              "min": 3,
              "max": 25
            }
          ]
        }
      ]
    },
    {
      "lender": "Banrural",
      "url": "https://www.banrural.com.gt/",
      "sources": []
    },
    {
      "lender": "Banco Industrial",
      "url": "https://www.bienlinea.bi.com.gt/",
      "sources": []
    },
    {
      "lender": "Bantrab",
      "url": "https://www.bantrab.com.gt/",
      "sources": []
    },
    {
      "lender": "Crédito Hipotecario Nacional (CHN)",
      "url": "https://www.chn.com.gt/",
      "sources": []
    }
  ]
};

export async function scrape() { return runCountry(cfg); }

if (isMain(import.meta.url)) main(scrape);
