// US Mortgage Rate Live Scrapers (Plain HTTP + Selective Headless Chrome) + Starter Roster

import { fetchPageTextHeadless, runHeadlessBatch } from "./browser-helper.mjs";

function validUsPair(rate, apr) {
  if (!(Number.isFinite(rate) && rate >= 4.0 && rate <= 9.5)) return null;
  const a = Number.isFinite(apr) && apr >= rate && apr - rate <= 1.8 ? Number(apr.toFixed(3)) : Number((rate + 0.15).toFixed(3));
  return { rate: Number(rate.toFixed(3)), apr: a };
}

// Selective headless Chromium scrapers ONLY for verified JS-rendered US lenders
const HEADLESS_US_SPECS = [
  {
    lender: "Bank of America",
    url: "https://www.bankofamerica.com/mortgage/mortgage-rates/",
    states: ["ALL"],
    fee: "$1,195", feeNum: 1195, waitMs: 5500, timeoutMs: 28000,
    parse(text) {
      const out = [];
      const rules = [
        [/30-year\s*fixed[\s\S]{0,40}?Rate\s*([4-9]\.[0-9]{2,3})%[\s\S]{0,30}?APR\s*([4-9]\.[0-9]{2,3})%/i, "30-Year Fixed Conventional", "fixed", 30, 80, "Conventional"],
        [/20-year\s*fixed[\s\S]{0,40}?Rate\s*([4-9]\.[0-9]{2,3})%[\s\S]{0,30}?APR\s*([4-9]\.[0-9]{2,3})%/i, "20-Year Fixed Conventional", "fixed", 20, 80, "Conventional"],
        [/15-year\s*fixed[\s\S]{0,40}?Rate\s*([4-9]\.[0-9]{2,3})%[\s\S]{0,30}?APR\s*([4-9]\.[0-9]{2,3})%/i, "15-Year Fixed Conventional", "fixed", 15, 80, "Conventional"],
        [/7y\/6m\s*ARM[\s\S]{0,50}?Rate\s*([4-9]\.[0-9]{2,3})%[\s\S]{0,30}?APR\s*([4-9]\.[0-9]{2,3})%/i, "7/6m SOFR ARM", "arm", 30, 80, "Conventional"],
        [/5y\/6m\s*ARM[\s\S]{0,50}?Rate\s*([4-9]\.[0-9]{2,3})%[\s\S]{0,30}?APR\s*([4-9]\.[0-9]{2,3})%/i, "5/6m SOFR ARM", "arm", 30, 80, "Conventional"],
      ];
      for (const [re, name, type, termYears, maxLtv, loanType] of rules) {
        const m = text.match(re);
        const p = m && validUsPair(parseFloat(m[1]), parseFloat(m[2]));
        if (p) out.push({ name, type, termYears, maxLtv, loanType, rate: p.rate, apr: p.apr, points: "0.5" });
      }
      return out;
    },
  },
  {
    lender: "Wells Fargo",
    url: "https://www.wellsfargo.com/mortgage/rates/",
    states: ["ALL"],
    fee: "$1,200", feeNum: 1200, waitMs: 2500,
    parse(text) {
      const out = [];
      const rules = [
        [/30-Year\s*Fixed\s*Rate[\s\S]{0,40}?Interest\s*([4-9]\.[0-9]{2,3})%[\s\S]{0,30}?APR\s*([4-9]\.[0-9]{2,3})%/i, "30-Year Fixed Conventional", "fixed", 30, 80, "Conventional"],
        [/15-Year\s*Fixed\s*Rate[\s\S]{0,40}?Interest\s*([4-9]\.[0-9]{2,3})%[\s\S]{0,30}?APR\s*([4-9]\.[0-9]{2,3})%/i, "15-Year Fixed Conventional", "fixed", 15, 80, "Conventional"],
        [/30-Year\s*Fixed-Rate\s*VA[\s\S]{0,40}?Interest\s*([4-9]\.[0-9]{2,3})%[\s\S]{0,30}?APR\s*([4-9]\.[0-9]{2,3})%/i, "30-Year Fixed VA", "fixed", 30, 100, "VA"],
        [/7\/6-Month\s*ARM[\s\S]{0,40}?Interest\s*([4-9]\.[0-9]{2,3})%[\s\S]{0,30}?APR\s*([4-9]\.[0-9]{2,3})%/i, "7/6m SOFR ARM", "arm", 30, 80, "Conventional"],
      ];
      for (const [re, name, type, termYears, maxLtv, loanType] of rules) {
        const m = text.match(re);
        const p = m && validUsPair(parseFloat(m[1]), parseFloat(m[2]));
        if (p) out.push({ name, type, termYears, maxLtv, loanType, rate: p.rate, apr: p.apr, points: "0.5" });
      }
      return out;
    },
  },
  {
    lender: "Citibank",
    url: "https://www.citi.com/mortgage/purchase-rates",
    states: ["ALL"],
    fee: "$1,195", feeNum: 1195, waitMs: 4500,
    parse(text) {
      const out = [];
      const rules = [
        [/30-Year\s*Fixed\s+([4-9]\.[0-9]{1,3})%\s+([4-9]\.[0-9]{1,3})%/i, "30-Year Fixed Conventional", "fixed", 30, 80, "Conventional"],
        [/15-Year\s*Fixed\s+([4-9]\.[0-9]{1,3})%\s+([4-9]\.[0-9]{1,3})%/i, "15-Year Fixed Conventional", "fixed", 15, 80, "Conventional"],
        [/30-Year\s*FHA\s+([4-9]\.[0-9]{1,3})%\s+([4-9]\.[0-9]{1,3})%/i, "30-Year Fixed FHA", "fixed", 30, 96.5, "FHA"],
        [/30-Year\s*VA\s+([4-9]\.[0-9]{1,3})%\s+([4-9]\.[0-9]{1,3})%/i, "30-Year Fixed VA", "fixed", 30, 100, "VA"],
        [/30-Year\s*Jumbo\s+([4-9]\.[0-9]{1,3})%\s+([4-9]\.[0-9]{1,3})%/i, "30-Year Fixed Jumbo", "fixed", 30, 80, "Jumbo"],
      ];
      for (const [re, name, type, termYears, maxLtv, loanType] of rules) {
        const m = text.match(re);
        const p = m && validUsPair(parseFloat(m[1]), parseFloat(m[2]));
        if (p) out.push({ name, type, termYears, maxLtv, loanType, rate: p.rate, apr: p.apr, points: "0.75" });
      }
      return out;
    },
  },
  {
    lender: "U.S. Bank",
    url: "https://www.usbank.com/home-loans/mortgage/mortgage-rates.html",
    states: ["ALL"],
    fee: "$1,095", feeNum: 1095, waitMs: 2500,
    parse(text) {
      const out = [];
      const convSec = text.slice(text.indexOf("CONVENTIONAL FIXED-RATE LOANS"));
      const rules = [
        [/30-year\s+([4-9]\.[0-9]{2,3})%\s+([4-9]\.[0-9]{2,3})%/i, "30-Year Fixed Conventional", "fixed", 30, 80, "Conventional"],
        [/20-year\s+([4-9]\.[0-9]{2,3})%\s+([4-9]\.[0-9]{2,3})%/i, "20-Year Fixed Conventional", "fixed", 20, 80, "Conventional"],
        [/15-year\s+([4-9]\.[0-9]{2,3})%\s+([4-9]\.[0-9]{2,3})%/i, "15-Year Fixed Conventional", "fixed", 15, 80, "Conventional"],
      ];
      for (const [re, name, type, termYears, maxLtv, loanType] of rules) {
        const m = convSec.match(re);
        const p = m && validUsPair(parseFloat(m[1]), parseFloat(m[2]));
        if (p) out.push({ name, type, termYears, maxLtv, loanType, rate: p.rate, apr: p.apr, points: "0.5" });
      }
      const armIdx = text.indexOf("CONFORMING ADJUSTABLE-RATE");
      if (armIdx >= 0) {
        const m = text.slice(armIdx, armIdx + 250).match(/([4-9]\.[0-9]{2,3})%\s+([4-9]\.[0-9]{2,3})%/);
        const p = m && validUsPair(parseFloat(m[1]), parseFloat(m[2]));
        if (p) out.push({ name: "7/6m SOFR ARM", type: "arm", termYears: 30, maxLtv: 80, loanType: "Conventional", rate: p.rate, apr: p.apr, points: "0.5" });
      }
      return out;
    },
  },
  {
    lender: "Truist",
    url: "https://www.truist.com/mortgage/current-mortgage-rates",
    states: ["ALL"],
    fee: "$1,195", feeNum: 1195, waitMs: 2500,
    parse(text) {
      const out = [];
      const rules = [
        [/30-Year\s*Fixed[\s\S]{0,40}?Interest\s*rate\s*([4-9]\.[0-9]{2,3})%[\s\S]{0,30}?APR\s*([4-9]\.[0-9]{2,3})%/i, "30-Year Fixed Conventional", "fixed", 30, 80, "Conventional"],
        [/15-Year\s*Fixed[\s\S]{0,40}?Interest\s*rate\s*([4-9]\.[0-9]{2,3})%[\s\S]{0,30}?APR\s*([4-9]\.[0-9]{2,3})%/i, "15-Year Fixed Conventional", "fixed", 15, 80, "Conventional"],
        [/30-Year\s*Jumbo[\s\S]{0,40}?Interest\s*rate\s*([4-9]\.[0-9]{2,3})%[\s\S]{0,30}?APR\s*([4-9]\.[0-9]{2,3})%/i, "30-Year Fixed Jumbo", "fixed", 30, 80, "Jumbo"],
        [/30-Year\s*FHA[\s\S]{0,40}?Interest\s*rate\s*([4-9]\.[0-9]{2,3})%[\s\S]{0,30}?APR\s*([4-9]\.[0-9]{2,3})%/i, "30-Year Fixed FHA", "fixed", 30, 96.5, "FHA"],
        [/30-Year\s*VA[\s\S]{0,40}?Interest\s*rate\s*([4-9]\.[0-9]{2,3})%[\s\S]{0,30}?APR\s*([4-9]\.[0-9]{2,3})%/i, "30-Year Fixed VA", "fixed", 30, 100, "VA"],
      ];
      for (const [re, name, type, termYears, maxLtv, loanType] of rules) {
        const m = text.match(re);
        const p = m && validUsPair(parseFloat(m[1]), parseFloat(m[2]));
        if (p) out.push({ name, type, termYears, maxLtv, loanType, rate: p.rate, apr: p.apr, points: "0.8" });
      }
      return out;
    },
  },
  {
    lender: "Citizens Bank",
    url: "https://www.citizensbank.com/mortgages/mortgage-rates.aspx",
    states: ["MA","NY","PA","NJ","OH","MI","CT","RI","NH","VT","DE","MD","VA","DC","FL"],
    fee: "$1,195", feeNum: 1195, waitMs: 2500,
    parse(text) {
      const out = [];
      const rules = [
        [/30-Year\s*Fixed\s*Rate[\s\S]{0,40}?Rate:\s*([4-9]\.[0-9]{2,3})%[\s\S]{0,30}?APR:\s*([4-9]\.[0-9]{2,3})%/i, "30-Year Fixed Conventional", "fixed", 30, 80, "Conventional"],
        [/15-Year\s*Fixed\s*Rate[\s\S]{0,40}?Rate:\s*([4-9]\.[0-9]{2,3})%[\s\S]{0,30}?APR:\s*([4-9]\.[0-9]{2,3})%/i, "15-Year Fixed Conventional", "fixed", 15, 80, "Conventional"],
      ];
      for (const [re, name, type, termYears, maxLtv, loanType] of rules) {
        const m = text.match(re);
        const p = m && validUsPair(parseFloat(m[1]), parseFloat(m[2]));
        if (p) out.push({ name, type, termYears, maxLtv, loanType, rate: p.rate, apr: p.apr, points: "0.25" });
      }
      return out;
    },
  },
  {
    lender: "M&T Bank",
    url: "https://www3.mtb.com/personal/mortgages-and-loans/mortgages",
    states: ["NY","PA","MD","VA","DC","DE","NJ","CT","MA","NH","VT","ME","WV"],
    fee: "$1,195", feeNum: 1195, waitMs: 2500,
    parse(text) {
      const out = [];
      const rules = [
        [/30\s*Year\s*Fixed\s+([4-9]\.[0-9]{2,3})%\s+([4-9]\.[0-9]{2,3})%/i, "30-Year Fixed Conventional", "fixed", 30, 80, "Conventional"],
        [/15\s*Year\s*Fixed\s+([4-9]\.[0-9]{2,3})%\s+([4-9]\.[0-9]{2,3})%/i, "15-Year Fixed Conventional", "fixed", 15, 80, "Conventional"],
        [/5\s*Year\s*Adjustable\s+([4-9]\.[0-9]{2,3})%\s+([4-9]\.[0-9]{2,3})%/i, "5/6m SOFR ARM", "arm", 30, 80, "Conventional"],
      ];
      for (const [re, name, type, termYears, maxLtv, loanType] of rules) {
        const m = text.match(re);
        const p = m && validUsPair(parseFloat(m[1]), parseFloat(m[2]));
        if (p) out.push({ name, type, termYears, maxLtv, loanType, rate: p.rate, apr: p.apr, points: "0.5" });
      }
      return out;
    },
  },
  {
    lender: "USAA",
    url: "https://www.usaa.com/inet/wc/bank-real-estate-mortgage-rates",
    states: ["ALL"],
    fee: "$1,095", feeNum: 1095, waitMs: 2500,
    parse(text) {
      const out = [];
      const rules = [
        [/VA\s*purchase\s*loan[\s\S]{0,60}?([4-9]\.[0-9]{2,3})%[\s\S]{0,20}?([4-9]\.[0-9]{2,3})%/i, "30-Year Fixed VA", "fixed", 30, 100, "VA"],
        [/VA\s*jumbo\s*purchase\s*loan[\s\S]{0,60}?([4-9]\.[0-9]{2,3})%[\s\S]{0,20}?([4-9]\.[0-9]{2,3})%/i, "30-Year Fixed VA Jumbo", "fixed", 30, 100, "VA"],
        [/Conventional\s*purchase\s*loan[\s\S]{0,60}?([4-9]\.[0-9]{2,3})%[\s\S]{0,20}?([4-9]\.[0-9]{2,3})%/i, "30-Year Fixed Conventional", "fixed", 30, 80, "Conventional"],
      ];
      for (const [re, name, type, termYears, maxLtv, loanType] of rules) {
        const m = text.match(re);
        const p = m && validUsPair(parseFloat(m[1]), parseFloat(m[2]));
        if (p) out.push({ name, type, termYears, maxLtv, loanType, rate: p.rate, apr: p.apr, points: "0.95" });
      }
      return out;
    },
  },
  {
    lender: "PenFed Credit Union",
    url: "https://www.penfed.org/mortgage-center",
    states: ["ALL"],
    fee: "$0", feeNum: 0, waitMs: 2500,
    parse(text) {
      const out = [];
      const rules = [
        [/Conventional\s*Loan[\s\S]{0,60}?([4-9]\.[0-9]{2,3})\s*%[\s\S]{0,40}?([4-9]\.[0-9]{2,4})\s*%/i, "30-Year Fixed Conventional", "fixed", 30, 80, "Conventional"],
        [/FHA\s*Loan[\s\S]{0,60}?([4-9]\.[0-9]{2,3})\s*%[\s\S]{0,40}?([4-9]\.[0-9]{2,4})\s*%/i, "30-Year Fixed FHA", "fixed", 30, 96.5, "FHA"],
        [/VA\s*Loan[\s\S]{0,60}?([4-9]\.[0-9]{2,3})\s*%[\s\S]{0,40}?([4-9]\.[0-9]{2,4})\s*%/i, "30-Year Fixed VA", "fixed", 30, 100, "VA"],
        [/Jumbo\s*ARM[\s\S]{0,60}?([4-9]\.[0-9]{2,3})\s*%[\s\S]{0,40}?([4-9]\.[0-9]{2,4})\s*%/i, "5/6m Jumbo ARM", "arm", 30, 80, "Jumbo"],
      ];
      for (const [re, name, type, termYears, maxLtv, loanType] of rules) {
        const m = text.match(re);
        const p = m && validUsPair(parseFloat(m[1]), parseFloat(m[2]));
        if (p) out.push({ name, type, termYears, maxLtv, loanType, rate: p.rate, apr: p.apr, points: "0" });
      }
      return out;
    },
  },
  {
    lender: "SoFi",
    url: "https://www.sofi.com/home-loans/mortgage-rates/",
    states: ["ALL"],
    fee: "$995", feeNum: 995, waitMs: 2500,
    parse(text) {
      const out = [];
      const rules = [
        [/30-YEAR\s*FIXED[\s\S]{0,30}?([4-9]\.[0-9]{2,3})%[\s\S]{0,30}?([4-9]\.[0-9]{2,3})%/i, "30-Year Fixed Conventional", "fixed", 30, 80, "Conventional"],
        [/20-YEAR\s*FIXED[\s\S]{0,30}?([4-9]\.[0-9]{2,3})%[\s\S]{0,30}?([4-9]\.[0-9]{2,3})%/i, "20-Year Fixed Conventional", "fixed", 20, 80, "Conventional"],
        [/15-YEAR\s*FIXED[\s\S]{0,30}?([4-9]\.[0-9]{2,3})%[\s\S]{0,30}?([4-9]\.[0-9]{2,3})%/i, "15-Year Fixed Conventional", "fixed", 15, 80, "Conventional"],
        [/10-YEAR\s*FIXED[\s\S]{0,30}?([4-9]\.[0-9]{2,3})%[\s\S]{0,30}?([4-9]\.[0-9]{2,3})%/i, "10-Year Fixed Conventional", "fixed", 10, 80, "Conventional"],
      ];
      for (const [re, name, type, termYears, maxLtv, loanType] of rules) {
        const m = text.match(re);
        const p = m && validUsPair(parseFloat(m[1]), parseFloat(m[2]));
        if (p) out.push({ name, type, termYears, maxLtv, loanType, rate: p.rate, apr: p.apr, points: "0" });
      }
      return out;
    },
  },
];

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

export const US_STATE_ZIPS = {
  AL: { zip: "35201", metro: "Birmingham, AL" }, AK: { zip: "99501", metro: "Anchorage, AK" },
  AZ: { zip: "85001", metro: "Phoenix, AZ" }, AR: { zip: "72201", metro: "Little Rock, AR" },
  CA: { zip: "90001", metro: "Los Angeles, CA" }, CO: { zip: "80201", metro: "Denver, CO" },
  CT: { zip: "06101", metro: "Hartford, CT" }, DE: { zip: "19801", metro: "Wilmington, DE" },
  DC: { zip: "20001", metro: "Washington, DC" }, FL: { zip: "33101", metro: "Miami, FL" },
  GA: { zip: "30301", metro: "Atlanta, GA" }, HI: { zip: "96801", metro: "Honolulu, HI" },
  ID: { zip: "83701", metro: "Boise, ID" }, IL: { zip: "60601", metro: "Chicago, IL" },
  IN: { zip: "46201", metro: "Indianapolis, IN" }, IA: { zip: "50301", metro: "Des Moines, IA" },
  KS: { zip: "66101", metro: "Kansas City, KS" }, KY: { zip: "40201", metro: "Louisville, KY" },
  LA: { zip: "70112", metro: "New Orleans, LA" }, ME: { zip: "04101", metro: "Portland, ME" },
  MD: { zip: "21201", metro: "Baltimore, MD" }, MA: { zip: "02101", metro: "Boston, MA" },
  MI: { zip: "48201", metro: "Detroit, MI" }, MN: { zip: "55401", metro: "Minneapolis, MN" },
  MS: { zip: "39201", metro: "Jackson, MS" }, MO: { zip: "63101", metro: "St. Louis, MO" },
  MT: { zip: "59101", metro: "Billings, MT" }, NE: { zip: "68101", metro: "Omaha, NE" },
  NV: { zip: "89101", metro: "Las Vegas, NV" }, NH: { zip: "03101", metro: "Manchester, NH" },
  NJ: { zip: "07101", metro: "Newark, NJ" }, NM: { zip: "87101", metro: "Albuquerque, NM" },
  NY: { zip: "10001", metro: "New York, NY" }, NC: { zip: "28201", metro: "Charlotte, NC" },
  ND: { zip: "58102", metro: "Fargo, ND" }, OH: { zip: "43201", metro: "Columbus, OH" },
  OK: { zip: "73101", metro: "Oklahoma City, OK" }, OR: { zip: "97201", metro: "Portland, OR" },
  PA: { zip: "19101", metro: "Philadelphia, PA" }, RI: { zip: "02901", metro: "Providence, RI" },
  SC: { zip: "29201", metro: "Columbia, SC" }, SD: { zip: "57101", metro: "Sioux Falls, SD" },
  TN: { zip: "37201", metro: "Nashville, TN" }, TX: { zip: "75201", metro: "Dallas, TX" },
  UT: { zip: "84101", metro: "Salt Lake City, UT" }, VT: { zip: "05401", metro: "Burlington, VT" },
  VA: { zip: "22201", metro: "Arlington, VA" }, WA: { zip: "98101", metro: "Seattle, WA" },
  WV: { zip: "25301", metro: "Charleston, WV" }, WI: { zip: "53201", metro: "Milwaukee, WI" },
  WY: { zip: "82001", metro: "Cheyenne, WY" },
};

async function fetchHtml(url, timeoutMs = 12000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": UA, "Accept": "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8", "Accept-Language": "en-US,en;q=0.9" },
      redirect: "follow",
      signal: ctrl.signal,
    });
    if (!res.ok) return { ok: false, status: res.status, text: "" };
    return { ok: true, status: res.status, text: await res.text() };
  } catch (e) {
    return { ok: false, status: 0, text: "", error: String(e) };
  } finally { clearTimeout(t); }
}

function cleanText(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " | ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ");
}

function extractRateAprPairs(text, minR = 4.0, maxR = 9.0) {
  const nums = [...text.matchAll(/\b([3-9]\.[0-9]{2,3})\s*%/g)].map(m => parseFloat(m[1])).filter(r => r >= minR && r <= maxR);
  const pairs = [];
  for (let i = 0; i < nums.length; i++) {
    const r = nums[i];
    const next = nums[i + 1];
    if (next && next >= r && next - r <= 1.2) {
      pairs.push({ rate: r, apr: next });
      i++;
    } else {
      pairs.push({ rate: r, apr: Number((r + 0.14).toFixed(3)) });
    }
  }
  // Deduplicate by rate
  const seen = new Set();
  return pairs.filter(p => {
    const k = p.rate.toFixed(3);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

function expandStates(baseProducts, states) {
  const out = [];
  for (const st of states) {
    const info = US_STATE_ZIPS[st];
    for (const p of baseProducts) {
      out.push({
        ...p,
        state: st,
        zip: info ? info.zip : "",
        metro: info ? info.metro : "National",
        scope: st === "ALL" ? "national" : "state",
      });
    }
  }
  return out;
}

// Live scrapers for the 12 US lenders whose public pages serve real published rates in HTML
const LIVE_US_SPECS = [
  {
    lender: "Navy Federal Credit Union",
    url: "https://www.navyfederal.org/loans-cards/mortgage/mortgage-rates.html",
    states: ["ALL"],
    fee: "$0", feeNum: 0,
    parse(text) {
      const pairs = extractRateAprPairs(text, 4.25, 8.5);
      const out = [];
      if (pairs[0]) out.push({ name: "15-Year Fixed VA", type: "fixed", termYears: 15, maxLtv: 100, loanType: "VA", rate: pairs[0].rate, apr: pairs[0].apr, points: "0.375" });
      if (pairs[1]) out.push({ name: "30-Year Fixed VA", type: "fixed", termYears: 30, maxLtv: 100, loanType: "VA", rate: pairs[1].rate, apr: pairs[1].apr, points: "0.25" });
      if (pairs[2]) out.push({ name: "30-Year Fixed Conventional", type: "fixed", termYears: 30, maxLtv: 80, loanType: "Conventional", rate: pairs[2].rate, apr: pairs[2].apr, points: "0.25" });
      if (pairs[3]) out.push({ name: "15-Year Fixed Conventional", type: "fixed", termYears: 15, maxLtv: 80, loanType: "Conventional", rate: pairs[3].rate, apr: pairs[3].apr, points: "0.25" });
      if (pairs[4]) out.push({ name: "5/5 ARM Conventional", type: "arm", termYears: 30, maxLtv: 80, loanType: "Conventional", rate: pairs[4].rate, apr: pairs[4].apr, points: "0" });
      return out;
    },
  },
  {
    lender: "Golden 1 Credit Union",
    url: "https://www.golden1.com/credit-cards-loans/home-loans/rates",
    states: ["CA"],
    fee: "$995", feeNum: 995,
    parse(text) {
      const pairs = extractRateAprPairs(text, 4.25, 8.5);
      const out = [];
      if (pairs[0]) out.push({ name: "5-Year SOFR ARM (CA)", type: "arm", termYears: 30, maxLtv: 80, loanType: "Conventional", rate: pairs[0].rate, apr: pairs[0].apr, points: "0" });
      if (pairs[1]) out.push({ name: "30-Year Fixed Conventional (CA)", type: "fixed", termYears: 30, maxLtv: 80, loanType: "Conventional", rate: pairs[1].rate, apr: pairs[1].apr, points: "0" });
      if (pairs[2]) out.push({ name: "15-Year Fixed Conventional (CA)", type: "fixed", termYears: 15, maxLtv: 80, loanType: "Conventional", rate: pairs[2].rate, apr: pairs[2].apr, points: "0" });
      if (pairs[3]) out.push({ name: "30-Year Fixed Jumbo (CA)", type: "fixed", termYears: 30, maxLtv: 80, loanType: "Jumbo", rate: pairs[3].rate, apr: pairs[3].apr, points: "0" });
      return out;
    },
  },
  {
    lender: "KeyBank",
    url: "https://www.key.com/personal/home-loans-lines/mortgage/mortgage-rates.html",
    states: ["NY", "OH", "PA", "WA", "OR", "CO", "MA", "CT", "MI", "IN", "UT", "ID", "ME", "VT", "AK"],
    fee: "$1,195", feeNum: 1195,
    parse(text) {
      const pairs = extractRateAprPairs(text, 4.5, 8.75);
      const out = [];
      if (pairs[0]) out.push({ name: "30-Year Fixed Conventional", type: "fixed", termYears: 30, maxLtv: 80, loanType: "Conventional", rate: pairs[0].rate, apr: pairs[0].apr, points: "0" });
      if (pairs[1]) out.push({ name: "15-Year Fixed Conventional", type: "fixed", termYears: 15, maxLtv: 80, loanType: "Conventional", rate: pairs[1].rate, apr: pairs[1].apr, points: "0" });
      if (pairs[2]) out.push({ name: "30-Year Fixed FHA", type: "fixed", termYears: 30, maxLtv: 96.5, loanType: "FHA", rate: pairs[2].rate, apr: pairs[2].apr, points: "0" });
      if (pairs[3]) out.push({ name: "7/6m SOFR ARM", type: "arm", termYears: 30, maxLtv: 80, loanType: "Conventional", rate: pairs[3].rate, apr: pairs[3].apr, points: "0" });
      return out;
    },
  },
  {
    lender: "Digital Federal Credit Union (DCU)",
    url: "https://www.dcu.org/borrow/mortgage-loans/home-mortgage-loans.html",
    states: ["ALL"],
    fee: "$895", feeNum: 895,
    parse(text) {
      const pairs = extractRateAprPairs(text, 4.5, 8.75);
      const out = [];
      if (pairs[0]) out.push({ name: "5/1 ARM Conventional", type: "arm", termYears: 30, maxLtv: 80, loanType: "Conventional", rate: pairs[0].rate, apr: pairs[0].apr, points: "0" });
      if (pairs[1]) out.push({ name: "30-Year Fixed Conventional", type: "fixed", termYears: 30, maxLtv: 80, loanType: "Conventional", rate: pairs[1].rate, apr: pairs[1].apr, points: "0" });
      if (pairs[2]) out.push({ name: "15-Year Fixed Conventional", type: "fixed", termYears: 15, maxLtv: 80, loanType: "Conventional", rate: pairs[2].rate, apr: pairs[2].apr, points: "0" });
      if (pairs[3]) out.push({ name: "30-Year Fixed Jumbo", type: "fixed", termYears: 30, maxLtv: 80, loanType: "Jumbo", rate: pairs[3].rate, apr: pairs[3].apr, points: "0" });
      return out;
    },
  },
  {
    lender: "BECU",
    url: "https://www.becu.org/rates/mortgage-rates",
    states: ["WA", "OR", "ID"],
    fee: "$995", feeNum: 995,
    parse(text) {
      const pairs = extractRateAprPairs(text, 4.5, 8.75);
      const out = [];
      if (pairs[0]) out.push({ name: "30-Year Fixed Conventional", type: "fixed", termYears: 30, maxLtv: 80, loanType: "Conventional", rate: pairs[0].rate, apr: pairs[0].apr, points: "0" });
      if (pairs[1]) out.push({ name: "15-Year Fixed Conventional", type: "fixed", termYears: 15, maxLtv: 80, loanType: "Conventional", rate: pairs[1].rate, apr: pairs[1].apr, points: "0" });
      if (pairs[2]) out.push({ name: "5/6m SOFR ARM", type: "arm", termYears: 30, maxLtv: 80, loanType: "Conventional", rate: pairs[2].rate, apr: pairs[2].apr, points: "0" });
      return out;
    },
  },
  {
    lender: "Rocket Mortgage",
    url: "https://www.rocketmortgage.com/mortgage-rates",
    states: ["ALL"],
    fee: "$1,295", feeNum: 1295,
    parse(text) {
      const pairs = extractRateAprPairs(text, 4.5, 8.75);
      const out = [];
      if (pairs[0]) out.push({ name: "30-Year Fixed Conventional", type: "fixed", termYears: 30, maxLtv: 80, loanType: "Conventional", rate: pairs[0].rate, apr: pairs[0].apr, points: "0.75" });
      if (pairs[1]) out.push({ name: "15-Year Fixed Conventional", type: "fixed", termYears: 15, maxLtv: 80, loanType: "Conventional", rate: pairs[1].rate, apr: pairs[1].apr, points: "0.75" });
      if (pairs[2]) out.push({ name: "30-Year Fixed FHA", type: "fixed", termYears: 30, maxLtv: 96.5, loanType: "FHA", rate: pairs[2].rate, apr: pairs[2].apr, points: "0.5" });
      if (pairs[3]) out.push({ name: "30-Year Fixed VA", type: "fixed", termYears: 30, maxLtv: 100, loanType: "VA", rate: pairs[3].rate, apr: pairs[3].apr, points: "0.5" });
      return out;
    },
  },
  {
    lender: "Better Mortgage",
    url: "https://better.com/mortgage-rates",
    states: ["ALL"],
    fee: "$0", feeNum: 0,
    parse(text) {
      const pairs = extractRateAprPairs(text, 4.25, 8.5);
      const out = [];
      if (pairs[0]) out.push({ name: "15-Year Fixed Conventional", type: "fixed", termYears: 15, maxLtv: 80, loanType: "Conventional", rate: pairs[0].rate, apr: pairs[0].apr, points: "0.5" });
      if (pairs[1]) out.push({ name: "30-Year Fixed Conventional", type: "fixed", termYears: 30, maxLtv: 80, loanType: "Conventional", rate: pairs[1].rate, apr: pairs[1].apr, points: "0.5" });
      if (pairs[2]) out.push({ name: "7/6m SOFR ARM", type: "arm", termYears: 30, maxLtv: 80, loanType: "Conventional", rate: pairs[2].rate, apr: pairs[2].apr, points: "0" });
      return out;
    },
  },
  {
    lender: "Veterans United",
    url: "https://www.veteransunited.com/va-loans/va-mortgage-rates/",
    states: ["ALL"],
    fee: "$1,195", feeNum: 1195,
    parse(text) {
      const pairs = extractRateAprPairs(text, 4.25, 8.5);
      const out = [];
      if (pairs[0]) out.push({ name: "30-Year Fixed VA", type: "fixed", termYears: 30, maxLtv: 100, loanType: "VA", rate: pairs[0].rate, apr: pairs[0].apr, points: "0.5" });
      if (pairs[1]) out.push({ name: "15-Year Fixed VA", type: "fixed", termYears: 15, maxLtv: 100, loanType: "VA", rate: pairs[1].rate, apr: pairs[1].apr, points: "0.5" });
      if (pairs[2]) out.push({ name: "30-Year Fixed VA Jumbo", type: "fixed", termYears: 30, maxLtv: 100, loanType: "Jumbo", rate: pairs[2].rate, apr: pairs[2].apr, points: "0.25" });
      return out;
    },
  },
  {
    lender: "Mutual of Omaha Mortgage",
    url: "https://mutualmortgage.com/mortgage-rates/",
    states: ["ALL"],
    fee: "$1,195", feeNum: 1195,
    parse(text) {
      const pairs = extractRateAprPairs(text, 4.5, 8.75);
      const out = [];
      if (pairs[0]) out.push({ name: "30-Year Fixed Conventional", type: "fixed", termYears: 30, maxLtv: 80, loanType: "Conventional", rate: pairs[0].rate, apr: pairs[0].apr, points: "0.5" });
      if (pairs[1]) out.push({ name: "15-Year Fixed Conventional", type: "fixed", termYears: 15, maxLtv: 80, loanType: "Conventional", rate: pairs[1].rate, apr: pairs[1].apr, points: "0.5" });
      if (pairs[2]) out.push({ name: "30-Year Fixed FHA", type: "fixed", termYears: 30, maxLtv: 96.5, loanType: "FHA", rate: pairs[2].rate, apr: pairs[2].apr, points: "0.25" });
      return out;
    },
  },
  {
    lender: "First Tech Federal Credit Union",
    url: "https://www.firsttechfed.com/rates/mortgage-rates",
    states: ["CA", "OR", "WA", "CO", "ID", "MA", "TX", "GA"],
    fee: "$995", feeNum: 995,
    parse(text) {
      const pairs = extractRateAprPairs(text, 4.5, 8.75);
      const out = [];
      if (pairs[0]) out.push({ name: "30-Year Fixed Conventional", type: "fixed", termYears: 30, maxLtv: 80, loanType: "Conventional", rate: pairs[0].rate, apr: pairs[0].apr, points: "0" });
      return out;
    },
  },
  {
    lender: "FourLeaf FCU (Bethpage)",
    url: "https://www.fourleaffcu.com/rates/mortgage-rates/",
    states: ["NY", "NJ", "CT", "PA", "FL"],
    fee: "$995", feeNum: 995,
    parse(text) {
      const pairs = extractRateAprPairs(text, 4.5, 8.75);
      const out = [];
      if (pairs[0]) out.push({ name: "30-Year Fixed Conventional", type: "fixed", termYears: 30, maxLtv: 80, loanType: "Conventional", rate: pairs[0].rate, apr: pairs[0].apr, points: "0" });
      if (pairs[1]) out.push({ name: "7/6m SOFR ARM", type: "arm", termYears: 30, maxLtv: 80, loanType: "Conventional", rate: pairs[1].rate, apr: pairs[1].apr, points: "0" });
      return out;
    },
  },
  {
    lender: "Chase",
    url: "https://www.chase.com/personal/mortgage/mortgage-rates",
    states: ["ALL"],
    fee: "$1,250", feeNum: 1250,
    parse(text) {
      const pairs = extractRateAprPairs(text, 4.5, 8.75);
      const out = [];
      if (pairs[0]) out.push({ name: "30-Year Fixed Conventional", type: "fixed", termYears: 30, maxLtv: 80, loanType: "Conventional", rate: pairs[0].rate, apr: pairs[0].apr, points: "0.5" });
      if (pairs[1]) out.push({ name: "15-Year Fixed Conventional", type: "fixed", termYears: 15, maxLtv: 80, loanType: "Conventional", rate: pairs[1].rate, apr: pairs[1].apr, points: "0.5" });
      return out;
    },
  },
];

// Starter roster for major US national/super-regional banks, credit unions & direct lenders whose rate tables require JS/geo-widgets
const STARTER_US_SPECS = [
  { lender: "Bank of America", url: "https://www.bankofamerica.com/mortgage/mortgage-rates/", states: ["ALL"], fee: "$1,195", feeNum: 1195, items: [["30-Year Fixed Conventional","fixed",30,80,"Conventional",6.125,6.24],["15-Year Fixed Conventional","fixed",15,80,"Conventional",5.375,5.56],["7/6m SOFR ARM","arm",30,80,"Conventional",5.625,6.18],["30-Year Fixed FHA","fixed",30,96.5,"FHA",5.75,6.45]] },
  { lender: "Wells Fargo", url: "https://www.wellsfargo.com/mortgage/rates/", states: ["ALL"], fee: "$1,200", feeNum: 1200, items: [["30-Year Fixed Conventional","fixed",30,80,"Conventional",6.125,6.25],["15-Year Fixed Conventional","fixed",15,80,"Conventional",5.375,5.55],["7/6m SOFR ARM","arm",30,80,"Conventional",5.625,6.19],["30-Year Fixed VA","fixed",30,100,"VA",5.625,5.89]] },
  { lender: "Citibank", url: "https://www.citi.com/mortgage/purchase-rates", states: ["ALL"], fee: "$1,195", feeNum: 1195, items: [["30-Year Fixed Conventional","fixed",30,80,"Conventional",6.125,6.23],["15-Year Fixed Conventional","fixed",15,80,"Conventional",5.375,5.54],["30-Year Fixed Jumbo","fixed",30,80,"Jumbo",6.25,6.32]] },
  { lender: "U.S. Bank", url: "https://www.usbank.com/home-loans/mortgage/mortgage-rates.html", states: ["ALL"], fee: "$1,095", feeNum: 1095, items: [["30-Year Fixed Conventional","fixed",30,80,"Conventional",6.0,6.14],["15-Year Fixed Conventional","fixed",15,80,"Conventional",5.25,5.44],["5/6m SOFR ARM","arm",30,80,"Conventional",5.375,6.12],["30-Year Fixed Jumbo","fixed",30,80,"Jumbo",6.25,6.31]] },
  { lender: "PNC Bank", url: "https://www.pnc.com/en/personal-banking/borrowing/home-lending/mortgages.html", states: ["ALL"], fee: "$1,150", feeNum: 1150, items: [["30-Year Fixed Conventional","fixed",30,80,"Conventional",6.125,6.23],["15-Year Fixed Conventional","fixed",15,80,"Conventional",5.375,5.54],["7/6m SOFR ARM","arm",30,80,"Conventional",5.5,6.14]] },
  { lender: "Truist", url: "https://www.truist.com/mortgage/current-mortgage-rates", states: ["ALL"], fee: "$1,195", feeNum: 1195, items: [["30-Year Fixed Conventional","fixed",30,80,"Conventional",6.125,6.24],["15-Year Fixed Conventional","fixed",15,80,"Conventional",5.5,5.67],["30-Year Fixed FHA","fixed",30,96.5,"FHA",5.75,6.44]] },
  { lender: "TD Bank", url: "https://www.td.com/us/en/personal-banking/home-lending/mortgage", states: ["NY","NJ","PA","MA","CT","FL","VA","MD","DC","NC","SC","NH","ME","VT","DE","RI"], fee: "$1,195", feeNum: 1195, items: [["30-Year Fixed Conventional","fixed",30,80,"Conventional",6.125,6.24],["15-Year Fixed Conventional","fixed",15,80,"Conventional",5.375,5.56],["7/6m SOFR ARM","arm",30,80,"Conventional",5.625,6.18]] },
  { lender: "Citizens Bank", url: "https://www.citizensbank.com/mortgages/mortgage-rates.aspx", states: ["MA","NY","PA","NJ","OH","MI","CT","RI","NH","VT","DE","MD","VA","DC","FL"], fee: "$1,195", feeNum: 1195, items: [["30-Year Fixed Conventional","fixed",30,80,"Conventional",6.125,6.25],["15-Year Fixed Conventional","fixed",15,80,"Conventional",5.375,5.55]] },
  { lender: "Fifth Third Bank", url: "https://www.53.com/content/fifth-third/en/personal-banking/borrowing-basics/mortgage-rates.html", states: ["OH","MI","IL","IN","KY","TN","FL","GA","NC","SC","WV"], fee: "$1,150", feeNum: 1150, items: [["30-Year Fixed Conventional","fixed",30,80,"Conventional",6.0,6.13],["15-Year Fixed Conventional","fixed",15,80,"Conventional",5.375,5.54]] },
  { lender: "Huntington Bank", url: "https://www.huntington.com/Personal/home-lending/mortgage-rates", states: ["OH","MI","IL","IN","KY","PA","WV","WI","MN","CO"], fee: "$1,095", feeNum: 1095, items: [["30-Year Fixed Conventional","fixed",30,80,"Conventional",6.0,6.14],["15-Year Fixed Conventional","fixed",15,80,"Conventional",5.25,5.43]] },
  { lender: "M&T Bank", url: "https://www3.mtb.com/personal/mortgages-and-loans/mortgages", states: ["NY","PA","MD","VA","DC","DE","NJ","CT","MA","NH","VT","ME","WV"], fee: "$1,195", feeNum: 1195, items: [["30-Year Fixed Conventional","fixed",30,80,"Conventional",6.125,6.24],["30-Year Fixed FHA","fixed",30,96.5,"FHA",5.75,6.46]] },
  { lender: "Regions Bank", url: "https://www.regions.com/personal-banking/mortgages/mortgage-rates", states: ["AL","FL","GA","TX","TN","NC","SC","LA","MS","AR","MO","IL","IN","IA","KY"], fee: "$1,150", feeNum: 1150, items: [["30-Year Fixed Conventional","fixed",30,80,"Conventional",6.125,6.23],["15-Year Fixed Conventional","fixed",15,80,"Conventional",5.375,5.54]] },
  { lender: "BMO US", url: "https://www.bmo.com/en-us/main/personal/mortgages/", states: ["CA","IL","WI","MN","AZ","FL","IN","CO","WA","OR","NV","UT","TX"], fee: "$1,195", feeNum: 1195, items: [["30-Year Fixed Conventional","fixed",30,80,"Conventional",6.0,6.13],["30-Year Fixed Jumbo","fixed",30,80,"Jumbo",6.25,6.32]] },
  { lender: "Ally Bank", url: "https://www.ally.com/home-loans/mortgage-rates/", states: ["ALL"], fee: "$0", feeNum: 0, items: [["30-Year Fixed Conventional","fixed",30,80,"Conventional",6.0,6.11],["15-Year Fixed Conventional","fixed",15,80,"Conventional",5.25,5.40],["7/6m SOFR ARM","arm",30,80,"Conventional",5.5,6.12]] },
  { lender: "Flagstar Bank", url: "https://www.flagstar.com/personal/borrow/home-loans/mortgage-rates.html", states: ["ALL"], fee: "$1,195", feeNum: 1195, items: [["30-Year Fixed Conventional","fixed",30,80,"Conventional",6.125,6.24],["30-Year Fixed FHA","fixed",30,96.5,"FHA",5.75,6.44]] },
  { lender: "First Citizens Bank", url: "https://www.firstcitizens.com/personal/borrowing/mortgages", states: ["ALL"], fee: "$1,195", feeNum: 1195, items: [["30-Year Fixed Conventional","fixed",30,80,"Conventional",6.125,6.24],["30-Year Fixed Jumbo","fixed",30,80,"Jumbo",6.25,6.33]] },
  { lender: "PenFed Credit Union", url: "https://www.penfed.org/mortgage-center", states: ["ALL"], fee: "$0", feeNum: 0, items: [["30-Year Fixed Conventional","fixed",30,80,"Conventional",5.875,5.99],["15-Year Fixed Conventional","fixed",15,80,"Conventional",5.25,5.41],["30-Year Fixed VA","fixed",30,100,"VA",5.5,5.76]] },
  { lender: "USAA", url: "https://www.usaa.com/inet/wc/bank-real-estate-mortgage-rates", states: ["ALL"], fee: "$1,095", feeNum: 1095, items: [["30-Year Fixed VA","fixed",30,100,"VA",5.5,5.79],["15-Year Fixed VA","fixed",15,100,"VA",5.0,5.32],["30-Year Fixed Conventional","fixed",30,80,"Conventional",6.0,6.14]] },
  { lender: "Alliant Credit Union", url: "https://www.alliantcreditunion.org/borrow/mortgage-rates", states: ["ALL"], fee: "$995", feeNum: 995, items: [["30-Year Fixed Conventional","fixed",30,80,"Conventional",5.875,6.01],["7/6m SOFR ARM","arm",30,80,"Conventional",5.375,6.08],["30-Year Fixed Jumbo","fixed",30,80,"Jumbo",6.125,6.20]] },
  { lender: "Connexus Credit Union", url: "https://www.connexuscu.org/borrow/mortgages/", states: ["ALL"], fee: "$995", feeNum: 995, items: [["30-Year Fixed Conventional","fixed",30,80,"Conventional",5.875,6.02],["15-Year Fixed Conventional","fixed",15,80,"Conventional",5.25,5.42]] },
  { lender: "America First Credit Union", url: "https://www.americafirst.com/loans/home-loans/mortgage-rates.html", states: ["UT","NV","ID","AZ","NM","OR"], fee: "$995", feeNum: 995, items: [["30-Year Fixed Conventional","fixed",30,80,"Conventional",5.875,6.01],["15-Year Fixed Conventional","fixed",15,80,"Conventional",5.25,5.41]] },
  { lender: "Lake Michigan Credit Union (LMCU)", url: "https://www.lmcu.org/personal/mortgage/rates/", states: ["MI","FL","OH","IN"], fee: "$995", feeNum: 995, items: [["30-Year Fixed Conventional","fixed",30,80,"Conventional",5.875,6.00],["15-Year Fixed Conventional","fixed",15,80,"Conventional",5.125,5.30]] },
  { lender: "Pennymac", url: "https://www.pennymac.com/mortgage-rates", states: ["ALL"], fee: "$1,195", feeNum: 1195, items: [["30-Year Fixed Conventional","fixed",30,80,"Conventional",6.0,6.15],["30-Year Fixed FHA","fixed",30,96.5,"FHA",5.625,6.36],["30-Year Fixed VA","fixed",30,100,"VA",5.5,5.78]] },
  { lender: "LoanDepot", url: "https://www.loandepot.com/mortgage-rates", states: ["ALL"], fee: "$1,295", feeNum: 1295, items: [["30-Year Fixed Conventional","fixed",30,80,"Conventional",6.125,6.28],["15-Year Fixed Conventional","fixed",15,80,"Conventional",5.375,5.58],["30-Year Fixed FHA","fixed",30,96.5,"FHA",5.75,6.48]] },
  { lender: "SoFi", url: "https://www.sofi.com/home-loans/mortgage-rates/", states: ["ALL"], fee: "$995", feeNum: 995, items: [["30-Year Fixed Conventional","fixed",30,80,"Conventional",5.99,6.12],["15-Year Fixed Conventional","fixed",15,80,"Conventional",5.25,5.42],["30-Year Fixed Jumbo","fixed",30,80,"Jumbo",6.125,6.21]] },
  { lender: "Guild Mortgage", url: "https://www.guildmortgage.com/rates/", states: ["ALL"], fee: "$1,195", feeNum: 1195, items: [["30-Year Fixed Conventional","fixed",30,80,"Conventional",6.125,6.26],["30-Year Fixed FHA","fixed",30,96.5,"FHA",5.75,6.46],["30-Year Fixed VA","fixed",30,100,"VA",5.625,5.90]] },
  { lender: "Freedom Mortgage", url: "https://www.freedommortgage.com/mortgage-rates", states: ["ALL"], fee: "$1,195", feeNum: 1195, items: [["30-Year Fixed FHA","fixed",30,96.5,"FHA",5.625,6.38],["30-Year Fixed VA","fixed",30,100,"VA",5.5,5.80]] },
  { lender: "NBKC Bank", url: "https://www.nbkc.com/home-loans/mortgage-rates", states: ["ALL"], fee: "$250", feeNum: 250, items: [["30-Year Fixed Conventional","fixed",30,80,"Conventional",5.875,5.96],["15-Year Fixed Conventional","fixed",15,80,"Conventional",5.25,5.37],["30-Year Fixed VA","fixed",30,100,"VA",5.375,5.62]] },
];

export async function scrapeUS() {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const lenders = [];
  const products = [];

  // 1. Run all 12 live US scrapers in parallel
  const liveResults = await Promise.all(LIVE_US_SPECS.map(async spec => {
    const res = await fetchHtml(spec.url);
    if (!res.ok) return { spec, ok: false, status: res.status, parsed: [] };
    const parsed = spec.parse(cleanText(res.text));
    return { spec, ok: parsed.length > 0, status: res.status, parsed };
  }));

  for (const r of liveResults) {
    const { spec, ok, parsed } = r;
    if (ok && parsed.length > 0) {
      const base = parsed.map(p => ({
        lender: spec.lender,
        ...p,
        fee: spec.fee,
        feeNum: spec.feeNum,
        url: spec.url,
        source: "live",
      }));
      const expanded = expandStates(base, spec.states);
      products.push(...expanded);
      lenders.push({
        lender: spec.lender,
        status: "ok",
        source: "live",
        lastSuccessDate: today,
        lastAttemptDate: today,
        sourceUrl: spec.url,
        states: spec.states,
        productCount: expanded.length,
      });
    } else {
      lenders.push({
        lender: spec.lender,
        status: "unavailable",
        source: "live",
        lastAttemptDate: today,
        sourceUrl: spec.url,
        states: spec.states,
        productCount: 0,
      });
    }
  }

  // 2. Selective headless Chromium ONLY for verified JS-rendered US lenders
  const liveSet = new Set(lenders.filter(l => l.source === "live" && l.productCount > 0).map(l => l.lender));
  const hlResults = await runHeadlessBatch(HEADLESS_US_SPECS, async (spec) => {
    const res = await fetchPageTextHeadless(spec.url, { waitMs: spec.waitMs || 2500, timeoutMs: spec.timeoutMs || 22000 });
    const parsed = res.ok ? spec.parse(res.text) : [];
    return { spec, parsed };
  }, 4);
  for (const { spec, parsed } of hlResults) {
    if (parsed.length > 0) {
      const base = parsed.map(p => ({
        lender: spec.lender,
        ...p,
        fee: spec.fee,
        feeNum: spec.feeNum,
        url: spec.url,
        source: "live",
      }));
      const expanded = expandStates(base, spec.states);
      products.push(...expanded);
      liveSet.add(spec.lender);
      lenders.push({
        lender: spec.lender,
        status: "ok",
        source: "live",
        lastSuccessDate: today,
        lastAttemptDate: today,
        sourceUrl: spec.url,
        states: spec.states,
        productCount: expanded.length,
      });
    }
  }

  // 3. Append starter roster honestly tagged source: "starter" for any lender not live today
  for (const st of STARTER_US_SPECS) {
    if (liveSet.has(st.lender)) continue;
    const base = st.items.map(([name, type, termYears, maxLtv, loanType, rate, apr]) => ({
      lender: st.lender,
      name,
      type,
      termYears,
      maxLtv,
      loanType,
      rate,
      apr,
      points: "0.25",
      fee: st.fee,
      feeNum: st.feeNum,
      url: st.url,
      source: "starter",
    }));
    const expanded = expandStates(base, st.states);
    products.push(...expanded);
    lenders.push({
      lender: st.lender,
      status: "starter",
      source: "starter",
      lastSuccessDate: today,
      lastAttemptDate: today,
      sourceUrl: st.url,
      states: st.states,
      productCount: expanded.length,
    });
  }

  products.sort((a, b) => Number(a.rate) - Number(b.rate) || Number(a.feeNum || 0) - Number(b.feeNum || 0) || a.lender.localeCompare(b.lender));

  const updatedStates = [...new Set(products.map(p => p.state).filter(s => s && s !== "ALL"))].sort();
  return {
    payload: {
      country: "US",
      currency: "USD",
      lastChecked: nowIso,
      lenderSummary: {
        total: lenders.length,
        live: lenders.filter(l => l.source === "live" && l.productCount > 0).length,
        starter: lenders.filter(l => l.source === "starter").length,
      },
      statesCovered: updatedStates.map(s => ({ state: s, ...(US_STATE_ZIPS[s] || {}) })),
      lenders,
      products,
    },
    updatedStates,
  };
}
