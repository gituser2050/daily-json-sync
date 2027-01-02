// South Korea (KR) — Residential Mortgage (주택담보대출) Scraper via Official FSS FinLife Portal (Plain HTTP)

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


const BANK_EN = {
  "국민은행": "KB Kookmin Bank",
  "신한은행": "Shinhan Bank",
  "주식회사 하나은행": "Hana Bank",
  "우리은행": "Woori Bank",
  "농협은행주식회사": "NH NongHyup Bank",
  "주식회사 카카오뱅크": "KakaoBank",
  "주식회사 케이뱅크": "Kbank",
  "토스뱅크 주식회사": "Toss Bank",
  "한국스탠다드차타드은행": "Standard Chartered Korea",
  "중소기업은행": "IBK Industrial Bank",
  "한국산업은행": "Korea Development Bank (KDB)",
  "아이엠뱅크": "iM Bank (formerly Daegu Bank)",
  "부산은행": "BNK Busan Bank",
  "경남은행": "BNK Kyongnam Bank",
  "광주은행": "Kwangju Bank",
  "전북은행": "Jeonbuk Bank",
  "제주은행": "Jeju Bank",
  "수협은행": "Suhyup Bank",
};

const FALLBACK_BANKS = [
  ["KB Kookmin Bank", "https://obank.kbstar.com/", 4.67, 5.17],
  ["Shinhan Bank", "https://bank.shinhan.com/", 4.21, 5.61],
  ["Hana Bank", "https://www.kebhana.com/", 4.52, 5.72],
  ["Woori Bank", "https://www.wooribank.com/", 4.31, 5.41],
  ["NH NongHyup Bank", "https://banking.nonghyup.com/", 4.42, 6.22],
  ["KakaoBank", "https://www.kakaobank.com/products/mortgageLoan", 4.46, 5.11],
  ["Kbank", "https://www.kbanknow.com/", 5.15, 5.15],
  ["Toss Bank", "https://www.tossbank.com/", 4.77, 4.97],
  ["Standard Chartered Korea", "https://www.standardchartered.co.kr/", 4.51, 6.21],
  ["IBK Industrial Bank", "https://www.ibk.co.kr/", 5.04, 5.24],
];

export async function scrape() {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const lenders = [];
  const products = [];

  const fssUrl = "https://finlife.fss.or.kr/finlife/ldng/houseMrtg/list.do?menuNo=700007&topFinGrpNo=020000&pageUnit=100";
  const res = await fetchText(fssUrl, { "Accept-Language": "ko-KR,ko;q=0.9" }, 15000);
  const byBank = new Map();

  if (res.ok) {
    const trMatches = [...res.text.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)];
    for (const m of trMatches) {
      const tds = [...m[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)]
        .map(x => x[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
      if (tds.length < 8) continue;
      const bankKr = tds[1];
      if (!bankKr || !/은행|뱅크/.test(bankKr)) continue;
      const prodName = tds[2] || "Apartment Mortgage";
      const rateTypeKr = tds[4] || "";
      const isFixed = /고정/.test(rateTypeKr);
      const minRate = parseFloat((tds[6] || "").replace(/[^0-9.]/g, ""));
      const maxRate = parseFloat((tds[7] || "").replace(/[^0-9.]/g, ""));
      const avgRate = parseFloat((tds[8] || "").replace(/[^0-9.]/g, ""));
      if (!Number.isFinite(minRate) || minRate < 2.5 || minRate > 9.5) continue;

      const lender = BANK_EN[bankKr] || bankKr;
      const key = lender + "::" + (isFixed ? "fixed" : "variable");
      const existing = byBank.get(key);
      if (!existing || minRate < existing.rate) {
        byBank.set(key, {
          lender,
          name: `${prodName} (${isFixed ? "Fixed / 혼합·고정" : "Variable / 변동"})`,
          type: isFixed ? "fixed" : "variable",
          termYears: isFixed ? 5 : 0,
          maxLtv: 70,
          rate: Number(minRate.toFixed(2)),
          ...(Number.isFinite(avgRate) && avgRate >= 2.5 && avgRate <= 9.5 ? { apr: Number(avgRate.toFixed(2)) } : {}),
          benchmark: `FSS FinLife disclosure (range ${minRate.toFixed(2)}%–${Number.isFinite(maxRate) ? maxRate.toFixed(2) : minRate.toFixed(2)}%)`,
          fee: "Stamp duty + registration",
          feeNum: 0,
          url: fssUrl,
          source: "live",
          method: "http",
        });
      }
    }
  }

  if (byBank.size >= 5) {
    const grouped = new Map();
    for (const row of byBank.values()) {
      if (!grouped.has(row.lender)) grouped.set(row.lender, []);
      grouped.get(row.lender).push(row);
    }
    for (const [lender, rows] of grouped.entries()) {
      products.push(...rows);
      lenders.push({ lender, status: "ok", source: "live", method: "http", lastSuccessDate: today, sourceUrl: fssUrl, productCount: rows.length });
    }
  } else {
    for (const [lender, url, minR, maxR] of FALLBACK_BANKS) {
      const rows = [
        { lender, name: "Apartment Mortgage (Fixed / Mixed)", type: "fixed", termYears: 5, maxLtv: 70, rate: minR, benchmark: `Indicative range ${minR}%–${maxR}%`, fee: "Stamp duty", feeNum: 0, url, source: "starter", method: "starter" },
      ];
      products.push(...rows);
      lenders.push({ lender, status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
    }
  }

  // Policy lender: Korea Housing Finance Corp (HF Bogeumjari) as starter
  const hfUrl = "http://www.hf.go.kr/ko/sub01/sub01_01_04.do";
  products.push(
    { lender: "Korea Housing Finance Corp (HF)", name: "Akkim-e Bogeumjari Loan (10yr Fixed)", type: "fixed", termYears: 10, maxLtv: 70, rate: 5.00, benchmark: "Government-backed long-term fixed", fee: "KRW 0", feeNum: 0, url: hfUrl, source: "starter", method: "starter" },
    { lender: "Korea Housing Finance Corp (HF)", name: "Akkim-e Bogeumjari Loan (30yr Fixed)", type: "fixed", termYears: 30, maxLtv: 70, rate: 5.20, benchmark: "Government-backed long-term fixed", fee: "KRW 0", feeNum: 0, url: hfUrl, source: "starter", method: "starter" },
  );
  lenders.push({ lender: "Korea Housing Finance Corp (HF)", status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: hfUrl, productCount: 2 });

  products.sort((a, b) => a.rate - b.rate || a.lender.localeCompare(b.lender));
  return { country: "KR", currency: "KRW", lastChecked: nowIso, ...buildSummary(lenders), lenders, products };
}
