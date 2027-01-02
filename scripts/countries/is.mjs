// Standalone mortgage rate scraper for Iceland (IS)
// Plain HTTP first; selective headless Chrome fallback only for JS-rendered pages.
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
        "Accept-Language": "is-IS,is;q=0.9,en;q=0.8",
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
      const maxR = p.maxRate ?? spec.maxRate ?? 14;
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
        fee: p.fee ?? "0 kr",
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
    "lender": "Landsbankinn",
    "url": "https://www.landsbankinn.is/einstaklingar/lan-og-heimildir/leidin-ad-nyju-heimili/ibudalan-landsbankans",
    "patterns": [
      {
        "name": "Non-Indexed Fixed (Óverðtryggð fastir vextir)",
        "type": "fixed",
        "termYears": 3,
        "regex": "Fastir\\s*vextir\\D{0,15}(\\d{1,2}[.,]\\d{1,2})\\s*%"
      },
      {
        "name": "Non-Indexed Variable (Óverðtryggð breytilegir)",
        "type": "variable",
        "termYears": 0,
        "regex": "Breytilegir\\s*vextir\\D{0,15}(\\d{1,2}[.,]\\d{1,2})\\s*%"
      }
    ],
    "starter": [
      {
        "name": "Non-Indexed Fixed",
        "type": "fixed",
        "termYears": 3,
        "rate": 8.25
      },
      {
        "name": "Non-Indexed Variable",
        "type": "variable",
        "termYears": 0,
        "rate": 10.5
      }
    ]
  },
  {
    "lender": "Arion banki",
    "url": "https://www.arionbanki.is/einstaklingar/lan/ibudalan/",
    "headlessOnly": true,
    "patterns": [
      {
        "name": "Indexed Variable (Verðtryggð)",
        "type": "variable",
        "termYears": 0,
        "regex": "(\\d[.,]\\d{1,2})\\s*%",
        "minRate": 3,
        "maxRate": 6.5
      },
      {
        "name": "Non-Indexed Fixed (Óverðtryggð)",
        "type": "fixed",
        "termYears": 3,
        "regex": "(\\d[.,]\\d{1,2})\\s*%",
        "minRate": 7,
        "maxRate": 12
      }
    ],
    "starter": [
      {
        "name": "Indexed Variable",
        "type": "variable",
        "termYears": 0,
        "rate": 4.94
      },
      {
        "name": "Non-Indexed Fixed",
        "type": "fixed",
        "termYears": 3,
        "rate": 8.35
      }
    ]
  },
  {
    "lender": "Íslandsbanki",
    "url": "https://www.islandsbanki.is/en/landing/loans/housing-loans",
    "starter": [
      {
        "name": "Non-Indexed Fixed 3yr",
        "type": "fixed",
        "termYears": 3,
        "rate": 8.45
      },
      {
        "name": "Indexed Variable",
        "type": "variable",
        "termYears": 0,
        "rate": 4.95
      }
    ]
  },
  {
    "lender": "Lífeyrissjóður verzlunarmanna (LIVE)",
    "url": "https://www.live.is/lan/vaxtatafla/",
    "patterns": [
      { "name": "Non-Indexed 3yr Fixed (Óverðtr. fastir 36 m.)", "type": "fixed", "termYears": 3, "maxLtv": 70, "regex": "fastir\\s*36\\s*m\\.[\\s\\S]{0,40}?(\\d{1,2}[.,]\\d{1,2})\\s*%" },
      { "name": "Indexed 5yr Fixed (Verðtr. fastir 60 m.)", "type": "fixed", "termYears": 5, "maxLtv": 70, "regex": "fastir\\s*60\\s*m\\.[\\s\\S]{0,40}?(\\d{1,2}[.,]\\d{1,2})\\s*%" }
    ],
    "starter": [
      {
        "name": "Indexed Variable (Pension Fund)",
        "type": "variable",
        "termYears": 0,
        "rate": 4.7,
        "maxLtv": 70
      }
    ]
  },
  {
    "lender": "Gildi lífeyrissjóður",
    "url": "https://www.gildi.is/",
    "starter": [
      {
        "name": "Indexed Variable (Pension Fund)",
        "type": "variable",
        "termYears": 0,
        "rate": 4.8,
        "maxLtv": 70
      }
    ]
  },
  {
    "lender": "Birta lífeyrissjóður",
    "url": "https://www.birta.is/",
    "starter": [
      {
        "name": "Indexed Variable (Pension Fund)",
        "type": "variable",
        "termYears": 0,
        "rate": 4.85,
        "maxLtv": 70
      }
    ]
  },
  {
    "lender": "LSR",
    "url": "https://www.lsr.is/lifsvidburdir/fasteignakaup/",
    "starter": [
      {
        "name": "Indexed Variable (Pension Fund)",
        "type": "variable",
        "termYears": 0,
        "rate": 4.75,
        "maxLtv": 70
      }
    ]
  },
  {
    "lender": "Frjálsi lífeyrissjóðurinn",
    "url": "https://www.frjalsi.is/",
    "starter": [
      {
        "name": "Indexed Variable (Pension Fund)",
        "type": "variable",
        "termYears": 0,
        "rate": 4.85,
        "maxLtv": 70
      }
    ]
  },
  {
    "lender": "Brú lífeyrissjóður",
    "url": "https://www.lifbru.is/",
    "starter": [
      {
        "name": "Indexed Variable (Pension Fund)",
        "type": "variable",
        "termYears": 0,
        "rate": 4.8,
        "maxLtv": 70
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
      const r = await fetchPageTextHeadless(spec.url, { timeoutMs: 22000, waitMs: 2500, locale: "is-IS" });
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
      fee: st.fee ?? "0 kr",
      feeNum: st.feeNum ?? 0,
      url: spec.url,
      source: "starter",
    }));
    products.push(...rows);
    lenders.push({ lender: spec.lender, status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: spec.url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.feeNum - b.feeNum || a.lender.localeCompare(b.lender));
  return {
    country: "IS",
    currency: "ISK",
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
