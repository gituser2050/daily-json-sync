// Standalone mortgage rate scraper for Slovenia (SI)
// Plain HTTP first; selective headless Chrome fallback only for JS-rendered pages.
import { execFileSync } from "child_process";
import { fetchPageTextHeadless, runHeadlessBatch, closeBrowser } from "../browser-helper.mjs";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function htmlToText(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&ndash;/gi, "-")
    .replace(/&mdash;/gi, "-")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(parseInt(d, 10)))
    .replace(/&auml;/gi, "ä").replace(/&aring;/gi, "å").replace(/&ouml;/gi, "ö")
    .replace(/&aacute;/gi, "á").replace(/&eacute;/gi, "é").replace(/&iacute;/gi, "í")
    .replace(/&oacute;/gi, "ó").replace(/&uacute;/gi, "ú").replace(/&acirc;/gi, "â")
    .replace(/&icirc;/gi, "î").replace(/&rdquo;/gi, '"').replace(/&ldquo;/gi, '"')
    .replace(/\s+/g, " ")
    .trim();
}

async function fetchHttp(url, timeoutMs = 12000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      redirect: "follow",
      headers: {
        "User-Agent": UA,
        "Accept": "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8",
        "Accept-Language": "sl-SI,sl;q=0.9,en;q=0.8",
      },
      signal: ctrl.signal,
    });
    if (!res.ok) return { ok: false, status: res.status, text: "" };
    const raw = await res.text();
    const blocked = /access denied|just a moment|attention required|verify you are human|captcha|incapsula/i.test(raw.slice(0, 1500));
    if (blocked) return { ok: false, status: res.status, text: "" };
    return { ok: true, status: res.status, text: htmlToText(raw) };
  } catch {
    return { ok: false, status: 0, text: "" };
  } finally {
    clearTimeout(t);
  }
}

function parseNum(s) {
  if (!s) return null;
  const v = parseFloat(String(s).replace(",", "."));
  return Number.isFinite(v) ? Number(v.toFixed(3)) : null;
}

function extractProducts(text, spec) {
  const rows = [];
  const seen = new Set();
  for (const p of (spec.patterns || [])) {
    try {
      const re = new RegExp(p.regex, "i");
      const m = text.match(re);
      if (!m) continue;
      const rate = parseNum(m[p.group || 1]);
      const minR = p.minRate ?? spec.minRate ?? 2;
      const maxR = p.maxRate ?? spec.maxRate ?? 8;
      if (rate === null || rate < minR || rate > maxR) continue;
      let apr = null;
      if (p.aprGroup && m[p.aprGroup]) {
        const a = parseNum(m[p.aprGroup]);
        if (a !== null && a >= minR && a <= maxR + 3) apr = a;
      } else if (p.aprRegex) {
        const am = text.match(new RegExp(p.aprRegex, "i"));
        if (am) {
          const a = parseNum(am[1]);
          if (a !== null && a >= minR && a <= maxR + 3) apr = a;
        }
      }
      const key = `${p.name}|${p.type}|${p.termYears}`;
      if (seen.has(key)) continue;
      seen.add(key);
      rows.push({
        lender: spec.lender,
        name: p.name,
        type: p.type,
        termYears: p.termYears,
        maxLtv: p.maxLtv ?? spec.maxLtv ?? 80,
        purpose: p.purpose || "Purchase",
        rate,
        ...(apr !== null ? { apr } : {}),
        fee: p.fee ?? "€0",
        feeNum: p.feeNum ?? 0,
        url: spec.url,
        source: "live",
      });
    } catch {}
  }
  return rows;
}

const SPECS = [
  {
    "lender": "NLB",
    "url": "https://www.nlb.si/stanovanjski-kredit",
    "patterns": [
      {
        "name": "Fixed Housing Loan (Fiksna obrestna mera)",
        "type": "fixed",
        "termYears": 10,
        "regex": "obrestna\\s*mera\\s*\\d[.,]\\d{1,2}%\\s*(\\d[.,]\\d{1,2})%", "aprRegex": "EOM\\s*\\d[.,]\\d{1,2}%\\s*(\\d[.,]\\d{1,2})%",
        "minRate": 3.2,
        "maxRate": 5.5
      }
    ],
    "starter": [
      {
        "name": "10yr Fixed Housing Loan",
        "type": "fixed",
        "termYears": 10,
        "rate": 3.5
      }
    ]
  },
  {
    "lender": "OTP banka Slovenija",
    "url": "https://www.otpbanka.si/stanovanjski-krediti",
    "starter": [
      {
        "name": "10yr Fixed Housing Loan",
        "type": "fixed",
        "termYears": 10,
        "rate": 3.4
      },
      {
        "name": "Variable (6M Euribor + margin)",
        "type": "variable",
        "termYears": 0,
        "rate": 4.1
      }
    ]
  },
  {
    "lender": "Sparkasse Slovenija",
    "url": "https://www.sparkasse.si/sl/prebivalstvo/krediti/stanovanjski-kredit",
    "starter": [
      {
        "name": "10yr Fixed Housing Loan",
        "type": "fixed",
        "termYears": 10,
        "rate": 3.45
      }
    ]
  },
  {
    "lender": "UniCredit Banka Slovenija",
    "url": "https://www.unicreditbank.si/si/prebivalstvo/pripomocki/informativni-izracuni.html",
    "starter": [
      {
        "name": "10yr Fixed Housing Loan",
        "type": "fixed",
        "termYears": 10,
        "rate": 3.55
      }
    ]
  },
  {
    "lender": "Gorenjska banka",
    "url": "https://www.gbkr.si/prebivalstvo/krediti/stanovanjski-kredit/",
    "starter": [
      {
        "name": "10yr Fixed Housing Loan",
        "type": "fixed",
        "termYears": 10,
        "rate": 3.6
      }
    ]
  },
  {
    "lender": "Addiko Bank Slovenija",
    "url": "https://www.addiko.si/prebivalstvo/krediti/stanovanjski-kredit/",
    "starter": [
      {
        "name": "10yr Fixed Housing Loan",
        "type": "fixed",
        "termYears": 10,
        "rate": 3.8
      }
    ]
  },
  {
    "lender": "Delavska hranilnica",
    "url": "https://www.delavska-hranilnica.si/osebne-finance/krediti/stanovanjski-kredit",
    "starter": [
      {
        "name": "10yr Fixed Housing Loan",
        "type": "fixed",
        "termYears": 10,
        "rate": 3.35
      }
    ]
  },
  {
    "lender": "Deželna banka Slovenije",
    "url": "https://www.dbs.si/fizicne-osebe/krediti/stanovanjski-kredit",
    "starter": [
      {
        "name": "10yr Fixed Housing Loan",
        "type": "fixed",
        "termYears": 10,
        "rate": 3.65
      }
    ]
  }
];

export async function scrape() {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const lenders = [];
  const products = [];
  const liveSet = new Set();

  // 1. Plain HTTP first for all specs with patterns and !headlessOnly
  const httpSpecs = SPECS.filter(s => s.patterns && s.patterns.length > 0 && !s.headlessOnly);
  const httpResults = await Promise.all(httpSpecs.map(async spec => {
    const r = await fetchHttp(spec.url);
    const rows = r.ok ? extractProducts(r.text, spec) : [];
    return { spec, rows };
  }));

  const needHeadless = SPECS.filter(s => s.patterns && s.patterns.length > 0 && s.headlessOnly);
  for (const { spec, rows } of httpResults) {
    if (rows.length > 0) {
      liveSet.add(spec.lender);
      products.push(...rows);
      lenders.push({ lender: spec.lender, status: "ok", source: "live", method: "http", lastSuccessDate: today, sourceUrl: spec.url, productCount: rows.length });
    } else if (spec.tryHeadlessOnFail) {
      needHeadless.push(spec);
    }
  }

  // 2. Selective headless Chrome only for lenders that require JS rendering
  if (needHeadless.length > 0) {
    const hlResults = await runHeadlessBatch(needHeadless, async spec => {
      const r = await fetchPageTextHeadless(spec.url, { timeoutMs: 22000, waitMs: 2500, locale: "sl-SI" });
      const rows = r.ok ? extractProducts(r.text, spec) : [];
      return { spec, rows };
    }, 4);
    for (const { spec, rows } of hlResults) {
      if (rows.length > 0) {
        liveSet.add(spec.lender);
        products.push(...rows);
        lenders.push({ lender: spec.lender, status: "ok", source: "live", method: "headless", lastSuccessDate: today, sourceUrl: spec.url, productCount: rows.length });
      }
    }
  }

  // 2b. Official PDF rate sheet for Gorenjska banka (method: "pdf")
  if (!liveSet.has("Gorenjska banka")) {
    try {
      const pUrl = "https://www.gbkr.si/wp-content/uploads/pdfs/obrestne-mere-za-kredite.pdf";
      const res = await fetch(pUrl, { headers: { "User-Agent": UA }, redirect: "follow" });
      if (res.ok) {
        const buf = Buffer.from(await res.arrayBuffer());
        const txt = execFileSync("pdftotext", ["-", "-"], { input: buf, maxBuffer: 10 * 1024 * 1024 }).toString("utf8").replace(/\s+/g, " ");
        const m10 = txt.match(/Do\s*10\s*let\s*6M\s*EURIBOR\s*\+\s*[\d,]+\s*%\s*6M\s*EURIBOR\s*\+\s*[\d,]+\s*%\s*(\d[.,]\d{1,2})\s*%/i);
        const m20 = txt.match(/do\s*20\s*let\s*6M\s*EURIBOR\s*\+\s*[\d,]+\s*%\s*6M\s*EURIBOR\s*\+\s*[\d,]+\s*%\s*(\d[.,]\d{1,2})\s*%/i);
        const rows = [];
        const r10 = m10 ? parseNum(m10[1]) : null;
        const r20 = m20 ? parseNum(m20[1]) : null;
        if (r10 !== null && r10 >= 2.0 && r10 <= 7.5) rows.push({ lender: "Gorenjska banka", name: "Up to 10yr Fixed (Nespremenljiva)", type: "fixed", termYears: 10, maxLtv: 80, purpose: "Purchase", rate: r10, fee: "€0", feeNum: 0, url: "https://www.gbkr.si/prebivalstvo/krediti/stanovanjski-kredit/", source: "live" });
        if (r20 !== null && r20 >= 2.0 && r20 <= 7.5) rows.push({ lender: "Gorenjska banka", name: "10-20yr Fixed (Nespremenljiva)", type: "fixed", termYears: 20, maxLtv: 80, purpose: "Purchase", rate: r20, fee: "€0", feeNum: 0, url: "https://www.gbkr.si/prebivalstvo/krediti/stanovanjski-kredit/", source: "live" });
        if (rows.length > 0) {
          liveSet.add("Gorenjska banka");
          products.push(...rows);
          lenders.push({ lender: "Gorenjska banka", status: "ok", source: "live", method: "pdf", lastSuccessDate: today, sourceUrl: pUrl, productCount: rows.length });
        }
      }
    } catch {}
  }

  // 3. Clean starter fallback for any lender that is starter-only or failed today
  for (const spec of SPECS) {
    if (liveSet.has(spec.lender)) continue;
    const rows = (spec.starter || []).map(st => ({
      lender: spec.lender,
      name: st.name,
      type: st.type,
      termYears: st.termYears,
      maxLtv: st.maxLtv ?? spec.maxLtv ?? 80,
      purpose: st.purpose || "Purchase",
      rate: st.rate,
      ...(st.apr !== undefined ? { apr: st.apr } : {}),
      fee: st.fee ?? "€0",
      feeNum: st.feeNum ?? 0,
      url: spec.url,
      source: "starter",
    }));
    products.push(...rows);
    lenders.push({ lender: spec.lender, status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: spec.url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.feeNum - b.feeNum || a.lender.localeCompare(b.lender));
  return {
    country: "SI",
    currency: "EUR",
    lastChecked: nowIso,
    lenderSummary: {
      total: lenders.length,
      live: lenders.filter(l => l.source === "live").length,
      starter: lenders.filter(l => l.source === "starter").length,
    },
    lenders,
    products,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  scrape().then(async out => {
    await closeBrowser();
    console.log(JSON.stringify(out, null, 2));
  }).catch(async err => {
    await closeBrowser();
    console.error(err);
    process.exit(1);
  });
}
