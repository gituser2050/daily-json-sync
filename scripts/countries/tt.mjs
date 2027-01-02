// Trinidad and Tobago (TT) residential mortgage rates — standalone research scraper.
// Trinidad and Tobago mortgages: fixed introductory periods then variable, priced off the mortgage market reference rate. English.
import { runCountry, main, isMain, fetchHttp, fetchPdf, fetchRaw, fetchHeadless, htmlToText, applyRules, num } from "./_b3b_engine.mjs";


const reference = async () => { const r = await fetchHttp('https://tt.scotiabank.com/personal/mortgages/mortgage-reference-rate.html'); return null; };

const cfg = {
  "country": "TT",
  "currency": "TTD",
  "fee": "0 TTD",
  "defaultStarterName": "Mortgage (rate on enquiry)",
  "lenders": [
    {
      "lender": "Republic Bank Trinidad and Tobago",
      "url": "https://republicforyou.com/mortgage",
      "sources": [
        {
          "method": "http",
          "url": "https://republicforyou.com/mortgage",
          "rules": [
            {
              "name": "Mortgage (40-year products, from)",
              "type": "variable",
              "termYears": 40,
              "maxLtv": 80,
              "re": "40 year maximum repayment period.{0,120}?Interest rates range from (\\d+(?:\\.\\d+)?)% to (\\d+(?:\\.\\d+)?)%",
              "group": 1,
              "min": 2,
              "max": 15
            }
          ]
        }
      ]
    },
    {
      "lender": "Home Mortgage Bank (TT Mortgage Bank)",
      "url": "https://ttmortgagebank.com/mortgage-financing/omg/",
      "sources": [
        {
          "method": "http",
          "url": "https://ttmortgagebank.com/mortgage-financing/omg/",
          "rules": [
            {
              "name": "OMG mortgage — HMB-financed development (preferential)",
              "type": "variable",
              "termYears": 0,
              "maxLtv": 80,
              "re": "preferential rate of (\\d+(?:\\.\\d+)?)% per annum",
              "group": 1,
              "min": 2,
              "max": 15
            },
            {
              "name": "OMG Mortgage Plus investment programme (from)",
              "type": "variable",
              "termYears": 0,
              "maxLtv": 80,
              "re": "rate starting from as low as (\\d+(?:\\.\\d+)?)%",
              "group": 1,
              "min": 2,
              "max": 15
            }
          ]
        }
      ]
    },
    {
      "lender": "Scotiabank Trinidad and Tobago",
      "url": "https://tt.scotiabank.com/personal/mortgages.html",
      "sources": []
    },
    {
      "lender": "RBC Royal Bank Trinidad and Tobago",
      "url": "https://www.rbcroyalbank.com/caribbean/personal/mortgages.html",
      "sources": []
    },
    {
      "lender": "First Citizens Bank",
      "url": "https://www.firstcitizenstt.com/",
      "sources": []
    },
    {
      "lender": "JMMB Trinidad and Tobago",
      "url": "https://tt.jmmb.com/",
      "sources": []
    },
    {
      "lender": "Trinidad and Tobago Mortgage Finance (TTMF)",
      "url": "https://www.ttmf-gov.tt/",
      "sources": []
    }
  ]
};
cfg.reference = reference;

export async function scrape() { return runCountry(cfg); }

if (isMain(import.meta.url)) main(scrape);
