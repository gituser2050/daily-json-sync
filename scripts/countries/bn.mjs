// Brunei (BN) residential home financing rates — standalone research scraper.
// Brunei home financing is largely Islamic (Bai' Bithaman Ajil / home financing), quoted as an effective profit rate (EIR). Malay and English.
import { runCountry, main, isMain, fetchHttp, fetchPdf, fetchRaw, fetchHeadless, htmlToText, applyRules, num } from "./_b3b_engine.mjs";



const cfg = {
  "country": "BN",
  "currency": "BND",
  "fee": "0 BND",
  "defaultStarterName": "Home financing (rate on enquiry)",
  "lenders": [
    {
      "lender": "Baiduri Bank",
      "url": "https://www.baiduri.com.bn/personal/loans/home-loan",
      "sources": []
    },
    {
      "lender": "BIBD — Bank Islam Brunei Darussalam",
      "url": "https://www.bibd.com.bn/personal/financing/home/",
      "sources": []
    },
    {
      "lender": "Standard Chartered Brunei",
      "url": "https://www.sc.com/bn/",
      "sources": []
    }
  ]
};

export async function scrape() { return runCountry(cfg); }

if (isMain(import.meta.url)) main(scrape);
