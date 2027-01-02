// Standalone mortgage rate scraper for Czech Republic (CZ)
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
        "Accept-Language": "cs-CZ,cs;q=0.9,en;q=0.8",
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
        maxLtv: p.maxLtv ?? spec.maxLtv ?? 80,
        purpose: p.purpose || "Purchase",
        rate,
        ...(apr !== null ? { apr } : {}),
        fee: p.fee ?? "0 Kč",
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
    "lender": "Česká spořitelna",
    "url": "https://www.csas.cz/cs/osobni-finance/hypoteky/hypoteka",
    "patterns": [
      {
        "name": "3yr Fixed (Hypotéka)",
        "type": "fixed",
        "termYears": 3,
        "regex": "(?:od|úrokem\\s*od)\\s*(\\d[.,]\\d{1,2})\\s*%"
      }
    ],
    "starter": [
      {
        "name": "3yr Fixed",
        "type": "fixed",
        "termYears": 3,
        "rate": 5.49
      }
    ]
  },
  {
    "lender": "Komerční banka",
    "url": "https://www.kb.cz/cs/obcane/pujcky/hypoteky",
    "patterns": [
      {
        "name": "3yr Fixed (Hypotéka)",
        "type": "fixed",
        "termYears": 3,
        "regex": "hypotékou\\s*od\\s*(\\d[.,]\\d{1,2})\\s*%"
      }
    ],
    "starter": [
      {
        "name": "3yr Fixed",
        "type": "fixed",
        "termYears": 3,
        "rate": 5.69
      }
    ]
  },
  {
    "lender": "Air Bank",
    "url": "https://www.airbank.cz/produkty/hypoteka/",
    "patterns": [
      {
        "name": "2yr Fixed (Fixace 2 roky)",
        "type": "fixed",
        "termYears": 2,
        "regex": "2\\s*roky\\s*(\\d[.,]\\d{1,2})\\s*%"
      },
      {
        "name": "3yr Fixed (Fixace 3 roky)",
        "type": "fixed",
        "termYears": 3,
        "regex": "3\\s*roky\\s*(\\d[.,]\\d{1,2})\\s*%"
      },
      {
        "name": "5yr Fixed (Fixace 5 let)",
        "type": "fixed",
        "termYears": 5,
        "regex": "5\\s*let\\s*(\\d[.,]\\d{1,2})\\s*%"
      },
      {
        "name": "7yr Fixed (Fixace 7 let)",
        "type": "fixed",
        "termYears": 7,
        "regex": "7\\s*let\\s*(\\d[.,]\\d{1,2})\\s*%"
      },
      {
        "name": "10yr Fixed (Fixace 10 let)",
        "type": "fixed",
        "termYears": 10,
        "regex": "10\\s*let\\s*(\\d[.,]\\d{1,2})\\s*%"
      }
    ],
    "starter": [
      {
        "name": "3yr Fixed",
        "type": "fixed",
        "termYears": 3,
        "rate": 5.39
      }
    ]
  },
  {
    "lender": "Fio banka",
    "url": "https://www.fio.cz/hypoteka",
    "patterns": [
      {
        "name": "3yr Fixed (Fio hypotéka)",
        "type": "fixed",
        "termYears": 3,
        "regex": "Koupě\\s*(\\d[.,]\\d{1,2})\\s*%"
      }
    ],
    "starter": [
      {
        "name": "3yr Fixed",
        "type": "fixed",
        "termYears": 3,
        "rate": 5.08
      }
    ]
  },
  {
    "lender": "Moneta Money Bank",
    "url": "https://www.moneta.cz/hypoteky/srovnani-hypotek",
    "headlessOnly": true,
    "patterns": [
      {
        "name": "3yr Fixed (Hypotéka)",
        "type": "fixed",
        "termYears": 3,
        "regex": "Moneta\\s*Bank\\s*(\\d[.,]\\d{1,2})\\s*%"
      }
    ],
    "starter": [
      {
        "name": "3yr Fixed",
        "type": "fixed",
        "termYears": 3,
        "rate": 4.99
      }
    ]
  },
  {
    "lender": "ČSOB Hypoteční banka",
    "url": "https://www.csob.cz/lide/bydleni/bez-hranic",
    "starter": [
      {
        "name": "3yr Fixed",
        "type": "fixed",
        "termYears": 3,
        "rate": 5.19
      },
      {
        "name": "5yr Fixed",
        "type": "fixed",
        "termYears": 5,
        "rate": 5.29
      }
    ]
  },
  {
    "lender": "Raiffeisenbank",
    "url": "https://www.rb.cz/osobni/bydleni/hypoteka",
    "starter": [
      {
        "name": "3yr Fixed",
        "type": "fixed",
        "termYears": 3,
        "rate": 4.99
      },
      {
        "name": "5yr Fixed",
        "type": "fixed",
        "termYears": 5,
        "rate": 5.19
      }
    ]
  },
  {
    "lender": "UniCredit Bank CZ",
    "url": "https://www.unicreditbank.cz/cs/obcane/uvery/hypoteky.html",
    "starter": [
      {
        "name": "3yr Fixed",
        "type": "fixed",
        "termYears": 3,
        "rate": 4.89
      }
    ]
  },
  {
    "lender": "mBank CZ",
    "url": "https://www.mbank.cz/individualni/hypoteky/mhypoteka/",
    "starter": [
      {
        "name": "3yr Fixed",
        "type": "fixed",
        "termYears": 3,
        "rate": 5.19
      }
    ]
  },
  {
    "lender": "Partners Banka",
    "url": "https://www.partnersbanka.cz/hypoteka",
    "starter": [
      {
        "name": "3yr Fixed",
        "type": "fixed",
        "termYears": 3,
        "rate": 4.99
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
      const r = await fetchPageTextHeadless(spec.url, { timeoutMs: 22000, waitMs: 2500, locale: "cs-CZ" });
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

  // 2b. Interactive calculator example for ČSOB Hypoteční banka (method: "calculator-example")
  if (!liveSet.has("ČSOB Hypoteční banka")) {
    let ctx = null;
    try {
      const cUrl = "https://www.csob.cz/lide/bydleni/bez-hranic";
      const { chromium } = await import("playwright-core");
      const browser = await chromium.launch({
        executablePath: "/usr/bin/google-chrome",
        headless: true,
        args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-blink-features=AutomationControlled"],
      });
      try {
        ctx = await browser.newContext({ userAgent: UA, viewport: { width: 1440, height: 900 }, locale: "cs-CZ" });
        const page = await ctx.newPage();
        await page.goto(cUrl, { waitUntil: "domcontentloaded", timeout: 22000 });
        await page.waitForLoadState("networkidle", { timeout: 6000 }).catch(() => {});
        await page.waitForTimeout(3000);
        await page.evaluate(() => {
          const b = [...document.querySelectorAll("button, a")].find(el => /souhlasím|přijmout|accept/i.test(el.textContent || ""));
          if (b) b.click();
        }).catch(() => {});
        await page.waitForTimeout(2000);
        const txt = await page.evaluate(() => (document.body?.innerText || "").replace(/\s+/g, " ")).catch(() => "");
        const rows = [];
        for (const [yrs, pat] of [[1, "1\\s*rok\\s*(\\d[.,]\\d{1,2})\\s*%"], [3, "3\\s*roky\\s*(\\d[.,]\\d{1,2})\\s*%"], [5, "5\\s*let\\s*(\\d[.,]\\d{1,2})\\s*%"], [7, "7\\s*let\\s*(\\d[.,]\\d{1,2})\\s*%"], [10, "10\\s*let\\s*(\\d[.,]\\d{1,2})\\s*%"]]) {
          const m = txt.match(new RegExp(pat, "i"));
          const rate = m ? parseNum(m[1]) : null;
          if (rate !== null && rate >= 3.0 && rate <= 9.0) {
            rows.push({ lender: "ČSOB Hypoteční banka", name: `${yrs}yr Fixed (Example Loan)`, type: "fixed", termYears: yrs, maxLtv: 80, purpose: "Purchase", rate, fee: "0 Kč", feeNum: 0, url: cUrl, source: "live" });
          }
        }
        if (rows.length > 0) {
          liveSet.add("ČSOB Hypoteční banka");
          products.push(...rows);
          lenders.push({ lender: "ČSOB Hypoteční banka", status: "ok", source: "live", method: "calculator-example", lastSuccessDate: today, sourceUrl: cUrl, productCount: rows.length });
        }
      } finally {
        if (ctx) await ctx.close().catch(() => {});
        await browser.close().catch(() => {});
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
      fee: st.fee ?? "0 Kč",
      feeNum: st.feeNum ?? 0,
      url: spec.url,
      source: "starter",
    }));
    products.push(...rows);
    lenders.push({ lender: spec.lender, status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: spec.url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.feeNum - b.feeNum || a.lender.localeCompare(b.lender));
  return {
    country: "CZ",
    currency: "CZK",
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
