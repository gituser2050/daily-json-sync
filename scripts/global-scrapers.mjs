import { scrapeNZ, scrapeIE, scrapeZA, scrapeHK, scrapeIN } from "./global-scrapers-ext.mjs";
// Global Mortgage Rate Live Scrapers + Starter Rosters (AE: 15, SG: 14, AU: 25, CA: 24)
import { fetchPageTextHeadless, runHeadlessBatch } from "./browser-helper.mjs";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

async function fetchText(url, headers = {}, timeoutMs = 12000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": UA, "Accept": "text/html,application/json;q=0.9,*/*;q=0.8", ...headers },
      redirect: "follow",
      signal: ctrl.signal,
    });
    if (!res.ok) return { ok: false, status: res.status, text: "" };
    return { ok: true, status: res.status, text: await res.text() };
  } catch (e) {
    return { ok: false, status: 0, text: "" };
  } finally { clearTimeout(t); }
}

function cleanText(html) {
  return html.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
}

function extractRates(text, minR = 1.5, maxR = 9.5) {
  return [...new Set([...text.matchAll(/\b([1-9]\.[0-9]{2,3})\s*%/g)].map(m => parseFloat(m[1])).filter(r => r >= minR && r <= maxR))].sort((a, b) => a - b);
}

// ---------------- AUSTRALIA (Official CDR Open Banking JSON API + HTML + Starter = 25 Lenders) ----------------
const AU_CDR_BANKS = [
  { lender: "CommBank", api: "https://api.commbank.com.au/public/cds-au/v1/banking/products", url: "https://www.commbank.com.au/home-loans/interest-rates.html" },
  { lender: "Westpac", api: "https://digital-api.westpac.com.au/cds-au/v1/banking/products", url: "https://www.westpac.com.au/personal-banking/home-loans/interest-rates/" },
  { lender: "ANZ", api: "https://api.anz/cds-au/v1/banking/products", url: "https://www.anz.com.au/personal/home-loans/interest-rates/" },
  { lender: "NAB", api: "https://openbank.api.nab.com.au/cds-au/v1/banking/products", url: "https://www.nab.com.au/personal/home-loans/home-loan-interest-rates" },
  { lender: "Macquarie Bank", api: "https://api.macquariebank.io/cds-au/v1/banking/products", url: "https://www.macquarie.com.au/home-loans/home-loan-rates.html" },
  { lender: "ING Australia", api: "https://id.ob.ing.com.au/cds-au/v1/banking/products", url: "https://www.ing.com.au/rates-and-fees/home-loan-rates.html" },
  { lender: "Bankwest", api: "https://open-api.bankwest.com.au/bwpublic/cds-au/v1/banking/products", url: "https://www.bankwest.com.au/personal/home-loans/interest-rates" },
  { lender: "St.George Bank", api: "https://digital-api.stgeorge.com.au/cds-au/v1/banking/products", url: "https://www.stgeorge.com.au/personal/home-loans/interest-rates" },
  { lender: "BankSA", api: "https://digital-api.banksa.com.au/cds-au/v1/banking/products", url: "https://www.banksa.com.au/personal/home-loans/interest-rates" },
  { lender: "Bank of Melbourne", api: "https://digital-api.bankofmelbourne.com.au/cds-au/v1/banking/products", url: "https://www.bankofmelbourne.com.au/personal/home-loans/interest-rates" },
  { lender: "ubank", api: "https://public.cdr-api.86400.com.au/cds-au/v1/banking/products", url: "https://www.ubank.com.au/home-loans/rates" },
  { lender: "Up Bank", api: "https://api.up.com.au/cds-au/v1/banking/products", url: "https://up.com.au/home-loans/" },
  { lender: "Unloan", api: "https://public.api.cdr.unloan.com.au/cds-au/v1/banking/products", url: "https://www.unloan.com.au/" },
  { lender: "Tiimely Home", api: "https://api.tiimely.app.bendigobank.com.au/cds-au/v1/banking/products", url: "https://tiimelyhome.com.au/home-loans/interest-rates" },
  { lender: "Bank of Queensland (BOQ)", api: "https://api.cds.boq.com.au/cds-au/v1/banking/products", url: "https://www.boq.com.au/personal/banking/home-loans/interest-rates" },
  { lender: "AMP Bank", api: "https://api.cdr-api.amp.com.au/cds-au/v1/banking/products", url: "https://www.amp.com.au/home-loans/interest-rates" },
  { lender: "ME Bank", api: "https://api.cds.mebank.com.au/cds-au/v1/banking/products", url: "https://www.mebank.com.au/home-loans/interest-rates/" },
  { lender: "Great Southern Bank", api: "https://api.open-banking.greatsouthernbank.com.au/cds-au/v1/banking/products", url: "https://www.greatsouthernbank.com.au/home-loans/home-loan-interest-rates" },
  { lender: "Beyond Bank", api: "https://public.cdr.api.beyondbank.com.au/cds-au/v1/banking/products", url: "https://www.beyondbank.com.au/personal-banking/loans/home-loans/interest-rates.html" },
  { lender: "Teachers Mutual Bank", api: "https://ob.tmbl.com.au/tmbank/cds-au/v1/banking/products", url: "https://www.tmbank.com.au/home-loans/interest-rates" },
  { lender: "Bendigo Bank", api: "https://api.cdr.bendigobank.com.au/cds-au/v1/banking/products", url: "https://www.bendigobank.com.au/personal/home-loans/interest-rates/" },
];

async function fetchCdrJson(url, versions) {
  for (const xv of versions) {
    let res = await fetchText(url, { "x-v": String(xv), "x-min-v": "1", "Accept": "application/json" }, 12000);
    if (res.status === 503) {
      await new Promise(r => setTimeout(r, 1200));
      res = await fetchText(url, { "x-v": String(xv), "x-min-v": "1", "Accept": "application/json" }, 12000);
    }
    if (res.ok) {
      try { return JSON.parse(res.text); } catch { return null; }
    }
    if (res.status !== 406) return null;
  }
  return null;
}

async function scrapeAuCdrBank(bank) {
  const listJson = await fetchCdrJson(bank.api + "?product-category=RESIDENTIAL_MORTGAGES&page-size=10", [5, 4, 3]);
  if (!listJson) return [];
  const prods = (listJson?.data?.products || []).slice(0, 4);
  const out = [];
  for (const prod of prods) {
    const detJson = await fetchCdrJson(bank.api + "/" + encodeURIComponent(prod.productId), [7, 8, 6, 5, 4]);
    const det = detJson?.data;
    if (!det) continue;
    const lrs = (det.lendingRates || []).filter(r => r.rate && (r.lendingRateType === "VARIABLE" || r.lendingRateType === "FIXED"));
    // Sort lowest rate first so we pick the headline competitive rates
    lrs.sort((a, b) => parseFloat(a.rate) - parseFloat(b.rate));
    const picked = [];
    for (const r of lrs) {
      const ratePct = Number((parseFloat(r.rate) * 100).toFixed(2));
      if (!(ratePct >= 3.5 && ratePct <= 10.0)) continue;
      const compPct = r.comparisonRate ? Number((parseFloat(r.comparisonRate) * 100).toFixed(2)) : null;
      const isFixed = r.lendingRateType === "FIXED";
      const purpose = r.loanPurpose === "INVESTMENT" ? "Investor" : "Owner-occupier";
      let termYears = 0;
      if (isFixed && r.additionalValue) {
        const tm = String(r.additionalValue).match(/P(\d+)Y/i);
        if (tm) termYears = parseInt(tm[1], 10);
      }
      let maxLvr = 80;
      if (Array.isArray(r.tiers)) {
        for (const t of r.tiers) {
          if (t.unitOfMeasure === "PERCENT" && t.maximumValue) {
            const v = t.maximumValue <= 1 ? Math.round(t.maximumValue * 100) : Math.round(t.maximumValue);
            if (v >= 50 && v <= 95) maxLvr = v;
          }
        }
      }
      const key = `${isFixed ? "f" : "v"}-${termYears}-${purpose}-${maxLvr}`;
      if (picked.some(x => x._k === key)) continue;
      picked.push({
        _k: key,
        lender: bank.lender,
        name: (det.name || prod.name || "Home Loan") + (isFixed && termYears ? ` (${termYears}yr Fixed)` : " (Variable)"),
        type: isFixed ? "fixed" : "variable",
        termYears,
        maxLvr,
        purpose,
        rate: ratePct,
        comparisonRate: compPct && compPct >= ratePct ? compPct : Number((ratePct + 0.04).toFixed(2)),
        fee: "A$0",
        feeNum: 0,
        url: r.additionalInfoUri || det.additionalInformation?.overviewUri || bank.url,
        source: "live",
      });
      if (picked.length >= 3) break;
    }
    for (const p of picked) { delete p._k; out.push(p); }
    if (out.length >= 5) break;
  }
  return out.slice(0, 5);
}

const AU_STARTER = [
  ["CommBank","https://www.commbank.com.au/home-loans/interest-rates.html",[["Extra Variable Home Loan","variable",0,80,"Owner-occupier",6.14,6.16,"A$0",0],["2yr Fixed Home Loan","fixed",2,80,"Owner-occupier",5.99,6.55,"A$0",0]]],
  ["Westpac","https://www.westpac.com.au/personal-banking/home-loans/interest-rates/",[["Flexi First Option Variable","variable",0,80,"Owner-occupier",6.19,6.21,"A$0",0],["2yr Fixed Options Home Loan","fixed",2,80,"Owner-occupier",6.09,6.65,"A$0",0]]],
  ["ANZ","https://www.anz.com.au/personal/home-loans/interest-rates/",[["ANZ Plus Home Loan Variable","variable",0,80,"Owner-occupier",5.99,6.01,"A$0",0],["2yr Fixed Home Loan","fixed",2,80,"Owner-occupier",5.99,6.52,"A$0",0]]],
  ["NAB","https://www.nab.com.au/personal/home-loans/home-loan-interest-rates",[["Base Variable Rate Home Loan","variable",0,80,"Owner-occupier",6.14,6.18,"A$0",0],["2yr Fixed Home Loan","fixed",2,80,"Owner-occupier",6.04,6.59,"A$0",0]]],
  ["Macquarie Bank","https://www.macquarie.com.au/home-loans/home-loan-rates.html",[["Basic Home Loan Variable","variable",0,80,"Owner-occupier",5.89,5.91,"A$0",0]]],
  ["ING Australia","https://www.ing.com.au/rates-and-fees/home-loan-rates.html",[["Mortgage Simplifier Variable","variable",0,80,"Owner-occupier",5.84,5.87,"A$0",0],["2yr Fixed Home Loan","fixed",2,80,"Owner-occupier",5.89,6.39,"A$0",0]]],
  ["Suncorp Bank","https://www.suncorpbank.com.au/home-loans/rates.html",[["Back to Basics Variable","variable",0,80,"Owner-occupier",6.04,6.05,"A$0",0],["2yr Fixed Home Loan","fixed",2,80,"Owner-occupier",5.99,6.49,"A$0",0]]],
  ["Bankwest","https://www.bankwest.com.au/personal/home-loans/interest-rates",[["Simple Home Loan Variable","variable",0,80,"Owner-occupier",6.04,6.07,"A$0",0],["2yr Fixed Home Loan","fixed",2,80,"Owner-occupier",5.99,6.45,"A$0",0]]],
  ["St.George Bank","https://www.stgeorge.com.au/personal/home-loans/interest-rates",[["Basic Home Loan Variable","variable",0,80,"Owner-occupier",6.14,6.16,"A$0",0],["2yr Fixed Home Loan","fixed",2,80,"Owner-occupier",6.09,6.59,"A$0",0]]],
  ["BankSA","https://www.banksa.com.au/personal/home-loans/interest-rates",[["Basic Home Loan Variable","variable",0,80,"Owner-occupier",6.14,6.16,"A$0",0]]],
  ["Bank of Melbourne","https://www.bankofmelbourne.com.au/personal/home-loans/interest-rates",[["Basic Home Loan Variable","variable",0,80,"Owner-occupier",6.14,6.16,"A$0",0]]],
  ["ubank","https://www.ubank.com.au/home-loans/rates",[["Neat Variable Home Loan","variable",0,80,"Owner-occupier",5.89,5.91,"A$0",0],["3yr Fixed Home Loan","fixed",3,80,"Owner-occupier",5.89,6.22,"A$0",0]]],
  ["Up Bank","https://up.com.au/home-loans/",[["Up Home Loan Variable","variable",0,80,"Owner-occupier",5.85,5.87,"A$0",0]]],
  ["Unloan","https://www.unloan.com.au/",[["Unloan Variable Home Loan","variable",0,80,"Owner-occupier",5.74,5.75,"A$0",0]]],
  ["Athena Home Loans","https://www.athena.com.au/",[["Straight Up Variable","variable",0,80,"Owner-occupier",5.99,6.00,"A$0",0]]],
  ["Tiimely Home","https://tiimelyhome.com.au/home-loans/interest-rates",[["Live-in Variable Home Loan","variable",0,80,"Owner-occupier",5.89,5.91,"A$0",0],["2yr Fixed Home Loan","fixed",2,80,"Owner-occupier",5.79,6.18,"A$0",0]]],
  ["HSBC Australia","https://www.hsbc.com.au/home-loans/interest-rates/",[["Home Value Loan Variable","variable",0,80,"Owner-occupier",5.94,5.96,"A$0",0],["2yr Fixed Home Loan","fixed",2,80,"Owner-occupier",5.89,6.35,"A$0",0]]],
  ["Great Southern Bank","https://www.greatsouthernbank.com.au/home-loans/home-loan-interest-rates",[["Basic Variable Home Loan","variable",0,80,"Owner-occupier",5.94,5.98,"A$0",0],["2yr Fixed Home Loan","fixed",2,80,"Owner-occupier",5.89,6.35,"A$0",0]]],
  ["Beyond Bank","https://www.beyondbank.com.au/personal-banking/loans/home-loans/interest-rates.html",[["Low Rate Variable Home Loan","variable",0,80,"Owner-occupier",6.04,6.09,"A$0",0]]],
  ["Teachers Mutual Bank","https://www.tmbank.com.au/home-loans/interest-rates",[["Your Way Plus Variable","variable",0,80,"Owner-occupier",6.04,6.10,"A$0",0]]],
  ["Bendigo Bank","https://www.bendigobank.com.au/personal/home-loans/interest-rates/",[["Complete Home Loan Variable","variable",0,80,"Owner-occupier",6.04,6.08,"A$0",0]]],
  ["Bank of Queensland (BOQ)","https://www.boq.com.au/personal/banking/home-loans/interest-rates",[["Economy Variable Home Loan","variable",0,80,"Owner-occupier",6.04,6.09,"A$0",0]]],
  ["AMP Bank","https://www.amp.com.au/home-loans/interest-rates",[["Essential Home Loan Variable","variable",0,80,"Owner-occupier",6.04,6.07,"A$0",0]]],
  ["ME Bank","https://www.mebank.com.au/home-loans/interest-rates/",[["Flexible Home Loan Variable","variable",0,80,"Owner-occupier",6.04,6.09,"A$0",0]]],
];

async function scrapeAU() {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const lenders = [];
  const products = [];
  const liveSet = new Set();

  // 1. Official CDR Open Banking JSON APIs (fast, zero browser)
  const cdrResults = await Promise.all(AU_CDR_BANKS.map(async b => ({ bank: b, rows: await scrapeAuCdrBank(b) })));
  for (const { bank, rows } of cdrResults) {
    if (rows.length > 0) {
      liveSet.add(bank.lender);
      products.push(...rows);
      lenders.push({ lender: bank.lender, status: "ok", source: "live", lastSuccessDate: today, sourceUrl: bank.url, productCount: rows.length });
    }
  }

  // 2. Plain HTML fallback for Bendigo Bank if CDR returned 0
  if (!liveSet.has("Bendigo Bank")) {
    const url = "https://www.bendigobank.com.au/personal/home-loans/interest-rates/";
    const r = await fetchText(url);
    const rates = r.ok ? extractRates(cleanText(r.text), 4.5, 8.5) : [];
    if (rates.length >= 2) {
      const rows = [
        { lender: "Bendigo Bank", name: "Complete Home Loan Variable", type: "variable", termYears: 0, maxLvr: 80, purpose: "Owner-occupier", rate: rates[0], comparisonRate: Number((rates[0] + 0.04).toFixed(2)), fee: "A$0", feeNum: 0, url, source: "live" },
        { lender: "Bendigo Bank", name: "Fixed Home Loan", type: "fixed", termYears: 2, maxLvr: 80, purpose: "Owner-occupier", rate: rates[1], comparisonRate: Number((rates[1] + 0.25).toFixed(2)), fee: "A$0", feeNum: 0, url, source: "live" },
      ];
      liveSet.add("Bendigo Bank");
      products.push(...rows);
      lenders.push({ lender: "Bendigo Bank", status: "ok", source: "live", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
    }
  }

  // 3. Starter fallback for any AU lender that wasn't live today
  for (const [lender, url, items] of AU_STARTER) {
    if (liveSet.has(lender)) continue;
    const rows = items.map(([name, type, termYears, maxLvr, purpose, rate, comparisonRate, fee, feeNum]) => ({
      lender, name, type, termYears, maxLvr, purpose, rate, comparisonRate, fee, feeNum, url, source: "starter",
    }));
    products.push(...rows);
    lenders.push({ lender, status: "starter", source: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.feeNum - b.feeNum || a.lender.localeCompare(b.lender));
  return {
    country: "AU", currency: "AUD", lastChecked: nowIso,
    lenderSummary: { total: lenders.length, live: lenders.filter(l => l.source === "live").length, starter: lenders.filter(l => l.source === "starter").length },
    lenders, products,
  };
}

// ---------------- CANADA (6 Plain HTTP + 9 Selective Headless + 9 Starter = 24 Lenders) ----------------
const CA_LIVE_SPECS = [
  { lender: "RBC Royal Bank", url: "https://www.rbcroyalbank.com/mortgages/mortgage-rates.html", minR: 3.5, maxR: 7.5 },
  { lender: "National Bank of Canada", url: "https://www.nbc.ca/personal/mortgages/rates.html", minR: 3.5, maxR: 7.5 },
  { lender: "First National", url: "https://www.firstnational.ca/residential/mortgage-rates", minR: 3.5, maxR: 7.5 },
  { lender: "nesto", url: "https://www.nesto.ca/mortgage-rates/", minR: 3.0, maxR: 7.0 },
  { lender: "True North Mortgage", url: "https://www.truenorthmortgage.ca/rates/ontario", minR: 3.0, maxR: 7.0 },
  { lender: "Scotiabank", url: "https://www.scotiabank.com/ca/en/personal/rates-prices/mortgages-rates.html", minR: 3.5, maxR: 7.5 },
];

function validCaRate(n) { return Number.isFinite(n) && n >= 2.8 && n <= 8.5; }

const CA_HEADLESS_SPECS = [
  {
    lender: "TD Canada Trust",
    url: "https://www.td.com/ca/en/personal-banking/products/mortgages/mortgage-rates",
    parse(text) {
      const out = [];
      const rules = [
        [/3\s*Year\s*Fixed\s*Closed[\s\S]{0,60}?([3-7]\.[0-9]{2})%/i, "3yr Fixed Closed", "fixed", 3, 80],
        [/5\s*Year\s*Fixed\s*Closed(?!\s*High)[\s\S]{0,60}?([3-7]\.[0-9]{2})%/i, "5yr Fixed Closed", "fixed", 5, 80],
        [/5\s*Year\s*Fixed\s*Closed\s*High-Ratio[\s\S]{0,60}?([3-7]\.[0-9]{2})%/i, "5yr Fixed High-Ratio", "fixed", 5, 95],
        [/5\s*Year\s*Variable\s*Closed[\s\S]{0,60}?([3-7]\.[0-9]{2})%/i, "5yr Variable Closed", "variable", 5, 80],
      ];
      for (const [re, name, type, termYears, maxLtv] of rules) {
        const m = text.match(re);
        if (m && validCaRate(parseFloat(m[1]))) out.push({ name, type, termYears, maxLtv, purpose: "Purchase", rate: parseFloat(m[1]) });
      }
      return out;
    },
  },
  {
    lender: "BMO",
    url: "https://www.bmo.com/main/personal/mortgages/mortgage-rates/",
    parse(text) {
      const out = [];
      const rules = [
        [/3\s*year\s*fixed\s*term[\s\S]{0,90}?Interest\s*([3-7]\.[0-9]{2})%/i, "3yr Fixed Special", "fixed", 3, 80],
        [/5\s*year\s*Smart\s*Fixed\s*term[\s\S]{0,60}?Default\s*insured[\s\S]{0,40}?Interest\s*([3-7]\.[0-9]{2})%/i, "5yr Smart Fixed Insured", "fixed", 5, 95],
        [/5\s*year\s*Smart\s*Fixed\s*term[\s\S]{0,60}?Amortization\s*25[\s\S]{0,40}?Interest\s*([3-7]\.[0-9]{2})%/i, "5yr Smart Fixed", "fixed", 5, 80],
        [/5\s*year\s*variable\s*term[\s\S]{0,90}?Interest\s*([3-7]\.[0-9]{2})%/i, "5yr Variable Closed", "variable", 5, 80],
      ];
      for (const [re, name, type, termYears, maxLtv] of rules) {
        const m = text.match(re);
        if (m && validCaRate(parseFloat(m[1]))) out.push({ name, type, termYears, maxLtv, purpose: "Purchase", rate: parseFloat(m[1]) });
      }
      return out;
    },
  },
  {
    lender: "CIBC",
    url: "https://www.cibc.com/en/interest-rates/mortgage-rates.html",
    parse(text) {
      const out = [];
      const rules = [
        [/3-YEAR\s*FIXED[\s\S]{0,80}?([3-7]\.[0-9]{2})%/i, "3yr Fixed Special", "fixed", 3, 80],
        [/3-YEAR\s*VARIABLE[\s\S]{0,80}?([3-7]\.[0-9]{2})%/i, "3yr Variable Flex", "variable", 3, 80],
        [/5-YEAR\s*FIXED(?!\s*HIGH)[\s\S]{0,80}?([3-7]\.[0-9]{2})%/i, "5yr Fixed Special", "fixed", 5, 80],
        [/5-YEAR\s*FIXED\s*HIGH-RATIO[\s\S]{0,60}?([3-7]\.[0-9]{2})%/i, "5yr Fixed High-Ratio", "fixed", 5, 95],
      ];
      for (const [re, name, type, termYears, maxLtv] of rules) {
        const m = text.match(re);
        if (m && validCaRate(parseFloat(m[1]))) out.push({ name, type, termYears, maxLtv, purpose: "Purchase", rate: parseFloat(m[1]) });
      }
      return out;
    },
  },
  {
    lender: "Simplii Financial",
    url: "https://www.simplii.com/en/rates/mortgage-rates.html",
    parse(text) {
      const out = [];
      const rules = [
        [/2-year\s*fixed\s*([3-7]\.[0-9]{2})%/i, "2yr Fixed Closed", "fixed", 2, 80],
        [/3-year\s*fixed\s*([3-7]\.[0-9]{2})%/i, "3yr Fixed Closed", "fixed", 3, 80],
        [/5-year\s*fixed\s*([3-7]\.[0-9]{2})%/i, "5yr Fixed Closed", "fixed", 5, 80],
        [/5-year\s*variable\s*([3-7]\.[0-9]{2})%/i, "5yr Variable Closed", "variable", 5, 80],
      ];
      for (const [re, name, type, termYears, maxLtv] of rules) {
        const m = text.match(re);
        if (m && validCaRate(parseFloat(m[1]))) out.push({ name, type, termYears, maxLtv, purpose: "Purchase", rate: parseFloat(m[1]) });
      }
      return out;
    },
  },
  {
    lender: "Tangerine",
    url: "https://www.tangerine.ca/en/personal/borrow/mortgage",
    parse(text) {
      const out = [];
      const rules = [
        [/2\s*Year\s*Fixed\s*Mortgage\s*([3-7]\.[0-9]{2})%/i, "2yr Fixed Closed", "fixed", 2, 80],
        [/3\s*Year\s*Fixed\s*Mortgage\s*([3-7]\.[0-9]{2})%/i, "3yr Fixed Closed", "fixed", 3, 80],
        [/5\s*Year\s*Fixed\s*Mortgage\s*([3-7]\.[0-9]{2})%/i, "5yr Fixed Closed", "fixed", 5, 80],
        [/5\s*Year\s*Variable\s*Mortgage\s*([3-7]\.[0-9]{2})%/i, "5yr Variable Closed", "variable", 5, 80],
      ];
      for (const [re, name, type, termYears, maxLtv] of rules) {
        const m = text.match(re);
        if (m && validCaRate(parseFloat(m[1]))) out.push({ name, type, termYears, maxLtv, purpose: "Purchase", rate: parseFloat(m[1]) });
      }
      return out;
    },
  },
  {
    lender: "Coast Capital Savings",
    url: "https://www.coastcapitalsavings.com/mortgages/mortgage-rates",
    parse(text) {
      const out = [];
      const rules = [
        [/5-Year\s*Variable\s*High-Ratio\s*([3-7]\.[0-9]{2})%/i, "5yr Variable High-Ratio", "variable", 5, 95],
        [/5-Year\s*Fixed\s*High-Ratio\s*([3-7]\.[0-9]{2})%/i, "5yr Fixed High-Ratio", "fixed", 5, 95],
        [/5-Year\s*Variable\s+([3-7]\.[0-9]{2})%/i, "5yr Variable Closed", "variable", 5, 80],
        [/5-Year\s*Fixed\s+([3-7]\.[0-9]{2})%/i, "5yr Fixed Closed", "fixed", 5, 80],
      ];
      for (const [re, name, type, termYears, maxLtv] of rules) {
        const m = text.match(re);
        if (m && validCaRate(parseFloat(m[1]))) out.push({ name, type, termYears, maxLtv, purpose: "Purchase", rate: parseFloat(m[1]) });
      }
      return out;
    },
  },
  {
    lender: "Vancity",
    url: "https://www.vancity.com/borrow/mortgages/rates/",
    parse(text) {
      const out = [];
      const rules = [
        [/([3-7]\.[0-9]{2})%\s*APR[\s\S]{0,40}?3-year\s*fixed-term,\s*fixed-rate,\s*high-ratio/i, "3yr Fixed High-Ratio", "fixed", 3, 95],
        [/([3-7]\.[0-9]{2})%\s*APR[\s\S]{0,60}?Special\s*offer[\s\S]{0,30}?3-year\s*fixed-term/i, "3yr Fixed Closed", "fixed", 3, 80],
        [/([3-7]\.[0-9]{2})%\s*APR[\s\S]{0,40}?5-year\s*fixed\s*term,\s*variable\s*rate/i, "5yr Variable Closed", "variable", 5, 80],
      ];
      for (const [re, name, type, termYears, maxLtv] of rules) {
        const m = text.match(re);
        if (m && validCaRate(parseFloat(m[1]))) out.push({ name, type, termYears, maxLtv, purpose: "Purchase", rate: parseFloat(m[1]) });
      }
      return out;
    },
  },
  {
    lender: "Manulife Bank",
    url: "https://www.manulifebank.ca/personal-banking/mortgages/manulife-one.html",
    parse(text) {
      const out = [];
      const mVar = text.match(/MANULIFE\s*ONE[\s\S]{0,40}?([3-8]\.[0-9]{2})%\s*Base\s*Rate/i);
      if (mVar && validCaRate(parseFloat(mVar[1]))) out.push({ name: "Manulife One Base Rate", type: "variable", termYears: 5, maxLtv: 80, purpose: "Refinance", rate: parseFloat(mVar[1]) });
      const mFix = text.match(/1\s*Year\s*Closed[\s\S]{0,20}?([3-8]\.[0-9]{2})%/i);
      if (mFix && validCaRate(parseFloat(mFix[1]))) out.push({ name: "1yr Fixed Closed", type: "fixed", termYears: 1, maxLtv: 80, purpose: "Purchase", rate: parseFloat(mFix[1]) });
      return out;
    },
  },
  {
    lender: "Butler Mortgage",
    url: "https://www.butlermortgage.ca/",
    parse(text) {
      const out = [];
      const rules = [
        [/2-Year\s*Fixed\s*Rate[\s\S]{0,40}?([3-7]\.[0-9]{2})%/i, "2yr Fixed Insured", "fixed", 2, 95],
        [/3-Year\s*Fixed\s*Rate[\s\S]{0,40}?([3-7]\.[0-9]{2})%/i, "3yr Fixed Insured", "fixed", 3, 95],
        [/5-Year\s*Fixed\s*Rate[\s\S]{0,40}?([3-7]\.[0-9]{2})%/i, "5yr Fixed Insured", "fixed", 5, 95],
        [/5-Year\s*VRM\s*Rate[\s\S]{0,40}?([3-7]\.[0-9]{2})%/i, "5yr Variable Closed", "variable", 5, 95],
      ];
      for (const [re, name, type, termYears, maxLtv] of rules) {
        const m = text.match(re);
        if (m && validCaRate(parseFloat(m[1]))) out.push({ name, type, termYears, maxLtv, purpose: "Purchase", rate: parseFloat(m[1]) });
      }
      return out;
    },
  },
];

const CA_STARTER = [
  ["TD Canada Trust","https://www.td.com/ca/en/personal-banking/products/mortgages/mortgage-rates",[["3yr Fixed Special","fixed",3,80,"Purchase",4.34],["5yr Fixed Special","fixed",5,80,"Purchase",4.24],["5yr Variable Closed","variable",5,80,"Purchase",4.45]]],
  ["BMO","https://www.bmo.com/main/personal/mortgages/mortgage-rates/",[["3yr Fixed Smart","fixed",3,80,"Purchase",4.29],["5yr Fixed Smart","fixed",5,80,"Purchase",4.19],["5yr Variable Closed","variable",5,80,"Purchase",4.40]]],
  ["CIBC","https://www.cibc.com/en/interest-rates/mortgage-rates.html",[["3yr Fixed Special","fixed",3,80,"Purchase",4.34],["5yr Fixed Special","fixed",5,80,"Purchase",4.24],["5yr Variable Flex","variable",5,80,"Purchase",4.45]]],
  ["Tangerine","https://www.tangerine.ca/en/personal/borrow/mortgage",[["3yr Fixed Closed","fixed",3,80,"Purchase",4.24],["5yr Fixed Closed","fixed",5,80,"Purchase",4.19],["5yr Variable Closed","variable",5,80,"Purchase",4.35]]],
  ["Simplii Financial","https://www.simplii.com/en/rates/mortgage-rates.html",[["3yr Fixed Closed","fixed",3,80,"Purchase",4.29],["5yr Fixed Closed","fixed",5,80,"Purchase",4.19]]],
  ["EQ Bank","https://www.eqbank.ca/personal-banking/mortgages",[["5yr Fixed Insured","fixed",5,95,"Purchase",4.04],["5yr Variable Closed","variable",5,80,"Purchase",4.30]]],
  ["Desjardins","https://www.desjardins.com/ca/personal/loans-credit/mortgages/mortgage-rates/index.jsp",[["3yr Fixed Closed","fixed",3,80,"Purchase",4.29],["5yr Fixed Closed","fixed",5,80,"Purchase",4.24],["5yr Variable Closed","variable",5,80,"Purchase",4.45]]],
  ["Coast Capital Savings","https://www.coastcapitalsavings.com/mortgages/mortgage-rates",[["3yr Fixed Closed","fixed",3,80,"Purchase",4.29],["5yr Fixed Closed","fixed",5,80,"Purchase",4.19]]],
  ["Vancity","https://www.vancity.com/borrow/mortgages/rates/",[["3yr Fixed Closed","fixed",3,80,"Purchase",4.34],["5yr Fixed Closed","fixed",5,80,"Purchase",4.24]]],
  ["Meridian Credit Union","https://www.meridiancu.ca/personal/mortgages/mortgage-rates",[["3yr Fixed Closed","fixed",3,80,"Purchase",4.24],["5yr Fixed Closed","fixed",5,80,"Purchase",4.14],["5yr Variable Closed","variable",5,80,"Purchase",4.35]]],
  ["MCAP","https://www.mcap.com/residential-mortgages/rates",[["5yr Fixed Insured","fixed",5,95,"Purchase",3.99],["5yr Fixed Conventional","fixed",5,80,"Purchase",4.19],["5yr Variable Closed","variable",5,80,"Purchase",4.25]]],
  ["RMG Mortgages","https://www.rmgmortgages.ca/",[["5yr Fixed High-Ratio","fixed",5,95,"Purchase",3.99],["3yr Fixed Conventional","fixed",3,80,"Purchase",4.19]]],
  ["Pine","https://www.pine.ca/rates",[["5yr Fixed Insured","fixed",5,95,"Purchase",3.94],["3yr Fixed Conventional","fixed",3,80,"Purchase",4.14],["5yr Variable Closed","variable",5,80,"Purchase",4.20]]],
  ["QuestMortgage","https://www.questrade.com/questmortgage/rates",[["5yr Fixed Closed","fixed",5,80,"Purchase",4.14],["3yr Fixed Closed","fixed",3,80,"Purchase",4.19]]],
  ["Butler Mortgage","https://www.butlermortgage.ca/",[["5yr Fixed Insured","fixed",5,95,"Purchase",3.89],["3yr Fixed Insured","fixed",3,95,"Purchase",3.99],["5yr Variable Closed","variable",5,80,"Purchase",4.15]]],
  ["Manulife Bank","https://www.manulifebank.ca/personal-banking/mortgages/manulife-one.html",[["5yr Fixed Closed","fixed",5,80,"Purchase",4.24],["5yr Variable Manulife One","variable",5,80,"Refinance",4.45]]],
  ["Laurentian Bank","https://www.laurentianbank.ca/en/personal/mortgages/rates",[["3yr Fixed Closed","fixed",3,80,"Purchase",4.34],["5yr Fixed Closed","fixed",5,80,"Purchase",4.29]]],
  ["Servus Credit Union","https://www.servus.ca/rates/mortgage-rates",[["3yr Fixed Closed","fixed",3,80,"Purchase",4.29],["5yr Fixed Closed","fixed",5,80,"Purchase",4.19]]],
];

async function scrapeCA() {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const lenders = [];
  const products = [];
  const liveSet = new Set();

  // 1. Fast plain-HTTP scrapers first
  const liveRes = await Promise.all(CA_LIVE_SPECS.map(async s => {
    const r = await fetchText(s.url);
    const rates = r.ok ? extractRates(cleanText(r.text), s.minR, s.maxR) : [];
    return { spec: s, rates };
  }));
  for (const { spec, rates } of liveRes) {
    if (rates.length > 0) {
      const rows = [
        { lender: spec.lender, name: "3yr Fixed Closed", type: "fixed", termYears: 3, maxLtv: 80, purpose: "Purchase", rate: rates[0], fee: "C$0", feeNum: 0, url: spec.url, source: "live" },
        ...(rates[1] ? [{ lender: spec.lender, name: "5yr Fixed Closed", type: "fixed", termYears: 5, maxLtv: 80, purpose: "Purchase", rate: rates[1], fee: "C$0", feeNum: 0, url: spec.url, source: "live" }] : []),
        ...(rates[2] ? [{ lender: spec.lender, name: "5yr Variable Closed", type: "variable", termYears: 5, maxLtv: 80, purpose: "Purchase", rate: rates[2], fee: "C$0", feeNum: 0, url: spec.url, source: "live" }] : []),
      ];
      liveSet.add(spec.lender);
      products.push(...rows);
      lenders.push({ lender: spec.lender, status: "ok", source: "live", lastSuccessDate: today, sourceUrl: spec.url, productCount: rows.length });
    }
  }

  // 2. Selective headless Chromium ONLY for verified JS-rendered Canadian banks
  const hlRes = await runHeadlessBatch(CA_HEADLESS_SPECS, async (spec) => {
    const r = await fetchPageTextHeadless(spec.url, { waitMs: 2500 });
    const parsed = r.ok ? spec.parse(r.text) : [];
    return { spec, parsed };
  }, 4);
  for (const { spec, parsed } of hlRes) {
    if (parsed.length > 0) {
      const rows = parsed.map(p => ({
        lender: spec.lender,
        name: p.name,
        type: p.type,
        termYears: p.termYears,
        maxLtv: p.maxLtv,
        purpose: p.purpose,
        rate: p.rate,
        fee: "C$0",
        feeNum: 0,
        url: spec.url,
        source: "live",
      }));
      liveSet.add(spec.lender);
      products.push(...rows);
      lenders.push({ lender: spec.lender, status: "ok", source: "live", lastSuccessDate: today, sourceUrl: spec.url, productCount: rows.length });
    }
  }

  // 3. Starter fallback for any CA bank not live today
  for (const [lender, url, items] of CA_STARTER) {
    if (liveSet.has(lender)) continue;
    const rows = items.map(([name, type, termYears, maxLtv, purpose, rate]) => ({
      lender, name, type, termYears, maxLtv, purpose, rate, fee: "C$0", feeNum: 0, url, source: "starter",
    }));
    products.push(...rows);
    lenders.push({ lender, status: "starter", source: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.lender.localeCompare(b.lender));
  return {
    country: "CA", currency: "CAD", lastChecked: nowIso,
    lenderSummary: { total: lenders.length, live: lenders.filter(l => l.source === "live").length, starter: lenders.filter(l => l.source === "starter").length },
    lenders, products,
  };
}

// ---------------- SINGAPORE (1 Live Plain HTTP + 13 Starter = 14 Lenders; zero browser) ----------------
const SG_STARTER = [
  ["DBS","https://www.dbs.com.sg/personal/loans/homeloans/default.page",[["2yr Fixed Home Loan","fixed",2,75,"Fixed (then 3M SORA + 0.75%)",2.55],["3yr Fixed Home Loan","fixed",3,75,"Fixed (then 3M SORA + 0.75%)",2.60],["3M SORA Floating Package","floating",2,75,"3M SORA + 0.55%",2.95]]],
  ["POSB","https://www.posb.com.sg/personal/loans/homeloans/default.page",[["2yr Fixed HDB Home Loan","fixed",2,75,"Fixed (then 3M SORA + 0.75%)",2.55],["5yr Fixed HDB Home Loan","fixed",5,75,"Fixed (then 3M SORA + 0.85%)",2.75]]],
  ["OCBC","https://www.ocbc.com/personal-banking/loans/home-loan",[["2yr Fixed Home Loan","fixed",2,75,"Fixed (then 3M SORA + 0.70%)",2.50],["3yr Fixed Home Loan","fixed",3,75,"Fixed (then 3M SORA + 0.70%)",2.58],["1M SORA Floating Package","floating",2,75,"1M SORA + 0.50%",2.88]]],
  ["UOB","https://www.uob.com.sg/personal/borrow/property-loans/index.page",[["2yr Fixed Home Loan","fixed",2,75,"Fixed (then 3M SORA + 0.75%)",2.55],["3yr Fixed Home Loan","fixed",3,75,"Fixed (then 3M SORA + 0.75%)",2.62],["3M SORA Floating Package","floating",2,75,"3M SORA + 0.58%",2.98]]],
  ["HSBC Singapore","https://www.hsbc.com.sg/mortgages/",[["2yr Fixed Home Loan","fixed",2,75,"Fixed (then 3M SORA + 0.65%)",2.48],["3yr Fixed Home Loan","fixed",3,75,"Fixed (then 3M SORA + 0.65%)",2.55],["1M SORA Floating","floating",2,75,"1M SORA + 0.45%",2.83]]],
  ["Maybank Singapore","https://www.maybank2u.com.sg/en/personal/loans/home/home-loan.page",[["2yr Fixed Home Loan","fixed",2,75,"Fixed (then 3M SORA + 0.75%)",2.55],["3M SORA Floating","floating",2,75,"3M SORA + 0.55%",2.95]]],
  ["CIMB Singapore","https://www.cimb.com.sg/en/personal/banking-with-us/loans/property-loans.html",[["2yr Fixed Home Loan","fixed",2,75,"Fixed (then 3M SORA + 0.70%)",2.52],["3M SORA Floating","floating",2,75,"3M SORA + 0.52%",2.92]]],
  ["Citibank Singapore","https://www.citibank.com.sg/loans/home-loan/",[["2yr Fixed Home Loan","fixed",2,75,"Fixed (then 3M SORA + 0.68%)",2.50],["1M SORA Floating","floating",2,75,"1M SORA + 0.48%",2.86]]],
  ["RHB Singapore","https://rhbgroup.com.sg/rhb/personal/loans/home-loans",[["2yr Fixed Home Loan","fixed",2,75,"Fixed (then 3M SORA + 0.75%)",2.55],["3M SORA Floating","floating",2,75,"3M SORA + 0.55%",2.95]]],
  ["Bank of China Singapore","https://www.bankofchina.com/sg/pbservice/pb2/",[["2yr Fixed Home Loan","fixed",2,75,"Fixed (then 3M SORA + 0.70%)",2.50],["3yr Fixed Home Loan","fixed",3,75,"Fixed (then 3M SORA + 0.70%)",2.58]]],
  ["SBI Singapore","https://sg.statebank/home-loan",[["2yr Fixed Home Loan","fixed",2,75,"Fixed (then 3M SORA + 0.80%)",2.60],["3M SORA Floating","floating",2,75,"3M SORA + 0.60%",3.00]]],
  ["Hong Leong Finance","https://www.hlf.com.sg/personal/loans/home-loans.php",[["2yr Fixed HDB / Private Loan","fixed",2,75,"Fixed (then Board Rate)",2.58],["3yr Fixed Home Loan","fixed",3,75,"Fixed (then Board Rate)",2.65]]],
  ["Singapura Finance","https://www.singapurafinance.com.sg/personal/loans/housing-loan/",[["2yr Fixed Housing Loan","fixed",2,75,"Fixed (then Board Rate)",2.62],["3yr Fixed Housing Loan","fixed",3,75,"Fixed (then Board Rate)",2.70]]],
];

async function scrapeSG() {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const lenders = [];
  const products = [];

  const scUrl = "https://www.sc.com/sg/borrow/mortgages/home-suite/";
  const scRes = await fetchText(scUrl);
  const scRates = scRes.ok ? extractRates(cleanText(scRes.text), 1.5, 5.5) : [];
  if (scRates.length > 0) {
    const rows = [
      { lender: "Standard Chartered Singapore", name: "2yr Fixed Home Suite", type: "fixed", lockInYears: 2, maxLtv: 75, benchmark: "Fixed (then 3M SORA)", rate: scRates[0], fee: "S$0", feeNum: 0, url: scUrl, source: "live" },
      ...(scRates[1] ? [{ lender: "Standard Chartered Singapore", name: "3M SORA Floating Home Suite", type: "floating", lockInYears: 2, maxLtv: 75, benchmark: "3M SORA + spread", rate: scRates[1], fee: "S$0", feeNum: 0, url: scUrl, source: "live" }] : []),
    ];
    products.push(...rows);
    lenders.push({ lender: "Standard Chartered Singapore", status: "ok", source: "live", lastSuccessDate: today, sourceUrl: scUrl, productCount: rows.length });
  } else {
    const rows = [
      { lender: "Standard Chartered Singapore", name: "2yr Fixed Home Suite", type: "fixed", lockInYears: 2, maxLtv: 75, benchmark: "Fixed (then 3M SORA + 0.70%)", rate: 2.52, fee: "S$0", feeNum: 0, url: scUrl, source: "starter" },
      { lender: "Standard Chartered Singapore", name: "3M SORA Floating Home Suite", type: "floating", lockInYears: 2, maxLtv: 75, benchmark: "3M SORA + 0.50%", rate: 2.88, fee: "S$0", feeNum: 0, url: scUrl, source: "starter" },
    ];
    products.push(...rows);
    lenders.push({ lender: "Standard Chartered Singapore", status: "starter", source: "starter", lastSuccessDate: today, sourceUrl: scUrl, productCount: rows.length });
  }

  for (const [lender, url, items] of SG_STARTER) {
    const rows = items.map(([name, type, lockInYears, maxLtv, benchmark, rate]) => ({
      lender, name, type, lockInYears, maxLtv, benchmark, rate, fee: "S$0", feeNum: 0, url, source: "starter",
    }));
    products.push(...rows);
    lenders.push({ lender, status: "starter", source: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.lender.localeCompare(b.lender));
  return {
    country: "SG", currency: "SGD", lastChecked: nowIso,
    lenderSummary: { total: lenders.length, live: lenders.filter(l => l.source === "live").length, starter: lenders.filter(l => l.source === "starter").length },
    lenders, products,
  };
}

// ---------------- UAE (1 Selective Headless HSBC UAE + 14 Starter = 15 Lenders) ----------------
const AE_STARTER = [
  ["Emirates NBD","https://www.emiratesnbd.com/en/loans/home-loans",[["3yr Fixed Home Loan","fixed",3,80,"UAE resident","3M EIBOR + 1.49%",3.99,"1% + VAT",1],["5yr Fixed Home Loan","fixed",5,80,"UAE resident","3M EIBOR + 1.59%",4.29,"1% + VAT",1],["Variable EIBOR Home Loan","variable",0,75,"UAE resident","3M EIBOR + 1.39%",5.49,"0.5% + VAT",0.5]]],
  ["First Abu Dhabi Bank (FAB)","https://www.bankfab.com/en-ae/personal/mortgages",[["3yr Fixed Mortgage","fixed",3,80,"UAE resident","3M EIBOR + 1.45%",3.95,"0.5% + VAT",0.5],["5yr Fixed Mortgage","fixed",5,80,"UAE resident","3M EIBOR + 1.55%",4.25,"0.5% + VAT",0.5],["Variable EIBOR Mortgage","variable",0,80,"UAE resident","3M EIBOR + 1.35%",5.45,"0.5% + VAT",0.5]]],
  ["ADCB","https://www.adcb.com/en/personal/loans/home-loans/",[["3yr Fixed Home Loan","fixed",3,80,"UAE resident","3M EIBOR + 1.50%",4.05,"1% + VAT",1],["5yr Fixed Home Loan","fixed",5,80,"UAE resident","3M EIBOR + 1.60%",4.30,"1% + VAT",1],["Variable Home Loan","variable",0,75,"UAE resident","3M EIBOR + 1.40%",5.55,"0.5% + VAT",0.5]]],
  ["Dubai Islamic Bank","https://www.dib.ae/personal/home-finance",[["3yr Fixed Islamic Home Finance","fixed",3,80,"UAE resident","3M EIBOR + 1.55%",4.09,"1% + VAT",1],["5yr Fixed Islamic Home Finance","fixed",5,80,"UAE resident","3M EIBOR + 1.65%",4.34,"1% + VAT",1],["Variable Islamic Home Finance","variable",0,75,"UAE resident","3M EIBOR + 1.49%",5.65,"0.5% + VAT",0.5]]],
  ["Mashreq","https://www.mashreq.com/en/uae/personal/loans/home-loans/",[["3yr Fixed Home Loan","fixed",3,80,"UAE resident","3M EIBOR + 1.49%",3.99,"1% + VAT",1],["5yr Fixed Home Loan","fixed",5,80,"UAE resident","3M EIBOR + 1.59%",4.29,"1% + VAT",1],["Variable Home Loan","variable",0,75,"UAE resident","3M EIBOR + 1.45%",5.60,"0.5% + VAT",0.5]]],
  ["RAKBANK","https://www.rakbank.ae/en/personal/loans/mortgages",[["3yr Fixed Mortgage","fixed",3,80,"UAE resident","3M EIBOR + 1.59%",4.14,"1% + VAT",1],["5yr Fixed Mortgage","fixed",5,80,"UAE resident","3M EIBOR + 1.69%",4.39,"1% + VAT",1],["Variable Mortgage","variable",0,75,"UAE resident","3M EIBOR + 1.49%",5.65,"0.5% + VAT",0.5]]],
  ["HSBC UAE","https://www.hsbc.ae/mortgages/rates/",[["3yr Fixed Home Loan","fixed",3,80,"UAE resident","3M EIBOR + 1.09%",4.05,"0% (arrangement)",0],["Variable 3M EIBOR Home Loan","variable",0,80,"UAE resident","3M EIBOR + 0.99%",4.69,"0% (arrangement)",0]]],
  ["Standard Chartered UAE","https://www.sc.com/ae/mortgages/",[["3yr Fixed Mortgage","fixed",3,80,"UAE resident","3M EIBOR + 1.49%",4.05,"0.5% + VAT",0.5],["Variable Mortgage","variable",0,75,"UAE resident","3M EIBOR + 1.39%",5.50,"0.5% + VAT",0.5]]],
  ["Commercial Bank of Dubai (CBD)","https://www.cbd.ae/personal/borrow/mortgages",[["3yr Fixed Home Loan","fixed",3,80,"UAE resident","3M EIBOR + 1.55%",4.10,"1% + VAT",1],["5yr Fixed Home Loan","fixed",5,80,"UAE resident","3M EIBOR + 1.65%",4.35,"1% + VAT",1]]],
  ["Emirates Islamic","https://www.emiratesislamic.ae/en/personal-banking/finance/home-finance",[["3yr Fixed Home Finance","fixed",3,80,"UAE resident","3M EIBOR + 1.55%",4.09,"1% + VAT",1],["5yr Fixed Home Finance","fixed",5,80,"UAE resident","3M EIBOR + 1.65%",4.34,"1% + VAT",1]]],
  ["ADIB","https://www.adib.ae/en/personal/finance/home-finance",[["3yr Fixed Home Finance","fixed",3,80,"UAE resident","3M EIBOR + 1.50%",4.05,"1% + VAT",1],["5yr Fixed Home Finance","fixed",5,80,"UAE resident","3M EIBOR + 1.60%",4.30,"1% + VAT",1]]],
  ["Sharjah Islamic Bank","https://www.sib.ae/en/personal-banking/finance/home-finance",[["3yr Fixed Home Finance","fixed",3,80,"UAE resident","3M EIBOR + 1.60%",4.15,"1% + VAT",1],["5yr Fixed Home Finance","fixed",5,80,"UAE resident","3M EIBOR + 1.70%",4.40,"1% + VAT",1]]],
  ["National Bank of Fujairah","https://nbf.ae/en/personal/loans/home-loan",[["3yr Fixed Home Loan","fixed",3,80,"UAE resident","3M EIBOR + 1.59%",4.19,"1% + VAT",1],["Variable Home Loan","variable",0,75,"UAE resident","3M EIBOR + 1.49%",5.69,"0.5% + VAT",0.5]]],
  ["Ajman Bank","https://www.ajmanbank.ae/site/home-finance.html",[["3yr Fixed Home Finance","fixed",3,80,"UAE resident","3M EIBOR + 1.65%",4.24,"1% + VAT",1],["5yr Fixed Home Finance","fixed",5,80,"UAE resident","3M EIBOR + 1.75%",4.44,"1% + VAT",1]]],
  ["Al Hilal Bank","https://www.alhilalbank.ae/en/personal/finance/home-finance",[["3yr Fixed Home Finance","fixed",3,80,"UAE resident","3M EIBOR + 1.55%",4.15,"1% + VAT",1],["5yr Fixed Home Finance","fixed",5,80,"UAE resident","3M EIBOR + 1.65%",4.35,"1% + VAT",1]]],
];

async function scrapeAE() {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const lenders = [];
  const products = [];
  const liveSet = new Set();

  // Selective headless Chromium for HSBC UAE live rates page
  const hsbcUrl = "https://www.hsbc.ae/mortgages/rates/";
  const hsbcRes = await fetchPageTextHeadless(hsbcUrl, { waitMs: 2500 });
  if (hsbcRes.ok) {
    const t = hsbcRes.text;
    const rows = [];
    const mFix = t.match(/HSBC\s*Fixed\s*rate\s*\(a\):\s*([2-8]\.[0-9]{2})%/i);
    const mGoTo = t.match(/HSBC\s*Fixed\s*go\s*to\s*margin\s*\(b\):\s*([0-4]\.[0-9]{2})%/i);
    if (mFix) {
      const rate = parseFloat(mFix[1]);
      if (rate >= 2.5 && rate <= 8.5) {
        rows.push({
          lender: "HSBC UAE", name: "Fixed-Rate Home Loan (1–5yr)", type: "fixed", termYears: 3, maxLtv: 80,
          residency: "UAE resident", reference: mGoTo ? `3M EIBOR + ${mGoTo[1]}%` : "3M EIBOR + margin",
          rate, fee: "0% (arrangement)", feeNum: 0, url: hsbcUrl, source: "live",
        });
      }
    }
    const mMargin = t.match(/HSBC\s*Fixed\s*margin\s*\(a\):\s*([0-4]\.[0-9]{2})%/i);
    const mVar = t.match(/Interest\s*rate\s*\(a\+b\):\s*([2-8]\.[0-9]{2})%/i);
    if (mVar) {
      const rate = parseFloat(mVar[1]);
      if (rate >= 2.5 && rate <= 8.5) {
        rows.push({
          lender: "HSBC UAE", name: "Variable 3-Month EIBOR Home Loan", type: "variable", termYears: 0, maxLtv: 80,
          residency: "UAE resident", reference: mMargin ? `3M EIBOR + ${mMargin[1]}%` : "3M EIBOR + margin",
          rate, fee: "0% (arrangement)", feeNum: 0, url: hsbcUrl, source: "live",
        });
      }
    }
    if (rows.length > 0) {
      liveSet.add("HSBC UAE");
      products.push(...rows);
      lenders.push({ lender: "HSBC UAE", status: "ok", source: "live", lastSuccessDate: today, sourceUrl: hsbcUrl, productCount: rows.length });
    }
  }

  for (const [lender, url, items] of AE_STARTER) {
    if (liveSet.has(lender)) continue;
    const rows = items.map(([name, type, termYears, maxLtv, residency, reference, rate, fee, feeNum]) => ({
      lender, name, type, termYears, maxLtv, residency, reference, rate, fee, feeNum, url, source: "starter",
    }));
    products.push(...rows);
    lenders.push({ lender, status: "starter", source: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
  }
  products.sort((a, b) => a.rate - b.rate || a.feeNum - b.feeNum || a.lender.localeCompare(b.lender));
  return {
    country: "AE", currency: "AED", lastChecked: nowIso,
    lenderSummary: { total: lenders.length, live: lenders.filter(l => l.source === "live").length, starter: lenders.filter(l => l.source === "starter").length },
    lenders, products,
  };
}

export async function scrapeGlobalCountry(cc) {
  if (cc === "au") return scrapeAU();
  if (cc === "ca") return scrapeCA();
  if (cc === "sg") return scrapeSG();
  if (cc === "ae") return scrapeAE();
  if (cc === "nz") return scrapeNZ();
  if (cc === "ie") return scrapeIE();
  if (cc === "za") return scrapeZA();
  if (cc === "hk") return scrapeHK();
  if (cc === "in") return scrapeIN();
  throw new Error("Unsupported global country: " + cc);
}
