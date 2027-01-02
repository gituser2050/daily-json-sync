// Standalone mortgage rate scraper for Norway (NO)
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
        "Accept-Language": "nb-NO,nb;q=0.9,en;q=0.8",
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
      const minR = p.minRate ?? spec.minRate ?? 2.5;
      const maxR = p.maxRate ?? spec.maxRate ?? 9;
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
    "lender": "DNB",
    "url": "https://www.dnb.no/lan/priser",
    "patterns": [
      {
        "name": "Boliglån Variable (Flytende)",
        "type": "variable",
        "termYears": 0,
        "maxLtv": 85,
        "regex": "Nominell\\s*rente\\D{0,15}(\\d[.,]\\d{1,2})\\s*%\\D{0,25}Effektiv\\s*rente\\D{0,15}(\\d[.,]\\d{1,2})\\s*%",
        "group": 1,
        "aprGroup": 2
      },
      {
        "name": "Fastrente 3 år (3yr Fixed)",
        "type": "fixed",
        "termYears": 3,
        "maxLtv": 85,
        "regex": "3\\s*år\\D{0,35}(\\d[.,]\\d{1,2})\\s*%"
      },
      {
        "name": "Fastrente 5 år (5yr Fixed)",
        "type": "fixed",
        "termYears": 5,
        "maxLtv": 85,
        "regex": "5\\s*år\\D{0,35}(\\d[.,]\\d{1,2})\\s*%"
      }
    ],
    "starter": [
      {
        "name": "Boliglån Variable",
        "type": "variable",
        "termYears": 0,
        "rate": 5.24,
        "apr": 5.44
      }
    ]
  },
  {
    "lender": "Nordea Norge",
    "url": "https://www.nordea.no/privat/vare-produkter/lan-og-kreditt/boliglan/boliglansrente.html",
    "patterns": [
      {
        "name": "Boliglån Variable (Flytende)",
        "type": "variable",
        "termYears": 0,
        "regex": "(?:Nominell|rente\\s*fra)\\D{0,20}(\\d[.,]\\d{1,2})\\s*%",
        "aprRegex": "effektiv\\D{0,20}(\\d[.,]\\d{1,2})\\s*%"
      },
      {
        "name": "Fastrente 3 år",
        "type": "fixed",
        "termYears": 3,
        "regex": "3\\s*år\\D{0,30}(\\d[.,]\\d{1,2})\\s*%"
      }
    ],
    "starter": [
      {
        "name": "Boliglån Variable",
        "type": "variable",
        "termYears": 0,
        "rate": 5.7,
        "apr": 5.89
      }
    ]
  },
  {
    "lender": "SpareBank 1 Sør-Norge",
    "url": "https://www.sparebank1.no/nb/sor-norge/privat/lofavor/lofavor-prisliste.html",
    "patterns": [
      {
        "name": "Boliglån Variable (Flytende)",
        "type": "variable",
        "termYears": 0,
        "regex": "(\\d[.,]\\d{2})\\s*%\\D{0,30}(\\d[.,]\\d{2})\\s*%",
        "group": 1,
        "aprGroup": 2
      }
    ],
    "starter": [
      {
        "name": "Boliglån Variable",
        "type": "variable",
        "termYears": 0,
        "rate": 5.34,
        "apr": 5.53
      }
    ]
  },
  {
    "lender": "SpareBank 1 SMN",
    "url": "https://www.sparebank1.no/nb/smn/privat/tobb/tobb-prisliste.html",
    "patterns": [
      {
        "name": "Boliglån Variable (Flytende)",
        "type": "variable",
        "termYears": 0,
        "regex": "(\\d[.,]\\d{2})\\s*%\\D{0,30}(\\d[.,]\\d{2})\\s*%",
        "group": 1,
        "aprGroup": 2
      }
    ],
    "starter": [
      {
        "name": "Boliglån Variable",
        "type": "variable",
        "termYears": 0,
        "rate": 5.19,
        "apr": 5.39
      }
    ]
  },
  {
    "lender": "Handelsbanken Norge",
    "url": "https://www.handelsbanken.no/no/privat/lane/boliglan/boliglansrente",
    "patterns": [
      {
        "name": "Boliglån Variable (Flytende)",
        "type": "variable",
        "termYears": 0,
        "regex": "(\\d[.,]\\d{2})\\s*%"
      }
    ],
    "starter": [
      {
        "name": "Boliglån Variable",
        "type": "variable",
        "termYears": 0,
        "rate": 5.19
      }
    ]
  },
  {
    "lender": "Sbanken",
    "url": "https://www.sbanken.no/priser/renteendring",
    "patterns": [
      {
        "name": "Boliglån Variable (Flytende)",
        "type": "variable",
        "termYears": 0,
        "regex": "(\\d[.,]\\d{2})\\s*%"
      }
    ],
    "starter": [
      {
        "name": "Boliglån Variable",
        "type": "variable",
        "termYears": 0,
        "rate": 5.15
      }
    ]
  },
  {
    "lender": "Bulder",
    "url": "https://www.bulder.no/boliglan/",
    "patterns": [
      {
        "name": "Boliglån Variable (Flytende)",
        "type": "variable",
        "termYears": 0,
        "regex": "Boliglån\\s*fra\\s*(\\d[.,]\\d{1,2})\\s*%"
      }
    ],
    "starter": [
      {
        "name": "Boliglån Variable",
        "type": "variable",
        "termYears": 0,
        "rate": 5.3,
        "apr": 5.43
      }
    ]
  },
  {
    "lender": "Storebrand Bank",
    "url": "https://www.storebrand.no/privat/bank-og-lan/prisliste-bank/prisliste-renter-og-lan",
    "patterns": [
      {
        "name": "Boliglån Variable (Flytende)",
        "type": "variable",
        "termYears": 0,
        "regex": "(\\d[.,]\\d{2})\\s*%\\D{0,30}(\\d[.,]\\d{2})\\s*%",
        "group": 1,
        "aprGroup": 2
      }
    ],
    "starter": [
      {
        "name": "Boliglån Variable",
        "type": "variable",
        "termYears": 0,
        "rate": 5.49,
        "apr": 5.67
      }
    ]
  },
  {
    "lender": "KLP Banken",
    "url": "https://www.klp.no/bank/priser",
    "patterns": [
      {
        "name": "Boliglån Variable (Flytende)",
        "type": "variable",
        "termYears": 0,
        "regex": "(\\d[.,]\\d{2})\\s*%\\D{0,30}(\\d[.,]\\d{2})\\s*%",
        "group": 1,
        "aprGroup": 2
      }
    ],
    "starter": [
      {
        "name": "Boliglån Variable",
        "type": "variable",
        "termYears": 0,
        "rate": 5.17,
        "apr": 5.34
      }
    ]
  },
  {
    "lender": "OBOS-banken",
    "url": "https://www.obos.no/bank/lan/boliglan",
    "patterns": [
      {
        "name": "Boliglån Variable (Flytende)",
        "type": "variable",
        "termYears": 0,
        "regex": "(\\d[.,]\\d{2})\\s*%\\D{0,30}(\\d[.,]\\d{2})\\s*%",
        "group": 1,
        "aprGroup": 2
      }
    ],
    "starter": [
      {
        "name": "Boliglån Variable",
        "type": "variable",
        "termYears": 0,
        "rate": 5.37,
        "apr": 5.55
      }
    ]
  },
  {
    "lender": "Landkreditt Bank",
    "url": "https://www.landkredittbank.no/lan/privat/boliglan/",
    "patterns": [
      {
        "name": "Boliglån Variable (Flytende)",
        "type": "variable",
        "termYears": 0,
        "regex": "(\\d[.,]\\d{2})\\s*%"
      }
    ],
    "starter": [
      {
        "name": "Boliglån Variable",
        "type": "variable",
        "termYears": 0,
        "rate": 5.14
      }
    ]
  },
  {
    "lender": "Danske Bank Norge",
    "url": "https://danskebank.no/privat/produkter/lan/boliglan",
    "starter": [
      {
        "name": "Boliglån Variable",
        "type": "variable",
        "termYears": 0,
        "rate": 5.39,
        "apr": 5.58
      }
    ]
  },
  {
    "lender": "SpareBank 1 Østlandet",
    "url": "https://www.sparebank1.no/nb/ostlandet/privat/lan/boliglan.html",
    "starter": [
      {
        "name": "Boliglån Variable",
        "type": "variable",
        "termYears": 0,
        "rate": 5.35,
        "apr": 5.54
      }
    ]
  },
  {
    "lender": "Himla Banktjenester",
    "url": "https://www.himla.no/boliglan/",
    "starter": [
      {
        "name": "Boliglån Variable",
        "type": "variable",
        "termYears": 0,
        "rate": 5.19,
        "apr": 5.34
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
      const r = await fetchPageTextHeadless(spec.url, { timeoutMs: 22000, waitMs: 2500, locale: "nb-NO" });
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
    country: "NO",
    currency: "NOK",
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
