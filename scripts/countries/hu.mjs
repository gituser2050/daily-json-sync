// Standalone mortgage rate scraper for Hungary (HU)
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
        "Accept-Language": "hu-HU,hu;q=0.9,en;q=0.8",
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
      const minR = p.minRate ?? spec.minRate ?? 3;
      const maxR = p.maxRate ?? spec.maxRate ?? 13;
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
        fee: p.fee ?? "0 Ft",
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
    "lender": "OTP Bank",
    "url": "https://www.otpbank.hu/portal/hu/lakashitel",
    "patterns": [
      {
        "name": "Fixed Market Home Loan (Piaci lakáshitel)",
        "type": "fixed",
        "termYears": 10,
        "regex": "akár\\s*(\\d[.,]\\d{1,2})\\s*%\\s*(?:-os\\s*)?kamattal",
        "aprRegex": "THM[:\\s]*(\\d[.,]\\d{1,2})\\s*%"
      }
    ],
    "starter": [
      {
        "name": "10yr Fixed",
        "type": "fixed",
        "termYears": 10,
        "rate": 5.59
      }
    ]
  },
  {
    "lender": "CIB Bank",
    "url": "https://www.cib.hu/Maganszemelyek/LakasHitelek.html",
    "patterns": [
      {
        "name": "10yr Fixed (Minősített Fogyasztóbarát)",
        "type": "fixed",
        "termYears": 10,
        "regex": "THM[:\\s]*(\\d[.,]\\d{1,2})",
        "minRate": 5,
        "maxRate": 11
      }
    ],
    "starter": [
      {
        "name": "10yr Fixed",
        "type": "fixed",
        "termYears": 10,
        "rate": 5.93,
        "apr": 6.98
      }
    ]
  },
  {
    "lender": "MBH Bank",
    "url": "https://www.mbhbank.hu/lakossagi/kolcsonok/jelzaloghitel-lakashitel/otthon-start-lakashitel",
    "patterns": [
      {
        "name": "Fixed Home Loan (Lakáshitel)",
        "type": "fixed",
        "termYears": 10,
        "regex": "Éves\\s*kamat[:\\s]*(\\d[.,]\\d{1,2})\\s*%",
        "aprRegex": "THM[:\\s]*(\\d[.,]\\d{1,2})\\s*%",
        "minRate": 4.5,
        "maxRate": 11
      }
    ],
    "starter": [
      {
        "name": "10yr Fixed",
        "type": "fixed",
        "termYears": 10,
        "rate": 4.95,
        "apr": 5.21
      }
    ]
  },
  {
    "lender": "Raiffeisen Bank Hungary",
    "url": "https://www.raiffeisen.hu/maganszemely/hitelek/lakashitelek",
    "patterns": [
      {
        "name": "10yr Fixed (Lakáshitel)",
        "type": "fixed",
        "termYears": 10,
        "regex": "THM[:\\s]*(\\d[.,]\\d{1,2})\\s*%",
        "minRate": 5,
        "maxRate": 11
      }
    ],
    "starter": [
      {
        "name": "10yr Fixed",
        "type": "fixed",
        "termYears": 10,
        "rate": 6.16
      }
    ]
  },
  {
    "lender": "Gránit Bank",
    "url": "https://granitbank.hu/lakossag/hitelek/jelzaloghitel",
    "patterns": [
      {
        "name": "10yr Fixed (Lakáshitel)",
        "type": "fixed",
        "termYears": 10,
        "regex": "Kamat[:\\s]*(\\d[.,]\\d{1,2})\\s*%",
        "aprRegex": "THM[:\\s]*(\\d[.,]\\d{1,2})\\s*%"
      }
    ],
    "starter": [
      {
        "name": "10yr Fixed",
        "type": "fixed",
        "termYears": 10,
        "rate": 6.18,
        "apr": 6.67
      }
    ]
  },
  {
    "lender": "Erste Bank Hungary",
    "url": "https://www.erstebank.hu/hu/ebh-nyito/hitelek-es-otthon/lakascelu-tamogatasok/otthon-start-lakashitel",
    "patterns": [
      {
        "name": "Subsidised Fixed Home Loan (Otthon Start)",
        "type": "fixed",
        "termYears": 10,
        "regex": "THM[:\\s]*(\\d[.,]\\d{1,2})\\s*%",
        "minRate": 2.8,
        "maxRate": 11
      }
    ],
    "starter": [
      {
        "name": "10yr Fixed",
        "type": "fixed",
        "termYears": 10,
        "rate": 6.29
      }
    ]
  },
  {
    "lender": "K&H Bank",
    "url": "https://www.kh.hu/hitel/lakashitel",
    "starter": [
      {
        "name": "10yr Fixed (Minősített Fogyasztóbarát)",
        "type": "fixed",
        "termYears": 10,
        "rate": 6.29,
        "apr": 6.59
      }
    ]
  },
  {
    "lender": "UniCredit Bank Hungary",
    "url": "https://www.unicreditbank.hu/hu/maganszemelyek/hitelek/jelzaloghitelek.html",
    "starter": [
      {
        "name": "10yr Fixed",
        "type": "fixed",
        "termYears": 10,
        "rate": 6.15,
        "apr": 6.45
      }
    ]
  },
  {
    "lender": "MagNet Bank",
    "url": "https://www.magnetbank.hu/lakossagi/hitel/lakashitel",
    "starter": [
      {
        "name": "10yr Fixed",
        "type": "fixed",
        "termYears": 10,
        "rate": 6.49,
        "apr": 6.85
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
      const r = await fetchPageTextHeadless(spec.url, { timeoutMs: 22000, waitMs: 2500, locale: "hu-HU" });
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

  // 2b. Official PDF rate sheet for UniCredit Bank Hungary (method: "pdf")
  if (!liveSet.has("UniCredit Bank Hungary")) {
    try {
      const pUrl = "https://www.unicreditbank.hu/content/dam/cee2020-pws-hu/Maganszemelyek/Hitelek/2026/202608/Min%C5%91s%C3%ADtett%20Fogyaszt%C3%B3bar%C3%A1t%20Lakashitel%20hirdetm%C3%A9ny_2026.08.01.pdf";
      const res = await fetch(pUrl, { headers: { "User-Agent": UA }, redirect: "follow" });
      if (res.ok) {
        const buf = Buffer.from(await res.arrayBuffer());
        const txt = execFileSync("pdftotext", ["-", "-"], { input: buf, maxBuffer: 10 * 1024 * 1024 }).toString("utf8").replace(/\s+/g, " ");
        const m = txt.match(/19\s*[–-]\s*20\s*év\s*(\d[.,]\d{1,2})\s*%/i);
        const rate = m ? parseNum(m[1]) : null;
        if (rate !== null && rate >= 4.5 && rate <= 12.0) {
          const rows = [{ lender: "UniCredit Bank Hungary", name: "10yr Fixed Certified Home Loan (MFL PDF)", type: "fixed", termYears: 10, maxLtv: 80, purpose: "Purchase", rate, fee: "0 Ft", feeNum: 0, url: "https://www.unicreditbank.hu/hu/maganszemelyek/hitelek/jelzaloghitelek.html", source: "live" }];
          liveSet.add("UniCredit Bank Hungary");
          products.push(...rows);
          lenders.push({ lender: "UniCredit Bank Hungary", status: "ok", source: "live", method: "pdf", lastSuccessDate: today, sourceUrl: pUrl, productCount: rows.length });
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
      fee: st.fee ?? "0 Ft",
      feeNum: st.feeNum ?? 0,
      url: spec.url,
      source: "starter",
    }));
    products.push(...rows);
    lenders.push({ lender: spec.lender, status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: spec.url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.feeNum - b.feeNum || a.lender.localeCompare(b.lender));
  return {
    country: "HU",
    currency: "HUF",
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
