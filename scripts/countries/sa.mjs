// Saudi Arabia (SA) — Residential Home Finance Scraper (Islamic Murabaha & Ijara)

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


const STARTER = [
  ["Saudi National Bank (SNB)", "https://www.alahli.com/en-us/personal-banking/finance/real-estate-finance", [
    ["Fixed Islamic Home Finance (Murabaha)", "fixed", 5, 90, "Fixed profit rate (Sharia-compliant)", 4.49, 4.95, true],
    ["Variable Islamic Home Finance (Ijara)", "variable", 0, 90, "3M SAIBOR + spread (Ijara)", 5.65, 6.10, true],
  ]],
  ["Riyad Bank", "https://www.riyadbank.com/en/personal-banking/finance/home-finance", [
    ["Fixed Islamic Home Finance (Murabaha)", "fixed", 5, 90, "Fixed profit rate (Murabaha)", 4.55, 5.05, true],
    ["Variable Islamic Home Finance (Ijara)", "variable", 0, 90, "3M SAIBOR + spread (Ijara)", 5.75, 6.20, true],
  ]],
  ["Saudi Awwal Bank (SAB)", "https://www.sab.com/en/personal/prices-of-financing-and-savings-products/", [
    ["Fixed Islamic Home Finance (Murabaha)", "fixed", 5, 90, "Fixed profit rate (Murabaha)", 4.60, 5.10, true],
    ["Variable Islamic Home Finance (Ijara)", "variable", 0, 90, "3M SAIBOR + spread (Ijara)", 5.80, 6.25, true],
  ]],
  ["Alinma Bank", "https://www.alinma.com/en/personal/financing/real-estate-financing", [
    ["Fixed Islamic Home Finance (Murabaha)", "fixed", 5, 90, "Fixed profit rate (Murabaha)", 4.59, 5.08, true],
    ["Variable Islamic Home Finance (Ijara)", "variable", 0, 90, "3M SAIBOR + spread (Ijara)", 5.70, 6.15, true],
  ]],
  ["Arab National Bank (ANB)", "https://anb.com.sa/web/anb/personal-banking/financing/home-finance", [
    ["Fixed Islamic Home Finance (Murabaha)", "fixed", 5, 90, "Fixed profit rate (Murabaha)", 4.65, 5.15, true],
    ["Variable Islamic Home Finance (Ijara)", "variable", 0, 90, "3M SAIBOR + spread (Ijara)", 5.85, 6.30, true],
  ]],
  ["Bank AlBilad", "https://www.bankalbilad.com/en/personal/financing/real-estate-financing/Pages/home.aspx", [
    ["Fixed Islamic Home Finance (Murabaha)", "fixed", 5, 90, "Fixed profit rate (Murabaha)", 4.55, 5.05, true],
    ["Variable Islamic Home Finance (Ijara)", "variable", 0, 90, "3M SAIBOR + spread (Ijara)", 5.75, 6.20, true],
  ]],
  ["Bank AlJazira", "https://www.bankaljazira.com/en-us/Personal-Banking/Finance/Real-Estate-Finance", [
    ["Fixed Islamic Home Finance (Murabaha)", "fixed", 5, 90, "Fixed profit rate (Murabaha)", 4.70, 5.20, true],
  ]],
  ["Banque Saudi Fransi (BSF)", "https://www.bsf.sa/en/personal/financing/home-finance", [
    ["Fixed Islamic Home Finance (Murabaha)", "fixed", 5, 90, "Fixed profit rate (Murabaha)", 4.65, 5.15, true],
  ]],
  ["Saudi Investment Bank (SAIB)", "https://www.saib.com.sa/en/personal/financing/home-finance", [
    ["Fixed Islamic Home Finance (Murabaha)", "fixed", 5, 90, "Fixed profit rate (Murabaha)", 4.75, 5.25, true],
  ]],
  ["Dar Al Tamleek", "https://www.daraltamleek.com/en/", [
    ["Islamic Home Finance (Murabaha)", "fixed", 5, 90, "Fixed profit rate (Non-bank HFC)", 5.15, 5.65, true],
  ]],
  ["Bidaya Finance", "https://www.bidaya.com.sa/en/home-finance", [
    ["Islamic Home Finance (Ijara)", "fixed", 5, 90, "Fixed profit rate (Non-bank HFC)", 5.10, 5.60, true],
  ]],
];

export async function scrape() {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const lenders = [];
  const products = [];

  // Live HTTP: Al Rajhi Bank
  const arUrl = "https://www.alrajhibank.com.sa/en/personal/finance/real-estate-finance";
  const arRes = await fetchText(arUrl);
  let arRate = null;
  if (arRes.ok) {
    const txt = cleanText(arRes.text);
    const m = txt.match(/Annual Profit Rate[^0-9]{0,30}(\d{1,2}\.\d{1,2})\s*%/i);
    if (m) {
      const v = parseFloat(m[1]);
      if (v >= 3.0 && v <= 9.5) arRate = v;
    }
    if (!arRate) {
      const rates = extractRates(txt, 3.0, 9.5);
      if (rates.length > 0) arRate = rates[0];
    }
  }
  if (arRate) {
    const rows = [
      { lender: "Al Rajhi Bank", name: "Islamic Real Estate Finance (Murabaha / Off-Plan)", type: "fixed", termYears: 5, maxLtv: 90, rate: arRate, apr: Number((arRate + 0.35).toFixed(2)), benchmark: "Fixed profit rate (Sharia-compliant)", fee: "1% (max SAR 5,000)", feeNum: 5000, url: arUrl, source: "live", method: "http", shariaCompliant: true },
    ];
    products.push(...rows);
    lenders.push({ lender: "Al Rajhi Bank", status: "ok", source: "live", method: "http", lastSuccessDate: today, sourceUrl: arUrl, productCount: rows.length });
  } else {
    const rows = [
      { lender: "Al Rajhi Bank", name: "Fixed Islamic Home Finance (Murabaha)", type: "fixed", termYears: 5, maxLtv: 90, rate: 4.45, apr: 4.90, benchmark: "Fixed profit rate (Sharia-compliant)", fee: "1% (max SAR 5,000)", feeNum: 5000, url: arUrl, source: "starter", method: "starter", shariaCompliant: true },
    ];
    products.push(...rows);
    lenders.push({ lender: "Al Rajhi Bank", status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: arUrl, productCount: rows.length });
  }

  for (const [lender, url, items] of STARTER) {
    const rows = items.map(([name, type, termYears, maxLtv, benchmark, rate, apr, shariaCompliant]) => ({
      lender, name, type, termYears, maxLtv, rate, apr, benchmark, fee: "1% (max SAR 5,000)", feeNum: 5000, url, source: "starter", method: "starter", shariaCompliant,
    }));
    products.push(...rows);
    lenders.push({ lender, status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.lender.localeCompare(b.lender));
  return { country: "SA", currency: "SAR", lastChecked: nowIso, ...buildSummary(lenders), lenders, products };
}
