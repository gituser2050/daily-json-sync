// Costa Rica (CR) residential mortgage rates — standalone research scraper.
// Costa Rica: crédito de vivienda / hipotecario, fixed for an initial period then referenced to TRI / Tasa Básica Pasiva. Spanish.
import { runCountry, main, isMain, fetchHttp, fetchPdf, fetchRaw, fetchHeadless, htmlToText, applyRules, num } from "./_b3b_engine.mjs";



const cfg = {
  "country": "CR",
  "currency": "CRC",
  "fee": "0 CRC",
  "defaultStarterName": "Crédito de vivienda (rate on enquiry)",
  "lenders": [
    {
      "lender": "BAC Credomatic Costa Rica",
      "url": "https://www.baccredomatic.com/es-cr/personas/prestamos/hipotecarios",
      "sources": [
        {
          "method": "http",
          "url": "https://www.baccredomatic.com/es-cr/personas/prestamos/hipotecarios",
          "rules": [
            {
              "name": "Crédito para comprar vivienda — USD (desde)",
              "type": "variable",
              "termYears": 0,
              "maxLtv": 80,
              "re": "Moneda: Tasas: USD desde (\\d+(?:\\.\\d+)?)% - CRC desde \\d+(?:\\.\\d+)?%\. Ventajas de compr",
              "group": 1,
              "min": 2,
              "max": 20
            },
            {
              "name": "Crédito para comprar vivienda — colones (desde)",
              "type": "variable",
              "termYears": 0,
              "maxLtv": 80,
              "re": "Moneda: Tasas: USD desde \\d+(?:\\.\\d+)?% - CRC desde (\\d+(?:\\.\\d+)?)%\. Ventajas de compr",
              "group": 1,
              "min": 2,
              "max": 20
            }
          ]
        }
      ]
    },
    {
      "lender": "Banco Popular y de Desarrollo Comunal",
      "url": "https://www.bancopopular.fi.cr/",
      "sources": [
        {
          "method": "pdf",
          "url": "https://www.bancopopular.fi.cr/wp-content/uploads/2026/11/Banca-de-Personas.pdf",
          "rules": [
            {
              "name": "Vivienda tasa fija 36 meses, luego referenciada (colones, tasa inicial)",
              "type": "fixed",
              "termYears": 3,
              "maxLtv": 80,
              "re": "Vivienda tasa fija y referenciada Tasa fija 36 meses del (\\d+(?:,\\d+)?)%",
              "group": 1,
              "min": 2,
              "max": 25
            },
            {
              "name": "Vivienda colones tasa referenciada (TRI + margin)",
              "type": "variable",
              "termYears": 0,
              "maxLtv": 80,
              "re": "Vivienda colones tasa referenciada.{0,120}?(\\d+(?:,\\d+)?)% todo el plazo",
              "group": 1,
              "min": 2,
              "max": 25
            },
            {
              "name": "Vivienda dólares tasa fija 24 meses (tasa inicial)",
              "type": "fixed",
              "termYears": 2,
              "maxLtv": 80,
              "re": "Vivienda dólares tasa fija por un Tasa fija 24 meses del (\\d+(?:,\\d+)?)%",
              "group": 1,
              "min": 2,
              "max": 25
            },
            {
              "name": "Vivienda Ecológica colones (tasa inicial 24 meses)",
              "type": "fixed",
              "termYears": 2,
              "maxLtv": 80,
              "re": "Vivienda Ecológica ₡ Tasa fija 24 meses del (\\d+(?:[.,]\\d+)?)%",
              "group": 1,
              "min": 2,
              "max": 25
            },
            {
              "name": "BP Bienestar Hipotecario",
              "type": "variable",
              "termYears": 0,
              "maxLtv": 80,
              "re": "BP Bienestar Hipotecario.{0,60}?(\\d+(?:,\\d+)?)%",
              "group": 1,
              "min": 2,
              "max": 25
            }
          ]
        }
      ]
    },
    {
      "lender": "Banco Nacional de Costa Rica",
      "url": "https://www.bncr.fi.cr/",
      "sources": []
    },
    {
      "lender": "Banco de Costa Rica",
      "url": "https://www.bancobcr.com/",
      "sources": []
    },
    {
      "lender": "Davivienda Costa Rica",
      "url": "https://www.davivienda.cr/",
      "sources": []
    },
    {
      "lender": "Banco Lafise Costa Rica",
      "url": "https://www.lafise.com/cr/",
      "sources": []
    },
    {
      "lender": "Mutual Alajuela",
      "url": "https://www.mutual.fi.cr/",
      "sources": []
    }
  ]
};

export async function scrape() { return runCountry(cfg); }

if (isMain(import.meta.url)) main(scrape);
