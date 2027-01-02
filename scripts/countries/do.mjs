// Dominican Republic (DO) residential mortgage rates — standalone research scraper.
// Dominican Republic: préstamo hipotecario, mostly variable DOP rates. Spanish.
import { runCountry, main, isMain, fetchHttp, fetchPdf, fetchRaw, fetchHeadless, htmlToText, applyRules, num } from "./_b3b_engine.mjs";



const cfg = {
  "country": "DO",
  "currency": "DOP",
  "fee": "0 DOP",
  "defaultStarterName": "Préstamo hipotecario (tasa a consultar)",
  "lenders": [
    {
      "lender": "APAP — Asociación Popular de Ahorros y Préstamos",
      "url": "https://www.apap.com.do/acerca-apap/tasas-de-interes/",
      "sources": [
        {
          "method": "pdf",
          "url": "https://www.apap.com.do/wp-content/uploads/2019/03/Tarifario-Escala-de-Tasas-Activas-y-Pasivas-vigente-01de-Septiembre-2026.pdf",
          "rules": [
            {
              "name": "Préstamos hipotecarios (desde)",
              "type": "variable",
              "termYears": 0,
              "maxLtv": 80,
              "re": "Préstamos Hipotecarios Desde (\\d+(?:[.,]\\d+)?)%",
              "group": 1,
              "min": 3,
              "max": 30
            }
          ]
        }
      ]
    },
    {
      "lender": "Banreservas",
      "url": "https://www.banreservas.com/personas/prestamos/hipotecario",
      "sources": []
    },
    {
      "lender": "Banco BHD",
      "url": "https://bhd.com.do/personas/prestamos/hipotecarios",
      "sources": []
    },
    {
      "lender": "Banco Popular Dominicano",
      "url": "https://www.popularenlinea.com/personas/Paginas/prestamos/hipotecario.aspx",
      "sources": []
    },
    {
      "lender": "Banco Santa Cruz",
      "url": "https://www.bsc.com.do/sobre-nosotros/tarifarios-y-tasas/tarifario-de-productos-y-servicios-y-tasas",
      "sources": []
    }
  ]
};

export async function scrape() { return runCountry(cfg); }

if (isMain(import.meta.url)) main(scrape);
