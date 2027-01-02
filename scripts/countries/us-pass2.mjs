// US pass 2. Standalone research module.
import { runCountry, lenderResult, fetchText, htmlToText, pdfLines, lines, P } from "../pass2-lib.mjs";

const G1 = "https://www.golden1.com/credit-cards-loans/home-loans/rates";
const KEY = "https://www.key.com/personal/home-loans-lines/mortgage/mortgage-rates.html";
const ROCKET = "https://www.rocketmortgage.com/mortgage-rates";
const BECU = "https://www.becu.org/-/media/Files/PDF/MortgageExternalRateSheet.pdf";

async function golden1() {
  const r = await fetchText(G1);
  if (!r.ok) return lenderResult("Golden 1 Credit Union", "still fallback", [], [G1], "HTTP " + r.status, { previousStatus: "unavailable" });
  const ls = lines(htmlToText(r.body));
  const products = [];
  for (let i = 0; i < ls.length; i++) {
    const m = ls[i].match(/^(\d+-Year(?: SOFR)? (?:ARM|Fixed)|\d+-Year Fixed)$/i);
    if (!m) continue;
    // next "Rate | APR" block then values
    let rate = null, apr = null;
    for (let k = i + 1; k < Math.min(ls.length, i + 8); k++) {
      const v = ls[k].match(/^([\d.]+)% \|?$/);
      if (v && rate == null) { rate = +v[1]; continue; }
      if (v && apr == null) { apr = +v[1]; break; }
    }
    if (rate) products.push(P("Golden 1 Credit Union", m[1] + " purchase", /ARM/i.test(m[1]) ? "adjustable" : "fixed", rate, { apr, url: G1 }));
  }
  const seen = new Set();
  const uniq = products.filter(p => { if (seen.has(p.name)) return false; seen.add(p.name); return true; });
  const asof = (htmlToText(r.body).match(/Rates as of [\d/]+/i) || htmlToText(r.body).match(/as of \d{1,2}\/\d{1,2}\/\d{4}/i) || [])[0];
  return lenderResult("Golden 1 Credit Union", "plain HTML", uniq, [G1], `Purchase rate tables in the page HTML. ${asof || ""}`.trim(), { previousStatus: "unavailable" });
}

async function keybank() {
  const r = await fetchText(KEY);
  if (!r.ok) return lenderResult("KeyBank", "still fallback", [], [KEY], "HTTP " + r.status, { previousStatus: "unavailable" });
  const ls = lines(htmlToText(r.body));
  const products = [];
  for (let i = 0; i < ls.length; i++) {
    const m = ls[i].match(/^(\d+ Fixed(?: Rate)?(?: FHA| VA)? Rate|\d+ Fixed Rate) \|$/i) || ls[i].match(/^(\d+ Fixed Rate(?: FHA| VA)?) \|$/i);
    if (!m) continue;
    const rate = parseFloat((ls[i + 1] || "").replace("|", ""));
    const apr = parseFloat((ls[i + 2] || "").replace("|", ""));
    if (rate > 1 && rate < 15) products.push(P("KeyBank", m[1].replace(/ \|$/, ""), /ARM/i.test(m[1]) ? "adjustable" : "fixed", rate, { apr: apr > 1 && apr < 15 ? apr : undefined, url: KEY }));
  }
  const seen = new Set();
  const first = products.filter(p => { if (seen.has(p.name)) return false; seen.add(p.name); return true; });
  products.length = 0; products.push(...first);
  const upd = (htmlToText(r.body).match(/Last updated at[^\n]+/) || [])[0];
  return lenderResult("KeyBank", "plain HTML", products, [KEY], `Client mortgage rate table (first state table; other states repeat similar rates). ${upd || ""}`.trim(), { previousStatus: "unavailable" });
}

async function rocket() {
  const r = await fetchText(ROCKET);
  if (!r.ok) return lenderResult("Rocket Mortgage", "still fallback", [], [ROCKET], "HTTP " + r.status, { previousStatus: "unavailable" });
  const ls = lines(htmlToText(r.body));
  const products = [];
  for (let i = 0; i < ls.length; i++) {
    const m = ls[i].match(/^(\d+-year(?: [A-Za-z]+)* (?:fixed|ARM|jumbo fixed)|\d+-year (?:ARM|FHA|VA))$/i);
    if (!m || !/^Rate$/.test(ls[i + 1] || "")) continue;
    const vals = [];
    for (let k = i + 2; k < i + 8 && vals.length < 3; k++) {
      const v = (ls[k] || "").match(/^([\d.]+)%$/);
      if (v) vals.push(+v[1]);
      else if (/^APR/.test(ls[k] || "")) continue;
      else if (vals.length) break;
    }
    // ARM rows can show a points figure first; the interest rate is the larger plausible value before APR
    const rate = vals.find(v => v >= 2);
    const apr = vals.filter(v => v >= 2).slice(1)[0];
    if (rate) products.push(P("Rocket Mortgage", m[1], /ARM/i.test(m[1]) ? "adjustable" : "fixed", rate, { apr, url: ROCKET }));
  }
  return lenderResult("Rocket Mortgage", "plain HTML", products, [ROCKET], "Published sample rates on the mortgage rates page (Node fetch succeeds where curl gets 403).", { previousStatus: "unavailable" });
}

async function becu() {
  const pdf = await pdfLines(BECU);
  if (!pdf.ok) return lenderResult("BECU", "still fallback", [], [BECU], "PDF " + pdf.error, { previousStatus: "unavailable" });
  const products = [];
  for (const l of pdf.lines) {
    let m = l.match(/^(\d+ Year Fixed (?:Conforming|Jumbo))\s*\|.*?\|\s*([\d.]+)%\s*\|.*?\|\s*([\d.]+)%/);
    if (!m) m = l.match(/^(\d+ Year Fixed (?:Conforming|Jumbo)).*?([\d.]+)%.*?([\d.]+)%/);
    if (m) { products.push(P("BECU", m[1], "fixed", +m[2], { apr: +m[3], url: BECU })); continue; }
    const a = l.match(/^(\d+\/\d+ ARM SOFR)\s*\|.*?\|\s*([\d.]+)%/);
    if (a) products.push(P("BECU", a[1], "adjustable", +a[2], { url: BECU }));
  }
  const eff = pdf.lines.find(l => /effective|as of/i.test(l)) || "";
  return lenderResult("BECU", "PDF", products, [BECU], `Mortgage external rate sheet PDF. ${eff}`.trim(), { previousStatus: "unavailable" });
}

const fallback = (lender, urls, note, previousStatus = "starter") => async () => lenderResult(lender, "still fallback", [], urls, note, { previousStatus });

await runCountry("us", {
  marketEstimate: "thousands of US mortgage lenders; site lists 40 major direct lenders",
  baseline: { lendersListed: 40, liveBefore: 17, note: "Golden 1, KeyBank, BECU, Rocket Mortgage and First Tech were status unavailable" },
}, [
  { lender: "Golden 1 Credit Union", run: golden1 },
  { lender: "KeyBank", run: keybank },
  { lender: "Rocket Mortgage", run: rocket },
  { lender: "BECU", run: becu },
  { lender: "First Tech Federal Credit Union", run: fallback("First Tech Federal Credit Union", ["https://www.firsttechfed.com/rates"], "rates page lists deposit and consumer loan rates, no mortgage rate table found", "unavailable") },
  { lender: "PNC Bank", run: fallback("PNC Bank", [], "no public mortgage rate table found on the rates pages checked") },
  { lender: "TD Bank", run: fallback("TD Bank", [], "no public mortgage rate table found") },
  { lender: "Fifth Third Bank", run: fallback("Fifth Third Bank", [], "stored rates URL 404; no replacement rate table found") },
  { lender: "Huntington Bank", run: fallback("Huntington Bank", [], "no public mortgage rate table found") },
  { lender: "Regions Bank", run: fallback("Regions Bank", [], "no public mortgage rate table found") },
  { lender: "BMO US", run: fallback("BMO US", [], "page mentions an autopay discount only, no rate table") },
  { lender: "Ally Bank", run: fallback("Ally Bank", [], "no public mortgage rate table found") },
  { lender: "Flagstar Bank", run: fallback("Flagstar Bank", [], "page shows savings rates only") },
  { lender: "First Citizens Bank", run: fallback("First Citizens Bank", [], "no public mortgage rate table found") },
  { lender: "Alliant Credit Union", run: fallback("Alliant Credit Union", [], "rates URL 404") },
  { lender: "Connexus Credit Union", run: fallback("Connexus Credit Union", [], "no mortgage rate table found") },
  { lender: "America First Credit Union", run: fallback("America First Credit Union", [], "no mortgage rate table found") },
  { lender: "Lake Michigan Credit Union (LMCU)", run: fallback("Lake Michigan Credit Union (LMCU)", [], "bot verification page; skipped") },
  { lender: "Pennymac", run: fallback("Pennymac", [], "reCAPTCHA on page; skipped") },
  { lender: "LoanDepot", run: fallback("LoanDepot", [], "no public mortgage rate table found") },
  { lender: "Guild Mortgage", run: fallback("Guild Mortgage", [], "bot verification page; skipped") },
  { lender: "Freedom Mortgage", run: fallback("Freedom Mortgage", [], "no public mortgage rate table found") },
  { lender: "NBKC Bank", run: fallback("NBKC Bank", [], "bot verification page; skipped") },
]);
