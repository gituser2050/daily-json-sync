// Côte d'Ivoire (CI) residential mortgage rates — standalone research scraper.
// Côte d'Ivoire: prêt immobilier / crédit habitat, mostly fixed XOF rates. French.
import { runCountry, main, isMain, fetchHttp, fetchPdf, fetchRaw, fetchHeadless, htmlToText, applyRules, num } from "./_b3b_engine.mjs";



const cfg = {
  "country": "CI",
  "currency": "XOF",
  "fee": "0 XOF",
  "defaultStarterName": "Prêt immobilier (taux sur demande)",
  "lenders": [
    {
      "lender": "Banque de l'Habitat de Côte d'Ivoire (BHCI)",
      "url": "https://www.bhci.ci/",
      "sources": []
    },
    {
      "lender": "NSIA Banque Côte d'Ivoire",
      "url": "https://www.nsiabanque.ci/",
      "sources": []
    },
    {
      "lender": "Société Générale Côte d'Ivoire",
      "url": "https://societegenerale.ci/",
      "sources": []
    },
    {
      "lender": "Orabank Côte d'Ivoire",
      "url": "https://www.orabank.net/fr/filiale/cote-divoire",
      "sources": []
    },
    {
      "lender": "Bank of Africa Côte d'Ivoire",
      "url": "https://www.boacoteivoire.com/",
      "sources": []
    },
    {
      "lender": "BNI — Banque Nationale d'Investissement",
      "url": "https://www.bni.ci/",
      "sources": []
    },
    {
      "lender": "Versus Bank",
      "url": "https://www.versusbank.ci/",
      "sources": []
    }
  ]
};

export async function scrape() { return runCountry(cfg); }

if (isMain(import.meta.url)) main(scrape);
