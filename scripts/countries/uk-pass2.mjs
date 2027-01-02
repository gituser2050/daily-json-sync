// UK pass 2. Standalone RESEARCH module for additional UK lenders. Research only.
// Writes only /workspace/global-rates-site/research/uk-pass2.json. Does not touch fixedandtracker-rates-updater.
import { runCountry, lenderResult, fetchText, htmlToText, pdfLines, P } from "../pass2-lib.mjs";

const CAMBS = "https://www.cambridgebs.co.uk/mortgages";
const LEEK = "https://www.leekbs.co.uk/mortgages/";
const NEWBURY = "https://www.newbury.co.uk/mortgages/products/";
const SWANSEA = "https://www.swansea-bs.co.uk/mortgages";
const BEVERLEY = "https://beverleybs.co.uk/mortgages/our-mortgage-rates/";
const EARL = "https://www.esbs.co.uk/current-mortgage-products-11-december-26/";
const ECOLOGY = "https://www.ecology.co.uk/wp-content/uploads/2026/06/Direct-and-Intermediary-product-guide-03.12.26.pdf";

const kindOf = s => /tracker/i.test(s) ? "tracker" : /fixed/i.test(s) ? "fixed" : /discount|variable/i.test(s) ? "discount" : "other";
const termOf = s => { const m = String(s).match(/(\d+) ?(?:Year|yr)/i); return m ? +m[1] : undefined; };

async function cambridge() {
  const r = await fetchText(CAMBS);
  if (!r.ok) return lenderResult("Cambridge Building Society", "still fallback", [], [CAMBS], "HTTP " + r.status, { previousStatus: "not listed" });
  const products = [];
  for (const m of r.body.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g)) {
    let d; try { d = JSON.parse(m[1]); } catch { continue; }
    if (d["@type"] !== "ItemList" || !Array.isArray(d.itemListElement)) continue;
    for (const it of d.itemListElement) {
      const p = it.item || {};
      const props = Object.fromEntries((p.additionalProperty || []).map(x => [x.name, x.value]));
      if (props["Mortgage type"] && props["Mortgage type"] !== "Residential") continue;
      const rate = parseFloat(props["Initial rate"]);
      if (!Number.isFinite(rate)) continue;
      const ltv = ((p.url || "").match(/(\d+)-ltv/) || [])[1];
      const slug = (p.url || "").split("/").pop();
      products.push(P("Cambridge Building Society", p.name + (ltv ? ` ${ltv}% LTV` : "") + (/no-erc/.test(slug) ? " (no ERC)" : ""), kindOf(p.name), rate, { termYears: termOf(p.name), ltv: ltv ? +ltv : undefined, aprc: props["Overall cost for comparison"] ? parseFloat(props["Overall cost for comparison"]) : undefined, url: "https://www.cambridgebs.co.uk/mortgages/" + slug }));
    }
  }
  const seen = new Set();
  const uniq = products.filter(p => { const k = p.name + p.rate; if (seen.has(k)) return false; seen.add(k); return true; });
  return lenderResult("Cambridge Building Society", "plain HTML", uniq, [CAMBS], "Residential products from the schema.org ItemList embedded in the mortgages page.", { previousStatus: "not listed" });
}

async function leek() {
  const r = await fetchText(LEEK);
  if (!r.ok) return lenderResult("Leek Building Society", "still fallback", [], [LEEK], "HTTP " + r.status, { previousStatus: "not listed" });
  const t = htmlToText(r.body).replace(/\s+/g, " ");
  const products = [];
  for (const m of t.matchAll(/\| ([^|]{5,140}?\(\d{4}\)) \| (?:£|&pound;)[\d,]+ \| (?:£|&pound;)[\d,]+ \| (\d+\.\d+)% (Fixed|Variable|Tracker)?[^|]*\| (\d+\.\d+)% \| ([\d.]+)%/g)) {
    const name = m[1].trim();
    if (/buy to let|holiday let/i.test(name)) continue;
    const ltv = (name.match(/(\d+)% loan to value/) || [])[1];
    products.push(P("Leek Building Society", name, kindOf(name + " " + (m[3] || "")), parseFloat(m[2]), { termYears: termOf(name), ltv: ltv ? +ltv : undefined, aprc: parseFloat(m[5]), url: LEEK }));
  }
  return lenderResult("Leek Building Society", "plain HTML", products, [LEEK], "Product table on the Leek BS mortgages page.", { previousStatus: "not listed" });
}

async function newbury() {
  const r = await fetchText(NEWBURY);
  if (!r.ok) return lenderResult("Newbury Building Society", "still fallback", [], [NEWBURY], "HTTP " + r.status, { previousStatus: "not listed" });
  const t = htmlToText(r.body).replace(/\s+/g, " ");
  const products = [];
  for (const m of t.matchAll(/\| ([^|]{5,140}?) View \1 \| (\d+(?:\.\d+)?)% (fixed|variable|tracker)/gi)) {
    const name = m[1].trim();
    if (/buy to let|ltd company|further advance|existing borrower/i.test(name)) continue;
    const ltv = (t.slice(m.index, m.index + 400).match(/\| (\d+)% \|/) || [])[1];
    products.push(P("Newbury Building Society", name, kindOf(m[3] + " " + name), parseFloat(m[2]), { termYears: termOf(name), ltv: ltv ? +ltv : undefined, url: NEWBURY }));
  }
  return lenderResult("Newbury Building Society", "plain HTML", products, [NEWBURY], "Residential products from the Newbury product finder (buy-to-let, further advance and existing-borrower products excluded).", { previousStatus: "not listed" });
}

async function swansea() {
  const r = await fetchText(SWANSEA);
  if (!r.ok) return lenderResult("Swansea Building Society", "still fallback", [], [SWANSEA], "HTTP " + r.status, { previousStatus: "not listed" });
  const t = htmlToText(r.body).replace(/\s+/g, " ");
  const date = (t.match(/Residential Mortgage Interest Rates effective ([\d.]+)/) || [])[1];
  const products = [];
  for (const m of t.matchAll(/\| ([A-Z][^|(]{3,80}?) \((?:[A-Z0-9]+)\s*\) \| ([^|]+?) \| (\d+)% \| (\d+\.\d+)%[^|]*\| ([\d.]+)% APRC/g)) {
    const name = m[1].trim();
    if (/bridging/i.test(name)) continue;
    products.push(P("Swansea Building Society", name, /discount/i.test(m[2]) ? "discount" : "variable", parseFloat(m[4]), { ltv: +m[3], aprc: parseFloat(m[5]), effective: date, url: SWANSEA }));
  }
  return lenderResult("Swansea Building Society", "plain HTML", products, [SWANSEA], `Residential mortgage interest rates effective ${date}. Mostly lifetime discounted/SVR variable products.`, { previousStatus: "not listed" });
}

async function beverley() {
  const r = await fetchText(BEVERLEY);
  if (!r.ok) return lenderResult("Beverley Building Society", "still fallback", [], [BEVERLEY], "HTTP " + r.status, { previousStatus: "not listed" });
  const t = htmlToText(r.body).replace(/\s+/g, " ");
  const products = [];
  for (const m of t.matchAll(/\| (\d+\.\d+)% (Fixed|Variable|Tracker) \| (\d+ Years?) \|/g)) {
    const tail = t.slice(m.index, m.index + 300);
    const ltv = (tail.match(/\| (\d+)% \|/) || [])[1];
    products.push(P("Beverley Building Society", `${m[3]} ${m[2]}${ltv ? " " + ltv + "% LTV" : ""}`, kindOf(m[2]), parseFloat(m[1]), { termYears: termOf(m[3]), ltv: ltv ? +ltv : undefined, url: BEVERLEY }));
  }
  const seen = new Set();
  const uniq = products.filter(p => { const k = p.name + p.rate; if (seen.has(k)) return false; seen.add(k); return true; });
  return lenderResult("Beverley Building Society", "plain HTML", uniq, [BEVERLEY], "Mortgage rates page listing purchase and remortgage products, including local 'Heartland' products.", { previousStatus: "not listed" });
}

async function earl() {
  const r = await fetchText(EARL);
  if (!r.ok) return lenderResult("Earl Shilton Building Society", "still fallback", [], [EARL], "HTTP " + r.status, { previousStatus: "not listed" });
  const t = htmlToText(r.body).replace(/\s+/g, " ");
  const svr = (t.match(/Standard Variable Rate \(SVR\): (\d+\.\d+)%/) || [])[1];
  const products = [];
  for (const m of t.matchAll(/\| (\d+)% \| (\([^|]+?\)[^|]*?) \| (\d+) \| (\d+\.\d+)% \| (\d+ [Yy]ears?) \| ([^|]+?) \| ([^|]+?) \| ([\d.]+)% \|/g)) {
    const name = m[2].trim();
    products.push(P("Earl Shilton Building Society", name, /fixed/i.test(name) ? "fixed" : "discount", parseFloat(m[4]), { termYears: termOf(m[5]), ltv: +m[1], aprc: parseFloat(m[8]), url: EARL }));
  }
  return lenderResult("Earl Shilton Building Society", "plain HTML", products, [EARL], `Current mortgage products page (11 December 2026)${svr ? ", SVR " + svr + "%" : ""}.`, { previousStatus: "not listed" });
}

async function ecology() {
  const pdf = await pdfLines(ECOLOGY);
  if (!pdf.ok) return lenderResult("Ecology Building Society", "still fallback", [], [ECOLOGY], "PDF " + pdf.error, { previousStatus: "not listed" });
  const all = pdf.lines.join(" ");
  const eff = (all.match(/Effective from ([\d]+ \w+ ?\w* \d{4})/) || [])[1]?.replace("Dec ember", "December");
  const products = [];
  const lines = pdf.lines;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const m = l.match(/^(.+?) \| ((?:Discounted|Variable|Fixed)[^|]*?) \|/i);
    if (!m) continue;
    const window = [lines[i - 1] || "", l, lines[i + 1] || "", lines[i + 2] || ""].join(" ");
    const prev = (lines[i - 1] || "").trim();
    const rate = /^\d+\.\d+%$/.test(prev) ? prev.replace("%", "") : (l.match(/\| (\d+\.\d+)%/) || [])[1];
    if (!rate) continue;
    const ltv = (m[1].match(/\b(\d{2})\b/) || [])[1] || ([l, lines[i + 1] || ""].join(" ").match(/(?:^|[^\d.])(\d{2})%/) || [])[1];
    products.push(P("Ecology Building Society", m[1].replace(/\s-\s/g, "-").trim(), kindOf(m[2]), parseFloat(rate), { ltv: ltv ? +ltv : undefined, effective: eff, url: ECOLOGY }));
  }
  return lenderResult("Ecology Building Society", "PDF", products, ["https://www.ecology.co.uk/mortgages/", ECOLOGY], `Direct and intermediary product guide, effective from ${eff}. Specialist self-build, renovation and eco mortgages.`, { previousStatus: "not listed" });
}

const fallback = (lender, urls, note) => async () => lenderResult(lender, "still fallback", [], urls, note, { previousStatus: "not listed" });

await runCountry("uk", {
  marketEstimate: "about 40-50 lenders offering residential mortgages direct (banks plus ~40 building societies)",
  baseline: { lendersListed: 18, liveBefore: 18, note: "UK baseline from products-uk.json: 18 live lenders, 243 products" },
}, [
  { lender: "Cambridge Building Society", run: cambridge },
  { lender: "Leek Building Society", run: leek },
  { lender: "Newbury Building Society", run: newbury },
  { lender: "Swansea Building Society", run: swansea },
  { lender: "Beverley Building Society", run: beverley },
  { lender: "Earl Shilton Building Society", run: earl },
  { lender: "Ecology Building Society", run: ecology },
  { lender: "Halifax", run: fallback("Halifax", ["https://www.halifax.co.uk/mortgages/mortgage-rates.html"], "redirects to the Lloyds mortgage rates page; rates are shown through the Lloyds product tool already used for Lloyds") },
  { lender: "Bank of Scotland", run: fallback("Bank of Scotland", ["https://www.bankofscotland.co.uk/mortgages/"], "no public rate table found") },
  { lender: "Virgin Money", run: fallback("Virgin Money", ["https://uk.virginmoney.com/mortgages/"], "no public rate table found; Clydesdale now redirects to Virgin Money") },
  { lender: "The Co-operative Bank", run: fallback("The Co-operative Bank", ["https://www.co-operativebank.co.uk/products/mortgages/rates/"], "rates page is a calculator that needs inputs; no static table") },
  { lender: "Atom bank", run: fallback("Atom bank", ["https://www.atombank.co.uk/mortgages/"], "intermediary-only lender") },
  { lender: "Accord Mortgages", run: fallback("Accord Mortgages", [], "intermediary-only lender") },
  { lender: "Furness Building Society", run: fallback("Furness Building Society", ["https://www.furnessbs.co.uk/mortgages/current-mortgage-variable-rates"], "direct page lists SVR only; product list is on the intermediaries pages") },
]);
