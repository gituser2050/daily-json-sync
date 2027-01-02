// Israel (IL) — Residential Mortgage Scraper (HTTP + Starter)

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
  ["Mizrahi-Tefahot Bank", "https://www.mizrahi-tefahot.co.il/en/mortgages/", [
    ["Fixed Unlinked Mortgage (Kalatz)", "fixed", 20, 75, "Fixed non-CPI-linked", 5.05],
    ["Variable Prime-Linked Mortgage", "variable", 0, 75, "Bank of Israel Prime - 0.50%", 5.25],
    ["CPI-Linked Fixed Mortgage (Katz)", "fixed", 20, 75, "CPI + fixed rate", 3.45],
  ]],
  ["Bank Leumi", "https://www.leumi.co.il/en/home/mortgages", [
    ["Fixed Unlinked Mortgage (Kalatz)", "fixed", 20, 75, "Fixed non-CPI-linked", 5.00],
    ["Variable Prime-Linked Mortgage", "variable", 0, 75, "Bank of Israel Prime - 0.50%", 5.25],
  ]],
  ["Bank Hapoalim", "https://www.bankhapoalim.co.il/he/mortgage", [
    ["Fixed Unlinked Mortgage (Kalatz)", "fixed", 20, 75, "Fixed non-CPI-linked", 5.05],
    ["Variable Prime-Linked Mortgage", "variable", 0, 75, "Bank of Israel Prime - 0.50%", 5.25],
  ]],
  ["Israel Discount Bank", "https://www.discountbank.co.il/DB/private/mortgage", [
    ["Fixed Unlinked Mortgage (Kalatz)", "fixed", 20, 75, "Fixed non-CPI-linked", 5.10],
    ["Variable Prime-Linked Mortgage", "variable", 0, 75, "Bank of Israel Prime - 0.45%", 5.30],
  ]],
  ["First International Bank of Israel (FIBI)", "https://www.fibi.co.il/wps/portal/FibiMenu/Marketing/Private/Mortgage", [
    ["Fixed Unlinked Mortgage (Kalatz)", "fixed", 20, 75, "Fixed non-CPI-linked", 5.00],
    ["Variable Prime-Linked Mortgage", "variable", 0, 75, "Bank of Israel Prime - 0.50%", 5.25],
  ]],
  ["Mercantile Discount Bank", "https://www.mercantile.co.il/private/mortgage/", [
    ["Fixed Unlinked Mortgage (Kalatz)", "fixed", 20, 75, "Fixed non-CPI-linked", 5.15],
  ]],
  ["Bank of Jerusalem", "https://www.bankjerusalem.co.il/mortgage", [
    ["Fixed Unlinked Mortgage (Kalatz)", "fixed", 20, 75, "Fixed non-CPI-linked", 5.25],
  ]],
];

export async function scrape() {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const lenders = [];
  const products = [];

  // Live HTTP: Bank Yahav (publishes reference rate on homepage)
  const yahavUrl = "https://www.bank-yahav.co.il/";
  const yRes = await fetchText(yahavUrl, { "Accept-Language": "he-IL,he;q=0.9,en;q=0.8" });
  const yRates = yRes.ok ? extractRates(cleanText(yRes.text), 2.5, 8.5) : [];
  if (yRates.length > 0) {
    const r0 = yRates[0];
    const rows = [
      { lender: "Bank Yahav", name: "Housing / Prime Reference Rate (Published)", type: "variable", termYears: 0, maxLtv: 75, rate: r0, benchmark: "Published Bank Yahav reference rate", fee: "ILS 360", feeNum: 360, url: yahavUrl, source: "live", method: "http" },
    ];
    products.push(...rows);
    lenders.push({ lender: "Bank Yahav", status: "ok", source: "live", method: "http", lastSuccessDate: today, sourceUrl: yahavUrl, productCount: rows.length });
  } else {
    const rows = [
      { lender: "Bank Yahav", name: "Variable Prime-Linked Mortgage", type: "variable", termYears: 0, maxLtv: 75, rate: 5.25, benchmark: "Bank of Israel Prime - 0.50%", fee: "ILS 360", feeNum: 360, url: yahavUrl, source: "starter", method: "starter" },
    ];
    products.push(...rows);
    lenders.push({ lender: "Bank Yahav", status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: yahavUrl, productCount: rows.length });
  }

  for (const [lender, url, items] of STARTER) {
    const rows = items.map(([name, type, termYears, maxLtv, benchmark, rate]) => ({
      lender, name, type, termYears, maxLtv, rate, benchmark, fee: "ILS 360", feeNum: 360, url, source: "starter", method: "starter",
    }));
    products.push(...rows);
    lenders.push({ lender, status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.lender.localeCompare(b.lender));
  return { country: "IL", currency: "ILS", lastChecked: nowIso, ...buildSummary(lenders), lenders, products };
}
