// Standalone mortgage rate scraper (mz) - research output for fixedandvariable.com. No AI in runtime path.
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

function row(lender, name, type, termYears, rate, url, source, extra = {}) {
  return { lender, name, type, termYears, maxLtv: extra.maxLtv ?? 80, purpose: extra.purpose || "Purchase", rate, ...(extra.apr !== undefined ? { apr: extra.apr } : {}), ...(extra.benchmark ? { benchmark: extra.benchmark } : {}), fee: extra.fee || "See lender", feeNum: 0, url, source };
}
function lrow(lender, status, method, today, sourceUrl, productCount) {
  return { lender, status, source: status === "ok" ? "live" : "starter", method, lastSuccessDate: today, sourceUrl, productCount };
}

const AMB = "https://amb.co.mz/";
const FALLBACK_PDF = "https://amb.co.mz/wp-content/uploads/2026/12/Prime-Rate-e-Spread-de-Risco-de-Janeiro-de-2027-Bancos-Comerciais-e-Microfinancas.pdf";
const BANKS = [
  ["BCI", "BCI (Banco Comercial e de Investimentos)", "https://www.bci.co.mz/", 4.5],
  ["MBIM", "Millennium bim", "https://www.millenniumbim.co.mz/", 1.2],
  ["Standard Bank", "Standard Bank Moçambique", "https://www.standardbank.co.mz/Produtos/Particulares/Credito-Habitacao", 1.0],
  ["ABSA", "Absa Bank Moçambique", "https://www.absa.co.mz/", 2.75],
  ["Nedbank", "Nedbank Moçambique", "https://www.nedbank.co.mz/", 2.5],
  ["Moza Banco", "Moza Banco", "https://www.mozabanco.co.mz/", 5.0],
  ["FNB", "FNB Moçambique", "https://www.fnb.co.mz/", 5.0],
  ["Access Bank", "Access Bank Moçambique", "https://mozambique.accessbankplc.com/", 4.0],
  ["Vista Bank", "Vista Bank Moçambique", "https://www.vistabankgroup.com/", 6.0],
  ["First Capital Bank", "First Capital Bank Moçambique", "https://firstcapitalbank.co.mz/", 6.0],
  ["UBA", "UBA Moçambique", "https://www.ubamozambique.com/", 2.0],
];

export async function scrape() {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  let pdfUrl = FALLBACK_PDF;
  try {
    const h = await fetchHtmlText(AMB, { lang: "pt" });
    const links = [...(h.raw || "").matchAll(/href="([^"]+\.pdf)"/gi)].map(m => m[1]).filter(u => /prime-rate|spread/i.test(u) && /bancos/i.test(u));
    if (links.length) pdfUrl = links[0];
  } catch {}
  let text = "";
  const r = await fetchPdfText(pdfUrl);
  if (r.ok) text = r.text;
  let prime = null;
  const pm = text.replace(/\s+/g, " ").match(/Prime Rate do Sistema Financeiro Mo[çc]ambicano\s+(\d+,\d+)%/i);
  if (pm) prime = parseNum(pm[1]);
  const section = text.split(/Microfinan/i)[0] || text;
  const lenders = [], products = [];
  for (const [key, name, url, fb] of BANKS) {
    let spread = null;
    const re = new RegExp("^\\s*\\d+\\.\\s*" + key.replace(/ /g, "\\s*") + "\\s+(\\d+(?:,\\d+)?)%", "mi");
    const m = section.match(re);
    if (m) spread = parseNum(m[1]);
    const live = prime !== null && spread !== null;
    const sp = live ? spread : fb;
    const pr = prime !== null ? prime : 15.5;
    const rate = Number((pr + sp).toFixed(2));
    products.push(row(name, "Crédito Habitação (Prime Rate + standardised housing spread " + String(sp).replace(".", ",") + "%)", "variable", 20, rate, url, live ? "live" : "starter", { benchmark: "Prime Rate do Sistema Financeiro Moçambicano " + String(pr).replace(".", ",") + "% + spread " + String(sp).replace(".", ",") + "%" }));
    lenders.push(lrow(name, live ? "ok" : "starter", live ? "pdf" : "starter", today, live ? pdfUrl : url, 1));
  }
  products.sort((a, b) => a.rate - b.rate || a.lender.localeCompare(b.lender));
  return {
    country: "MZ", currency: "MZN", lastChecked: nowIso,
    referenceRate: prime !== null
      ? { name: "Prime Rate do Sistema Financeiro Moçambicano (BM/AMB)", rate: prime, sourceUrl: pdfUrl, lastUpdated: today }
      : { name: "Prime Rate do Sistema Financeiro Moçambicano (BM/AMB)", rate: 15.5, sourceUrl: FALLBACK_PDF, lastUpdated: "2027-01-01", note: "January 2027 value recorded during research; live read failed" },
    lenderSummary: { total: lenders.length, live: lenders.filter(l => l.source === "live").length, starter: lenders.filter(l => l.source === "starter").length },
    lenders, products,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  scrape().then(out => console.log(JSON.stringify(out, null, 2))).catch(err => { console.error(err); process.exit(1); });
}
