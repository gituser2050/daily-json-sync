// Tanzania (TZ) residential mortgage rates — standalone research scraper.
// Tanzanian mortgage lenders rarely publish rates; Stanbic tariff guide lists the Base/Prime Lending Rate only.
import { runCountry, main, isMain, fetchHttp, fetchPdf, fetchRaw, fetchHeadless, htmlToText, applyRules, num } from "./_b3b_engine.mjs";



const cfg = {
  "country": "TZ",
  "currency": "TZS",
  "fee": "0 TZS",
  "defaultStarterName": "Mortgage / Home Loan (rate on enquiry)",
  "lenders": [
    {
      "lender": "CRDB Bank",
      "url": "https://crdbbank.co.tz/en/personal/loans/mortgage",
      "sources": []
    },
    {
      "lender": "NMB Bank",
      "url": "https://www.nmbbank.co.tz/personal-banking/loans/mortgage",
      "sources": []
    },
    {
      "lender": "Stanbic Bank Tanzania",
      "url": "https://www.stanbicbank.co.tz/tanzania/personal",
      "sources": []
    },
    {
      "lender": "Tanzania Commercial Bank (TCB)",
      "url": "https://www.tcbbank.co.tz/mortgage-loan",
      "sources": []
    },
    {
      "lender": "Azania Bank",
      "url": "https://www.azaniabank.co.tz/",
      "sources": []
    },
    {
      "lender": "NCBA Bank Tanzania",
      "url": "https://tz.ncbagroup.com/",
      "sources": []
    },
    {
      "lender": "KCB Bank Tanzania",
      "url": "https://tz.kcbgroup.com/",
      "sources": []
    },
    {
      "lender": "Absa Bank Tanzania",
      "url": "https://www.absa.co.tz/",
      "sources": []
    },
    {
      "lender": "Stanbic / TMRC partner lenders (Tanzania Mortgage Refinance Company)",
      "url": "https://www.tmrc.co.tz/services",
      "sources": []
    }
  ]
};

export async function scrape() { return runCountry(cfg); }

if (isMain(import.meta.url)) main(scrape);
