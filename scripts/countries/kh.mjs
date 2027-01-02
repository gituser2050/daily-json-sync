// Cambodia (KH) residential mortgage rates — standalone research scraper.
// Cambodian mortgages are USD-denominated and mostly floating after an introductory period; Khmer is the local language, English widely used by banks.
import { runCountry, main, isMain, fetchHttp, fetchPdf, fetchRaw, fetchHeadless, htmlToText, applyRules, num } from "./_b3b_engine.mjs";



const cfg = {
  "country": "KH",
  "currency": "USD",
  "fee": "0 USD",
  "defaultStarterName": "Home Loan (Mortgage Loan, rate on enquiry)",
  "lenders": [
    {
      "lender": "ABA Bank",
      "url": "https://www.ababank.com/mortgage-loan/",
      "sources": [
        {
          "method": "http",
          "url": "https://www.ababank.com/mortgage-loan/",
          "rules": [
            {
              "name": "Mortgage Loan (from, floating)",
              "type": "variable",
              "termYears": 25,
              "maxLtv": 80,
              "re": "competitive interest rate at (\\d+(?:\\.\\d+)?)% p\\.a",
              "group": 1,
              "min": 3,
              "max": 20
            }
          ]
        }
      ]
    },
    {
      "lender": "ACLEDA Bank",
      "url": "https://www.acledabank.com.kh/kh/eng/ps_crhousingloan?t=p",
      "sources": [
        {
          "method": "http",
          "url": "https://www.acledabank.com.kh/kh/eng/ps_crhousingloan?t=p",
          "rules": [
            {
              "name": "Housing Loan (from)",
              "type": "variable",
              "termYears": 15,
              "maxLtv": 70,
              "re": "Interest rate from (\\d+(?:\\.\\d+)?)% per annum",
              "group": 1,
              "min": 3,
              "max": 20
            }
          ]
        }
      ]
    },
    {
      "lender": "Woori Bank Cambodia",
      "url": "https://www.wooribank.com.kh/personal-banking/loan/mortgage-loan/",
      "sources": [
        {
          "method": "http",
          "url": "https://www.wooribank.com.kh/personal-banking/loan/mortgage-loan/",
          "rules": [
            {
              "name": "Mortgage Loan — first year",
              "type": "fixed",
              "termYears": 1,
              "maxLtv": 80,
              "re": "First year : (\\d+(?:\\.\\d+)?)%",
              "group": 1,
              "min": 3,
              "max": 20
            },
            {
              "name": "Mortgage Loan — second year",
              "type": "fixed",
              "termYears": 2,
              "maxLtv": 80,
              "re": "Second year : (\\d+(?:\\.\\d+)?)%",
              "group": 1,
              "min": 3,
              "max": 20
            },
            {
              "name": "Mortgage Loan — third year onward (floating)",
              "type": "variable",
              "termYears": 0,
              "maxLtv": 80,
              "re": "Third year onward : (\\d+(?:\\.\\d+)?)%",
              "group": 1,
              "min": 3,
              "max": 20
            }
          ]
        }
      ]
    },
    {
      "lender": "Canadia Bank",
      "url": "https://www.canadiabank.com.kh/personal/loans/home-loan",
      "sources": []
    },
    {
      "lender": "PPCBank",
      "url": "https://www.ppcbank.com.kh/",
      "sources": []
    },
    {
      "lender": "Phillip Bank",
      "url": "https://www.phillipbank.com.kh/",
      "sources": []
    },
    {
      "lender": "Vattanac Bank",
      "url": "https://www.vattanacbank.com/",
      "sources": []
    },
    {
      "lender": "CIMB Bank Cambodia",
      "url": "https://www.cimbbank.com.kh/",
      "sources": []
    },
    {
      "lender": "Chip Mong Bank",
      "url": "https://www.chipmongbank.com/",
      "sources": []
    },
    {
      "lender": "RHB Bank Cambodia",
      "url": "https://www.rhbgroup.com.kh/",
      "sources": []
    },
    {
      "lender": "BRED Bank Cambodia",
      "url": "https://www.bredcambodia.com/",
      "sources": []
    },
    {
      "lender": "Cathay United Bank Cambodia",
      "url": "https://www.cathaybk.com.kh/",
      "sources": []
    }
  ]
};

export async function scrape() { return runCountry(cfg); }

if (isMain(import.meta.url)) main(scrape);
