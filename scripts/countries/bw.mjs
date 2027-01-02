// Botswana (BW) residential mortgage rates — standalone research scraper.
// Botswana mortgages are prime-linked (variable). BBS Bank publishes 'from 7.25%'; Bank of Baroda publishes home-loan margins over its BPLR.
import { runCountry, main, isMain, fetchHttp, fetchPdf, fetchRaw, fetchHeadless, htmlToText, applyRules, num } from "./_b3b_engine.mjs";

const fn0 = async () => { const r = await fetchHttp('https://www.bankofbaroda.co.bw/rates-and-charges/product-interest-rates'); if (!r.ok) return []; const t = r.text.replace(/\s+/g, ' '); const p = t.match(/Baroda Prime Lending Rate \(BPLR\) w\. e\. f\. [\d.]+ is (\d+(?:\.\d+)?)%/i); const h = t.match(/Home Loan \| Tenor[\s\S]{0,600}?HL1 \|? ?(\d+(?:\.\d+)?)% above BPLR/i); if (!p || !h) return []; const bplr = num(p[1]); const m = num(h[1]); return [{ name: 'Home Loan HL1 (best risk grade, BPLR ' + bplr + '% + ' + m + '%)', type: 'variable', termYears: 0, maxLtv: 90, rate: Number((bplr + m).toFixed(3)) }]; };

const cfg = {
  "country": "BW",
  "currency": "BWP",
  "fee": "0 BWP",
  "defaultStarterName": "Mortgage / Home Loan (prime-linked, rate on enquiry)",
  "lenders": [
    {
      "lender": "BBS Bank",
      "url": "https://www.bbs.co.bw/mortgage-loans",
      "sources": [
        {
          "method": "http",
          "url": "https://www.bbs.co.bw/mortgage-loans",
          "rules": [
            {
              "name": "Mortgage Loan (variable, from)",
              "type": "variable",
              "termYears": 0,
              "maxLtv": 90,
              "re": "charges an interest rate from as low as (\\d+(?:\\.\\d+)?)%",
              "min": 3,
              "max": 25
            }
          ]
        }
      ]
    },
    {
      "lender": "Bank of Baroda (Botswana)",
      "url": "https://www.bankofbaroda.co.bw/rates-and-charges/product-interest-rates",
      "sources": [
        {
          "method": "custom",
          "label": "http",
          "fn": fn0
        }
      ]
    },
    {
      "lender": "First National Bank Botswana",
      "url": "https://www.fnbbotswana.co.bw/",
      "sources": []
    },
    {
      "lender": "Absa Bank Botswana",
      "url": "https://www.absa.co.bw/",
      "sources": []
    },
    {
      "lender": "Stanbic Bank Botswana",
      "url": "https://www.stanbicbank.co.bw/botswana/personal",
      "sources": []
    },
    {
      "lender": "Standard Chartered Bank Botswana",
      "url": "https://www.sc.com/bw/",
      "sources": []
    },
    {
      "lender": "Botswana Savings Bank",
      "url": "https://www.bsb.bw/",
      "sources": []
    }
  ]
};

export async function scrape() { return runCountry(cfg); }

if (isMain(import.meta.url)) main(scrape);
