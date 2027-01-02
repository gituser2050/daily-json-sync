// Standalone mortgage rate scraper for Finland (FI)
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
        "Accept-Language": "fi-FI,fi;q=0.9,en;q=0.8",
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
      const minR = p.minRate ?? spec.minRate ?? 1.5;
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
        maxLtv: p.maxLtv ?? spec.maxLtv ?? 85,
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
    "lender": "S-Pankki",
    "url": "https://www.s-pankki.fi/fi/lainat/asuntolaina/",
    "patterns": [
      {
        "name": "Asuntolaina Variable (12M Euribor + margin)",
        "type": "variable",
        "termYears": 0,
        "regex": "(?:korko|todellinen\\s*vuosikorko)\\D{0,45}(\\d[.,]\\d{1,3})\\s*%"
      }
    ],
    "starter": [
      {
        "name": "Asuntolaina Variable",
        "type": "variable",
        "termYears": 0,
        "rate": 3.8
      }
    ]
  },
  {
    "lender": "Säästöpankki",
    "url": "https://www.saastopankki.fi/fi-fi/lainat/asuntolaina",
    "patterns": [
      {
        "name": "Asuntolaina Variable (12M Euribor + margin)",
        "type": "variable",
        "termYears": 0,
        "regex": "(?:korko|vuosikorko)\\D{0,45}(\\d[.,]\\d{1,3})\\s*%"
      }
    ],
    "starter": [
      {
        "name": "Asuntolaina Variable",
        "type": "variable",
        "termYears": 0,
        "rate": 3.8
      }
    ]
  },
  {
    "lender": "POP Pankki",
    "url": "https://www.poppankki.fi/henkiloasiakkaat/lainat/asuntolaina",
    "patterns": [
      {
        "name": "Asuntolaina Variable (Representative APR)",
        "type": "variable",
        "termYears": 0,
        "regex": "(\\d[.,]\\d{1,3})\\s*%",
        "aprRegex": "todellinen\\s*vuosikorko\\D{0,25}(\\d[.,]\\d{1,3})\\s*%"
      }
    ],
    "starter": [
      {
        "name": "Asuntolaina Variable",
        "type": "variable",
        "termYears": 0,
        "rate": 5.01,
        "apr": 5.27
      }
    ]
  },
  {
    "lender": "OmaSp",
    "url": "https://www.omasp.fi/fi/lainat/asuntolaina",
    "patterns": [
      {
        "name": "Asuntolaina Variable (12M Euribor + margin)",
        "type": "variable",
        "termYears": 0,
        "regex": "(\\d[.,]\\d{1,2})\\s*%"
      }
    ],
    "starter": [
      {
        "name": "Asuntolaina Variable",
        "type": "variable",
        "termYears": 0,
        "rate": 3.7,
        "apr": 3.89
      }
    ]
  },
  {
    "lender": "Nordea Suomi",
    "url": "https://www.nordea.fi/henkiloasiakkaat/palvelumme/lainat/asuntolainat/asuntolainan-korko.html",
    "patterns": [
      {
        "name": "Asuntolaina Variable (Representative)",
        "type": "variable",
        "termYears": 0,
        "regex": "kokonaiskorko\\s*(\\d[.,]\\d{1,3})\\s*%"
      }
    ],
    "starter": [
      {
        "name": "Asuntolaina Variable",
        "type": "variable",
        "termYears": 0,
        "rate": 3.76
      }
    ]
  },
  {
    "lender": "Ålandsbanken",
    "url": "https://www.alandsbanken.fi/pankkipalvelut/lainat/asuntolaina",
    "patterns": [
      {
        "name": "Asuntolaina Variable (Representative APR)",
        "type": "variable",
        "termYears": 0,
        "regex": "Todellinen\\s*vuosikorko\\D{0,15}(\\d[.,]\\d{1,2})\\s*%"
      }
    ],
    "starter": [
      {
        "name": "Asuntolaina Variable",
        "type": "variable",
        "termYears": 0,
        "rate": 4.59
      }
    ]
  },
  {
    "lender": "OP Financial Group",
    "url": "https://www.op.fi/henkiloasiakkaat/lainat-ja-asunnot/asuntolainan-korko",
    "headlessOnly": true,
    "patterns": [
      {
        "name": "Asuntolaina Variable (12M Euribor + margin)",
        "type": "variable",
        "termYears": 0,
        "regex": "maksuajalla\\s*on\\s*(\\d[.,]\\d{1,2})\\s*%"
      }
    ],
    "starter": [
      {
        "name": "Asuntolaina Variable",
        "type": "variable",
        "termYears": 0,
        "rate": 4.1
      }
    ]
  },
  {
    "lender": "Danske Bank Suomi",
    "url": "https://danskebank.fi/sinulle/lainat/asuntolaina",
    "starter": [
      {
        "name": "Asuntolaina Variable (12M Euribor + margin)",
        "type": "variable",
        "termYears": 0,
        "rate": 3.75
      }
    ]
  },
  {
    "lender": "Aktia",
    "url": "https://www.aktia.fi/fi/lainat/asuntolaina",
    "starter": [
      {
        "name": "Asuntolaina Variable (12M Euribor + margin)",
        "type": "variable",
        "termYears": 0,
        "rate": 3.85
      }
    ]
  },
  {
    "lender": "Hypo (Suomen Hypoteekkiyhdistys)",
    "url": "https://www.hypo.fi/asuntolaina/",
    "starter": [
      {
        "name": "Hypo Asuntolaina Variable",
        "type": "variable",
        "termYears": 0,
        "rate": 3.7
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
      const r = await fetchPageTextHeadless(spec.url, { timeoutMs: 22000, waitMs: 2500, locale: "fi-FI" });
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
      maxLtv: st.maxLtv ?? spec.maxLtv ?? 85,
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
    country: "FI",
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
