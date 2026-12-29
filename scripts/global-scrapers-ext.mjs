// Extended Global Mortgage Rate Live Scrapers + Starter Rosters (NZ, IE, ZA, HK, IN)
// Plain HTTP / official API first; selective headless Chromium only where needed.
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
  } catch {
    return { ok: false, status: 0, text: "" };
  } finally {
    clearTimeout(t);
  }
}

function cleanText(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractRates(text, minR, maxR) {
  return [...new Set(
    [...text.matchAll(/\b([1-9][0-9]?\.[0-9]{2})\s*%/g)]
      .map(m => parseFloat(m[1]))
      .filter(r => r >= minR && r <= maxR)
  )].sort((a, b) => a - b);
}

function buildSummary(lenders) {
  const liveHttp = lenders.filter(l => l.source === "live" && l.method === "http").length;
  const liveHeadless = lenders.filter(l => l.source === "live" && l.method === "headless").length;
  const starter = lenders.filter(l => l.source !== "live").length;
  return { total: lenders.length, live: liveHttp + liveHeadless, liveHttp, liveHeadless, starter };
}

// ============================================================================
// 1. NEW ZEALAND (NZ) — Fixed (6m–5yr) & Floating | Currency: NZD
// ============================================================================
const NZ_STARTER = [
  ["ANZ NZ", "https://www.anz.co.nz/personal/home-loans-mortgages/loan-types/rates/", [
    ["1yr Fixed Special (20%+ equity)", "fixed", 1, 80, "Special (20%+ equity)", 4.99],
    ["2yr Fixed Special (20%+ equity)", "fixed", 2, 80, "Special (20%+ equity)", 5.35],
    ["Floating Home Loan", "floating", 0, 80, "Floating", 6.54],
  ]],
  ["ASB", "https://www.asb.co.nz/home-loans-mortgages/interest-rates-fees", [
    ["1yr Fixed Special", "fixed", 1, 80, "Special (20%+ equity)", 4.99],
    ["2yr Fixed Special", "fixed", 2, 80, "Special (20%+ equity)", 5.35],
    ["Housing Variable (Floating)", "floating", 0, 80, "Floating", 6.59],
  ]],
  ["BNZ", "https://www.bnz.co.nz/personal-banking/home-loans/compare-bnz-home-loan-rates", [
    ["1yr Fixed Classic", "fixed", 1, 80, "Classic (20%+ equity)", 5.09],
    ["2yr Fixed Classic", "fixed", 2, 80, "Classic (20%+ equity)", 5.35],
    ["Standard Floating", "floating", 0, 80, "Floating", 6.59],
  ]],
  ["Westpac NZ", "https://www.westpac.co.nz/home-loans-mortgages/interest-rates/", [
    ["Choices 1yr Fixed Special", "fixed", 1, 80, "Special (20%+ equity)", 4.99],
    ["Choices 2yr Fixed Special", "fixed", 2, 80, "Special (20%+ equity)", 5.35],
    ["Choices Floating", "floating", 0, 80, "Floating", 6.64],
  ]],
  ["Kiwibank", "https://www.kiwibank.co.nz/personal-banking/home-loans/rates-and-fees/", [
    ["1yr Fixed Special", "fixed", 1, 80, "Special (20%+ equity)", 4.99],
    ["2yr Fixed Special", "fixed", 2, 80, "Special (20%+ equity)", 5.39],
    ["Variable (Floating)", "floating", 0, 80, "Floating", 6.50],
  ]],
  ["TSB", "https://www.tsb.co.nz/borrowing/home-loans", [
    ["1yr Fixed Special", "fixed", 1, 80, "Special (20%+ equity)", 4.99],
    ["2yr Fixed Special", "fixed", 2, 80, "Special (20%+ equity)", 5.35],
    ["Floating Home Loan", "floating", 0, 80, "Floating", 6.59],
  ]],
  ["SBS Bank", "https://www.sbsbank.co.nz/rates", [
    ["1yr Fixed Home Loan", "fixed", 1, 80, "Special (20%+ equity)", 4.99],
    ["2yr Fixed Home Loan", "fixed", 2, 80, "Special (20%+ equity)", 5.29],
    ["Floating Home Loan", "floating", 0, 80, "Floating", 6.65],
  ]],
  ["The Co-operative Bank", "https://www.co-operativebank.co.nz/rates-and-fees/home-loan-interest-rates", [
    ["1yr Fixed Owner-Occupier", "fixed", 1, 80, "Special (20%+ equity)", 4.99],
    ["2yr Fixed Owner-Occupier", "fixed", 2, 80, "Special (20%+ equity)", 5.35],
    ["Floating Home Loan", "floating", 0, 80, "Floating", 6.60],
  ]],
  ["Heartland Bank", "https://www.heartland.co.nz/home-loans/rates", [
    ["1yr Fixed Online Home Loan", "fixed", 1, 80, "Online (20%+ equity)", 4.89],
    ["2yr Fixed Online Home Loan", "fixed", 2, 80, "Online (20%+ equity)", 5.25],
    ["Floating Online Home Loan", "floating", 0, 80, "Floating", 6.35],
  ]],
  ["Rabobank NZ", "https://www.rabobank.co.nz/home-loans/", [
    ["1yr Fixed Home Loan", "fixed", 1, 80, "Fixed", 5.15],
    ["2yr Fixed Home Loan", "fixed", 2, 80, "Fixed", 5.45],
    ["Floating Home Loan", "floating", 0, 80, "Floating", 6.65],
  ]],
  ["HSBC NZ", "https://www.hsbc.co.nz/home-loans/", [
    ["1yr Fixed Premier Home Loan", "fixed", 1, 80, "Premier (20%+ equity)", 5.05],
    ["2yr Fixed Premier Home Loan", "fixed", 2, 80, "Premier (20%+ equity)", 5.39],
    ["Floating Home Loan", "floating", 0, 80, "Floating", 6.60],
  ]],
  ["ICBC NZ", "https://www.icbcnz.com/ICBC/%E6%B5%B7%E5%A4%96%E5%88%86%E8%A1%8C/%E6%96%B0%E8%A5%BF%E5%85%B0%E7%BD%91%E7%AB%99/en/PersonalBanking/HomeLoans/InterestRates/", [
    ["1yr Fixed Home Loan", "fixed", 1, 80, "Special (20%+ equity)", 4.95],
    ["2yr Fixed Home Loan", "fixed", 2, 80, "Special (20%+ equity)", 5.29],
  ]],
  ["Bank of China NZ", "https://www.bankofchina.com/nz/en/pbservice/pb2/", [
    ["1yr Fixed Home Loan", "fixed", 1, 80, "Special (20%+ equity)", 4.95],
    ["2yr Fixed Home Loan", "fixed", 2, 80, "Special (20%+ equity)", 5.29],
    ["Floating Home Loan", "floating", 0, 80, "Floating", 6.50],
  ]],
];

export async function scrapeNZ() {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const lenders = [];
  const products = [];
  const liveSet = new Set();

  // 1) Plain HTTP: SBS Bank & ICBC NZ
  const sbsUrl = "https://www.sbsbank.co.nz/rates";
  const sbsRes = await fetchText(sbsUrl);
  if (sbsRes.ok) {
    const t = cleanText(sbsRes.text);
    const rows = [];
    const pairs = [
      [/FirstHome\s+Combo\s+([3-8]\.[0-9]{2})\s*%\s*per\s*annum\s*1\s*year\s*fixed/i, "FirstHome Combo 1yr Fixed", "fixed", 1, 90, "First-home buyer"],
      [/Home\s+Loan\s+([3-8]\.[0-9]{2})\s*%\s*per\s*annum\s*1\s*year\s*fixed/i, "1yr Fixed Home Loan", "fixed", 1, 80, "Special (20%+ equity)"],
      [/Home\s+Loan\s+([3-8]\.[0-9]{2})\s*%\s*per\s*annum\s*2\s*years?\s*fixed/i, "2yr Fixed Home Loan", "fixed", 2, 80, "Special (20%+ equity)"],
      [/Home\s+Loan\s+([3-8]\.[0-9]{2})\s*%\s*per\s*annum\s*3\s*years?\s*fixed/i, "3yr Fixed Home Loan", "fixed", 3, 80, "Special (20%+ equity)"],
      [/Floating[^%]{0,40}?([4-9]\.[0-9]{2})\s*%/i, "Floating Home Loan", "floating", 0, 80, "Floating"],
    ];
    for (const [re, name, type, termYears, maxLtv, ref] of pairs) {
      const m = t.match(re);
      if (m) {
        const rate = parseFloat(m[1]);
        if (rate >= 3.5 && rate <= 9.5) {
          rows.push({ lender: "SBS Bank", name, type, termYears, maxLtv, reference: ref, rate, fee: "NZ$0", feeNum: 0, url: sbsUrl, source: "live" });
        }
      }
    }
    if (rows.length > 0) {
      liveSet.add("SBS Bank");
      products.push(...rows);
      lenders.push({ lender: "SBS Bank", status: "ok", source: "live", method: "http", lastSuccessDate: today, sourceUrl: sbsUrl, productCount: rows.length });
    }
  }

  const icbcUrl = "https://www.icbcnz.com/ICBC/%E6%B5%B7%E5%A4%96%E5%88%86%E8%A1%8C/%E6%96%B0%E8%A5%BF%E5%85%B0%E7%BD%91%E7%AB%99/en/PersonalBanking/HomeLoans/InterestRates/";
  const icbcRes = await fetchText(icbcUrl);
  if (icbcRes.ok) {
    const rates = extractRates(cleanText(icbcRes.text), 3.8, 8.5);
    if (rates.length >= 2) {
      const rows = [
        { lender: "ICBC NZ", name: "1yr Fixed Home Loan", type: "fixed", termYears: 1, maxLtv: 80, reference: "Published fixed", rate: rates[0], fee: "NZ$0", feeNum: 0, url: icbcUrl, source: "live" },
        { lender: "ICBC NZ", name: "2yr Fixed Home Loan", type: "fixed", termYears: 2, maxLtv: 80, reference: "Published fixed", rate: rates[1], fee: "NZ$0", feeNum: 0, url: icbcUrl, source: "live" },
      ];
      liveSet.add("ICBC NZ");
      products.push(...rows);
      lenders.push({ lender: "ICBC NZ", status: "ok", source: "live", method: "http", lastSuccessDate: today, sourceUrl: icbcUrl, productCount: rows.length });
    }
  }

  // 2) Selective Headless Chrome: ANZ NZ, BNZ, Westpac NZ, Kiwibank
  const nzHeadlessTargets = [
    { lender: "ANZ NZ", url: "https://www.anz.co.nz/personal/home-loans-mortgages/loan-types/rates/" },
    { lender: "BNZ", url: "https://www.bnz.co.nz/personal-banking/home-loans/compare-bnz-home-loan-rates" },
    { lender: "Westpac NZ", url: "https://www.westpac.co.nz/home-loans-mortgages/interest-rates/" },
    { lender: "Kiwibank", url: "https://www.kiwibank.co.nz/personal-banking/home-loans/rates-and-fees/" },
  ];

  const nzHeadlessRes = await runHeadlessBatch(nzHeadlessTargets, async (tgt) => {
    const r = await fetchPageTextHeadless(tgt.url, { locale: "en-NZ", timeoutMs: 22000, waitMs: 2500 });
    return { ...tgt, ...r };
  }, 4);

  for (const r of nzHeadlessRes) {
    if (!r.ok || !r.text) continue;
    const flat = r.text.replace(/\n+/g, " ").replace(/\s+/g, " ");
    const rows = [];

    if (r.lender === "ANZ NZ") {
      const specs = [
        [/6\s*months?\s+([3-8]\.[0-9]{2})\s*%\s*p\.a/i, "6m Fixed Special", "fixed", 0.5, 80, "Special (20%+ equity)"],
        [/1\s*year\s+([3-8]\.[0-9]{2})\s*%\s*p\.a/i, "1yr Fixed Special", "fixed", 1, 80, "Special (20%+ equity)"],
        [/18\s*months?\s+([3-8]\.[0-9]{2})\s*%\s*p\.a/i, "18m Fixed Special", "fixed", 1.5, 80, "Special (20%+ equity)"],
        [/2\s*years?\s+([3-8]\.[0-9]{2})\s*%\s*p\.a/i, "2yr Fixed Special", "fixed", 2, 80, "Special (20%+ equity)"],
        [/3\s*years?\s+([3-8]\.[0-9]{2})\s*%\s*p\.a/i, "3yr Fixed Special", "fixed", 3, 80, "Special (20%+ equity)"],
        [/4\s*years?\s+([3-8]\.[0-9]{2})\s*%\s*p\.a/i, "4yr Fixed Special", "fixed", 4, 80, "Special (20%+ equity)"],
        [/5\s*years?\s+([3-8]\.[0-9]{2})\s*%\s*p\.a/i, "5yr Fixed Special", "fixed", 5, 80, "Special (20%+ equity)"],
        [/Floating\s+(?:home\s+loan\s+interest\s+)?rate\s+([4-9]\.[0-9]{2})\s*%/i, "Floating Home Loan", "floating", 0, 80, "Floating"],
      ];
      for (const [re, name, type, termYears, maxLtv, ref] of specs) {
        const m = flat.match(re);
        if (m) {
          const rate = parseFloat(m[1]);
          if (rate >= 3.5 && rate <= 9.5) rows.push({ lender: r.lender, name, type, termYears, maxLtv, reference: ref, rate, fee: "NZ$0", feeNum: 0, url: r.url, source: "live" });
        }
      }
    } else if (r.lender === "BNZ") {
      const specs = [
        [/6\s*months?\s+([3-8]\.[0-9]{2})\s*%/i, "6m Fixed Classic", "fixed", 0.5, 80, "Classic (20%+ equity)"],
        [/1\s*year\s+([3-8]\.[0-9]{2})\s*%/i, "1yr Fixed Classic", "fixed", 1, 80, "Classic (20%+ equity)"],
        [/18\s*months?\s+([3-8]\.[0-9]{2})\s*%/i, "18m Fixed Classic", "fixed", 1.5, 80, "Classic (20%+ equity)"],
        [/2\s*years?\s+([3-8]\.[0-9]{2})\s*%/i, "2yr Fixed Classic", "fixed", 2, 80, "Classic (20%+ equity)"],
        [/3\s*years?\s+([3-8]\.[0-9]{2})\s*%/i, "3yr Fixed Classic", "fixed", 3, 80, "Classic (20%+ equity)"],
        [/4\s*years?\s+([3-8]\.[0-9]{2})\s*%/i, "4yr Fixed Classic", "fixed", 4, 80, "Classic (20%+ equity)"],
        [/5\s*years?\s+([3-8]\.[0-9]{2})\s*%/i, "5yr Fixed Classic", "fixed", 5, 80, "Classic (20%+ equity)"],
        [/Floating\s+([4-9]\.[0-9]{2})\s*%/i, "Standard Floating", "floating", 0, 80, "Floating"],
      ];
      for (const [re, name, type, termYears, maxLtv, ref] of specs) {
        const m = flat.match(re);
        if (m) {
          const rate = parseFloat(m[1]);
          if (rate >= 3.5 && rate <= 9.5) rows.push({ lender: r.lender, name, type, termYears, maxLtv, reference: ref, rate, fee: "NZ$0", feeNum: 0, url: r.url, source: "live" });
        }
      }
    } else if (r.lender === "Westpac NZ") {
      const specs = [
        [/([3-8]\.[0-9]{2})\s*%\s*p\.a\.\s*6\s*months/i, "Choices 6m Fixed Special", "fixed", 0.5, 80, "Special (20%+ equity)"],
        [/([3-8]\.[0-9]{2})\s*%\s*p\.a\.\s*1\s*year/i, "Choices 1yr Fixed Special", "fixed", 1, 80, "Special (20%+ equity)"],
        [/([3-8]\.[0-9]{2})\s*%\s*p\.a\.\s*18\s*months/i, "Choices 18m Fixed Special", "fixed", 1.5, 80, "Special (20%+ equity)"],
        [/([3-8]\.[0-9]{2})\s*%\s*p\.a\.\s*2\s*years/i, "Choices 2yr Fixed Special", "fixed", 2, 80, "Special (20%+ equity)"],
        [/([3-8]\.[0-9]{2})\s*%\s*p\.a\.\s*3\s*years/i, "Choices 3yr Fixed Special", "fixed", 3, 80, "Special (20%+ equity)"],
        [/([3-8]\.[0-9]{2})\s*%\s*p\.a\.\s*4\s*years/i, "Choices 4yr Fixed Special", "fixed", 4, 80, "Special (20%+ equity)"],
        [/([3-8]\.[0-9]{2})\s*%\s*p\.a\.\s*5\s*years/i, "Choices 5yr Fixed Special", "fixed", 5, 80, "Special (20%+ equity)"],
        [/Floating\s*\(Residential\s+Base\s+Rate\)\s*([4-9]\.[0-9]{2})\s*%/i, "Choices Floating", "floating", 0, 80, "Floating"],
      ];
      for (const [re, name, type, termYears, maxLtv, ref] of specs) {
        const m = flat.match(re);
        if (m) {
          const rate = parseFloat(m[1]);
          if (rate >= 3.5 && rate <= 9.5) rows.push({ lender: r.lender, name, type, termYears, maxLtv, reference: ref, rate, fee: "NZ$0", feeNum: 0, url: r.url, source: "live" });
        }
      }
    } else if (r.lender === "Kiwibank") {
      const specs = [
        [/6\s*month\s*fixed\s+([3-8]\.[0-9]{2})\s*%/i, "6m Fixed Special", "fixed", 0.5, 80, "Special (20%+ equity)"],
        [/1\s*year\s*fixed\s+([3-8]\.[0-9]{2})\s*%/i, "1yr Fixed Special", "fixed", 1, 80, "Special (20%+ equity)"],
        [/2\s*year\s*fixed\s+([3-8]\.[0-9]{2})\s*%/i, "2yr Fixed Special", "fixed", 2, 80, "Special (20%+ equity)"],
        [/3\s*year\s*fixed\s+([3-8]\.[0-9]{2})\s*%/i, "3yr Fixed Special", "fixed", 3, 80, "Special (20%+ equity)"],
        [/4\s*year\s*fixed\s+([3-8]\.[0-9]{2})\s*%/i, "4yr Fixed Special", "fixed", 4, 80, "Special (20%+ equity)"],
        [/5\s*year\s*fixed\s+([3-8]\.[0-9]{2})\s*%/i, "5yr Fixed Special", "fixed", 5, 80, "Special (20%+ equity)"],
        [/Variable\s+([4-9]\.[0-9]{2})\s*%/i, "Variable (Floating)", "floating", 0, 80, "Floating"],
      ];
      for (const [re, name, type, termYears, maxLtv, ref] of specs) {
        const m = flat.match(re);
        if (m) {
          const rate = parseFloat(m[1]);
          if (rate >= 3.5 && rate <= 9.5) rows.push({ lender: r.lender, name, type, termYears, maxLtv, reference: ref, rate, fee: "NZ$0", feeNum: 0, url: r.url, source: "live" });
        }
      }
    }

    if (rows.length > 0) {
      liveSet.add(r.lender);
      products.push(...rows);
      lenders.push({ lender: r.lender, status: "ok", source: "live", method: "headless", lastSuccessDate: today, sourceUrl: r.url, productCount: rows.length });
    }
  }

  for (const [lender, url, items] of NZ_STARTER) {
    if (liveSet.has(lender)) continue;
    const rows = items.map(([name, type, termYears, maxLtv, reference, rate]) => ({
      lender, name, type, termYears, maxLtv, reference, rate, fee: "NZ$0", feeNum: 0, url, source: "starter",
    }));
    products.push(...rows);
    lenders.push({ lender, status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.lender.localeCompare(b.lender));
  return {
    country: "NZ", currency: "NZD", lastChecked: nowIso,
    lenderSummary: buildSummary(lenders),
    lenders, products,
  };
}

// ============================================================================
// 2. IRELAND (IE) — Fixed & Variable | Currency: EUR
// ============================================================================
const IE_STARTER = [
  ["AIB", "https://aib.ie/our-products/mortgages/mortgage-interest-rates", [
    ["Green 3yr Fixed (50–80% LTV)", "fixed", 3, 80, "BER A1–B3", 3.10],
    ["3yr LTV Fixed (50–80% LTV)", "fixed", 3, 80, "Standard LTV", 3.60],
    ["Variable Rate (<=80% LTV)", "variable", 0, 80, "Variable", 3.95],
  ]],
  ["Bank of Ireland", "https://personalbanking.bankofireland.com/borrow/mortgages/mortgage-interest-rates/", [
    ["EcoSaver 4yr Fixed (BER A)", "fixed", 4, 80, "BER A1–A3", 3.10],
    ["4yr Fixed (<=80% LTV)", "fixed", 4, 80, "Standard", 3.60],
    ["Variable Rate (<=80% LTV)", "variable", 0, 80, "Variable", 4.15],
  ]],
  ["EBS", "https://www.ebs.ie/mortgages/mortgage-interest-rates", [
    ["EBS Green 4yr Fixed", "fixed", 4, 80, "BER A1–B3", 3.20],
    ["3yr Fixed Mortgage", "fixed", 3, 80, "Standard", 4.30],
    ["Variable Rate (50–80% LTV)", "variable", 0, 80, "Variable", 3.95],
  ]],
  ["Avant Money", "https://www.avantmoney.ie/mortgages/products-and-rates", [
    ["4yr High Value Fixed (<=60% LTV)", "fixed", 4, 60, "High value", 3.20],
    ["4yr Fixed (<=80% LTV)", "fixed", 4, 80, "Standard", 3.40],
    ["Flex Mortgage Variable (<=80% LTV)", "variable", 0, 80, "12m Euribor + 0.90%", 4.21],
  ]],
  ["PTSB", "https://www.ptsb.ie/mortgages/mortgage-interest-rates/", [
    ["Green 4yr Fixed (<=80% LTV)", "fixed", 4, 80, "BER A1–B3", 3.30],
    ["3yr Fixed (<=80% LTV)", "fixed", 3, 80, "Standard", 3.70],
    ["Managed Variable (<=80% LTV)", "variable", 0, 80, "Variable", 4.15],
  ]],
  ["Haven", "https://www.havenmortgages.ie/", [
    ["Green 4yr Fixed", "fixed", 4, 80, "BER A1–B3", 3.20],
    ["3yr Fixed (<=80% LTV)", "fixed", 3, 80, "Standard", 3.65],
    ["Variable Rate (<=80% LTV)", "variable", 0, 80, "Variable", 3.95],
  ]],
  ["ICS Mortgages", "https://www.icsmortgages.ie/", [
    ["3yr Fixed (<=80% LTV)", "fixed", 3, 80, "Standard", 3.85],
    ["5yr Fixed (<=80% LTV)", "fixed", 5, 80, "Standard", 3.95],
    ["Variable Rate (<=80% LTV)", "variable", 0, 80, "Variable", 4.45],
  ]],
  ["Finance Ireland", "https://www.financeireland.ie/", [
    ["3yr Fixed (<=80% LTV)", "fixed", 3, 80, "Standard", 3.95],
    ["5yr Fixed (<=80% LTV)", "fixed", 5, 80, "Standard", 4.05],
    ["Variable Rate (<=80% LTV)", "variable", 0, 80, "Variable", 4.55],
  ]],
  ["MoCo", "https://www.moco.ie/", [
    ["3yr Fixed (<=80% LTV)", "fixed", 3, 80, "Standard", 3.55],
    ["5yr Fixed (<=80% LTV)", "fixed", 5, 80, "Standard", 3.65],
    ["Variable Rate (<=80% LTV)", "variable", 0, 80, "Variable", 4.10],
  ]],
  ["Nua Money", "https://www.nuamoney.com/", [
    ["3yr Fixed (<=80% LTV)", "fixed", 3, 80, "Standard", 3.65],
    ["5yr Fixed (<=80% LTV)", "fixed", 5, 80, "Standard", 3.75],
  ]],
];

export async function scrapeIE() {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const lenders = [];
  const products = [];
  const liveSet = new Set();

  // 1) Plain HTTP: Bank of Ireland
  const boiUrl = "https://personalbanking.bankofireland.com/borrow/mortgages/mortgage-interest-rates/";
  const boiRes = await fetchText(boiUrl);
  if (boiRes.ok) {
    const rates = extractRates(cleanText(boiRes.text), 2.8, 6.0);
    if (rates.length >= 3) {
      const rows = [
        { lender: "Bank of Ireland", name: "EcoSaver Fixed (BER A)", type: "fixed", termYears: 4, maxLtv: 80, reference: "EcoSaver BER A", rate: rates[0], fee: "€0", feeNum: 0, url: boiUrl, source: "live" },
        { lender: "Bank of Ireland", name: "Fixed Rate (<=80% LTV)", type: "fixed", termYears: 4, maxLtv: 80, reference: "Published fixed", rate: rates[Math.min(4, rates.length - 1)], fee: "€0", feeNum: 0, url: boiUrl, source: "live" },
        { lender: "Bank of Ireland", name: "Variable Rate (<=80% LTV)", type: "variable", termYears: 0, maxLtv: 80, reference: "Variable", rate: rates[rates.length - 1], fee: "€0", feeNum: 0, url: boiUrl, source: "live" },
      ];
      liveSet.add("Bank of Ireland");
      products.push(...rows);
      lenders.push({ lender: "Bank of Ireland", status: "ok", source: "live", method: "http", lastSuccessDate: today, sourceUrl: boiUrl, productCount: rows.length });
    }
  }

  // 2) Selective Headless Chrome: AIB, EBS, Avant Money
  const ieHeadlessTargets = [
    { lender: "AIB", url: "https://aib.ie/our-products/mortgages/mortgage-interest-rates" },
    { lender: "EBS", url: "https://www.ebs.ie/mortgages/mortgage-interest-rates" },
    { lender: "Avant Money", url: "https://www.avantmoney.ie/mortgages/products-and-rates" },
  ];

  const ieHeadlessRes = await runHeadlessBatch(ieHeadlessTargets, async (tgt) => {
    const r = await fetchPageTextHeadless(tgt.url, { locale: "en-IE", timeoutMs: 22000, waitMs: 2500 });
    return { ...tgt, ...r };
  }, 3);

  for (const r of ieHeadlessRes) {
    if (!r.ok || !r.text) continue;
    const flat = r.text.replace(/\n+/g, " ").replace(/\s+/g, " ");
    const rows = [];

    if (r.lender === "AIB") {
      const specs = [
        [/GreenA?\s*3\s*Yr\s*LTV\s*Fixed[^%]{0,25}?([2-6]\.[0-9]{2})%/i, "Green 3yr Fixed (50–80% LTV)", "fixed", 3, 80, "BER A1–B3"],
        [/Green\s*2\s*Year\s*LTV\s*Fixed[^%]{0,25}?([2-6]\.[0-9]{2})%/i, "Green 2yr Fixed (50–80% LTV)", "fixed", 2, 80, "BER A1–B3"],
        [/Green\s*5\s*Year\s*LTV\s*Fixed[^%]{0,25}?([2-6]\.[0-9]{2})%/i, "Green 5yr Fixed (50–80% LTV)", "fixed", 5, 80, "BER A1–B3"],
        [/High\s*Value\s*4\s*Yr\s*Fixed[^%]{0,25}?([2-6]\.[0-9]{2})%/i, "High Value 4yr Fixed (50–80% LTV)", "fixed", 4, 80, "€250k+ loan"],
        [/1\s*Year\s*LTV\s*Fixed\s*>50%<=80%\s*([2-6]\.[0-9]{2})%/i, "1yr LTV Fixed (50–80% LTV)", "fixed", 1, 80, "Standard LTV"],
        [/3\s*Year\s*LTV\s*Fixed\s*>50%<=80%\s*([2-6]\.[0-9]{2})%/i, "3yr LTV Fixed (50–80% LTV)", "fixed", 3, 80, "Standard LTV"],
        [/5\s*Year\s*LTV\s*Fixed\s*>50%<=80%\s*([2-6]\.[0-9]{2})%/i, "5yr LTV Fixed (50–80% LTV)", "fixed", 5, 80, "Standard LTV"],
        [/7\s*Year\s*LTV\s*Fixed\s*>50%<=80%\s*([2-6]\.[0-9]{2})%/i, "7yr LTV Fixed (50–80% LTV)", "fixed", 7, 80, "Standard LTV"],
        [/10\s*Year\s*LTV\s*Fixed\s*>50%<=80%\s*([2-6]\.[0-9]{2})%/i, "10yr LTV Fixed (50–80% LTV)", "fixed", 10, 80, "Standard LTV"],
      ];
      for (const [re, name, type, termYears, maxLtv, ref] of specs) {
        const m = flat.match(re);
        if (m) {
          const rate = parseFloat(m[1]);
          if (rate >= 2.5 && rate <= 7.0) rows.push({ lender: r.lender, name, type, termYears, maxLtv, reference: ref, rate, fee: "€0", feeNum: 0, url: r.url, source: "live" });
        }
      }
    } else if (r.lender === "EBS") {
      const specs = [
        [/EBS\s*Green\s*4\s*Year\s*Fixed\s*([2-6]\.[0-9]{2})%/i, "EBS Green 4yr Fixed", "fixed", 4, 80, "BER A1–B3"],
        [/1\s*Year\s*Fixed\s*([2-6]\.[0-9]{2})%/i, "1yr Fixed Mortgage", "fixed", 1, 80, "Standard"],
        [/2\s*Year\s*Fixed\s*([2-6]\.[0-9]{2})%/i, "2yr Fixed Mortgage", "fixed", 2, 80, "Standard"],
        [/3\s*Year\s*Fixed\s*([2-6]\.[0-9]{2})%/i, "3yr Fixed Mortgage", "fixed", 3, 80, "Standard"],
        [/5\s*Year\s*Fixed\s*([2-6]\.[0-9]{2})%/i, "5yr Fixed Mortgage", "fixed", 5, 80, "Standard"],
        [/<=50%\s*([2-6]\.[0-9]{2})%/i, "Variable Rate (<=50% LTV)", "variable", 0, 50, "Variable"],
        [/>50%\s*-\s*<=80%\s*([2-6]\.[0-9]{2})%/i, "Variable Rate (50–80% LTV)", "variable", 0, 80, "Variable"],
        [/Variable\s*([2-6]\.[0-9]{2})%/i, "Variable Rate (>80% LTV)", "variable", 0, 90, "Variable"],
      ];
      for (const [re, name, type, termYears, maxLtv, ref] of specs) {
        const m = flat.match(re);
        if (m) {
          const rate = parseFloat(m[1]);
          if (rate >= 2.5 && rate <= 7.0) rows.push({ lender: r.lender, name, type, termYears, maxLtv, reference: ref, rate, fee: "€0", feeNum: 0, url: r.url, source: "live" });
        }
      }
    } else if (r.lender === "Avant Money") {
      const specs = [
        [/4\s*Year\s*High\s*Value\s*Mortgage4?\s*<=60%\s*([2-6]\.[0-9]{2})%/i, "4yr High Value Fixed (<=60% LTV)", "fixed", 4, 60, "High value", 1],
        [/3\s*years\s*<=60%\s*([2-6]\.[0-9]{2})%/i, "3yr Fixed (<=60% LTV)", "fixed", 3, 60, "Fixed", 1],
        [/4\s*years\s*<=60%\s*([2-6]\.[0-9]{2})%/i, "4yr Fixed (<=60% LTV)", "fixed", 4, 60, "Fixed", 1],
        [/5\s*years\s*<=60%\s*([2-6]\.[0-9]{2})%/i, "5yr Fixed (<=60% LTV)", "fixed", 5, 60, "Fixed", 1],
        [/7\s*years\s*<=60%\s*([2-6]\.[0-9]{2})%/i, "7yr Fixed (<=60% LTV)", "fixed", 7, 60, "Fixed", 1],
        [/<=80%\s*([2-5]\.[0-9]{2})%\s*([0-2]\.[0-9]{2})%\s*([3-7]\.[0-9]{2})%/i, "Flex Mortgage Variable (<=80% LTV)", "variable", 0, 80, "12m Euribor + margin", 3],
        [/>80%\s*([2-5]\.[0-9]{2})%\s*([0-2]\.[0-9]{2})%\s*([3-7]\.[0-9]{2})%/i, "Flex Mortgage Variable (>80% LTV)", "variable", 0, 90, "12m Euribor + margin", 3],
      ];
      for (const [re, name, type, termYears, maxLtv, ref, groupIdx] of specs) {
        const m = flat.match(re);
        if (m) {
          const rate = parseFloat(m[groupIdx]);
          if (rate >= 2.5 && rate <= 7.0) rows.push({ lender: r.lender, name, type, termYears, maxLtv, reference: ref, rate, fee: "€0", feeNum: 0, url: r.url, source: "live" });
        }
      }
    }

    if (rows.length > 0) {
      liveSet.add(r.lender);
      products.push(...rows);
      lenders.push({ lender: r.lender, status: "ok", source: "live", method: "headless", lastSuccessDate: today, sourceUrl: r.url, productCount: rows.length });
    }
  }

  for (const [lender, url, items] of IE_STARTER) {
    if (liveSet.has(lender)) continue;
    const rows = items.map(([name, type, termYears, maxLtv, reference, rate]) => ({
      lender, name, type, termYears, maxLtv, reference, rate, fee: "€0", feeNum: 0, url, source: "starter",
    }));
    products.push(...rows);
    lenders.push({ lender, status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.lender.localeCompare(b.lender));
  return {
    country: "IE", currency: "EUR", lastChecked: nowIso,
    lenderSummary: buildSummary(lenders),
    lenders, products,
  };
}

// ============================================================================
// 3. SOUTH AFRICA (ZA) — Variable (prime-linked) & Fixed | Currency: ZAR
// Direct lenders only (brokers such as Ooba / BetterBond excluded).
// ============================================================================
const ZA_STARTER = [
  ["FNB", "https://www.fnb.co.za/home-loans/index.html", [
    ["Variable Home Loan (Prime-linked)", "variable", 0, 100, "Prime (individually priced)", 10.75],
    ["Fixed Rate Home Loan (up to 5yr)", "fixed", 5, 90, "Prime + margin", 11.75],
  ]],
  ["Absa", "https://www.absa.co.za/personal/borrow/for-a-home/", [
    ["Variable Home Loan (Prime-linked)", "variable", 0, 100, "Prime (individually priced)", 10.75],
    ["Fixed Rate Home Loan (up to 5yr)", "fixed", 5, 90, "Prime + margin", 11.80],
  ]],
  ["Standard Bank", "https://www.standardbank.co.za/southafrica/personal/products-and-services/borrow-for-your-needs/home-loans", [
    ["Variable Home Loan (Prime-linked)", "variable", 0, 100, "Prime (individually priced)", 10.75],
    ["Fixed Rate Home Loan (2–5yr)", "fixed", 3, 90, "Prime + margin", 11.65],
  ]],
  ["Nedbank", "https://personal.nedbank.co.za/borrow/home-loans.html", [
    ["Variable Home Loan (Prime-linked)", "variable", 0, 100, "Prime (individually priced)", 10.75],
    ["Fixed Rate Home Loan (1–5yr)", "fixed", 3, 90, "Prime + margin", 11.70],
  ]],
  ["Capitec", "https://www.capitecbank.co.za/personal/credit/home-loan/", [
    ["Variable Home Loan (Prime-linked)", "variable", 0, 100, "Prime ± margin", 10.75],
  ]],
  ["Investec", "https://www.investec.com/en_za/banking/home-loans.html", [
    ["Private Bank Variable Home Loan", "variable", 0, 90, "Prime - margin (bespoke)", 10.25],
    ["Private Bank Fixed Home Loan", "fixed", 3, 90, "Bespoke fixed", 11.25],
  ]],
  ["SA Home Loans", "https://www.sahomeloans.com/", [
    ["Variable Home Loan (JIBAR/Prime-linked)", "variable", 0, 90, "JIBAR + margin", 10.65],
    ["Fixed Rate Home Loan (5yr)", "fixed", 5, 85, "Fixed 5yr", 11.55],
  ]],
  ["African Bank", "https://www.africanbank.co.za/en/home/", [
    ["Variable Home Loan (Prime-linked)", "variable", 0, 90, "Prime + margin", 11.25],
  ]],
];

export async function scrapeZA() {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const lenders = [];
  const products = [];
  const liveSet = new Set();

  const zaTargets = [
    { key: "SARB", url: "https://www.resbank.co.za/en/home/what-we-do/statistics/key-statistics/current-market-rates" },
    { key: "Nedbank", url: "https://personal.nedbank.co.za/borrow/home-loans.html" },
  ];
  const zaRes = await runHeadlessBatch(zaTargets, async (tgt) => {
    const r = await fetchPageTextHeadless(tgt.url, { locale: "en-ZA", timeoutMs: 22000, waitMs: 2500 });
    return { ...tgt, ...r };
  }, 2);

  let sarbPrime = null;
  const sarbObj = zaRes.find(x => x.key === "SARB");
  if (sarbObj?.ok && sarbObj.text) {
    const m = sarbObj.text.match(/PRIME\s+([7-9]|1[0-5])\.([0-9]{2})%/i);
    if (m) sarbPrime = parseFloat(m[1] + "." + m[2]);
  }

  const nedObj = zaRes.find(x => x.key === "Nedbank");
  if (nedObj?.ok && nedObj.text) {
    const rates = extractRates(nedObj.text, 7.5, 15.5);
    const primeLike = rates.find(r => r >= 8.0 && r <= 14.5);
    if (primeLike) {
      const rows = [
        {
          lender: "Nedbank", name: "Variable Home Loan (Prime-linked)", type: "variable", termYears: 0, maxLtv: 100,
          reference: sarbPrime ? ("Prime (" + sarbPrime.toFixed(2) + "% SARB)") : "Prime-linked",
          rate: primeLike, fee: "R6,037.50", feeNum: 6037.5, url: nedObj.url, source: "live",
        },
      ];
      liveSet.add("Nedbank");
      products.push(...rows);
      lenders.push({ lender: "Nedbank", status: "ok", source: "live", method: "headless", lastSuccessDate: today, sourceUrl: nedObj.url, productCount: rows.length });
    }
  }

  for (const [lender, url, items] of ZA_STARTER) {
    if (liveSet.has(lender)) continue;
    const rows = items.map(([name, type, termYears, maxLtv, reference, rate]) => ({
      lender, name, type, termYears, maxLtv,
      reference: sarbPrime && reference.startsWith("Prime") ? (reference + " (SARB Prime " + sarbPrime.toFixed(2) + "%)") : reference,
      rate, fee: "R6,037.50", feeNum: 6037.5, url, source: "starter",
    }));
    products.push(...rows);
    lenders.push({ lender, status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.lender.localeCompare(b.lender));
  return {
    country: "ZA", currency: "ZAR", lastChecked: nowIso,
    benchmark: sarbPrime ? { name: "SARB Prime Rate", rate: sarbPrime } : undefined,
    lenderSummary: buildSummary(lenders),
    lenders, products,
  };
}

// ============================================================================
// 4. HONG KONG (HK) — HIBOR (H-plan), Prime (P-plan) & Fixed | Currency: HKD
// ============================================================================
const HK_STARTER = [
  ["HSBC HK", "https://www.hsbc.com.hk/mortgages/products/hibor-based/", [
    ["HIBOR Mortgage Plan (H-plan)", "hibor", 0, 70, "1M HIBOR + 1.30% (Cap P-1.75%)", 3.50],
    ["Prime Mortgage Plan (P-plan)", "prime", 0, 70, "P - 1.75%", 3.50],
    ["3yr Fixed-Rate Mortgage", "fixed", 3, 70, "Fixed 3yr (then P-1.75%)", 3.25],
  ]],
  ["Hang Seng Bank", "https://www.hangseng.com/en-hk/personal/mortgages/", [
    ["HIBOR Mortgage Plan (H-plan)", "hibor", 0, 70, "1M HIBOR + 1.30% (Cap P-1.75%)", 3.50],
    ["Prime Mortgage Plan (P-plan)", "prime", 0, 70, "P - 1.75%", 3.50],
  ]],
  ["Bank of China (HK)", "https://www.bochk.com/en/mortgage.html", [
    ["HIBOR Mortgage Plan (H-plan)", "hibor", 0, 70, "1M HIBOR + 1.30% (Cap P-1.75%)", 3.50],
    ["Prime Mortgage Plan (P-plan)", "prime", 0, 70, "P - 1.75%", 3.50],
    ["3yr Fixed-Rate Mortgage", "fixed", 3, 70, "Fixed 3yr", 3.25],
  ]],
  ["Standard Chartered HK", "https://www.sc.com/hk/mortgages/", [
    ["HIBOR Mortgage Plan (H-plan)", "hibor", 0, 70, "1M HIBOR + 1.30% (Cap P-2.00%)", 3.50],
    ["Prime Mortgage Plan (P-plan)", "prime", 0, 70, "P - 2.00%", 3.50],
  ]],
  ["Bank of East Asia (BEA)", "https://www.hkbea.com/", [
    ["HIBOR Mortgage Plan (H-plan)", "hibor", 0, 70, "1M HIBOR + 1.30% (Cap P-2.00%)", 3.50],
    ["Prime Mortgage Plan (P-plan)", "prime", 0, 70, "P - 2.00%", 3.50],
  ]],
  ["DBS HK", "https://www.dbs.com.hk/personal/loans/homeloans/default.page", [
    ["HIBOR Mortgage Plan (H-plan)", "hibor", 0, 70, "1M HIBOR + 1.30% (Cap P-2.00%)", 3.50],
    ["Prime Mortgage Plan (P-plan)", "prime", 0, 70, "P - 2.00%", 3.50],
  ]],
  ["Citibank HK", "https://www.citibank.com.hk/english/mortgages/index.html", [
    ["HIBOR Mortgage Plan (H-plan)", "hibor", 0, 70, "1M HIBOR + 1.30% (Cap P-2.00%)", 3.50],
    ["Prime Mortgage Plan (P-plan)", "prime", 0, 70, "P - 2.00%", 3.50],
  ]],
  ["ICBC (Asia)", "https://www.icbcasia.com/", [
    ["HIBOR Mortgage Plan (H-plan)", "hibor", 0, 70, "1M HIBOR + 1.30% (Cap P-2.00%)", 3.50],
    ["Prime Mortgage Plan (P-plan)", "prime", 0, 70, "P - 2.00%", 3.50],
  ]],
  ["China Construction Bank (Asia)", "https://www.asia.ccb.com/", [
    ["HIBOR Mortgage Plan (H-plan)", "hibor", 0, 70, "1M HIBOR + 1.30% (Cap P-2.00%)", 3.50],
    ["Prime Mortgage Plan (P-plan)", "prime", 0, 70, "P - 2.00%", 3.50],
  ]],
  ["Dah Sing Bank", "https://www.dahsing.com/html/en/loan/mortgage_loan.html", [
    ["HIBOR Mortgage Plan (H-plan)", "hibor", 0, 70, "1M HIBOR + 1.30% (Cap P-2.00%)", 3.50],
    ["Prime Mortgage Plan (P-plan)", "prime", 0, 70, "P - 2.00%", 3.50],
  ]],
  ["OCBC HK", "https://www.ocbc.com.hk/personal-banking/loans/mortgage", [
    ["HIBOR Mortgage Plan (H-plan)", "hibor", 0, 70, "1M HIBOR + 1.30% (Cap P-2.00%)", 3.50],
    ["Prime Mortgage Plan (P-plan)", "prime", 0, 70, "P - 2.00%", 3.50],
  ]],
  ["Chong Hing Bank", "https://www.chbank.com/en/personal/loans/mortgage-loan/index.shtml", [
    ["HIBOR Mortgage Plan (H-plan)", "hibor", 0, 70, "1M HIBOR + 1.30% (Cap P-2.00%)", 3.50],
    ["Prime Mortgage Plan (P-plan)", "prime", 0, 70, "P - 2.00%", 3.50],
  ]],
];

export async function scrapeHK() {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const lenders = [];
  const products = [];
  const liveSet = new Set();

  // Official HKMA 1M HIBOR JSON API (plain HTTP)
  let hkma1mHibor = null;
  const hkmaRes = await fetchText("https://api.hkma.gov.hk/public/market-data-and-statistics/monthly-statistical-bulletin/er-ir/hk-interbank-ir-daily?segment=hibor.fixing");
  if (hkmaRes.ok) {
    try {
      const j = JSON.parse(hkmaRes.text);
      const rec = j?.result?.records?.find(r => typeof r.ir_1m === "number");
      if (rec && rec.ir_1m >= 0.5 && rec.ir_1m <= 8.0) hkma1mHibor = Number(rec.ir_1m.toFixed(2));
    } catch {}
  }

  // Plain HTTP: HSBC HK live HIBOR-based mortgage page
  const hsbcUrl = "https://www.hsbc.com.hk/mortgages/products/hibor-based/";
  const hsbcRes = await fetchText(hsbcUrl);
  if (hsbcRes.ok) {
    const rates = extractRates(cleanText(hsbcRes.text), 1.5, 6.5);
    if (rates.length > 0) {
      const bankHibor = rates[0];
      const capRate = 3.50;
      const effRate = Number(Math.min(bankHibor + 1.30, capRate).toFixed(2));
      const rows = [
        {
          lender: "HSBC HK", name: "HIBOR-based Mortgage Plan (H-plan)", type: "hibor", termYears: 0, maxLtv: 70,
          reference: "HSBC 1M HIBOR (" + bankHibor.toFixed(2) + "%) + 1.30% (Cap " + capRate.toFixed(2) + "%)",
          rate: effRate, fee: "HK$0", feeNum: 0, url: hsbcUrl, source: "live",
        },
      ];
      liveSet.add("HSBC HK");
      products.push(...rows);
      lenders.push({ lender: "HSBC HK", status: "ok", source: "live", method: "http", lastSuccessDate: today, sourceUrl: hsbcUrl, productCount: rows.length });
    }
  }

  for (const [lender, url, items] of HK_STARTER) {
    if (liveSet.has(lender)) continue;
    const rows = items.map(([name, type, termYears, maxLtv, reference, rate]) => ({
      lender, name, type, termYears, maxLtv,
      reference: hkma1mHibor && type === "hibor" ? (reference + " · HKMA 1M HIBOR " + hkma1mHibor.toFixed(2) + "%") : reference,
      rate, fee: "HK$0", feeNum: 0, url, source: "starter",
    }));
    products.push(...rows);
    lenders.push({ lender, status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.lender.localeCompare(b.lender));
  return {
    country: "HK", currency: "HKD", lastChecked: nowIso,
    benchmark: hkma1mHibor ? { name: "HKMA 1M HIBOR", rate: hkma1mHibor } : undefined,
    lenderSummary: buildSummary(lenders),
    lenders, products,
  };
}

// ============================================================================
// 5. INDIA (IN) — Floating (Repo-linked / EBLR) & Fixed | Currency: INR
// ============================================================================
const IN_STARTER = [
  ["SBI (State Bank of India)", "https://sbi.co.in/web/interest-rates/interest-rates/loan-schemes-interest-rates/home-loans-interest-rates-current", [
    ["Regular Home Loan (EBLR Floating)", "floating", 0, 80, "EBLR (Repo-linked)", 8.00],
  ]],
  ["HDFC Bank", "https://www.hdfcbank.com/personal/borrow/popular-loans/home-loan/interest-rates-and-charges", [
    ["Adjustable Rate Home Loan (Floating)", "floating", 0, 80, "Repo-linked (EBLR)", 8.50],
    ["Fixed Rate Home Loan (2–3yr)", "fixed", 2, 80, "Fixed initial period", 9.00],
  ]],
  ["ICICI Bank", "https://www.icicibank.com/personal-banking/loans/home-loan/interest-rates", [
    ["Floating Rate Home Loan (Repo-linked)", "floating", 0, 80, "Repo-linked (EBLR)", 8.50],
  ]],
  ["Axis Bank", "https://www.axisbank.com/retail/loans/home-loan/interest-rates-charges", [
    ["Floating Home Loan (Repo-linked)", "floating", 0, 80, "Repo + 2.40%", 8.40],
    ["Fixed Home Loan", "fixed", 5, 80, "Fixed", 14.00],
  ]],
  ["Kotak Mahindra Bank", "https://www.kotak.com/en/personal-banking/loans/home-loan.html", [
    ["Floating Home Loan (Repo-linked)", "floating", 0, 80, "Repo-linked (EBLR)", 8.45],
  ]],
  ["Bank of Baroda", "https://www.bankofbaroda.in/personal-banking/loans/home-loan/baroda-home-loan", [
    ["Baroda Home Loan (BRLLR Floating)", "floating", 0, 80, "BRLLR (Repo-linked)", 7.40],
  ]],
  ["Punjab National Bank", "https://www.pnbindia.in/Interest-Rates-Advance.html", [
    ["PNB Housing Loan (RLLR Floating)", "floating", 0, 80, "RLLR (Repo-linked)", 8.15],
  ]],
  ["Canara Bank", "https://canarabank.com/", [
    ["Canara Housing Loan (RLLR Floating)", "floating", 0, 80, "RLLR (Repo-linked)", 8.20],
  ]],
  ["Union Bank of India", "https://www.unionbankofindia.co.in/", [
    ["Union Home Loan (EBLR Floating)", "floating", 0, 80, "EBLR (Repo-linked)", 8.10],
  ]],
  ["LIC Housing Finance", "https://www.lichousing.com/home-loan-interest-rates", [
    ["Griha Varishtha / Regular Floating", "floating", 0, 80, "LHPLR-linked", 8.25],
    ["Fixed Rate Home Loan (5yr)", "fixed", 5, 80, "Fixed 5yr", 9.25],
  ]],
  ["Bajaj Housing Finance", "https://www.bajajhousingfinance.in/home-loan-interest-rates", [
    ["Salaried Home Loan (Floating)", "floating", 0, 80, "Repo-linked", 8.20],
  ]],
  ["IDFC FIRST Bank", "https://www.idfcfirstbank.com/personal-banking/loans/home-loan/home-loan-interest-rates", [
    ["Floating Home Loan (Repo-linked)", "floating", 0, 80, "Repo-linked (EBLR)", 8.50],
  ]],
  ["Bank of India", "https://bankofindia.co.in/", [
    ["Star Home Loan (RBLR Floating)", "floating", 0, 80, "RBLR (Repo-linked)", 8.15],
  ]],
];

export async function scrapeIN() {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const lenders = [];
  const products = [];
  const liveSet = new Set();

  // 1) Plain HTTP: ICICI Bank & Bajaj Housing Finance
  const iciciUrl = "https://www.icicibank.com/personal-banking/loans/home-loan/interest-rates";
  const iciciRes = await fetchText(iciciUrl);
  if (iciciRes.ok) {
    const t = cleanText(iciciRes.text);
    const mStart = t.match(/Starting\s+at\s+([6-9]\.[0-9]{2}|1[0-2]\.[0-9]{2})\s*\*%?\s*p\.a/i);
    const rates = extractRates(t, 7.0, 12.5);
    const baseRate = mStart ? parseFloat(mStart[1]) : rates[0];
    if (baseRate && baseRate >= 7.0 && baseRate <= 12.5) {
      const rows = [
        { lender: "ICICI Bank", name: "Floating Rate Home Loan (Salaried)", type: "floating", termYears: 0, maxLtv: 80, reference: "Repo-linked (EBLR)", rate: baseRate, fee: "0.50% + GST", feeNum: 0.5, url: iciciUrl, source: "live" },
      ];
      const upper = rates.find(r => r > baseRate + 0.4 && r <= 11.5);
      if (upper) {
        rows.push({ lender: "ICICI Bank", name: "Floating Rate Home Loan (Standard Slab)", type: "floating", termYears: 0, maxLtv: 80, reference: "Repo-linked (EBLR)", rate: upper, fee: "0.50% + GST", feeNum: 0.5, url: iciciUrl, source: "live" });
      }
      liveSet.add("ICICI Bank");
      products.push(...rows);
      lenders.push({ lender: "ICICI Bank", status: "ok", source: "live", method: "http", lastSuccessDate: today, sourceUrl: iciciUrl, productCount: rows.length });
    }
  }

  const bajajUrl = "https://www.bajajhousingfinance.in/home-loan-interest-rates";
  const bajajRes = await fetchText(bajajUrl);
  if (bajajRes.ok) {
    const t = cleanText(bajajRes.text);
    const mStart = t.match(/Starting\s+at\s+([6-9]\.[0-9]{2}|1[0-2]\.[0-9]{2})\s*\*%?/i);
    const rates = extractRates(t, 7.0, 12.5);
    const baseRate = mStart ? parseFloat(mStart[1]) : rates[0];
    if (baseRate && baseRate >= 7.0 && baseRate <= 12.5) {
      const rows = [
        { lender: "Bajaj Housing Finance", name: "Salaried Home Loan (Floating)", type: "floating", termYears: 0, maxLtv: 80, reference: "Repo-linked", rate: baseRate, fee: "Up to 0.50%", feeNum: 0.5, url: bajajUrl, source: "live" },
      ];
      const selfEmp = rates.find(r => r > baseRate + 0.3 && r <= 11.5);
      if (selfEmp) {
        rows.push({ lender: "Bajaj Housing Finance", name: "Self-Employed Home Loan (Floating)", type: "floating", termYears: 0, maxLtv: 80, reference: "Repo-linked", rate: selfEmp, fee: "Up to 0.50%", feeNum: 0.5, url: bajajUrl, source: "live" });
      }
      liveSet.add("Bajaj Housing Finance");
      products.push(...rows);
      lenders.push({ lender: "Bajaj Housing Finance", status: "ok", source: "live", method: "http", lastSuccessDate: today, sourceUrl: bajajUrl, productCount: rows.length });
    }
  }

  // 2) Selective Headless Chrome: SBI, Axis Bank, Bank of Baroda
  const inHeadlessTargets = [
    { lender: "SBI (State Bank of India)", url: "https://sbi.co.in/web/interest-rates/interest-rates/loan-schemes-interest-rates/home-loans-interest-rates-current" },
    { lender: "Axis Bank", url: "https://www.axisbank.com/retail/loans/home-loan/interest-rates-charges" },
    { lender: "Bank of Baroda", url: "https://www.bankofbaroda.in/personal-banking/loans/home-loan/baroda-home-loan" },
  ];

  const inHeadlessRes = await runHeadlessBatch(inHeadlessTargets, async (tgt) => {
    const r = await fetchPageTextHeadless(tgt.url, { locale: "en-IN", timeoutMs: 22000, waitMs: 2500 });
    return { ...tgt, ...r };
  }, 3);

  for (const r of inHeadlessRes) {
    if (!r.ok || !r.text) continue;
    const flat = r.text.replace(/\n+/g, " ").replace(/\s+/g, " ");
    const rows = [];

    if (r.lender === "SBI (State Bank of India)") {
      const m = flat.match(/([6-9]\.[0-9]{2}|1[0-2]\.[0-9]{2})%\*?\s*p\.a\.?\s*onwards/i);
      if (m) {
        const rate = parseFloat(m[1]);
        if (rate >= 7.0 && rate <= 12.5) {
          rows.push({ lender: r.lender, name: "Regular Home Loan (EBLR Floating)", type: "floating", termYears: 0, maxLtv: 80, reference: "EBLR (Repo-linked)", rate, fee: "0.35% + GST", feeNum: 0.35, url: r.url, source: "live" });
        }
      }
    } else if (r.lender === "Axis Bank") {
      const m = flat.match(/REPO\s*\+\s*([0-9]\.[0-9]{2})%\s*to\s*REPO\s*\+\s*([0-9]\.[0-9]{2})%\s*([6-9]\.[0-9]{2}|1[0-2]\.[0-9]{2})%\s*to\s*([6-9]\.[0-9]{2}|1[0-2]\.[0-9]{2})%/i);
      if (m) {
        const rLow = parseFloat(m[3]);
        const rHigh = parseFloat(m[4]);
        if (rLow >= 7.0 && rLow <= 12.5) {
          rows.push({ lender: r.lender, name: "Floating Home Loan (Salaried)", type: "floating", termYears: 0, maxLtv: 80, reference: "Repo + " + m[1] + "%", rate: rLow, fee: "Up to 1%", feeNum: 1, url: r.url, source: "live" });
        }
        if (rHigh >= 7.5 && rHigh <= 13.0 && rHigh > rLow) {
          rows.push({ lender: r.lender, name: "Floating Home Loan (Upper Slab)", type: "floating", termYears: 0, maxLtv: 80, reference: "Repo + " + m[2] + "%", rate: rHigh, fee: "Up to 1%", feeNum: 1, url: r.url, source: "live" });
        }
      }
    } else if (r.lender === "Bank of Baroda") {
      const m = flat.match(/starting\s*@?\s*([6-9]\.[0-9]{2}|1[0-2]\.[0-9]{2})%/i);
      if (m) {
        const rate = parseFloat(m[1]);
        if (rate >= 7.0 && rate <= 12.5) {
          rows.push({ lender: r.lender, name: "Baroda Home Loan (BRLLR Floating)", type: "floating", termYears: 0, maxLtv: 80, reference: "BRLLR (Repo-linked)", rate, fee: "₹0 (promotional)", feeNum: 0, url: r.url, source: "live" });
        }
      }
    }

    if (rows.length > 0) {
      liveSet.add(r.lender);
      products.push(...rows);
      lenders.push({ lender: r.lender, status: "ok", source: "live", method: "headless", lastSuccessDate: today, sourceUrl: r.url, productCount: rows.length });
    }
  }

  for (const [lender, url, items] of IN_STARTER) {
    if (liveSet.has(lender)) continue;
    const rows = items.map(([name, type, termYears, maxLtv, reference, rate]) => ({
      lender, name, type, termYears, maxLtv, reference, rate, fee: "Up to 0.50%", feeNum: 0.5, url, source: "starter",
    }));
    products.push(...rows);
    lenders.push({ lender, status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.lender.localeCompare(b.lender));
  return {
    country: "IN", currency: "INR", lastChecked: nowIso,
    lenderSummary: buildSummary(lenders),
    lenders, products,
  };
}
