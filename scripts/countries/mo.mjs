// Macau (MO) residential mortgage rates — standalone research scraper.
// Macau mortgages are priced as prime (最優惠利率) minus a spread, mostly floating. Chinese (Cantonese) and Portuguese.
import { runCountry, main, isMain, fetchHttp, fetchPdf, fetchRaw, fetchHeadless, htmlToText, applyRules, num } from "./_b3b_engine.mjs";


const reference = async () => { const r = await fetchPdf('https://www.ocbc.com.mo/file/Loan_Rate.pdf'); if (!r.ok) return null; const t = r.text.replace(/\s+/g, ' '); const m = t.match(/MOP Prime Lending Rate/i) && t.match(/澳門元最優惠利率\s+(\d+(?:\.\d+)?)%/); if (!m) return null; return { name: 'MOP prime lending rate (OCBC Macau)', rate: num(m[1]), sourceUrl: 'https://www.ocbc.com.mo/file/Loan_Rate.pdf' }; };

const cfg = {
  "country": "MO",
  "currency": "MOP",
  "fee": "0 MOP",
  "defaultStarterName": "Mortgage (按揭, prime-linked, rate on enquiry)",
  "lenders": [
    {
      "lender": "Bank of China Macau",
      "url": "https://www.bankofchina.com/mo/",
      "sources": []
    },
    {
      "lender": "ICBC (Macau)",
      "url": "https://www.icbc.com.mo/",
      "sources": []
    },
    {
      "lender": "OCBC Macau",
      "url": "https://www.ocbc.com.mo/",
      "sources": []
    },
    {
      "lender": "HSBC Macau",
      "url": "https://www.hsbc.com.mo/loans/products/mortgages/",
      "sources": []
    },
    {
      "lender": "BNU — Banco Nacional Ultramarino",
      "url": "https://www.bnu.com.mo/",
      "sources": []
    },
    {
      "lender": "Tai Fung Bank",
      "url": "https://www.taifungbank.com/",
      "sources": []
    }
  ]
};
cfg.reference = reference;

export async function scrape() { return runCountry(cfg); }

if (isMain(import.meta.url)) main(scrape);
