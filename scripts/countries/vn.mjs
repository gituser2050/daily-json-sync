// Vietnam (VN) — Residential Home Loan (Vay mua nhà) Scraper (2 HTTP + 8 Starter)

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
  ["Vietcombank", "https://www.vietcombank.com.vn/en/Personal/Loans/Home-Loans", 6.20, 9.80],
  ["VietinBank", "https://www.vietinbank.vn/en/personal/loans/home-loans", 6.30, 9.90],
  ["Agribank", "https://www.agribank.com.vn/en/ca-nhan/san-pham/tin-dung", 6.40, 9.70],
  ["Techcombank", "https://techcombank.com/en/personal/borrowing/home-loans", 6.80, 10.50],
  ["MB Bank", "https://www.mbbank.com.vn/chi-tiet/ca-nhan/cho-vay-mua-nha", 6.50, 10.20],
  ["ACB", "https://acb.com.vn/en/personal/loans/home-loan", 6.70, 10.40],
  ["Sacombank", "https://www.sacombank.com.vn/en/personal/loans/home-loan.html", 6.90, 10.60],
  ["SHB", "https://www.shb.com.vn/en/product/home-loan/", 6.80, 10.50],
];

export async function scrape() {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const lenders = [];
  const products = [];

  const [bidvRes, vpRes] = await Promise.all([
    fetchText("https://bidv.com.vn/en/ca-nhan/san-pham-dich-vu/vay-ca-nhan/vay-nhu-cau-nha-o"),
    fetchText("https://www.vpbank.com.vn/en/ca-nhan/vay/vay-mua-nha"),
  ]);

  // BIDV
  {
    const url = "https://bidv.com.vn/en/ca-nhan/san-pham-dich-vu/vay-ca-nhan/vay-nhu-cau-nha-o";
    const rates = bidvRes.ok ? extractRates(cleanText(bidvRes.text), 4.5, 13.0) : [];
    if (rates.length > 0) {
      const r0 = Math.min(...rates);
      const rows = [
        { lender: "BIDV", name: "Preferential Home Loan (Fixed Intro)", type: "fixed", termYears: 2, maxLtv: 80, rate: r0, benchmark: "Published BIDV preferential rate (then floating)", fee: "Early repayment fee 1–2%", feeNum: 0, url, source: "live", method: "http" },
      ];
      products.push(...rows);
      lenders.push({ lender: "BIDV", status: "ok", source: "live", method: "http", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
    } else {
      const rows = [{ lender: "BIDV", name: "Preferential Home Loan", type: "fixed", termYears: 2, maxLtv: 80, rate: 6.50, benchmark: "Fixed intro then floating", fee: "VND 0", feeNum: 0, url, source: "starter", method: "starter" }];
      products.push(...rows);
      lenders.push({ lender: "BIDV", status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
    }
  }

  // VPBank
  {
    const url = "https://www.vpbank.com.vn/en/ca-nhan/vay/vay-mua-nha";
    const rates = vpRes.ok ? extractRates(cleanText(vpRes.text), 4.0, 13.0) : [];
    if (rates.length > 0) {
      const r0 = Math.min(...rates);
      const rows = [
        { lender: "VPBank", name: "Preferential Home Loan (Fixed Intro)", type: "fixed", termYears: 1, maxLtv: 80, rate: r0, benchmark: "Published VPBank starting preferential rate", fee: "Early repayment fee 1–3%", feeNum: 0, url, source: "live", method: "http" },
      ];
      products.push(...rows);
      lenders.push({ lender: "VPBank", status: "ok", source: "live", method: "http", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
    } else {
      const rows = [{ lender: "VPBank", name: "Preferential Home Loan", type: "fixed", termYears: 1, maxLtv: 80, rate: 6.60, benchmark: "Fixed intro then floating", fee: "VND 0", feeNum: 0, url, source: "starter", method: "starter" }];
      products.push(...rows);
      lenders.push({ lender: "VPBank", status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
    }
  }

  for (const [lender, url, intro, post] of STARTER) {
    const rows = [
      { lender, name: "Home Loan (1–2yr Fixed Intro)", type: "fixed", termYears: 2, maxLtv: 80, rate: intro, benchmark: "Fixed intro then deposit rate + 3.5%", fee: "Early repayment 1–2%", feeNum: 0, url, source: "starter", method: "starter" },
      { lender, name: "Home Loan (Post-Promo Floating)", type: "floating", termYears: 0, maxLtv: 80, rate: post, benchmark: "12M savings rate + 3.5%", fee: "Early repayment 1–2%", feeNum: 0, url, source: "starter", method: "starter" },
    ];
    products.push(...rows);
    lenders.push({ lender, status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.lender.localeCompare(b.lender));
  return { country: "VN", currency: "VND", lastChecked: nowIso, ...buildSummary(lenders), lenders, products };
}
