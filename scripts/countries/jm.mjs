// Jamaica (JM) residential mortgage rates — standalone research scraper.
// Jamaica mortgages are mostly variable; the National Housing Trust (NHT) lends to contributors at concessionary income-banded rates. English.
import { runCountry, main, isMain, fetchHttp, fetchPdf, fetchRaw, fetchHeadless, htmlToText, applyRules, num } from "./_b3b_engine.mjs";


const reference = async () => { const r = await fetchHttp('https://boj.org.jm/'); if (!r.ok) return null; const t = r.text.replace(/\s+/g, ' '); const m = t.match(/POLICY INTEREST RATE\s+(\d+(?:\.\d+)?)%/i); if (!m) return null; return { name: 'Bank of Jamaica policy interest rate', rate: num(m[1]), sourceUrl: 'https://boj.org.jm/' }; };

const cfg = {
  "country": "JM",
  "currency": "JMD",
  "fee": "0 JMD",
  "defaultStarterName": "Mortgage (rate on enquiry)",
  "lenders": [
    {
      "lender": "National Housing Trust (NHT)",
      "url": "https://www.nht.gov.jm/loans",
      "sources": []
    },
    {
      "lender": "NCB Jamaica",
      "url": "https://www.jncb.com/personal/mortgage/mortgage-options/",
      "sources": []
    },
    {
      "lender": "JN Bank",
      "url": "https://www.jnbank.com/personal-banking/mortgage/mortgage-rates/",
      "sources": []
    },
    {
      "lender": "Scotiabank Jamaica",
      "url": "https://jm.scotiabank.com/personal/mortgages.html",
      "sources": []
    },
    {
      "lender": "CIBC Caribbean Jamaica",
      "url": "https://www.cibccaribbean.com/jamaica",
      "sources": []
    },
    {
      "lender": "Sagicor Bank Jamaica",
      "url": "https://www.sagicorjamaica.com/",
      "sources": []
    },
    {
      "lender": "JMMB Bank Jamaica",
      "url": "https://www.jmmb.com/jamaica",
      "sources": []
    },
    {
      "lender": "First Global Bank",
      "url": "https://www.firstglobal-bank.com/",
      "sources": []
    },
    {
      "lender": "Victoria Mutual Building Society",
      "url": "https://www.vmbs.com/",
      "sources": []
    }
  ]
};
cfg.reference = reference;

export async function scrape() { return runCountry(cfg); }

if (isMain(import.meta.url)) main(scrape);
