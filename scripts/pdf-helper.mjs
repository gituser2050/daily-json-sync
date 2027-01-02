// PDF helper for pass-2 research: download a PDF politely and extract text with pdfjs-dist (pure JS, runs on GitHub runners).
// Layout-aware: groups text items into lines by y position and orders by x.
import fs from "fs";
import crypto from "crypto";
import path from "path";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const CACHE = process.env.PASS2_PDF_CACHE || path.join("/tmp", "pass2-pdf-cache");

export async function downloadPdf(url, opts = {}) {
  fs.mkdirSync(CACHE, { recursive: true });
  const key = crypto.createHash("sha1").update(url).digest("hex").slice(0, 16);
  const file = path.join(CACHE, key + ".pdf");
  if (!opts.fresh && fs.existsSync(file) && fs.statSync(file).size > 500) return { ok: true, file, cached: true, status: 200 };
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), opts.timeoutMs || 30000);
  try {
    const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/pdf,*/*", ...(opts.referer ? { Referer: opts.referer } : {}) }, redirect: "follow", signal: ctrl.signal });
    const buf = Buffer.from(await res.arrayBuffer());
    if (!res.ok) return { ok: false, status: res.status, error: "HTTP " + res.status };
    if (buf.slice(0, 5).toString("latin1") !== "%PDF-") return { ok: false, status: res.status, error: "not a PDF (" + (res.headers.get("content-type") || "") + ")" };
    fs.writeFileSync(file, buf);
    return { ok: true, file, status: res.status, bytes: buf.length, lastModified: res.headers.get("last-modified") };
  } catch (e) {
    return { ok: false, status: 0, error: String(e).slice(0, 160) };
  } finally { clearTimeout(t); }
}

export async function pdfToPages(file, opts = {}) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const data = new Uint8Array(fs.readFileSync(file));
  const doc = await pdfjs.getDocument({ data, useSystemFonts: true, isEvalSupported: false, disableFontFace: true, verbosity: 0 }).promise;
  const pages = [];
  const maxPages = Math.min(doc.numPages, opts.maxPages || 40);
  for (let p = 1; p <= maxPages; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    const items = tc.items.filter(i => i.str && i.str.trim()).map(i => ({ s: i.str, x: i.transform[4], y: i.transform[5], w: i.width }));
    // group into lines
    items.sort((a, b) => b.y - a.y || a.x - b.x);
    const lines = [];
    for (const it of items) {
      const line = lines.find(l => Math.abs(l.y - it.y) <= 2.5);
      if (line) line.items.push(it); else lines.push({ y: it.y, items: [it] });
    }
    const textLines = lines.map(l => {
      l.items.sort((a, b) => a.x - b.x);
      let out = "";
      let prevEnd = null;
      for (const it of l.items) {
        if (prevEnd !== null) out += (it.x - prevEnd > 12 ? "   |   " : " ");
        out += it.s.trim();
        prevEnd = it.x + (it.w || 0);
      }
      return out.replace(/\s+/g, " ").trim();
    });
    pages.push({ page: p, lines: textLines, text: textLines.join("\n") });
  }
  const info = { numPages: doc.numPages };
  await doc.destroy();
  return { info, pages, text: pages.map(p => p.text).join("\n\n") };
}

export async function fetchPdfText(url, opts = {}) {
  const d = await downloadPdf(url, opts);
  if (!d.ok) return { ok: false, url, ...d };
  try {
    const t = await pdfToPages(d.file, opts);
    return { ok: true, url, file: d.file, lastModified: d.lastModified, ...t };
  } catch (e) {
    return { ok: false, url, error: "parse: " + String(e).slice(0, 160) };
  }
}

// CLI: node pdf-helper.mjs <url> [--fresh] [--grep regex]
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  const url = process.argv[2];
  const r = await fetchPdfText(url, { fresh: process.argv.includes("--fresh") });
  if (!r.ok) { console.log("FAIL", r.status, r.error); process.exit(1); }
  const gi = process.argv.indexOf("--grep");
  console.log("# pages:", r.info.numPages, "lastModified:", r.lastModified || "");
  if (gi > 0) {
    const re = new RegExp(process.argv[gi + 1], "i");
    for (const p of r.pages) for (const l of p.lines) if (re.test(l)) console.log(p.page + ": " + l);
  } else console.log(r.text);
}
