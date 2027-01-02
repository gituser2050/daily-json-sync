// Senegal (SN) residential mortgage rates — standalone research scraper.
// Senegal: prêt immobilier, mostly fixed XOF rates. French (Wolof widely spoken).
import { runCountry, main, isMain, fetchHttp, fetchPdf, fetchRaw, fetchHeadless, htmlToText, applyRules, num } from "./_b3b_engine.mjs";



const cfg = {
  "country": "SN",
  "currency": "XOF",
  "fee": "0 XOF",
  "defaultStarterName": "Prêt immobilier (taux sur demande)",
  "lenders": [
    {
      "lender": "Banque de l'Habitat du Sénégal (BHS)",
      "url": "https://www.bhs.sn/particuliers/prets-immobiliers",
      "sources": []
    },
    {
      "lender": "Société Générale Sénégal",
      "url": "https://societegenerale.sn/fr/particuliers/emprunter/simulateur-credit-immobilier/",
      "sources": []
    },
    {
      "lender": "La Banque Agricole",
      "url": "https://www.labanqueagricole.sn/",
      "sources": []
    },
    {
      "lender": "CBAO Groupe Attijariwafa Bank",
      "url": "https://www.cbaobank.com/",
      "sources": []
    },
    {
      "lender": "Bank of Africa Sénégal",
      "url": "https://www.boasenegal.com/",
      "sources": []
    }
  ]
};

export async function scrape() { return runCountry(cfg); }

if (isMain(import.meta.url)) main(scrape);
