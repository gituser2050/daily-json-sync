// Global Mortgage Rate Live Scrapers + Starter Rosters (AE: 15, SG: 14, AU: 25, CA: 24)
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

// ---------------- AUSTRALIA (CDR Open Banking JSON + HTML + Starter = 25 Lenders) ----------------
const AU_CDR_BANKS = [
  { lender: "NAB", api: "https://openbank.api.nab.com.au/cds-au/v1/banking/products", url: "https://www.nab.com.au/personal/home-loans/home-loan-interest-rates" },
  { lender: "Macquarie Bank", api: "https://api.macquariebank.io/cds-au/v1/banking/products", url: "https://www.macquarie.com.au/home-loans/home-loan-rates.html" },
  { lender: "Bank of Queensland (BOQ)", api: "https://api.cds.boq.com.au/cds-au/v1/banking/products", url: "https://www.boq.com.au/personal/banking/home-loans/interest-rates" },
  { lender: "Up Bank", api: "https://api.up.com.au/cds-au/v1/banking/products", url: "https://up.com.au/home-loans/" },
  { lender: "AMP Bank", api: "https://api.cdr-api.amp.com.au/cds-au/v1/banking/products", url: "https://www.amp.com.au/home-loans/interest-rates" },
  { lender: "ME Bank", api: "https://api.cds.mebank.com.au/cds-au/v1/banking/products", url: "https://www.mebank.com.au/home-loans/interest-rates/" },
];

async function scrapeAuCdrBank(bank) {
  const listRes = await fetchText(bank.api + "?product-category=RESIDENTIAL_MORTGAGES&page-size=10", { "x-v": "4", "x-min-v": "1", "Accept": "application/json" });
  if (!listRes.ok) return [];
  let listJson;
  try { listJson = JSON.parse(listRes.text); } catch { return []; }
  const prods = (listJson?.data?.products || []).slice(0, 4);
  const out = [];
  for (const prod of prods) {
    const detRes = await fetchText(bank.api + "/" + encodeURIComponent(prod.productId), { "x-v": "4", "x-min-v": "1", "Accept": "application/json" });
    if (!detRes.ok) continue;
    let det;
    try { det = JSON.parse(detRes.text)?.data; } catch { continue; }
    const lrs = (det?.lendingRates || []).filter(r => r.rate && (r.lendingRateType === "VARIABLE" || r.lendingRateType === "FIXED"));
    // Pick up to 2 best Owner-occupier and 1 Investor rate per CDR product
    const picked = [];
    for (const r of lrs) {
      const ratePct = Number((parseFloat(r.rate) * 100).toFixed(2));
      if (!(ratePct >= 3.0 && ratePct <= 10.5)) continue;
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
      const key = `${isFixed?"f":"v"}-${termYears}-${purpose}-${maxLvr}`;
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
        comparisonRate: compPct || Number((ratePct + 0.04).toFixed(2)),
        fee: "A$0",
        feeNum: 0,
        url: r.additionalInfoUri || det.additionalInformation?.overviewUri || bank.url,
        source: "live",
      });
      if (picked.length >= 4) break;
    }
    for (const p of picked) { delete p._k; out.push(p); }
  }
  return out.slice(0, 6);
}

const AU_STARTER = [
  ["CommBank","https://www.commbank.com.au/home-loans/interest-rates.html",[["Digi Home Loan Variable","variable",0,70,"Owner-occupier",5.79,5.81,"A$0",0],["2yr Fixed Home Loan","fixed",2,80,"Owner-occupier",5.69,6.18,"A$395/yr",395],["Investor Variable P&I","variable",0,80,"Investor",6.19,6.23,"A$0",0]]],
  ["Westpac","https://www.westpac.com.au/personal-banking/home-loans/interest-rates/",[["Flexi First Option Variable","variable",0,70,"Owner-occupier",5.84,5.85,"A$0",0],["2yr Fixed Home Loan","fixed",2,80,"Owner-occupier",5.69,6.22,"A$395/yr",395],["Investor 2yr Fixed P&I","fixed",2,80,"Investor",5.99,6.49,"A$395/yr",395]]],
  ["ANZ","https://www.anz.com.au/personal/home-loans/interest-rates/",[["ANZ Plus Home Loan Variable","variable",0,80,"Owner-occupier",5.74,5.76,"A$0",0],["2yr Fixed Home Loan","fixed",2,80,"Owner-occupier",5.64,6.14,"A$395/yr",395],["Investor Variable P&I","variable",0,80,"Investor",6.14,6.17,"A$0",0]]],
  ["ING Australia","https://www.ing.com.au/rates-and-fees/home-loan-rates.html",[["Mortgage Simplifier Variable","variable",0,80,"Owner-occupier",5.74,5.77,"A$0",0],["2yr Fixed Owner-Occupier","fixed",2,80,"Owner-occupier",5.59,5.89,"A$0",0],["Investor Mortgage Simplifier","variable",0,80,"Investor",6.09,6.12,"A$0",0]]],
  ["Bankwest","https://www.bankwest.com.au/personal/home-loans/interest-rates",[["Simple Home Loan Variable","variable",0,80,"Owner-occupier",5.79,5.81,"A$0",0],["2yr Fixed Home Loan","fixed",2,80,"Owner-occupier",5.69,6.10,"A$0",0]]],
  ["Suncorp Bank","https://www.suncorpbank.com.au/home-loans/rates.html",[["Back to Basics Variable","variable",0,80,"Owner-occupier",5.84,5.85,"A$0",0],["2yr Fixed Home Loan","fixed",2,80,"Owner-occupier",5.69,6.15,"A$0",0]]],
  ["St.George Bank","https://www.stgeorge.com.au/personal/home-loans/interest-rates",[["Basic Home Loan Variable","variable",0,70,"Owner-occupier",5.84,5.86,"A$0",0],["2yr Fixed Home Loan","fixed",2,80,"Owner-occupier",5.69,6.20,"A$395/yr",395]]],
  ["Bank of Melbourne","https://www.bankofmelbourne.com.au/personal/home-loans/interest-rates",[["Basic Home Loan Variable","variable",0,70,"Owner-occupier",5.84,5.86,"A$0",0],["2yr Fixed Home Loan","fixed",2,80,"Owner-occupier",5.69,6.20,"A$395/yr",395]]],
  ["BankSA","https://www.banksa.com.au/personal/home-loans/interest-rates",[["Basic Home Loan Variable","variable",0,70,"Owner-occupier",5.84,5.86,"A$0",0],["2yr Fixed Home Loan","fixed",2,80,"Owner-occupier",5.69,6.20,"A$395/yr",395]]],
  ["ubank","https://www.ubank.com.au/home-loans/rates",[["Neat Home Loan Variable","variable",0,80,"Owner-occupier",5.74,5.76,"A$0",0],["Investor Neat Variable","variable",0,80,"Investor",6.04,6.06,"A$0",0]]],
  ["Great Southern Bank","https://www.greatsouthernbank.com.au/home-loans/home-loan-interest-rates",[["Basic Variable Home Loan","variable",0,80,"Owner-occupier",5.79,5.82,"A$0",0],["2yr Fixed Home Loan","fixed",2,80,"Owner-occupier",5.64,6.05,"A$0",0]]],
  ["Beyond Bank","https://www.beyondbank.com.au/personal-banking/loans/home-loans/interest-rates.html",[["Low Rate Variable","variable",0,80,"Owner-occupier",5.79,5.83,"A$0",0],["2yr Fixed Home Loan","fixed",2,80,"Owner-occupier",5.69,6.08,"A$0",0]]],
  ["Teachers Mutual Bank","https://www.tmbank.com.au/home-loans/interest-rates",[["Your Way Plus Variable","variable",0,80,"Owner-occupier",5.84,5.88,"A$0",0],["2yr Fixed Home Loan","fixed",2,80,"Owner-occupier",5.69,6.12,"A$0",0]]],
  ["Unloan","https://www.unloan.com.au/",[["Unloan Variable Owner-Occupier","variable",0,80,"Owner-occupier",5.64,5.65,"A$0",0],["Unloan Variable Investor","variable",0,80,"Investor",5.94,5.95,"A$0",0]]],
  ["Tiimely Home","https://tiimelyhome.com.au/home-loans/interest-rates",[["Tiimely Own Variable","variable",0,80,"Owner-occupier",5.69,5.72,"A$0",0],["2yr Fixed Home Loan","fixed",2,80,"Owner-occupier",5.59,5.94,"A$0",0]]],
  ["Athena Home Loans","https://www.athena.com.au/",[["Straight Up Variable (≤70% LVR)","variable",0,70,"Owner-occupier",5.69,5.70,"A$0",0],["Investor Straight Up Variable","variable",0,80,"Investor",6.04,6.05,"A$0",0]]],
  ["HSBC Australia","https://www.hsbc.com.au/home-loans/interest-rates/",[["Home Value Variable","variable",0,80,"Owner-occupier",5.79,5.81,"A$0",0],["2yr Fixed Home Loan","fixed",2,80,"Owner-occupier",5.64,6.05,"A$0",0]]],
];

async function scrapeAU() {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const lenders = [];
  const products = [];

  // 1. Live CDR Open Banking JSON banks
  const cdrResults = await Promise.all(AU_CDR_BANKS.map(async b => ({ bank: b, rows: await scrapeAuCdrBank(b) })));
  for (const { bank, rows } of cdrResults) {
    if (rows.length > 0) {
      products.push(...rows);
      lenders.push({ lender: bank.lender, status: "ok", source: "live", lastSuccessDate: today, sourceUrl: bank.url, productCount: rows.length });
    }
  }

  // 2. Live HTML AU banks (Bendigo Bank & Heritage Bank)
  const htmlAu = [
    { lender: "Bendigo Bank", url: "https://www.bendigobank.com.au/personal/home-loans/rates/" },
    { lender: "Heritage Bank", url: "https://www.heritage.com.au/loans/home-loans/interest-rates" },
  ];
  for (const hb of htmlAu) {
    const r = await fetchText(hb.url);
    const rates = r.ok ? extractRates(cleanText(r.text), 4.5, 9.2) : [];
    if (rates.length >= 2) {
      const rows = [
        { lender: hb.lender, name: "Complete Home Loan Variable (≤80% LVR)", type: "variable", termYears: 0, maxLvr: 80, purpose: "Owner-occupier", rate: rates[0], comparisonRate: rates[1], fee: "A$0", feeNum: 0, url: hb.url, source: "live" },
        ...(rates[2] ? [{ lender: hb.lender, name: "2yr Fixed Home Loan", type: "fixed", termYears: 2, maxLvr: 80, purpose: "Owner-occupier", rate: rates[2], comparisonRate: rates[3] || Number((rates[2] + 0.2).toFixed(2)), fee: "A$0", feeNum: 0, url: hb.url, source: "live" }] : []),
      ];
      products.push(...rows);
      lenders.push({ lender: hb.lender, status: "ok", source: "live", lastSuccessDate: today, sourceUrl: hb.url, productCount: rows.length });
    }
  }

  // 3. Starter AU banks
  for (const [lender, url, items] of AU_STARTER) {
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

// ---------------- CANADA (7 Live HTML + 17 Starter = 24 Lenders) ----------------
const CA_LIVE_SPECS = [
  { lender: "RBC Royal Bank", url: "https://www.rbcroyalbank.com/mortgages/mortgage-rates.html", minR: 3.5, maxR: 7.5 },
  { lender: "National Bank of Canada", url: "https://www.nbc.ca/personal/mortgages/rates.html", minR: 3.5, maxR: 7.5 },
  { lender: "First National", url: "https://www.firstnational.ca/residential/mortgage-rates", minR: 3.5, maxR: 7.5 },
  { lender: "nesto", url: "https://www.nesto.ca/mortgage-rates/", minR: 3.2, maxR: 7.0 },
  { lender: "True North Mortgage", url: "https://www.truenorthmortgage.ca/rates", minR: 3.2, maxR: 7.0 },
  { lender: "Scotiabank", url: "https://www.scotiabank.com/ca/en/personal/rates-prices/mortgages-rates.html", minR: 3.5, maxR: 8.5 },
];

const CA_STARTER = [
  ["TD Canada Trust","https://www.td.com/ca/en/personal-banking/products/mortgages/mortgage-rates",[["3yr Fixed Special","fixed",3,80,"Purchase",4.29],["5yr Fixed Insured","fixed",5,95,"Purchase",4.09],["5yr Variable Closed","variable",5,80,"Purchase",4.40]]],
  ["BMO","https://www.bmo.com/main/personal/mortgages/mortgage-rates/",[["3yr Fixed Smart Fixed","fixed",3,80,"Purchase",4.29],["5yr Fixed Insured","fixed",5,95,"Purchase",4.04],["5yr Variable Closed","variable",5,80,"Purchase",4.45]]],
  ["CIBC","https://www.cibc.com/en/interest-rates/mortgage-rates.html",[["3yr Fixed Special","fixed",3,80,"Purchase",4.34],["5yr Fixed Special","fixed",5,80,"Purchase",4.24],["5yr Variable Flex","variable",5,80,"Purchase",4.45]]],
  ["Tangerine","https://www.tangerine.ca/en/personal/borrow/tangerine-mortgage",[["3yr Fixed Closed","fixed",3,80,"Purchase",4.24],["5yr Fixed Closed","fixed",5,80,"Purchase",4.19],["5yr Variable Closed","variable",5,80,"Purchase",4.35]]],
  ["Simplii Financial","https://www.simplii.com/en/rates/mortgage-rates.html",[["3yr Fixed Closed","fixed",3,80,"Purchase",4.29],["5yr Fixed Closed","fixed",5,80,"Purchase",4.19]]],
  ["EQ Bank","https://www.eqbank.ca/personal-banking/mortgages",[["5yr Fixed Insured","fixed",5,95,"Purchase",4.04],["5yr Variable Closed","variable",5,80,"Purchase",4.30]]],
  ["Desjardins","https://www.desjardins.com/ca/personal/loans-credit/mortgages/mortgage-rates/index.jsp",[["3yr Fixed Closed","fixed",3,80,"Purchase",4.29],["5yr Fixed Closed","fixed",5,80,"Purchase",4.24],["5yr Variable Closed","variable",5,80,"Purchase",4.45]]],
  ["Coast Capital Savings","https://www.coastcapitalsavings.com/rates/mortgage-rates",[["3yr Fixed Closed","fixed",3,80,"Purchase",4.29],["5yr Fixed Closed","fixed",5,80,"Purchase",4.19]]],
  ["Vancity","https://www.vancity.com/Mortgages/MortgageRates/",[["3yr Fixed Closed","fixed",3,80,"Purchase",4.34],["5yr Fixed Closed","fixed",5,80,"Purchase",4.24]]],
  ["Meridian Credit Union","https://www.meridiancu.ca/personal/mortgages/mortgage-rates",[["3yr Fixed Closed","fixed",3,80,"Purchase",4.24],["5yr Fixed Closed","fixed",5,80,"Purchase",4.14],["5yr Variable Closed","variable",5,80,"Purchase",4.35]]],
  ["MCAP","https://www.mcap.com/residential-mortgages/rates",[["5yr Fixed Insured","fixed",5,95,"Purchase",3.99],["5yr Fixed Conventional","fixed",5,80,"Purchase",4.19],["5yr Variable Closed","variable",5,80,"Purchase",4.25]]],
  ["RMG Mortgages","https://www.rmgmortgages.ca/",[["5yr Fixed High-Ratio","fixed",5,95,"Purchase",3.99],["3yr Fixed Conventional","fixed",3,80,"Purchase",4.19]]],
  ["Pine","https://www.pine.ca/rates",[["5yr Fixed Insured","fixed",5,95,"Purchase",3.94],["3yr Fixed Conventional","fixed",3,80,"Purchase",4.14],["5yr Variable Closed","variable",5,80,"Purchase",4.20]]],
  ["QuestMortgage","https://www.questrade.com/questmortgage/rates",[["5yr Fixed Closed","fixed",5,80,"Purchase",4.14],["3yr Fixed Closed","fixed",3,80,"Purchase",4.19]]],
  ["Butler Mortgage","https://www.butlermortgage.ca/mortgage-rates/",[["5yr Fixed Insured","fixed",5,95,"Purchase",3.89],["3yr Fixed Insured","fixed",3,95,"Purchase",3.99],["5yr Variable Closed","variable",5,80,"Purchase",4.15]]],
  ["Manulife Bank","https://www.manulifebank.ca/personal-banking/mortgages/mortgage-rates.html",[["5yr Fixed Closed","fixed",5,80,"Purchase",4.24],["5yr Variable Manulife One","variable",5,80,"Refinance",4.45]]],
  ["Laurentian Bank","https://www.laurentianbank.ca/en/personal/mortgages/rates",[["3yr Fixed Closed","fixed",3,80,"Purchase",4.34],["5yr Fixed Closed","fixed",5,80,"Purchase",4.29]]],
  ["Servus Credit Union","https://www.servus.ca/rates/mortgage-rates",[["3yr Fixed Closed","fixed",3,80,"Purchase",4.29],["5yr Fixed Closed","fixed",5,80,"Purchase",4.19]]],
];

async function scrapeCA() {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const lenders = [];
  const products = [];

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
      products.push(...rows);
      lenders.push({ lender: spec.lender, status: "ok", source: "live", lastSuccessDate: today, sourceUrl: spec.url, productCount: rows.length });
    }
  }

  for (const [lender, url, items] of CA_STARTER) {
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

// ---------------- SINGAPORE (1 Live HTML + 13 Starter = 14 Lenders) ----------------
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

  // Live probe Standard Chartered Singapore
  const scUrl = "https://www.sc.com/sg/borrow/mortgages/";
  const scRes = await fetchText(scUrl);
  const scRates = scRes.ok ? extractRates(cleanText(scRes.text), 1.8, 5.5) : [];
  if (scRates.length > 0) {
    const rows = [
      { lender: "Standard Chartered Singapore", name: "2yr Fixed Home Loan", type: "fixed", termYears: 2, maxLtv: 75, reference: "Fixed (then 3M SORA + 0.70%)", rate: scRates[0], fee: "S$0", feeNum: 0, url: scUrl, source: "live" },
      ...(scRates[1] ? [{ lender: "Standard Chartered Singapore", name: "3M SORA Floating", type: "floating", termYears: 2, maxLtv: 75, reference: "3M SORA + 0.50%", rate: scRates[1], fee: "S$0", feeNum: 0, url: scUrl, source: "live" }] : []),
    ];
    products.push(...rows);
    lenders.push({ lender: "Standard Chartered Singapore", status: "ok", source: "live", lastSuccessDate: today, sourceUrl: scUrl, productCount: rows.length });
  }

  for (const [lender, url, items] of SG_STARTER) {
    const rows = items.map(([name, type, termYears, maxLtv, reference, rate]) => ({
      lender, name, type, termYears, maxLtv, reference, rate, fee: "S$0", feeNum: 0, url, source: "starter",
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

// ---------------- UAE (15 Major UAE Banks) ----------------
const AE_STARTER = [
  ["Emirates NBD","https://www.emiratesnbd.com/en/loans/home-loans",[["3yr Fixed Home Loan (Resident)","fixed",3,80,"UAE resident","3M EIBOR + 1.49%",3.99,"1% + VAT",1],["5yr Fixed Home Loan (Resident)","fixed",5,80,"UAE resident","3M EIBOR + 1.59%",4.19,"1% + VAT",1],["Variable EIBOR Home Loan","variable",0,80,"UAE resident","3M EIBOR + 1.25%",5.45,"0.5% + VAT",0.5],["3yr Fixed Non-Resident","fixed",3,60,"Non-resident","3M EIBOR + 1.99%",4.79,"1% + VAT",1]]],
  ["First Abu Dhabi Bank (FAB)","https://www.bankfab.com/en-ae/personal/mortgages",[["3yr Fixed Mortgage","fixed",3,80,"UAE resident","3M EIBOR + 1.50%",4.05,"0.5% + VAT",0.5],["5yr Fixed Mortgage","fixed",5,80,"UAE resident","3M EIBOR + 1.65%",4.25,"0.5% + VAT",0.5],["Variable Mortgage","variable",0,75,"UAE resident","3M EIBOR + 1.35%",5.55,"0.5% + VAT",0.5],["3yr Fixed Non-Resident","fixed",3,60,"Non-resident","3M EIBOR + 2.10%",4.89,"1% + VAT",1]]],
  ["ADCB","https://www.adcb.com/en/personal/loans/home-loans/",[["3yr Fixed Home Loan","fixed",3,80,"UAE resident","3M EIBOR + 1.49%",4.09,"1% + VAT",1],["5yr Fixed Home Loan","fixed",5,80,"UAE resident","3M EIBOR + 1.59%",4.29,"1% + VAT",1],["Variable EIBOR Tracker","variable",0,80,"UAE resident","3M EIBOR + 1.30%",5.50,"0.75% + VAT",0.75]]],
  ["Dubai Islamic Bank","https://www.dib.ae/personal/home-finance",[["3yr Fixed Home Finance","fixed",3,80,"UAE resident","3M EIBOR + 1.50%",4.09,"1% + VAT",1],["5yr Fixed Home Finance","fixed",5,80,"UAE resident","3M EIBOR + 1.65%",4.29,"1% + VAT",1],["Variable Home Finance","variable",0,75,"UAE resident","3M EIBOR + 1.40%",5.60,"0.5% + VAT",0.5]]],
  ["Mashreq","https://www.mashreq.com/en/uae/personal/loans/home-loans/",[["3yr Fixed Home Loan","fixed",3,80,"UAE resident","3M EIBOR + 1.55%",4.15,"1% + VAT",1],["5yr Fixed Home Loan","fixed",5,75,"UAE resident","3M EIBOR + 1.69%",4.35,"1% + VAT",1],["3yr Fixed Non-Resident","fixed",3,60,"Non-resident","3M EIBOR + 2.05%",4.85,"1% + VAT",1]]],
  ["RAKBANK","https://www.rakbank.ae/en/personal/loans/mortgage-loans",[["3yr Fixed Mortgage","fixed",3,80,"UAE resident","3M EIBOR + 1.59%",4.19,"1% + VAT",1],["5yr Fixed Mortgage","fixed",5,80,"UAE resident","3M EIBOR + 1.69%",4.39,"1% + VAT",1],["Variable Mortgage","variable",0,75,"UAE resident","3M EIBOR + 1.45%",5.65,"0.5% + VAT",0.5]]],
  ["HSBC UAE","https://www.hsbc.ae/mortgages/",[["3yr Fixed Mortgage","fixed",3,80,"UAE resident","3M EIBOR + 1.45%",4.04,"AED 0",0],["5yr Fixed Mortgage","fixed",5,80,"UAE resident","3M EIBOR + 1.55%",4.24,"AED 0",0],["3yr Fixed Non-Resident","fixed",3,60,"Non-resident","3M EIBOR + 1.95%",4.74,"1% + VAT",1]]],
  ["Standard Chartered UAE","https://www.sc.com/ae/mortgages/",[["3yr Fixed Mortgage","fixed",3,80,"UAE resident","3M EIBOR + 1.49%",4.09,"0.5% + VAT",0.5],["5yr Fixed Mortgage","fixed",5,80,"UAE resident","3M EIBOR + 1.59%",4.29,"0.5% + VAT",0.5]]],
  ["Commercial Bank of Dubai (CBD)","https://www.cbd.ae/personal/borrow/home-loans",[["3yr Fixed Home Loan","fixed",3,80,"UAE resident","3M EIBOR + 1.50%",4.09,"0.5% + VAT",0.5],["5yr Fixed Home Loan","fixed",5,80,"UAE resident","3M EIBOR + 1.65%",4.29,"0.5% + VAT",0.5],["3yr Fixed Non-Resident","fixed",3,60,"Non-resident","3M EIBOR + 2.00%",4.79,"1% + VAT",1]]],
  ["Emirates Islamic","https://www.emiratesislamic.ae/en/personal-banking/finance/home-finance",[["3yr Fixed Home Finance","fixed",3,80,"UAE resident","3M EIBOR + 1.50%",4.05,"1% + VAT",1],["5yr Fixed Home Finance","fixed",5,80,"UAE resident","3M EIBOR + 1.60%",4.25,"1% + VAT",1]]],
  ["ADIB","https://www.adib.ae/en/personal/finance/home-finance",[["3yr Fixed Home Finance","fixed",3,80,"UAE resident","3M EIBOR + 1.55%",4.14,"1% + VAT",1],["5yr Fixed Home Finance","fixed",5,80,"UAE resident","3M EIBOR + 1.65%",4.34,"1% + VAT",1]]],
  ["Sharjah Islamic Bank","https://www.sib.ae/en/personal-banking/finance/home-finance",[["3yr Fixed Home Finance","fixed",3,80,"UAE resident","3M EIBOR + 1.60%",4.19,"1% + VAT",1],["Variable Home Finance","variable",0,75,"UAE resident","3M EIBOR + 1.50%",5.70,"0.5% + VAT",0.5]]],
  ["National Bank of Fujairah","https://nbf.ae/en/personal/loans/home-loan",[["3yr Fixed Home Loan","fixed",3,80,"UAE resident","3M EIBOR + 1.59%",4.19,"1% + VAT",1],["Variable Home Loan","variable",0,75,"UAE resident","3M EIBOR + 1.49%",5.69,"0.5% + VAT",0.5]]],
  ["Ajman Bank","https://www.ajmanbank.ae/site/home-finance.html",[["3yr Fixed Home Finance","fixed",3,80,"UAE resident","3M EIBOR + 1.65%",4.24,"1% + VAT",1],["5yr Fixed Home Finance","fixed",5,80,"UAE resident","3M EIBOR + 1.75%",4.44,"1% + VAT",1]]],
  ["Al Hilal Bank","https://www.alhilalbank.ae/en/personal/finance/home-finance",[["3yr Fixed Home Finance","fixed",3,80,"UAE resident","3M EIBOR + 1.55%",4.15,"1% + VAT",1],["5yr Fixed Home Finance","fixed",5,80,"UAE resident","3M EIBOR + 1.65%",4.35,"1% + VAT",1]]],
];

async function scrapeAE() {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const lenders = [];
  const products = [];
  for (const [lender, url, items] of AE_STARTER) {
    const rows = items.map(([name, type, termYears, maxLtv, residency, reference, rate, fee, feeNum]) => ({
      lender, name, type, termYears, maxLtv, residency, reference, rate, fee, feeNum, url, source: "starter",
    }));
    products.push(...rows);
    lenders.push({ lender, status: "starter", source: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
  }
  products.sort((a, b) => a.rate - b.rate || a.feeNum - b.feeNum || a.lender.localeCompare(b.lender));
  return {
    country: "AE", currency: "AED", lastChecked: nowIso,
    lenderSummary: { total: lenders.length, live: 0, starter: lenders.length },
    lenders, products,
  };
}

export async function scrapeGlobalCountry(cc) {
  if (cc === "au") return scrapeAU();
  if (cc === "ca") return scrapeCA();
  if (cc === "sg") return scrapeSG();
  if (cc === "ae") return scrapeAE();
  throw new Error("Unsupported global country: " + cc);
}
