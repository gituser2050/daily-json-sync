// Paraguay (PY) residential mortgage rates — standalone research scraper.
// Paraguay: préstamo para la vivienda, often AFD-funded, fixed TNA. Spanish and Guaraní.
import { runCountry, main, isMain, fetchHttp, fetchPdf, fetchRaw, fetchHeadless, htmlToText, applyRules, num } from "./_b3b_engine.mjs";



const cfg = {
  "country": "PY",
  "currency": "PYG",
  "fee": "0 PYG",
  "defaultStarterName": "Préstamo para la vivienda (rate on enquiry)",
  "lenders": [
    {
      "lender": "Banco GNB Paraguay",
      "url": "https://www.bancognb.com.py/public/prestamos-vivienda-afd.jsp",
      "sources": [
        {
          "method": "http",
          "url": "https://www.bancognb.com.py/public/prestamos-vivienda-afd.jsp",
          "rules": [
            {
              "name": "Préstamo para la vivienda AFD (TNA)",
              "type": "fixed",
              "termYears": 30,
              "maxLtv": 100,
              "re": "Tasa de interés \\| (\\d+(?:,\\d+)?)% TNA",
              "group": 1,
              "min": 3,
              "max": 25
            }
          ]
        }
      ]
    },
    {
      "lender": "Banco Itaú Paraguay",
      "url": "https://www.itau.com.py/",
      "sources": []
    },
    {
      "lender": "Sudameris Bank",
      "url": "https://www.sudameris.com.py/personas/prestamos/vivienda",
      "sources": []
    },
    {
      "lender": "Banco Atlas",
      "url": "https://www.bancoatlas.com.py/web/reportes",
      "sources": []
    },
    {
      "lender": "Banco Continental",
      "url": "https://www.bancontinental.com.py/",
      "sources": []
    },
    {
      "lender": "Banco Nacional de Fomento (BNF)",
      "url": "https://www.bnf.gov.py/",
      "sources": []
    },
    {
      "lender": "ueno bank",
      "url": "https://www.ueno.com.py/",
      "sources": []
    }
  ]
};

export async function scrape() { return runCountry(cfg); }

if (isMain(import.meta.url)) main(scrape);
