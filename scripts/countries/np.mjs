// Nepal (NP) residential home loan rates — standalone research scraper.
// Nepal home loans: fixed for a tenure or floating = Base Rate (BR) + premium. Nepali language.
import { runCountry, main, isMain, fetchHttp, fetchPdf, fetchRaw, fetchHeadless, htmlToText, applyRules, num } from "./_b3b_engine.mjs";



const cfg = {
  "country": "NP",
  "currency": "NPR",
  "fee": "0 NPR",
  "defaultStarterName": "Home Loan (base-rate linked, rate on enquiry)",
  "lenders": [
    {
      "lender": "Nepal SBI Bank",
      "url": "https://nsbl.statebank/interest-rates-loans",
      "sources": [
        {
          "method": "http",
          "url": "https://nsbl.statebank/interest-rates-loans",
          "rules": [
            {
              "name": "Home Loan — fixed up to 5 years",
              "type": "fixed",
              "termYears": 5,
              "maxLtv": 80,
              "re": "Home Loan \\| (\\d+\\.\\d+)% \\| \\d+\\.\\d+% \\d+\\.\\d+%",
              "group": 1,
              "min": 3,
              "max": 25
            },
            {
              "name": "Home Loan — fixed above 5 to 10 years",
              "type": "fixed",
              "termYears": 10,
              "maxLtv": 80,
              "re": "Home Loan \\| \\d+\\.\\d+% \\| (\\d+\\.\\d+)% \\| \\d+\\.\\d+%",
              "group": 1,
              "min": 3,
              "max": 25
            },
            {
              "name": "Home Loan — fixed above 10 years",
              "type": "fixed",
              "termYears": 0,
              "maxLtv": 80,
              "re": "Home Loan \\| \\d+\\.\\d+% \\| \\d+\\.\\d+% \\| (\\d+\\.\\d+)%",
              "group": 1,
              "min": 3,
              "max": 25
            }
          ]
        }
      ]
    },
    {
      "lender": "Nepal Bank Limited",
      "url": "https://www.nepalbank.com.np/interest-rate",
      "sources": [
        {
          "method": "http",
          "url": "https://www.nepalbank.com.np/interest-rate",
          "rules": [
            {
              "name": "Home Loan — fixed 5 years",
              "type": "fixed",
              "termYears": 5,
              "maxLtv": 80,
              "re": "1\\. \\| Home Loan \\| (\\d+(?:\\.\\d+)?) for 5 Years",
              "group": 1,
              "min": 3,
              "max": 25
            },
            {
              "name": "Home Loan — fixed 10 years",
              "type": "fixed",
              "termYears": 10,
              "maxLtv": 80,
              "re": "1\\. \\| Home Loan \\| \\d+(?:\\.\\d+)? for 5 Years \\|\\| (\\d+(?:\\.\\d+)?) for 10 Years",
              "group": 1,
              "min": 3,
              "max": 25
            }
          ]
        }
      ]
    },
    {
      "lender": "Laxmi Sunrise Bank",
      "url": "https://www.laxmisunrise.com/interest-rates",
      "sources": [
        {
          "method": "headless",
          "url": "https://www.laxmisunrise.com/interest-rates",
          "rules": [
            {
              "name": "Home Loan / Home Equity — fixed term loans up to 15 years (from)",
              "type": "fixed",
              "termYears": 15,
              "maxLtv": 80,
              "re": "Home Loan / Home Equity Loans\\(%\\).{0,200}?Up to 15 years (\\d+\\.\\d+) - \\d+\\.\\d+",
              "group": 1,
              "min": 3,
              "max": 25
            }
          ]
        },
        {
          "method": "http",
          "url": "https://www.laxmisunrise.com/interest-rates",
          "rules": [
            {
              "name": "Home Loans — floating, Base Rate + 0.50% (from)",
              "type": "variable",
              "termYears": 0,
              "maxLtv": 80,
              "re": "Home Loans Base Rate \\+ (\\d+\\.\\d+) - \\d+\\.\\d+",
              "group": 1,
              "min": 0,
              "max": 10
            }
          ]
        }
      ]
    },
    {
      "lender": "Global IME Bank",
      "url": "https://www.globalimebank.com/interest-rates",
      "sources": []
    },
    {
      "lender": "Nabil Bank",
      "url": "https://www.nabilbank.com/individual/interest-rate",
      "sources": []
    },
    {
      "lender": "Everest Bank",
      "url": "https://www.everestbankltd.com/interest-rates",
      "sources": []
    },
    {
      "lender": "Citizens Bank International",
      "url": "https://www.ctznbank.com/interest-rates",
      "sources": []
    },
    {
      "lender": "NIC Asia Bank",
      "url": "https://www.nicasiabank.com/interest-rate",
      "sources": []
    },
    {
      "lender": "Himalayan Bank",
      "url": "https://www.himalayanbank.com/en/interest-rates",
      "sources": []
    },
    {
      "lender": "Kumari Bank",
      "url": "https://www.kumaribank.com/interest-rates",
      "sources": []
    },
    {
      "lender": "NMB Bank Nepal",
      "url": "https://www.nmb.com.np/interest-rates",
      "sources": []
    },
    {
      "lender": "Nepal Investment Mega Bank",
      "url": "https://www.nimb.com.np/interest-rates",
      "sources": []
    },
    {
      "lender": "Prabhu Bank",
      "url": "https://www.prabhubank.com/interest-rates",
      "sources": []
    },
    {
      "lender": "Prime Commercial Bank",
      "url": "https://www.primebank.com.np/interest-rates",
      "sources": []
    },
    {
      "lender": "Sanima Bank",
      "url": "https://www.sanimabank.com/interest-rates",
      "sources": []
    },
    {
      "lender": "Siddhartha Bank",
      "url": "https://www.siddharthabank.com/interest-rates",
      "sources": []
    },
    {
      "lender": "Rastriya Banijya Bank",
      "url": "https://www.rbb.com.np/interest-rates",
      "sources": []
    },
    {
      "lender": "Agricultural Development Bank",
      "url": "https://www.adbl.gov.np/interest-rates",
      "sources": []
    },
    {
      "lender": "Standard Chartered Bank Nepal",
      "url": "https://www.sc.com/np/interest-rates/",
      "sources": []
    }
  ]
};

export async function scrape() { return runCountry(cfg); }

if (isMain(import.meta.url)) main(scrape);
