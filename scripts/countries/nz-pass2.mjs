// NZ pass 2: retry fallback lenders with PDF / calculator / headless / alternate URLs. Standalone research module.
import { runCountry, lenderResult, fetchText, htmlToText, renderCapture, lines, pcts, P } from "../pass2-lib.mjs";

const BOC_INDEX = "https://www.boc.cn/nz/en/bocinfo/bi3/";
const ASB = "https://www.asb.co.nz/home-loans-mortgages/interest-rates-fees.html";
const TSB = "https://www.tsb.co.nz/rates-fees-agreements/home-loan";

async function boc() {
  const idx = await fetchText(BOC_INDEX);
  if (!idx.ok) return lenderResult("Bank of China NZ", "still fallback", [], [BOC_INDEX], "index HTTP " + idx.status);
  const links = [...idx.body.matchAll(/href="(\.\/\d{6}\/t\d+_\d+\.html)"[^>]*>\s*Residential Mortgage Interest Rates/gi)];
  if (!links.length) return lenderResult("Bank of China NZ", "still fallback", [], [BOC_INDEX], "no residential mortgage rate link on index");
  const url = new URL(links[0][1], BOC_INDEX).href;
  const page = await fetchText(url);
  const ls = lines(htmlToText(page.body));
  const hi = ls.findIndex(l => /^Floating/i.test(l));
  const si = ls.findIndex((l, i) => i > hi && /^Standard Interest Rate/i.test(l));
  const headers = [];
  if (hi >= 0 && si > hi) {
    let cur = "";
    for (const l of ls.slice(hi, si)) {
      cur = (cur + " " + l).trim();
      if (/\|$/.test(l)) { headers.push(cur.replace(/\|$/, "").trim()); cur = ""; }
    }
  }
  const products = [];
  for (let i = hi + 1; i < ls.length && i < hi + 40; i++) {
    const m = ls[i].match(/^(Standard|Special) Interest Rate/i);
    if (!m) continue;
    const vals = ls.slice(i + 1, i + 1 + headers.length).map(s => parseFloat(s)).filter(v => Number.isFinite(v));
    headers.forEach((h, k) => {
      if (vals[k] === undefined) return;
      const fixed = h.match(/Fixed\s+(\d+)\s*(months|years?)/i);
      const termMonths = fixed ? (+fixed[1] * (/year/i.test(fixed[2]) ? 12 : 1)) : null;
      products.push(P("Bank of China NZ", `${m[1]} ${h}`, /floating/i.test(h) ? "floating" : "fixed", vals[k], { termMonths, rateKind: m[1].toLowerCase(), minEquity: /special/i.test(m[1]) ? "20%" : undefined, url }));
    });
  }
  const date = (ls.find(l => /^20\d\d-\d\d-\d\d$/.test(l)) || "");
  return lenderResult("Bank of China NZ", "plain HTML", products, [BOC_INDEX, url], `Dated rate notice${date ? " " + date : ""}; standard and special (min 20% equity) rates.`);
}

async function asb() {
  const r = await renderCapture(ASB, { capture: ["api.asb.co.nz/public/v1/interest-rates"], waitMs: 5000 });
  const feed = r.json.find(j => /interest-rates/.test(j.url) && j.data && Array.isArray(j.data.value));
  const products = [];
  if (feed) {
    for (const x of feed.data.value) {
      if (x.productGroup !== "Lending") continue;
      if (!/Housing (Fixed|Variable)/i.test(x.productName || "")) continue;
      if (x.type && x.type !== "Standard") continue;
      const months = x.termInMonths ? +x.termInMonths : null;
      products.push(P("ASB", /Variable/i.test(x.productName) ? "Housing Variable" : `Housing Fixed ${months} months`, /Variable/i.test(x.productName) ? "variable" : "fixed", +x.interestRate, { termMonths: months, url: ASB }));
    }
  }
  if (!products.length && r.text) {
    const ls = lines(r.text);
    const s = ls.findIndex(l => /^Home loan interest rates$/i.test(l));
    for (let i = s; i >= 0 && i < s + 60; i++) {
      const term = ls[i].match(/^(\d+) month$/);
      const vari = /^Housing Variable$/i.test(ls[i]);
      if (!term && !vari) continue;
      const v = pcts(ls[i + 1] || "")[0];
      if (v) products.push(P("ASB", vari ? "Housing Variable" : `Housing Fixed ${term[1]} months`, vari ? "variable" : "fixed", v, { termMonths: term ? +term[1] : null, url: ASB }));
    }
  }
  const eff = (r.text || "").match(/Effective on and from [^.]+/)?.[0] || "";
  return lenderResult("ASB", feed ? "calculator" : "headless", products, [ASB, "https://api.asb.co.nz/public/v1/interest-rates"], `Rates load from the page's public interest-rates feed (direct GET returns 401, so headless Chrome captures it). ${eff}. Minimum 20% equity rates.`.trim());
}

async function tsb() {
  const r = await renderCapture(TSB, { waitMs: 3000 });
  if (r.blocked) return lenderResult("TSB", "still fallback", [], [TSB], "blocked");
  const products = [];
  for (const l of lines(r.text)) {
    const m = l.match(/^(6 months|1 year|18 months|2 years|3 years|4 years|5 years|Variable|Revolving credit)\s+([\d.]+)% p\.a\.(?:\s+([\d.]+)% p\.a\.)?/i);
    if (!m) continue;
    const term = m[1].match(/(\d+)\s*(month|year)/i);
    const termMonths = term ? +term[1] * (/year/i.test(term[2]) ? 12 : 1) : null;
    const type = /variable|revolving/i.test(m[1]) ? "variable" : "fixed";
    products.push(P("TSB", `${m[1]} special (min 20% deposit)`, type, +m[2], { termMonths, rateKind: "special", url: TSB }));
    if (m[3]) products.push(P("TSB", `${m[1]} standard (<20% deposit)`, type, +m[3], { termMonths, rateKind: "standard", url: TSB }));
  }
  const eff = (r.text || "").match(/Home loan rates effective [^.]+/)?.[0] || "";
  return lenderResult("TSB", "headless", products, [TSB], `Plain fetch gets 403; headless Chrome renders the table. ${eff}`.trim());
}

const fallback = (lender, urls, note) => async () => lenderResult(lender, "still fallback", [], urls, note);

await runCountry("nz", {
  marketEstimate: "about 13-15 residential mortgage lenders",
  baseline: { lendersListed: 13, liveBefore: 5, liveBeforeBreakdown: { plain: 1, headless: 4 } },
}, [
  { lender: "Bank of China NZ", run: boc },
  { lender: "ASB", run: asb },
  { lender: "TSB", run: tsb },
  { lender: "The Co-operative Bank", run: fallback("The Co-operative Bank", ["https://www.co-operativebank.co.nz/rates"], "403 on plain fetch and empty/blocked in headless; no public rate PDF found") },
  { lender: "Heartland Bank", run: fallback("Heartland Bank", ["https://www.heartland.co.nz"], "bot check ('Sorry, you have been blocked'); skipped") },
  { lender: "Rabobank NZ", run: fallback("Rabobank NZ", ["https://www.rabobank.co.nz"], "stored rates URL 404; Rabobank NZ is mainly rural lending and no residential rate table found") },
  { lender: "HSBC NZ", run: fallback("HSBC NZ", ["https://www.hsbc.co.nz"], "no published residential mortgage rate table found; HSBC NZ retail pages show no rates") },
  { lender: "ICBC NZ", run: fallback("ICBC NZ", ["https://nz.icbc.com.cn"], "rates page only shows term deposit rates, not home loan rates") },
]);
