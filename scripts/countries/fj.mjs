// Fiji (FJ) residential home loan rates — standalone research scraper.
// Fiji home loans: 1-year / 2-year fixed introductory rates, then variable. English, Fijian, Fiji Hindi.
import { runCountry, main, isMain, fetchHttp, fetchPdf, fetchRaw, fetchHeadless, htmlToText, applyRules, num } from "./_b3b_engine.mjs";



const cfg = {
  "country": "FJ",
  "currency": "FJD",
  "fee": "0 FJD",
  "defaultStarterName": "Home Loan (rate on enquiry)",
  "lenders": [
    {
      "lender": "ANZ Fiji",
      "url": "https://www.anz.com/fiji/en/personal/loans/home-loans/",
      "sources": [
        {
          "method": "http",
          "url": "https://www.anz.com/fiji/en/personal/loans/home-loans/",
          "rules": [
            {
              "name": "Home Loan — 1 year fixed",
              "type": "fixed",
              "termYears": 1,
              "maxLtv": 80,
              "re": "1 year fixed rate (\\d+(?:\\.\\d+)?)% p\\.a",
              "group": 1,
              "min": 1,
              "max": 15
            },
            {
              "name": "Home Loan — 2 year fixed",
              "type": "fixed",
              "termYears": 2,
              "maxLtv": 80,
              "re": "2 year fixed rate (\\d+(?:\\.\\d+)?)% p\\.a",
              "group": 1,
              "min": 1,
              "max": 15
            },
            {
              "name": "Home Loan — variable",
              "type": "variable",
              "termYears": 0,
              "maxLtv": 80,
              "re": "Variable rate (\\d+(?:\\.\\d+)?)% p\\.a",
              "group": 1,
              "min": 1,
              "max": 15
            }
          ]
        }
      ]
    },
    {
      "lender": "BSP Fiji",
      "url": "https://www.bsp.com.fj/personal/loans/home-loans/",
      "sources": [
        {
          "method": "pdf",
          "url": "https://bsp-com-fj-eaedhpdqgvcafvcv.a01.azurefd.net/uploads/2026/09/BSP-FJ-Interest-Rates_September.pdf",
          "rules": [
            {
              "name": "Owner-Occupied Home Loan — 1 year fixed",
              "type": "fixed",
              "termYears": 1,
              "maxLtv": 80,
              "re": "Owner-Occupied Home Loan Minimum opening balance.{0,200}?1 Years Fixed Rate (\\d+(?:\\.\\d+)?)%",
              "group": 1,
              "min": 1,
              "max": 15
            },
            {
              "name": "Owner-Occupied Home Loan — 2 years fixed",
              "type": "fixed",
              "termYears": 2,
              "maxLtv": 80,
              "re": "Owner-Occupied Home Loan Minimum opening balance.{0,300}?2 Years Fixed Rate (\\d+(?:\\.\\d+)?)%",
              "group": 1,
              "min": 1,
              "max": 15
            },
            {
              "name": "Owner-Occupied Home Loan — variable",
              "type": "variable",
              "termYears": 0,
              "maxLtv": 80,
              "re": "Owner-Occupied Home Loan Minimum opening balance.{0,400}?Variable Rate effective (\\d+(?:\\.\\d+)?)%",
              "group": 1,
              "min": 1,
              "max": 15
            },
            {
              "name": "Investment Home Loan — 1 year fixed",
              "type": "fixed",
              "termYears": 1,
              "maxLtv": 80,
              "re": "Investment Home Loan.{0,120}?1 year Fixed Interest Rate (\\d+(?:\\.\\d+)?)%",
              "group": 1,
              "min": 1,
              "max": 15
            },
            {
              "name": "Investment Home Loan — 2 years fixed",
              "type": "fixed",
              "termYears": 2,
              "maxLtv": 80,
              "re": "Investment Home Loan.{0,200}?2 years Fixed Interest Rate (\\d+(?:\\.\\d+)?)%",
              "group": 1,
              "min": 1,
              "max": 15
            }
          ]
        }
      ]
    },
    {
      "lender": "HFC Bank Fiji",
      "url": "https://www.hfc.com.fj/",
      "sources": [
        {
          "method": "pdf",
          "url": "https://www.hfc.com.fj/wp-content/uploads/2026/09/Super-Dream-Home-Loan-SEPTEMBER-2026_compressed-1.pdf",
          "rules": [
            {
              "name": "Super Dream Home Loan — 1-year fixed",
              "type": "fixed",
              "termYears": 1,
              "maxLtv": 90,
              "re": "1-year fixed interest rate is (\\d+(?:\\.\\d+)?)%",
              "group": 1,
              "min": 1,
              "max": 15
            },
            {
              "name": "Super Dream Home Loan — 2-year fixed",
              "type": "fixed",
              "termYears": 2,
              "maxLtv": 90,
              "re": "2-year fixed interest rate is (\\d+(?:\\.\\d+)?)%",
              "group": 1,
              "min": 1,
              "max": 15
            },
            {
              "name": "Super Dream Home Loan — variable thereafter",
              "type": "variable",
              "termYears": 0,
              "maxLtv": 90,
              "re": "thereafter variable interest rate of (\\d+(?:\\.\\d+)?)%",
              "group": 1,
              "min": 1,
              "max": 15
            }
          ]
        }
      ]
    },
    {
      "lender": "BRED Bank Fiji",
      "url": "https://bred.com.fj/2024-home-loan-solution/",
      "sources": [
        {
          "method": "pdf",
          "url": "https://bred.com.fj/wp-content/uploads/2026/12/2026-Q3-V.2-Interest-Rates-Schedule-December-26.pdf",
          "rules": [
            {
              "name": "Home Loan Option 1 — 1 year fixed",
              "type": "fixed",
              "termYears": 1,
              "maxLtv": 80,
              "re": "Home Loan Option 1 Home Loan Option 2 1 Year Fixed (\\d+(?:\\.\\d+)?)%",
              "group": 1,
              "min": 1,
              "max": 15
            },
            {
              "name": "Home Loan — 2 years fixed",
              "type": "fixed",
              "termYears": 2,
              "maxLtv": 80,
              "re": "Home Loan Option 1 Home Loan Option 2 1 Year Fixed \\d+(?:\\.\\d+)?%[^%]{0,60}?2 Years Fixed (\\d+(?:\\.\\d+)?)%",
              "group": 1,
              "min": 1,
              "max": 15
            },
            {
              "name": "Home Loan — variable thereafter",
              "type": "variable",
              "termYears": 0,
              "maxLtv": 80,
              "re": "Thereafter Variable (\\d+(?:\\.\\d+)?)%",
              "group": 1,
              "min": 1,
              "max": 15
            }
          ]
        }
      ]
    },
    {
      "lender": "Westpac Fiji",
      "url": "https://www.westpac.com.fj/personal/home-loans/",
      "sources": []
    },
    {
      "lender": "Bank of Baroda Fiji",
      "url": "https://www.bankofbaroda.fj/",
      "sources": []
    }
  ]
};

export async function scrape() { return runCountry(cfg); }

if (isMain(import.meta.url)) main(scrape);
