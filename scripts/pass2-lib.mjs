// Shared helpers for pass-2 country scrapers.
import fs from "fs";
import path from "path";
import { fetchText, fetchJson, htmlToText, renderCapture, closeBrowser, num } from "./calc-helper.mjs";
import { fetchPdfText } from "./pdf-helper.mjs";

export { fetchText, fetchJson, htmlToText, renderCapture, closeBrowser, num, fetchPdfText };

export const RESEARCH_DIR = "/workspace/global-rates-site/research";
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export let lastPass2Payload = null;

export function P(lender, name, type, rate, extra = {}) {
  const p = { lender, name, type, rate: typeof rate === "number" ? Math.round(rate * 1000) / 1000 : rate, ...extra };
  for (const k of Object.keys(p)) if (p[k] === undefined || p[k] === null) delete p[k];
  return p;
}

export function lenderResult(lender, method, products, sourceUrls, note, extra = {}) {
  const live = products.length > 0 && method !== "still fallback";
  return { lender, previousStatus: extra.previousStatus || "starter", method: live ? method : "still fallback", live, productCount: products.length, products, sourceUrls: [].concat(sourceUrls || []), note: note || "", ...extra, previousStatus: extra.previousStatus || "starter" };
}

export function lines(text) {
  return String(text || "").split(/\n/).map(s => s.replace(/\s+/g, " ").trim()).filter(Boolean);
}

/** Percentages on a line, comma or dot decimals. */
export function pcts(line) {
  return [...String(line).matchAll(/(\d{1,2})[.,](\d{1,4})\s*%/g)].map(m => parseFloat(m[1] + "." + m[2]));
}

export async function pdfLines(url, opts = {}) {
  const r = await fetchPdfText(url, opts);
  if (!r.ok) return { ok: false, error: r.error, status: r.status, url };
  const pages = (r.pages || []).map(p => p.text || "");
  const text = pages.length ? pages.join("\n") : (r.text || "");
  return { ok: true, url, lastModified: r.lastModified, pages: pages.map(lines), lines: lines(text), text };
}

export function writeOutputs(cc, payload) {
  if (process.env.PASS2_NO_WRITE === "1") return null;
  try {
    fs.mkdirSync(RESEARCH_DIR, { recursive: true });
    const file = path.join(RESEARCH_DIR, cc + "-pass2.json");
    fs.writeFileSync(file, JSON.stringify(payload, null, 2) + "\n");
    return file;
  } catch {
    return null;
  }
}

export async function runCountry(cc, meta, tasks) {
  const started = new Date().toISOString();
  const results = [];
  for (const t of tasks) {
    const t0 = Date.now();
    try {
      const r = await t.run();
      results.push({ ...r, seconds: Math.round((Date.now() - t0) / 100) / 10 });
    } catch (e) {
      results.push(lenderResult(t.lender, "still fallback", [], t.sourceUrls || [], "scraper error: " + String(e).slice(0, 200), { previousStatus: t.previousStatus }));
    }
    const last = results[results.length - 1];
    console.log(`[${cc}-pass2] ${last.lender}: ${last.method} (${last.productCount} products)${last.live ? "" : " - " + (last.note || "")}`);
    await sleep(600);
  }
  await closeBrowser();
  const payload = { country: cc, pass: 2, generatedAt: started, ...meta, pass2Results: results };
  lastPass2Payload = payload;
  const file = writeOutputs(cc, payload);
  if (file) console.log("wrote", file);
  return payload;
}
