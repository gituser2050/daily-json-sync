// Standalone mortgage rate scraper for Tajikistan (TJ)
// Ипотека / қарзи ипотекӣ. Thin market; Eskhata publishes a mortgage rate, Amonatbonk publishes 14% on partner-developer homes.
// Research output for fixedandvariable.com. No AI in runtime path; plain HTTP/PDF only.
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function decodeEntities(s) {
  return s
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;|&apos;|&rsquo;|&#8217;/gi, "'")
    .replace(/&ndash;|&#8211;/gi, "-")
    .replace(/&mdash;|&#8212;/gi, "-")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(parseInt(d, 10)));
}

export function htmlToText(html) {
  return decodeEntities(String(html)
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function curlFetch(url, opts = {}) {
  try {
    const { execFile } = await import("node:child_process");
    const { promisify } = await import("node:util");
    const run = promisify(execFile);
    const args = ["-sSL", "-k", "-m", String(Math.round((opts.timeoutMs || 20000) / 1000)), "-A", UA, "-H", "Accept: text/html,application/xhtml+xml,application/pdf,application/json;q=0.9,*/*;q=0.8", "-H", "Accept-Language: " + (opts.lang || "en;q=0.8"), "-w", "\n__HTTP_STATUS__%{http_code}", url];
    const { stdout } = await run("curl", args, { encoding: "buffer", maxBuffer: 40 * 1024 * 1024 });
    const marker = Buffer.from("\n__HTTP_STATUS__");
    const idx = stdout.lastIndexOf(marker);
    const status = idx >= 0 ? parseInt(stdout.slice(idx + marker.length).toString(), 10) : 0;
    const buf = idx >= 0 ? stdout.slice(0, idx) : stdout;
    return { ok: status >= 200 && status < 300, status, buf, url };
  } catch {
    return { ok: false, status: 0, buf: Buffer.alloc(0) };
  }
}

async function rawFetch(url, opts = {}) {
  const first = await rawFetchNode(url, opts);
  if (first.ok && first.buf.length > 0) return first;
  const second = await curlFetch(url, opts);
  if (second.ok && second.buf.length > 0) return second;
  return first.status ? first : second;
}

async function rawFetchNode(url, opts = {}) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, {
        redirect: "follow",
        headers: { "User-Agent": UA, "Accept": "text/html,application/xhtml+xml,application/pdf,application/json;q=0.9,*/*;q=0.8", "Accept-Language": opts.lang || "en;q=0.8", ...(opts.headers || {}) },
        signal: AbortSignal.timeout(opts.timeoutMs || 20000),
      });
      const buf = Buffer.from(await res.arrayBuffer());
      return { ok: res.ok, status: res.status, buf, url: res.url };
    } catch (e) {
      if (attempt === 1) return { ok: false, status: 0, buf: Buffer.alloc(0), error: String(e && e.cause && e.cause.code || e) };
      await sleep(1500);
    }
  }
}

export async function fetchHtmlText(url, opts = {}) {
  const r = await rawFetch(url, opts);
  if (!r.ok) return { ok: false, status: r.status, text: "" };
  const raw = r.buf.toString("utf8");
  if (/just a moment|attention required|verify you are human|cf-chl/i.test(raw.slice(0, 3000)) && raw.length < 60000) return { ok: false, status: r.status, text: "" };
  return { ok: true, status: r.status, text: htmlToText(raw), raw };
}

export async function fetchPdfText(url, opts = {}) {
  const r = await rawFetch(url, { ...opts, timeoutMs: opts.timeoutMs || 35000 });
  if (!r.ok || r.buf.slice(0, 5).toString("latin1") !== "%PDF-") return { ok: false, status: r.status, text: "" };
  try {
    const { execFileSync } = await import("node:child_process");
    const txt = execFileSync("/usr/bin/pdftotext", ["-layout", "-", "-"], { input: r.buf, maxBuffer: 40 * 1024 * 1024 }).toString("utf8");
    return { ok: true, status: r.status, text: txt, flat: txt.replace(/\s+/g, " ") };
  } catch (e) {
    return { ok: false, status: r.status, text: "", error: String(e).slice(0, 120) };
  }
}

export function parseNum(s) {
  if (s === undefined || s === null) return null;
  let t = String(s).trim().replace(/\s/g, "");
  if (/^\d{1,2},\d{1,3}$/.test(t)) t = t.replace(",", ".");
  else t = t.replace(/,/g, "");
  const v = parseFloat(t);
  return Number.isFinite(v) ? Number(v.toFixed(3)) : null;
}

export function extractPatterns(text, spec, lender) {
  const rows = [];
  const seen = new Set();
  for (const p of spec.patterns || []) {
    let m = null;
    try { m = text.match(new RegExp(p.regex, p.flags || "i")); } catch { m = null; }
    if (!m) continue;
    const rate = parseNum(m[p.group || 1]);
    const minR = p.minRate ?? spec.minRate ?? 0.5;
    const maxR = p.maxRate ?? spec.maxRate ?? 40;
    if (rate === null || rate < minR || rate > maxR) continue;
    const key = p.name + "|" + p.type + "|" + p.termYears;
    if (seen.has(key)) continue;
    seen.add(key);
    let apr = null;
    if (p.aprGroup && m[p.aprGroup]) {
      const a = parseNum(m[p.aprGroup]);
      if (a !== null && a >= minR && a <= maxR + 5) apr = a;
    }
    rows.push(makeRow(lender, p, rate, spec.url, "live", apr));
  }
  return rows;
}

export function makeRow(lender, p, rate, url, source, apr = null) {
  return {
    lender: lender.lender,
    name: p.name,
    type: p.type || "fixed",
    termYears: p.termYears ?? 25,
    maxLtv: p.maxLtv ?? lender.maxLtv ?? 80,
    purpose: p.purpose || "Purchase",
    rate,
    ...(apr !== null && apr !== undefined ? { apr } : (p.apr !== undefined ? { apr: p.apr } : {})),
    ...(p.benchmark ? { benchmark: p.benchmark } : {}),
    fee: p.fee ?? lender.fee ?? "See lender",
    feeNum: p.feeNum ?? 0,
    url: p.url || url,
    source,
  };
}

export function starterRows(lender) {
  return (lender.starter || []).map(st => makeRow(lender, st, st.rate, lender.url, "starter"));
}

const LENDERS = [
  {
    "lender": "Eskhata Bank",
    "url": "https://eskhata.com/loans/mortgage/",
    "sources": [
      {
        "method": "http",
        "url": "https://eskhata.com/loans/mortgage/",
        "patterns": [
          {
            "regex": "Процентная ставка\\s*(\\d{1,2}(?:[.,]\\d+)?)\\s*%\\s*годовых",
            "name": "Mortgage (Ипотека)",
            "type": "fixed",
            "termYears": 10,
            "minRate": 8,
            "maxRate": 35
          }
        ]
      }
    ],
    "starter": [
      {
        "name": "Mortgage (Ипотека)",
        "type": "fixed",
        "termYears": 10,
        "rate": 22
      }
    ],
    "lang": "ru-RU"
  },
  {
    "lender": "Amonatbonk",
    "url": "https://amonatbonk.tj/tj/personal/hypothec/karzi-ipoteki-new-3/",
    "sources": [],
    "starter": [
      {
        "name": "Mortgage Loan (Қарзи ипотекӣ, partner developers)",
        "type": "fixed",
        "termYears": 10,
        "rate": 14
      }
    ],
    "lang": "tg-TJ"
  }
];

const REFERENCE = {
  "url": "https://nbt.tj/tj/",
  "regex": "бозтамвил\\s+(\\d{1,2}[.,]\\d+)\\s*%\\s*Амонати",
  "name": "National Bank of Tajikistan refinancing rate (меъёри бозтамвил)",
  "fallback": 7.0,
  "fallbackDate": "2026-02-02"
};



export async function scrape() {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const lenders = [];
  const products = [];
  const done = new Set();

  for (const L of LENDERS) {
    if (done.has(L.lender)) continue;
    let live = null;
    for (const S of (L.sources || [])) {
      try {
        let r;
        if (S.method === "pdf") r = await fetchPdfText(S.url);
        else if (S.method === "headless") { const bh = await import("../browser-helper.mjs"); const h = await bh.fetchPageTextHeadless(S.url, { timeoutMs: 25000, waitMs: 3000, locale: L.lang || "en-US" }); r = { ok: h.ok, text: (h.text || "").replace(/\s+/g, " ") }; }
        else r = await fetchHtmlText(S.url, { lang: L.lang });
        if (!r.ok) continue;
        const text = S.method === "pdf" ? (S.layout ? r.text : r.flat) : r.text;
        const rows = extractPatterns(text, { ...S, url: L.url }, L);
        if (rows.length) { live = { rows, method: S.method, sourceUrl: S.url }; break; }
      } catch {}
    }
    if (live) {
      products.push(...live.rows);
      lenders.push({ lender: L.lender, status: "ok", source: "live", method: live.method, lastSuccessDate: today, sourceUrl: live.sourceUrl, productCount: live.rows.length });
    } else {
      const rows = starterRows(L);
      products.push(...rows);
      lenders.push({ lender: L.lender, status: "starter", source: "starter", method: "starter", lastSuccessDate: today, sourceUrl: L.url, productCount: rows.length });
    }
  }

  products.sort((a, b) => a.rate - b.rate || a.lender.localeCompare(b.lender));

  let referenceRate = null;
  try {
    const rr = REFERENCE.pdf ? await fetchPdfText(REFERENCE.url) : await fetchHtmlText(REFERENCE.url);
    if (rr.ok) {
      const t = REFERENCE.pdf ? rr.flat : rr.text;
      const m = t.match(new RegExp(REFERENCE.regex, "i"));
      const v = m ? parseNum(m[1]) : null;
      if (v !== null && v > 0 && v < 80) referenceRate = { name: REFERENCE.name, rate: v, sourceUrl: REFERENCE.url, lastUpdated: today };
    }
  } catch {}
  if (!referenceRate && REFERENCE.fallback !== undefined) referenceRate = { name: REFERENCE.name, rate: REFERENCE.fallback, sourceUrl: REFERENCE.url, lastUpdated: REFERENCE.fallbackDate || today, note: "Last published value recorded during research; live read failed" };

  return {
    country: "TJ",
    currency: "TJS",
    lastChecked: nowIso,
    ...(referenceRate ? { referenceRate } : {}),
    lenderSummary: { total: lenders.length, live: lenders.filter(l => l.source === "live").length, starter: lenders.filter(l => l.source === "starter").length },
    lenders,
    products,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  scrape().then(async out => { try { const bh = await import("../browser-helper.mjs"); await bh.closeBrowser(); } catch {} console.log(JSON.stringify(out, null, 2)); }).catch(async err => { try { const bh = await import("../browser-helper.mjs"); await bh.closeBrowser(); } catch {} console.error(err); process.exit(1); });
}
