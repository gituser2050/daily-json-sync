// Standalone mortgage rate scraper (ao) - research output for fixedandvariable.com. No AI in runtime path.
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

const L = [
  { lender: "Banco Angolano de Investimentos (BAI)", url: "https://www.bancobai.ao/pt/precario", pdf: "https://www.bancobai.ao/media/rhwnem2m/bai-pre-clientes-particulares.pdf", re: "(\\d+,\\d\\d)%\\s*a\\.a\\.?\\s*\\d*\\s+(\\d+,\\d\\d)%\\s+(?:Notas[^B]{0,40})?Bonificado", kind: "bai" },
  { lender: "Banco de Poupança e Crédito (BPC)", url: "https://www.bpc.ao/Precario/", pdf: "https://www.bpc.ao/File/download.aspx?entity=new_tb_footer_dmi&attribute=new_ficheiro_pdf&ID=5f38c1ae-48c9-ef11-b8e8-000d3aad90f4", re: "2\\.10\\.7\\.[\\s\\S]{0,400}?\\s(7)%\\s+(8)%", kind: "bpcraw" },
  { lender: "Standard Bank Angola", url: "https://www.standardbank.co.ao/", pdf: "https://www.standardbank.co.ao/static_file/Angola/Common%20Content/precario%20BNA/2026/dez2026/SBA_Pre%C3%A7ario_SBA_Particulares_1_jan_2027.pdf", re: "Aviso N\\s*[ºo°]\\s*09/202\\d[\\s\\S]*?(\\d\\.\\d\\d)%\\s+(\\d\\.\\d\\d)%\\s+Isento", kind: "sba" },
  { lender: "Banco Millennium Atlântico", url: "https://atlantico.ao/pt/particulares/para-si/pedir-credito/credito-habitacao-bonificado/", html: "https://atlantico.ao/pt/particulares/para-si/pedir-credito/credito-habitacao-bonificado/", re: "Até 30 Anos\\s+(\\d+,\\d\\d)%\\s+Comissões", kind: "atl" },
];
const START = { "Banco Angolano de Investimentos (BAI)": [7, 7.4], "Banco de Poupança e Crédito (BPC)": [7, 8], "Standard Bank Angola": [7, 7], "Banco Millennium Atlântico": [7, null] };

export async function scrape() {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const lenders = [], products = [];
  for (const s of L) {
    let got = null, method = "pdf", src = s.pdf || s.html;
    try {
      let text = "";
      if (s.pdf) { const r = await fetchPdfText(s.pdf); if (r.ok) text = r.flat; if (!r.ok) console.error("pdffail", s.lender, r.status, r.error || ""); }
      else { const r = await fetchHtmlText(s.html, { lang: "pt" }); method = "http"; if (r.ok) text = r.text; }
      const m = text.match(new RegExp(s.re, "i"));
      if (m) {
        const rate = parseNum(m[1]);
        const apr = s.kind === "atl" ? null : parseNum(m[2]);
        if (rate !== null && rate >= 3 && rate <= 12) got = { rate, apr };
      }
    } catch {}
    const st = START[s.lender];
    const rate = got ? got.rate : st[0];
    const apr = got ? got.apr : st[1];
    products.push(row(s.lender, "Crédito à Habitação Bonificado (subsidised, TAN)", "fixed", 25, rate, s.url, got ? "live" : "starter", apr !== null && apr !== undefined ? { apr, maxLtv: 100 } : { maxLtv: 100 }));
    lenders.push(lrow(s.lender, got ? "ok" : "starter", got ? method : "starter", today, got ? src : s.url, 1));
  }
  for (const s of [
    { lender: "Banco de Fomento Angola (BFA)", url: "https://www.bfa.ao/", rate: 7 },
    { lender: "Caixa Angola", url: "https://www.caixaangola.ao/particulares/creditos/credito-habitacao", rate: 7 },
  ]) {
    products.push(row(s.lender, "Crédito à Habitação Bonificado (subsidised, max TAN per BNA Aviso 9/2024)", "fixed", 25, s.rate, s.url, "starter", { maxLtv: 100 }));
    lenders.push(lrow(s.lender, "starter", "starter", today, s.url, 1));
  }
  products.sort((a, b) => a.rate - b.rate || a.lender.localeCompare(b.lender));
  return {
    country: "AO", currency: "AOA", lastChecked: nowIso,
    referenceRate: { name: "BNA taxa básica de juro (policy rate)", rate: 14.75, sourceUrl: "https://www.bna.ao/", lastUpdated: "2026-09-15", note: "Set by the BNA Monetary Policy Committee on 15/09/2026, as reported by taxa-boa.com (October 2026); recorded during research" },
    lenderSummary: { total: lenders.length, live: lenders.filter(l => l.source === "live").length, starter: lenders.filter(l => l.source === "starter").length },
    lenders, products,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  scrape().then(out => console.log(JSON.stringify(out, null, 2))).catch(err => { console.error(err); process.exit(1); });
}
