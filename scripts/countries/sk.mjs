// Standalone mortgage rate scraper for Slovakia (SK)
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
        "Accept-Language": "sk-SK,sk;q=0.9,en;q=0.8",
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
    "lender": "Slovenská sporiteľňa",
    "url": "https://www.slsp.sk/sk/ludia/uvery/uver-na-byvanie",
    "patterns": [
      {
        "name": "3yr Fixed (Úver na bývanie)",
        "type": "fixed",
        "termYears": 3,
        "regex": "(?:Hypotéka\\s*od|sadzbou\\s*od)\\s*(\\d[.,]\\d{1,2})\\s*%"
      }
    ],
    "starter": [
      {
        "name": "3yr Fixed",
        "type": "fixed",
        "termYears": 3,
        "rate": 3.99
      }
    ]
  },
  {
    "lender": "Prima banka",
    "url": "https://www.primabanka.sk/hypoteka",
    "patterns": [
      {
        "name": "3yr Fixed (Fixácia 3 roky)",
        "type": "fixed",
        "termYears": 3,
        "regex": "úrok(?:om)?\\s*(\\d[.,]\\d{1,2})\\s*%"
      }
    ],
    "starter": [
      {
        "name": "3yr Fixed",
        "type": "fixed",
        "termYears": 3,
        "rate": 3.8
      }
    ]
  },
  {
    "lender": "mBank SK",
    "url": "https://www.mbank.sk/individualni/hypoteky/mhypoteka/",
    "patterns": [
      {
        "name": "3yr Fixed (mHypotéka)",
        "type": "fixed",
        "termYears": 3,
        "regex": "sadzba\\s*(\\d[.,]\\d{1,2})\\s*%",
        "aprRegex": "RPMN\\s*(\\d[.,]\\d{1,2})\\s*%"
      }
    ],
    "starter": [
      {
        "name": "3yr Fixed",
        "type": "fixed",
        "termYears": 3,
        "rate": 3.99,
        "apr": 4.36
      }
    ]
  },
  {
    "lender": "VÚB banka",
    "url": "https://www.vub.sk/ludia/hypoteky.html",
    "patterns": [
      {
        "name": "3yr Fixed (Hypotéka na bývanie)",
        "type": "fixed",
        "termYears": 3,
        "regex": "sadzba\\s*od\\s*(\\d[.,]\\d{1,2})\\s*%"
      }
    ],
    "starter": [
      {
        "name": "3yr Fixed",
        "type": "fixed",
        "termYears": 3,
        "rate": 4.09
      }
    ]
  },
  {
    "lender": "UniCredit Bank SK",
    "url": "https://www.unicreditbank.sk/sk/obcania/hypoteky/novy-hypouver.html",
    "patterns": [
      {
        "name": "3yr Fixed (HypoÚver)",
        "type": "fixed",
        "termYears": 3,
        "regex": "(?:od|sadzba)\\s*(\\d[.,]\\d{1,2})\\s*%",
        "minRate": 3.2,
        "maxRate": 5
      }
    ],
    "starter": [
      {
        "name": "3yr Fixed",
        "type": "fixed",
        "termYears": 3,
        "rate": 3.89
      }
    ]
  },
  {
    "lender": "Fio banka SK",
    "url": "https://www.fio.sk/hypoteka",
    "patterns": [
      {
        "name": "3yr Fixed (Fio hypotéka)",
        "type": "fixed",
        "termYears": 3,
        "regex": "Kúpa\\s*(\\d[.,]\\d{1,2})\\s*%"
      }
    ],
    "starter": [
      {
        "name": "3yr Fixed",
        "type": "fixed",
        "termYears": 3,
        "rate": 3.78
      }
    ]
  },
  {
    "lender": "Tatra banka",
    "url": "https://www.tatrabanka.sk/sk/personal/uvery/hypoteka/",
    "headlessOnly": true,
    "patterns": [
      {
        "name": "3yr Fixed (HypotékaTB)",
        "type": "fixed",
        "termYears": 3,
        "regex": "od\\s*(\\d[.,]\\d{1,2})\\s*%"
      }
    ],
    "starter": [
      {
        "name": "3yr Fixed",
        "type": "fixed",
        "termYears": 3,
        "rate": 4.09
      }
    ]
  },
  {
    "lender": "ČSOB Slovensko",
    "url": "https://www.csob.sk/ludia/uvery-a-hypoteky/hypoteka",
    "starter": [
      {
        "name": "3yr Fixed",
        "type": "fixed",
        "termYears": 3,
        "rate": 3.89
      }
    ]
  },
  {
    "lender": "365.bank",
    "url": "https://365.bank/produkty/hypoteka",
    "starter": [
      {
        "name": "3yr Fixed",
        "type": "fixed",
        "termYears": 3,
        "rate": 3.95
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
      const r = await fetchPageTextHeadless(spec.url, { timeoutMs: 22000, waitMs: 2500, locale: "sk-SK" });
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
    country: "SK",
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
