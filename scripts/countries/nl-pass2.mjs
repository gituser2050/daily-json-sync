// NL pass 2. Standalone research module.
import { runCountry, lenderResult, fetchText, pdfLines, renderCapture, P } from "../pass2-lib.mjs";

const VISTA_PAGE = "https://www.vistahypotheken.nl/";
const OBVION_PAGE = "https://obvion.nl/hypotheekrente/actueel/";
const ABN_PAGE = "https://www.abnamro.nl/nl/prive/hypotheken/actuele-hypotheekrente/index.html";
const ING_PAGE = "https://www.ing.nl/particulier/hypotheek/actuele-hypotheekrente";

async function vista() {
  // PDF filename contains a timestamp, so discover the current link from the site.
  let url = null;
  for (const page of [VISTA_PAGE, "https://www.vistahypotheken.nl/hypotheekrente", "https://www.vistahypotheken.nl/actuele-rente"]) {
    const r = await fetchText(page);
    const m = r.ok && r.body.match(/https?:\/\/files\.vistahypotheken\.nl\/\d+-actuele-rente[^"'\s]*\.pdf/i);
    if (m) { url = m[0]; break; }
  }
  if (!url) url = "https://files.vistahypotheken.nl/1798103401-actuele-rente-28-12-2026.pdf";
  const pdf = await pdfLines(url);
  if (!pdf.ok) return lenderResult("Vista Hypotheken", "still fallback", [], [url], "PDF " + pdf.error);
  const products = [];
  const date = (pdf.lines.find(l => /Ingangsdatum/i.test(l)) || "").match(/\d{2}-\d{2}-\d{4}/)?.[0];
  for (const l of pdf.lines) {
    if (/Aflossingsvrij/i.test(l)) break;
    const m = l.match(/^(\d+) jaar\s*\|?\s*([\d.,]+)%\s*\|?\s*([\d.,]+)%\s*\|?\s*([\d.,]+)%/);
    if (!m) continue;
    products.push(P("Vista Hypotheken", `${m[1]} jaar vast NHG`, "fixed", parseFloat(m[2].replace(",", ".")), { fixedYears: +m[1], ltv: "NHG", effective: date, url }));
    products.push(P("Vista Hypotheken", `${m[1]} jaar vast t/m 80% marktwaarde`, "fixed", parseFloat(m[4].replace(",", ".")), { fixedYears: +m[1], ltv: "<=80%", effective: date, url }));
  }
  return lenderResult("Vista Hypotheken", "PDF", products, [VISTA_PAGE, url], `Actuele rente PDF${date ? " ingangsdatum " + date : ""}. NHG and <=80% market value columns.`);
}

async function obvion() {
  const page = await fetchText(OBVION_PAGE);
  const m = page.ok && page.body.match(/href="([^"]*rentetarieven-obvion[^"]*\.pdf)"/i);
  const url = m ? new URL(m[1], OBVION_PAGE).href : null;
  if (!url) return lenderResult("Obvion", "still fallback", [], [OBVION_PAGE], "rate PDF link not found");
  const pdf = await pdfLines(url);
  if (!pdf.ok) return lenderResult("Obvion", "still fallback", [], [url], "PDF " + pdf.error);
  const products = [];
  const date = (pdf.lines.find(l => /per \d/i.test(l)) || "").match(/\d{1,2} \w+ \d{4}/)?.[0];
  for (const l of pdf.lines) {
    const m2 = l.match(/^(\d+) jaar\s*\|?\s*([\d]+[.,]\d+)\s*\|?\s*[\d.,]+\s*\|?\s*[\d.,]+\s*\|?\s*([\d]+[.,]\d+)/);
    if (!m2) continue;
    products.push(P("Obvion", `${m2[1]} jaar vast NHG`, "fixed", parseFloat(m2[2].replace(",", ".")), { fixedYears: +m2[1], ltv: "NHG", effective: date, url }));
    products.push(P("Obvion", `${m2[1]} jaar vast MW <= 80%`, "fixed", parseFloat(m2[3].replace(",", ".")), { fixedYears: +m2[1], ltv: "<=80%", effective: date, url }));
  }
  return lenderResult("Obvion", "PDF", products, [OBVION_PAGE, url], `Rentetarieven PDF${date ? " per " + date : ""}, annuity/linear, NHG and MW <= 80%.`);
}

async function abn() {
  const r = await renderCapture(ABN_PAGE, { capture: ["customer-interest-rates"], waitMs: 5000 });
  const feed = r.json.find(j => /customer-interest-rates/.test(j.url) && j.data && Array.isArray(j.data.periods));
  if (!feed) return lenderResult("ABN AMRO", "still fallback", [], [ABN_PAGE], "rate feed not captured" + (r.blocked ? " (blocked)" : ""));
  const products = [];
  for (const per of feed.data.periods) {
    if (per.inactive) continue;
    const nhg = per.rates.find(x => x.type === "NHG");
    const ltv80 = per.rates.find(x => x.type === "LTV" && /65%.*85%|80/.test(x.ltv || ""));
    const years = per.duration % 12 === 0 ? per.duration / 12 : null;
    const label = per.type === "VARIABLE" ? "variabel" : `${years ?? per.duration + " mnd"} jaar vast`;
    if (nhg) products.push(P("ABN AMRO", `${label} NHG`, per.type === "VARIABLE" ? "variable" : "fixed", parseFloat(nhg.value), { fixedYears: years, ltv: "NHG", effective: feed.data.renteblad, url: feed.url }));
    if (ltv80) products.push(P("ABN AMRO", `${label} LTV ${ltv80.ltv}`, per.type === "VARIABLE" ? "variable" : "fixed", parseFloat(ltv80.value), { fixedYears: years, ltv: ltv80.ltv, effective: feed.data.renteblad, url: feed.url }));
  }
  return lenderResult("ABN AMRO", "calculator", products, [ABN_PAGE, feed.url], `Rate-sheet JSON used by the ABN AMRO rates page (direct GET returns 401; captured in headless Chrome). Renteblad ${feed.data.renteblad}.`);
}

async function ing() {
  const r = await renderCapture(ING_PAGE, { capture: ["api.www.ing.nl/interest"], waitMs: 5000 });
  const fixed = r.json.find(j => /interest\/v2\/?$/.test(j.url.split("?")[0]) && j.data && Array.isArray(j.data.fixedInterestRates));
  const variable = r.json.find(j => /interest\/v2\/variable/.test(j.url) && j.data);
  if (!fixed) return lenderResult("ING Netherlands", "still fallback", [], [ING_PAGE], "rate feed not captured" + (r.blocked ? " (blocked)" : ""));
  const products = [];
  for (const prod of fixed.data.fixedInterestRates) {
    for (const rp of prod.revisionPeriods || []) {
      const years = rp.revisionPeriodMonths / 12;
      if (rp.interestRateForNhg) products.push(P("ING Netherlands", `${years} jaar vast NHG`, "fixed", rp.interestRateForNhg, { fixedYears: years, ltv: "NHG", url: fixed.url }));
      const band = (rp.loanToValueRanges || []).find(b => b.ltvInterval && b.ltvInterval.toIncluding === 80);
      if (band) products.push(P("ING Netherlands", `${years} jaar vast LTV <= 80%`, "fixed", band.interestRate, { fixedYears: years, ltv: "<=80%", url: fixed.url }));
    }
  }
  const v = variable?.data?.revisionPeriodInterest?.totalNetPercentage;
  if (v) products.push(P("ING Netherlands", "variabele rente", "variable", v, { url: variable.url }));
  const seen = new Set();
  const uniq = products.filter(p => { if (seen.has(p.name)) return false; seen.add(p.name); return true; });
  products.length = 0; products.push(...uniq);
  return lenderResult("ING Netherlands", "calculator", products, [ING_PAGE, fixed.url], "Interest JSON used by the ING rates page (direct GET returns 405; captured in headless Chrome).");
}

const fallback = (lender, urls, note) => async () => lenderResult(lender, "still fallback", [], urls, note);

await runCountry("nl", {
  marketEstimate: "about 38-40 mortgage providers",
  baseline: { lendersListed: 17, liveBefore: 9 },
}, [
  { lender: "Vista Hypotheken", run: vista },
  { lender: "Obvion", run: obvion },
  { lender: "ABN AMRO", run: abn },
  { lender: "ING Netherlands", run: ing },
  { lender: "Aegon", run: fallback("Aegon", [], "no public rate table or rate PDF found") },
  { lender: "Triodos Bank", run: fallback("Triodos Bank", [], "no public rate table found on the Dutch mortgage pages") },
  { lender: "BLG Wonen", run: fallback("BLG Wonen", [], "no public rate table found") },
  { lender: "RegioBank", run: fallback("RegioBank", [], "no public rate table found") },
]);
