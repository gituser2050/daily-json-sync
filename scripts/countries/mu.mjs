// Mauritius (MU) residential home loan rates — standalone research scraper.
// Mauritius home loans are mostly variable, priced off each bank's Prime Lending Rate (PLR) / key rate.
import { runCountry, main, isMain, fetchHttp, fetchPdf, fetchRaw, fetchHeadless, htmlToText, applyRules, num } from "./_b3b_engine.mjs";

const fn0 = async () => { const r = await fetchPdf('https://www.mcb.mu/docs/mcb/rates-fees/bom/bom-template.pdf'); if (!r.ok) return []; const t = r.text.replace(/\s+/g, ' '); const p = t.match(/Prime Lending Rate \(PLR\)\s+(\d+(?:\.\d+)?)%/i); const h = t.match(/Home Loan\(2\)\s+\(PLR\s*-\s*(\d+(?:\.\d+)?)%\)/i); if (!p || !h) return []; const plr = num(p[1]); const m = num(h[1]); return [{ name: 'Home Loan (from, PLR ' + plr + '% - ' + m + '%)', type: 'variable', termYears: 0, maxLtv: 90, rate: Number((plr - m).toFixed(3)) }]; };

const cfg = {
  "country": "MU",
  "currency": "MUR",
  "fee": "0 MUR",
  "defaultStarterName": "Home Loan (Prêt logement, rate on enquiry)",
  "lenders": [
    {
      "lender": "SBM Bank (Mauritius)",
      "url": "https://banking.sbmgroup.mu/individual/loans/home-loan",
      "sources": [
        {
          "method": "http",
          "url": "https://banking.sbmgroup.mu/individual/loans/home-loan",
          "rules": [
            {
              "name": "Home Loan (from)",
              "type": "variable",
              "termYears": 0,
              "maxLtv": 90,
              "re": "Home Loan Enjoy interest rates as from (\\d+(?:\\.\\d+)?)% p\\.a",
              "min": 2,
              "max": 20
            }
          ]
        }
      ]
    },
    {
      "lender": "Mauritius Commercial Bank (MCB)",
      "url": "https://www.mcb.mu/docs/mcb/rates-fees/bom/bom-template.pdf",
      "sources": [
        {
          "method": "custom",
          "label": "pdf",
          "fn": fn0
        }
      ]
    },
    {
      "lender": "MauBank",
      "url": "https://www.maubank.mu/personal/loans/home-loan",
      "sources": []
    },
    {
      "lender": "Absa Bank (Mauritius)",
      "url": "https://www.absa.mu/",
      "sources": []
    },
    {
      "lender": "ABC Banking Corporation",
      "url": "https://www.abcbanking.mu/",
      "sources": []
    },
    {
      "lender": "AfrAsia Bank",
      "url": "https://www.afrasiabank.com/en/personal/loans",
      "sources": []
    },
    {
      "lender": "Bank One",
      "url": "https://www.bankone.mu/",
      "sources": []
    }
  ]
};

export async function scrape() { return runCountry(cfg); }

if (isMain(import.meta.url)) main(scrape);
