// Peru (PE) residential mortgage rates — standalone research scraper.
// Peru: crédito hipotecario, mostly fixed rate (tasa fija) in soles. Spanish.
import { runCountry, main, isMain, fetchHttp, fetchPdf, fetchRaw, fetchHeadless, htmlToText, applyRules, num } from "./_b3b_engine.mjs";



const cfg = {
  "country": "PE",
  "currency": "PEN",
  "fee": "0 PEN",
  "defaultStarterName": "Crédito hipotecario (rate on enquiry)",
  "lenders": [
    {
      "lender": "Banco de Crédito del Perú (BCP)",
      "url": "https://www.viabcp.com/creditos/credito-hipotecario",
      "sources": []
    },
    {
      "lender": "BBVA Perú",
      "url": "https://www.bbva.pe/personas/productos/prestamos/credito-hipotecario.html",
      "sources": []
    },
    {
      "lender": "Interbank",
      "url": "https://interbank.pe/prestamos/credito-hipotecario",
      "sources": []
    },
    {
      "lender": "Scotiabank Perú",
      "url": "https://www.scotiabank.com.pe/Personas/Prestamos/credito-hipotecario",
      "sources": []
    },
    {
      "lender": "BanBif",
      "url": "https://www.banbif.com.pe/",
      "sources": []
    },
    {
      "lender": "Banco Pichincha Perú",
      "url": "https://www.pichincha.pe/personas/tasas-tarifas",
      "sources": []
    },
    {
      "lender": "MiBanco",
      "url": "https://www.mibanco.com.pe/",
      "sources": []
    }
  ]
};

export async function scrape() { return runCountry(cfg); }

if (isMain(import.meta.url)) main(scrape);
