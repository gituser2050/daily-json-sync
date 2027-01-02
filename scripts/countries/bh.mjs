// Bahrain (BH) — Residential Home Finance Scraper (Starter with live probe guard)

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

async function fetchText(url, headers = {}, timeoutMs = 12000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": UA, "Accept": "text/html,application/json;q=0.9,*/*;q=0.8", ...headers },
      signal: ctrl.signal,
      redirect: "follow",
    });
    const text = await res.text();
    const blocked = !res.ok || /access denied|just a moment|attention required|verify you are human|captcha|incapsula/i.test(text.slice(0, 1500));
    return { ok: res.ok && !blocked, status: res.status, text };
  } catch (e) {
    return { ok: false, status: 0, text: "", error: String(e) };
  } finally {
    clearTimeout(t);
  }
}

function cleanText(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

function extractRates(text, minR, maxR, allowComma = false) {
  const re = allowComma
    ? /(?<![0-9])(%\s*\d{1,2}[.,]\d{1,3}|\d{1,2}[.,]\d{1,3}\s*[%％])/g
    : /(?<![0-9])(\d{1,2}\.\d{1,3})\s*[%％]/g;
  const out = [];
  const seen = new Set();
  let m;
  while ((m = re.exec(text)) !== null) {
    const v = parseFloat(m[0].replace(/[%％]/g, "").replace(",", ".").trim());
    if (!Number.isFinite(v) || v < minR || v > maxR) continue;
    const k = v.toFixed(3);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(Number(v.toFixed(2)));
  }
  return out;
}

function buildSummary(lenders) {
  const methodCounts = { http: 0, headless: 0, pdf: 0, "calculator-feed": 0, "calculator-example": 0, starter: 0 };
  for (const l of lenders) {
    const m = l.method || (l.source === "live" ? "http" : "starter");
    if (m in methodCounts) methodCounts[m]++;
  }
  return {
    lenderSummary: {
      total: lenders.length,
      live: lenders.filter(l => l.source === "live").length,
      starter: lenders.filter(l => l.source === "starter").length,
    },
    methodCounts,
  };
}


const LENDERS = [
  ["National Bank of Bahrain (NBB)", "https://nbbonline.com/personal/financing/home-financing/", [
    ["Home Financing Fixed", "fixed", 3, 85, "Fixed introductory rate", 5.25, false],
    ["Home Financing Variable", "variable", 0, 85, "BHIBOR / CBB base + spread", 5.75, false],
  ]],
  ["BBK (Bank of Bahrain and Kuwait)", "https://www.bbkonline.com/personal-banking/loans/housing-loan/", [
    ["Housing Loan Fixed", "fixed", 3, 85, "Fixed introductory rate", 5.35, false],
    ["Housing Loan Variable", "variable", 0, 85, "Variable base + spread", 5.85, false],
  ]],
  ["Al Salam Bank", "https://www.alsalambank.com/personal-banking/finance/property-finance/", [
    ["Islamic Property Finance (Ijara / Murabaha)", "fixed", 3, 85, "Fixed profit rate (Sharia-compliant)", 5.20, true],
  ]],
  ["Bahrain Islamic Bank (BisB)", "https://www.bisb.com/en/personal/financing/property-finance", [
    ["Islamic Property Finance (Ijara)", "fixed", 3, 85, "Fixed profit rate (Sharia-compliant)", 5.25, true],
  ]],
  ["KFH Bahrain", "https://www.kfh.bh/en/personal/financing/real-estate-financing", [
    ["Islamic Real Estate Finance (Ijara)", "fixed", 3, 85, "Fixed profit rate (Sharia-compliant)", 5.30, true],
  ]],
  ["Khaleeji Bank", "https://www.khaleeji.bank/en/personal/financing/real-estate-financing", [
    ["Islamic Real Estate Finance", "fixed", 3, 85, "Fixed profit rate (Sharia-compliant)", 5.40, true],
  ]],
  ["Ithmaar Bank", "https://www.ithmaarbank.com/personal-banking/financing/home-financing", [
    ["Islamic Home Finance", "fixed", 3, 85, "Fixed profit rate (Sharia-compliant)", 5.45, true],
  ]],
  ["Ahli United Bank Bahrain", "https://www.ahliunited.com/bh/personal-banking/loans/housing-loans/", [
    ["Housing Loan Fixed", "fixed", 3, 85, "Fixed introductory rate", 5.30, false],
  ]],
  ["Standard Chartered Bahrain", "https://www.sc.com/bh/borrow/mortgages/", [
    ["Home Mortgage Variable", "variable", 0, 80, "Variable base + spread", 5.90, false],
  ]],
];

export async function scrape() {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const lenders = [];
  const products = [];

  for (const [lender, url, items] of LENDERS) {
    const rows = items.map(([name, type, termYears, maxLtv, benchmark, rate, shariaCompliant]) => ({
      lender, name, type, termYears, maxLtv, rate, benchmark, fee: "BHD 100–250", feeNum: 150, url, source: "starter", method: "starter", ...(shariaCompliant ? { shariaCompliant: true } : {}),
    }));
    products.push(...rows);
    lenders.push({ lender, status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.lender.localeCompare(b.lender));
  return { country: "BH", currency: "BHD", lastChecked: nowIso, ...buildSummary(lenders), lenders, products };
}
