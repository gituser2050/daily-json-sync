// Standalone mortgage rate scraper for Sweden (SE)
// Plain HTTP first; selective headless Chrome fallback + Hypoteket calculator JSON feed.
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
    .replace(/\s+/g, " ")
    .trim();
}

async function fetchHttp(url, timeoutMs = 12000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      redirect: "follow",
      headers: { "User-Agent": UA, "Accept": "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8", "Accept-Language": "sv-SE,sv;q=0.9,en;q=0.8" },
      signal: ctrl.signal,
    });
    if (!res.ok) return { ok: false, status: res.status, text: "" };
    const raw = await res.text();
    if (/access denied|just a moment|attention required|verify you are human|captcha|incapsula/i.test(raw.slice(0, 1500))) return { ok: false, status: res.status, text: "" };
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
      const m = text.match(new RegExp(p.regex, "i"));
      if (!m) continue;
      const rate = parseNum(m[p.group || 1]);
      if (rate === null || rate < 1.5 || rate > 8.5) continue;
      const key = `${p.name}|${p.type}|${p.termYears}`;
      if (seen.has(key)) continue;
      seen.add(key);
      rows.push({
        lender: spec.lender, name: p.name, type: p.type, termYears: p.termYears,
        maxLtv: p.maxLtv ?? 85, purpose: "Purchase", rate, fee: "0 kr", feeNum: 0, url: spec.url, source: "live",
      });
    } catch {}
  }
  return rows;
}

const SPECS = [
  {
    "lender": "Swedbank",
    "url": "https://www.swedbank.se/privat/boende-och-bolan/bolanerantor.html",
    "patterns": [
      {
        "name": "3m Variable (Rörlig 3 mån)",
        "type": "variable",
        "termYears": 0,
        "regex": "3\\s*m(?:ån(?:ader)?)?\\D{0,25}?(\\d[.,]\\d{1,2})\\s*%"
      },
      {
        "name": "1yr Fixed (1 år)",
        "type": "fixed",
        "termYears": 1,
        "regex": "1\\s*år\\D{0,25}?(\\d[.,]\\d{1,2})\\s*%"
      },
      {
        "name": "2yr Fixed (2 år)",
        "type": "fixed",
        "termYears": 2,
        "regex": "2\\s*år\\D{0,25}?(\\d[.,]\\d{1,2})\\s*%"
      },
      {
        "name": "3yr Fixed (3 år)",
        "type": "fixed",
        "termYears": 3,
        "regex": "3\\s*år\\D{0,25}?(\\d[.,]\\d{1,2})\\s*%"
      },
      {
        "name": "5yr Fixed (5 år)",
        "type": "fixed",
        "termYears": 5,
        "regex": "5\\s*år\\D{0,25}?(\\d[.,]\\d{1,2})\\s*%"
      }
    ],
    "starter": [
      {
        "name": "3m Variable",
        "type": "variable",
        "termYears": 0,
        "rate": 2.85
      },
      {
        "name": "3yr Fixed",
        "type": "fixed",
        "termYears": 3,
        "rate": 3.35
      }
    ]
  },
  {
    "lender": "SEB",
    "url": "https://seb.se/privat/bolan/bolanerantor",
    "patterns": [
      {
        "name": "3m Variable (Snittränta)",
        "type": "variable",
        "termYears": 0,
        "regex": "(\\d[.,]\\d{1,2})\\s*%\\s*Bolån\\s*3\\s*månader\\s*snittränta"
      },
      {
        "name": "3m Variable (Listränta)",
        "type": "variable",
        "termYears": 0,
        "regex": "(\\d[.,]\\d{1,2})\\s*%\\s*Bolån\\s*3\\s*månader\\s*listränta"
      },
      {
        "name": "1yr Fixed (1 år)",
        "type": "fixed",
        "termYears": 1,
        "regex": "1\\s*år\\D{0,25}?(\\d[.,]\\d{1,2})\\s*%"
      },
      {
        "name": "2yr Fixed (2 år)",
        "type": "fixed",
        "termYears": 2,
        "regex": "2\\s*år\\D{0,25}?(\\d[.,]\\d{1,2})\\s*%"
      },
      {
        "name": "3yr Fixed (3 år)",
        "type": "fixed",
        "termYears": 3,
        "regex": "3\\s*år\\D{0,25}?(\\d[.,]\\d{1,2})\\s*%"
      },
      {
        "name": "5yr Fixed (5 år)",
        "type": "fixed",
        "termYears": 5,
        "regex": "5\\s*år\\D{0,25}?(\\d[.,]\\d{1,2})\\s*%"
      }
    ],
    "starter": [
      {
        "name": "3m Variable",
        "type": "variable",
        "termYears": 0,
        "rate": 2.86
      }
    ]
  },
  {
    "lender": "Nordea Sverige",
    "url": "https://www.nordea.se/privat/produkter/bolan/bolanerantor.html",
    "patterns": [
      {
        "name": "3m Variable (Rörlig 3 mån)",
        "type": "variable",
        "termYears": 0,
        "regex": "3\\s*m(?:ån(?:ader)?)?\\D{0,25}?(\\d[.,]\\d{1,2})\\s*%"
      },
      {
        "name": "1yr Fixed (1 år)",
        "type": "fixed",
        "termYears": 1,
        "regex": "1\\s*år\\D{0,25}?(\\d[.,]\\d{1,2})\\s*%"
      },
      {
        "name": "2yr Fixed (2 år)",
        "type": "fixed",
        "termYears": 2,
        "regex": "2\\s*år\\D{0,25}?(\\d[.,]\\d{1,2})\\s*%"
      },
      {
        "name": "3yr Fixed (3 år)",
        "type": "fixed",
        "termYears": 3,
        "regex": "3\\s*år\\D{0,25}?(\\d[.,]\\d{1,2})\\s*%"
      },
      {
        "name": "5yr Fixed (5 år)",
        "type": "fixed",
        "termYears": 5,
        "regex": "5\\s*år\\D{0,25}?(\\d[.,]\\d{1,2})\\s*%"
      }
    ],
    "starter": [
      {
        "name": "3m Variable",
        "type": "variable",
        "termYears": 0,
        "rate": 2.94
      }
    ]
  },
  {
    "lender": "Länsförsäkringar Bank",
    "url": "https://www.lansforsakringar.se/stockholm/privat/bank/bolan/bolaneranta/",
    "patterns": [
      {
        "name": "3m Variable (Rörlig 3 mån)",
        "type": "variable",
        "termYears": 0,
        "regex": "3\\s*m(?:ån(?:ader)?)?\\D{0,25}?(\\d[.,]\\d{1,2})\\s*%"
      },
      {
        "name": "1yr Fixed (1 år)",
        "type": "fixed",
        "termYears": 1,
        "regex": "1\\s*år\\D{0,25}?(\\d[.,]\\d{1,2})\\s*%"
      },
      {
        "name": "2yr Fixed (2 år)",
        "type": "fixed",
        "termYears": 2,
        "regex": "2\\s*år\\D{0,25}?(\\d[.,]\\d{1,2})\\s*%"
      },
      {
        "name": "3yr Fixed (3 år)",
        "type": "fixed",
        "termYears": 3,
        "regex": "3\\s*år\\D{0,25}?(\\d[.,]\\d{1,2})\\s*%"
      },
      {
        "name": "5yr Fixed (5 år)",
        "type": "fixed",
        "termYears": 5,
        "regex": "5\\s*år\\D{0,25}?(\\d[.,]\\d{1,2})\\s*%"
      }
    ],
    "starter": [
      {
        "name": "3m Variable",
        "type": "variable",
        "termYears": 0,
        "rate": 2.87
      }
    ]
  },
  {
    "lender": "Danske Bank Sverige",
    "url": "https://danskebank.se/privat/produkter/bolan/aktuella-bolanerantor",
    "patterns": [
      {
        "name": "3m Variable (Rörlig 3 mån)",
        "type": "variable",
        "termYears": 0,
        "regex": "3\\s*m(?:ån(?:ader)?)?\\D{0,25}?(\\d[.,]\\d{1,2})\\s*%"
      },
      {
        "name": "1yr Fixed (1 år)",
        "type": "fixed",
        "termYears": 1,
        "regex": "1\\s*år\\D{0,25}?(\\d[.,]\\d{1,2})\\s*%"
      },
      {
        "name": "2yr Fixed (2 år)",
        "type": "fixed",
        "termYears": 2,
        "regex": "2\\s*år\\D{0,25}?(\\d[.,]\\d{1,2})\\s*%"
      },
      {
        "name": "3yr Fixed (3 år)",
        "type": "fixed",
        "termYears": 3,
        "regex": "3\\s*år\\D{0,25}?(\\d[.,]\\d{1,2})\\s*%"
      },
      {
        "name": "5yr Fixed (5 år)",
        "type": "fixed",
        "termYears": 5,
        "regex": "5\\s*år\\D{0,25}?(\\d[.,]\\d{1,2})\\s*%"
      }
    ],
    "starter": [
      {
        "name": "3m Variable",
        "type": "variable",
        "termYears": 0,
        "rate": 2.9
      }
    ]
  },
  {
    "lender": "ICA Banken",
    "url": "https://www.icabanken.se/lana/bolan/bolanerantor/",
    "patterns": [
      {
        "name": "3m Variable (Rörlig 3 mån)",
        "type": "variable",
        "termYears": 0,
        "regex": "3\\s*m(?:ån(?:ader)?)?\\D{0,25}?(\\d[.,]\\d{1,2})\\s*%"
      },
      {
        "name": "1yr Fixed (1 år)",
        "type": "fixed",
        "termYears": 1,
        "regex": "1\\s*år\\D{0,25}?(\\d[.,]\\d{1,2})\\s*%"
      },
      {
        "name": "2yr Fixed (2 år)",
        "type": "fixed",
        "termYears": 2,
        "regex": "2\\s*år\\D{0,25}?(\\d[.,]\\d{1,2})\\s*%"
      },
      {
        "name": "3yr Fixed (3 år)",
        "type": "fixed",
        "termYears": 3,
        "regex": "3\\s*år\\D{0,25}?(\\d[.,]\\d{1,2})\\s*%"
      },
      {
        "name": "5yr Fixed (5 år)",
        "type": "fixed",
        "termYears": 5,
        "regex": "5\\s*år\\D{0,25}?(\\d[.,]\\d{1,2})\\s*%"
      }
    ],
    "starter": [
      {
        "name": "3m Variable",
        "type": "variable",
        "termYears": 0,
        "rate": 2.75
      }
    ]
  },
  {
    "lender": "Stabelo",
    "url": "https://www.stabelo.se/bolanerantor",
    "patterns": [
      {
        "name": "3m Variable (Snittränta)",
        "type": "variable",
        "termYears": 0,
        "regex": "(?:nov|dec|okt)\\s*202\\d\\s+(\\d[.,]\\d{1,2})\\s*%"
      },
      {
        "name": "1yr Fixed (Snittränta)",
        "type": "fixed",
        "termYears": 1,
        "regex": "(?:nov|dec|okt)\\s*202\\d\\s+\\d[.,]\\d{1,2}\\s*%\\s+(\\d[.,]\\d{1,2})\\s*%"
      },
      {
        "name": "2yr Fixed (Snittränta)",
        "type": "fixed",
        "termYears": 2,
        "regex": "(?:nov|dec|okt)\\s*202\\d\\s+(?:\\d[.,]\\d{1,2}\\s*%\\s+){2}(\\d[.,]\\d{1,2})\\s*%"
      },
      {
        "name": "3yr Fixed (Snittränta)",
        "type": "fixed",
        "termYears": 3,
        "regex": "(?:nov|dec|okt)\\s*202\\d\\s+(?:\\d[.,]\\d{1,2}\\s*%\\s+){3}(\\d[.,]\\d{1,2})\\s*%"
      }
    ],
    "starter": [
      {
        "name": "3m Variable",
        "type": "variable",
        "termYears": 0,
        "rate": 2.84
      }
    ]
  },
  {
    "lender": "SBAB",
    "url": "https://www.sbab.se/1/privat/vara_rantor.html",
    "patterns": [
      {
        "name": "3m Variable (Rörlig 3 mån)",
        "type": "variable",
        "termYears": 0,
        "regex": "3\\s*m(?:ån(?:ader)?)?\\D{0,25}?(\\d[.,]\\d{1,2})\\s*%"
      },
      {
        "name": "1yr Fixed (1 år)",
        "type": "fixed",
        "termYears": 1,
        "regex": "1\\s*år\\D{0,25}?(\\d[.,]\\d{1,2})\\s*%"
      },
      {
        "name": "2yr Fixed (2 år)",
        "type": "fixed",
        "termYears": 2,
        "regex": "2\\s*år\\D{0,25}?(\\d[.,]\\d{1,2})\\s*%"
      },
      {
        "name": "3yr Fixed (3 år)",
        "type": "fixed",
        "termYears": 3,
        "regex": "3\\s*år\\D{0,25}?(\\d[.,]\\d{1,2})\\s*%"
      },
      {
        "name": "5yr Fixed (5 år)",
        "type": "fixed",
        "termYears": 5,
        "regex": "5\\s*år\\D{0,25}?(\\d[.,]\\d{1,2})\\s*%"
      }
    ],
    "starter": [
      {
        "name": "3m Variable",
        "type": "variable",
        "termYears": 0,
        "rate": 3.07
      }
    ]
  },
  {
    "lender": "Landshypotek Bank",
    "url": "https://www.landshypotek.se/lana/bolanerantor/",
    "patterns": [
      {
        "name": "3m Variable (Rörlig 3 mån)",
        "type": "variable",
        "termYears": 0,
        "regex": "3\\s*m(?:ån(?:ader)?)?\\D{0,25}?(\\d[.,]\\d{1,2})\\s*%"
      },
      {
        "name": "1yr Fixed (1 år)",
        "type": "fixed",
        "termYears": 1,
        "regex": "1\\s*år\\D{0,25}?(\\d[.,]\\d{1,2})\\s*%"
      },
      {
        "name": "2yr Fixed (2 år)",
        "type": "fixed",
        "termYears": 2,
        "regex": "2\\s*år\\D{0,25}?(\\d[.,]\\d{1,2})\\s*%"
      },
      {
        "name": "3yr Fixed (3 år)",
        "type": "fixed",
        "termYears": 3,
        "regex": "3\\s*år\\D{0,25}?(\\d[.,]\\d{1,2})\\s*%"
      },
      {
        "name": "5yr Fixed (5 år)",
        "type": "fixed",
        "termYears": 5,
        "regex": "5\\s*år\\D{0,25}?(\\d[.,]\\d{1,2})\\s*%"
      }
    ],
    "starter": [
      {
        "name": "3m Variable",
        "type": "variable",
        "termYears": 0,
        "rate": 2.84
      }
    ]
  },
  {
    "lender": "Ålandsbanken Sverige",
    "url": "https://www.alandsbanken.se/banktjanster/lana-pengar/bolan",
    "patterns": [
      {
        "name": "3m Variable (Rörlig 3 mån)",
        "type": "variable",
        "termYears": 0,
        "regex": "3\\s*m(?:ån(?:ader)?)?\\D{0,25}?(\\d[.,]\\d{1,2})\\s*%"
      },
      {
        "name": "1yr Fixed (1 år)",
        "type": "fixed",
        "termYears": 1,
        "regex": "1\\s*år\\D{0,25}?(\\d[.,]\\d{1,2})\\s*%"
      },
      {
        "name": "2yr Fixed (2 år)",
        "type": "fixed",
        "termYears": 2,
        "regex": "2\\s*år\\D{0,25}?(\\d[.,]\\d{1,2})\\s*%"
      },
      {
        "name": "3yr Fixed (3 år)",
        "type": "fixed",
        "termYears": 3,
        "regex": "3\\s*år\\D{0,25}?(\\d[.,]\\d{1,2})\\s*%"
      },
      {
        "name": "5yr Fixed (5 år)",
        "type": "fixed",
        "termYears": 5,
        "regex": "5\\s*år\\D{0,25}?(\\d[.,]\\d{1,2})\\s*%"
      }
    ],
    "starter": [
      {
        "name": "3m Variable",
        "type": "variable",
        "termYears": 0,
        "rate": 4.25
      }
    ]
  },
  {
    "lender": "Handelsbanken",
    "url": "https://www.handelsbanken.se/sv/privat/bolan/bolanerantor",
    "headlessOnly": true,
    "patterns": [
      {
        "name": "3m Variable (Rörlig 3 mån)",
        "type": "variable",
        "termYears": 0,
        "regex": "3\\s*m(?:ån(?:ader)?)?\\D{0,25}?(\\d[.,]\\d{1,2})\\s*%"
      },
      {
        "name": "1yr Fixed (1 år)",
        "type": "fixed",
        "termYears": 1,
        "regex": "1\\s*år\\D{0,25}?(\\d[.,]\\d{1,2})\\s*%"
      },
      {
        "name": "2yr Fixed (2 år)",
        "type": "fixed",
        "termYears": 2,
        "regex": "2\\s*år\\D{0,25}?(\\d[.,]\\d{1,2})\\s*%"
      },
      {
        "name": "3yr Fixed (3 år)",
        "type": "fixed",
        "termYears": 3,
        "regex": "3\\s*år\\D{0,25}?(\\d[.,]\\d{1,2})\\s*%"
      },
      {
        "name": "5yr Fixed (5 år)",
        "type": "fixed",
        "termYears": 5,
        "regex": "5\\s*år\\D{0,25}?(\\d[.,]\\d{1,2})\\s*%"
      }
    ],
    "starter": [
      {
        "name": "3m Variable",
        "type": "variable",
        "termYears": 0,
        "rate": 2.79
      }
    ]
  },
  {
    "lender": "Skandia",
    "url": "https://www.skandia.se/lana/bolan/bolanerantor/",
    "headlessOnly": true,
    "patterns": [
      {
        "name": "3m Variable (Rörlig 3 mån)",
        "type": "variable",
        "termYears": 0,
        "regex": "3\\s*m(?:ån(?:ader)?)?\\D{0,25}?(\\d[.,]\\d{1,2})\\s*%"
      },
      {
        "name": "1yr Fixed (1 år)",
        "type": "fixed",
        "termYears": 1,
        "regex": "1\\s*år\\D{0,25}?(\\d[.,]\\d{1,2})\\s*%"
      },
      {
        "name": "2yr Fixed (2 år)",
        "type": "fixed",
        "termYears": 2,
        "regex": "2\\s*år\\D{0,25}?(\\d[.,]\\d{1,2})\\s*%"
      },
      {
        "name": "3yr Fixed (3 år)",
        "type": "fixed",
        "termYears": 3,
        "regex": "3\\s*år\\D{0,25}?(\\d[.,]\\d{1,2})\\s*%"
      },
      {
        "name": "5yr Fixed (5 år)",
        "type": "fixed",
        "termYears": 5,
        "regex": "5\\s*år\\D{0,25}?(\\d[.,]\\d{1,2})\\s*%"
      }
    ],
    "starter": [
      {
        "name": "3m Variable",
        "type": "variable",
        "termYears": 0,
        "rate": 2.58
      }
    ]
  },
  {
    "lender": "Hypoteket",
    "url": "https://www.hypoteket.com/bolanerantor",
    "starter": [
      {
        "name": "3m Variable",
        "type": "variable",
        "termYears": 0,
        "rate": 2.85,
        "maxLtv": 65
      },
      {
        "name": "3yr Fixed",
        "type": "fixed",
        "termYears": 3,
        "rate": 3.25,
        "maxLtv": 65
      }
    ]
  },
  {
    "lender": "Bluestep Bank",
    "url": "https://www.bluestep.se/bolan/bolaneranta/",
    "starter": [
      {
        "name": "3m Variable (Specialist)",
        "type": "variable",
        "termYears": 0,
        "rate": 5.45,
        "maxLtv": 85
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

  const httpSpecs = SPECS.filter(s => s.patterns && s.patterns.length > 0 && !s.headlessOnly);
  const httpResults = await Promise.all(httpSpecs.map(async spec => {
    const r = await fetchHttp(spec.url);
    return { spec, rows: r.ok ? extractProducts(r.text, spec) : [] };
  }));

  const needHeadless = SPECS.filter(s => s.patterns && s.patterns.length > 0 && s.headlessOnly);
  for (const { spec, rows } of httpResults) {
    if (rows.length > 0) {
      liveSet.add(spec.lender);
      products.push(...rows);
      lenders.push({ lender: spec.lender, status: "ok", source: "live", method: "http", lastSuccessDate: today, sourceUrl: spec.url, productCount: rows.length });
    }
  }

  if (needHeadless.length > 0) {
    const hlResults = await runHeadlessBatch(needHeadless, async spec => {
      const r = await fetchPageTextHeadless(spec.url, { timeoutMs: 22000, waitMs: 2500, locale: "sv-SE" });
      return { spec, rows: r.ok ? extractProducts(r.text, spec) : [] };
    }, 4);
    for (const { spec, rows } of hlResults) {
      if (rows.length > 0) {
        liveSet.add(spec.lender);
        products.push(...rows);
        lenders.push({ lender: spec.lender, status: "ok", source: "live", method: "headless", lastSuccessDate: today, sourceUrl: spec.url, productCount: rows.length });
      }
    }
  }

  // Calculator JSON feed for Hypoteket (method: "calculator-feed")
  if (!liveSet.has("Hypoteket")) {
    try {
      const hUrl = "https://www.hypoteket.com/bolanerantor";
      const hRes = await fetch(hUrl, { headers: { "User-Agent": UA }, redirect: "follow" });
      if (hRes.ok) {
        const html = await hRes.text();
        const buildId = html.match(/builds\/meta\/([a-f0-9-]+)\.json/)?.[1];
        if (buildId) {
          const pRes = await fetch("https://hypoteket.com/_payload.json?" + buildId, { headers: { "User-Agent": UA } });
          if (pRes.ok) {
            const arr = await pRes.json();
            const map = { threeMonth: ["3m Variable (Rörlig 3 mån)", "variable", 0], oneYear: ["1yr Fixed (1 år)", "fixed", 1], twoYear: ["2yr Fixed (2 år)", "fixed", 2], threeYear: ["3yr Fixed (3 år)", "fixed", 3], fiveYear: ["5yr Fixed (5 år)", "fixed", 5] };
            const rows = [];
            for (const item of arr) {
              if (item && typeof item === "object" && !Array.isArray(item) && typeof item.interestTerm === "number" && typeof item.rate === "number") {
                const termKey = arr[item.interestTerm];
                const rateVal = arr[item.rate];
                const aprVal = typeof item.effectiveInterestRate === "number" ? arr[item.effectiveInterestRate] : null;
                if (map[termKey] && typeof rateVal === "number" && rateVal >= 1.5 && rateVal <= 8.5) {
                  const [name, type, termYears] = map[termKey];
                  rows.push({
                    lender: "Hypoteket", name, type, termYears, maxLtv: 65, purpose: "Purchase",
                    rate: Number(rateVal.toFixed(2)),
                    ...(typeof aprVal === "number" ? { apr: Number(aprVal.toFixed(2)) } : {}),
                    fee: "0 kr", feeNum: 0, url: hUrl, source: "live",
                  });
                }
              }
            }
            if (rows.length > 0) {
              liveSet.add("Hypoteket");
              products.push(...rows);
              lenders.push({ lender: "Hypoteket", status: "ok", source: "live", method: "calculator-feed", lastSuccessDate: today, sourceUrl: hUrl, productCount: rows.length });
            }
          }
        }
      }
    } catch {}
  }

  for (const spec of SPECS) {
    if (liveSet.has(spec.lender)) continue;
    const rows = (spec.starter || []).map(st => ({
      lender: spec.lender, name: st.name, type: st.type, termYears: st.termYears,
      maxLtv: st.maxLtv ?? 85, purpose: "Purchase", rate: st.rate, fee: "0 kr", feeNum: 0, url: spec.url, source: "starter",
    }));
    products.push(...rows);
    lenders.push({ lender: spec.lender, status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: spec.url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.feeNum - b.feeNum || a.lender.localeCompare(b.lender));
  return {
    country: "SE", currency: "SEK", lastChecked: nowIso,
    lenderSummary: { total: lenders.length, live: lenders.filter(l => l.source === "live").length, starter: lenders.filter(l => l.source === "starter").length },
    lenders, products,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  scrape().then(async out => { await closeBrowser(); console.log(JSON.stringify(out, null, 2)); })
    .catch(async err => { await closeBrowser(); console.error(err); process.exit(1); });
}
