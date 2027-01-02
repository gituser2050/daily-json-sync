// Kuwait (KW) — Residential Housing Finance Scraper (HTTP + Starter)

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
  ["Kuwait Finance House (KFH)", "https://www.kfh.com/en/home/Personal/Financing/Housing-Finance.html", [
    ["Islamic Housing Finance (Murabaha)", "fixed", 5, 80, "CBK Discount Rate + capped profit margin", 6.00, true],
  ]],
  ["Boubyan Bank", "https://boubyan.bankboubyan.com/en/personal/financing/housing-finance/", [
    ["Islamic Housing Finance (Murabaha)", "fixed", 5, 80, "CBK Discount Rate + capped profit margin", 6.00, true],
  ]],
  ["Gulf Bank", "https://www.e-gulfbank.com/en/personal/loans/housing-loan", [
    ["Housing Loan", "variable", 0, 80, "CBK Discount Rate + up to 2.5%", 6.50, false],
  ]],
  ["Burgan Bank", "https://www.burgan.com/en/personal/loans/housing-loan", [
    ["Housing Loan", "variable", 0, 80, "CBK Discount Rate + up to 2.5%", 6.50, false],
  ]],
  ["Commercial Bank of Kuwait (Al-Tijari)", "https://www.cbk.com/Personal/Loans/Housing-Loan", [
    ["Housing Loan", "variable", 0, 80, "CBK Discount Rate + up to 2.5%", 6.50, false],
  ]],
  ["Al Ahli Bank of Kuwait (ABK)", "https://abk.eahli.com/abk/loans.aspx", [
    ["Housing Loan", "variable", 0, 80, "CBK Discount Rate + up to 2.5%", 6.50, false],
  ]],
  ["Warba Bank", "https://www.warbabank.com/en/personal/financing/housing-finance", [
    ["Islamic Housing Finance (Murabaha)", "fixed", 5, 80, "CBK Discount Rate + capped profit margin", 6.00, true],
  ]],
  ["Kuwait International Bank (KIB)", "https://www.kib.com.kw/en/personal/financing/housing-finance", [
    ["Islamic Housing Finance (Murabaha)", "fixed", 5, 80, "CBK Discount Rate + capped profit margin", 6.00, true],
  ]],
];

export async function scrape() {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const lenders = [];
  const products = [];

  // Live HTTP: National Bank of Kuwait (NBK)
  const nbkUrl = "https://www.nbk.com/kuwait/personal/loans/housing-loan.html";
  const nbkRes = await fetchText(nbkUrl);
  const nbkRates = nbkRes.ok ? extractRates(cleanText(nbkRes.text), 3.0, 9.5) : [];
  if (nbkRates.length > 0) {
    const r0 = nbkRates[0];
    const rows = [
      { lender: "National Bank of Kuwait (NBK)", name: "NBK Housing Loan (Published Rate)", type: "variable", termYears: 0, maxLtv: 80, rate: r0, benchmark: "CBK Discount Rate + margin (max 15yr)", fee: "KD 0", feeNum: 0, url: nbkUrl, source: "live", method: "http" },
    ];
    products.push(...rows);
    lenders.push({ lender: "National Bank of Kuwait (NBK)", status: "ok", source: "live", method: "http", lastSuccessDate: today, sourceUrl: nbkUrl, productCount: rows.length });
  } else {
    const rows = [
      { lender: "National Bank of Kuwait (NBK)", name: "NBK Housing Loan", type: "variable", termYears: 0, maxLtv: 80, rate: 6.50, benchmark: "CBK Discount Rate + up to 2.5%", fee: "KD 0", feeNum: 0, url: nbkUrl, source: "starter", method: "starter" },
    ];
    products.push(...rows);
    lenders.push({ lender: "National Bank of Kuwait (NBK)", status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: nbkUrl, productCount: rows.length });
  }

  for (const [lender, url, items] of STARTER) {
    const rows = items.map(([name, type, termYears, maxLtv, benchmark, rate, shariaCompliant]) => ({
      lender, name, type, termYears, maxLtv, rate, benchmark, fee: "KD 0", feeNum: 0, url, source: "starter", method: "starter", ...(shariaCompliant ? { shariaCompliant: true } : {}),
    }));
    products.push(...rows);
    lenders.push({ lender, status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.lender.localeCompare(b.lender));
  return { country: "KW", currency: "KWD", lastChecked: nowIso, ...buildSummary(lenders), lenders, products };
}
