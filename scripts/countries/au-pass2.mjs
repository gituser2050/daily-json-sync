// AU pass 2. Standalone research module.
import { runCountry, lenderResult, fetchText, htmlToText, pdfLines, lines, P } from "../pass2-lib.mjs";

const BENDIGO_PDF = "https://www.bendigobank.com.au/globalassets/documents/interestrates/schedule-of-lending-interest-rates.pdf";
const BENDIGO_HTML = "https://www.bendigobank.com.au/personal/home-loans/rates/";
const ATHENA = "https://www.athena.com.au/";

async function bendigo() {
  const pdf = await pdfLines(BENDIGO_PDF);
  const products = [];
  let section = "";
  let repayment = "";
  if (pdf.ok) {
    for (const l of pdf.lines) {
      if (/^Owner Occupied Home Loans/i.test(l)) section = "Owner occupied";
      else if (/^Investment/i.test(l)) section = "Investment";
      else if (/^Home Buyer Schemes/i.test(l)) section = "Home buyer schemes";
      if (/Principal and Interest/i.test(l)) repayment = "P&I";
      if (/Interest Only/i.test(l) && !/Principal/.test(l)) repayment = "IO";
      if (section !== "Owner occupied") continue;
      let m = l.match(/Variable ([\d>\s.-]+% LVR)\s*\|?\s*([\d.]+)%/i);
      if (m) { products.push(P("Bendigo Bank", `${repayment || "P&I"} variable ${m[1].trim()}`, "variable", +m[2], { ltv: m[1].trim(), repayment: repayment || "P&I", url: BENDIGO_PDF })); continue; }
      m = l.match(/Fixed (\d+) Years?\s*\|?\s*([\d.]+)%/i);
      if (m) products.push(P("Bendigo Bank", `${repayment || "P&I"} fixed ${m[1]} year${m[1] === "1" ? "" : "s"}`, "fixed", +m[2], { fixedYears: +m[1], repayment: repayment || "P&I", url: BENDIGO_PDF }));
    }
  }
  const eff = pdf.ok ? (pdf.lines.find(l => /Rates effective as at/i.test(l)) || "") : "";
  if (products.length) return lenderResult("Bendigo Bank", "PDF", products, [BENDIGO_PDF, BENDIGO_HTML], `Schedule of Lending Interest Rates PDF. ${eff}. Owner-occupied rates.`);
  const h = await fetchText(BENDIGO_HTML);
  if (h.ok) {
    const ls = lines(htmlToText(h.body));
    for (let i = 0; i < ls.length - 1; i++) {
      const m = ls[i].match(/^LVR (.+?) \|$/);
      if (m && /%/.test(ls[i + 1])) products.push(P("Bendigo Bank", `Variable LVR ${m[1]}`, "variable", parseFloat(ls[i + 1]), { url: BENDIGO_HTML }));
    }
  }
  return lenderResult("Bendigo Bank", "plain HTML", products, [BENDIGO_HTML], "Variable rates by LVR from the rates page.");
}

async function athena() {
  const home = await fetchText(ATHENA);
  const build = (home.body.match(/"buildId":"([^"]+)"/) || home.body.match(/_next\/static\/([A-Za-z0-9_-]{10,})\//) || [])[1];
  if (!build) return lenderResult("Athena Home Loans", "still fallback", [], [ATHENA], "could not find Next.js build id");
  const url = `https://www.athena.com.au/_next/data/${build}/index.json`;
  const r = await fetchText(url, { accept: "application/json" });
  if (!r.ok) return lenderResult("Athena Home Loans", "still fallback", [], [url], "HTTP " + r.status);
  let data;
  try { data = JSON.parse(r.body); } catch { return lenderResult("Athena Home Loans", "still fallback", [], [url], "not JSON"); }
  const direct = data?.pageProps?.rates?.direct;
  const products = [];
  const vr = direct?.VARIABLE_RATE?.PRINCIPAL_AND_INTEREST?.OWNER_OCCUPIED || {};
  for (const [band, v] of Object.entries(vr)) products.push(P("Athena Home Loans", `Variable P&I owner occupied LVR ${band}%`, "variable", +(v.rate * 100).toFixed(2), { comparisonRate: v.comparisonRate ? +(v.comparisonRate * 100).toFixed(2) : undefined, ltv: band + "%", url }));
  const fr = direct?.FIXED_RATE || {};
  for (const [years, obj] of Object.entries(fr)) {
    const bands = obj?.PRINCIPAL_AND_INTEREST?.OWNER_OCCUPIED || {};
    for (const [band, v] of Object.entries(bands)) products.push(P("Athena Home Loans", `Fixed ${years} year P&I owner occupied LVR ${band}%`, "fixed", +(v.rate * 100).toFixed(2), { fixedYears: +years, ltv: band + "%", url }));
  }
  return lenderResult("Athena Home Loans", "plain HTML", products, [ATHENA, url], "Public Next.js data JSON behind the homepage rate display (build id read from the homepage).");
}

const fallback = (lender, urls, note) => async () => lenderResult(lender, "still fallback", [], urls, note);

await runCountry("au", {
  marketEstimate: "about 90+ ADIs offer home loans; site lists 24 major brands",
  baseline: { lendersListed: 24, liveBefore: 20, note: "live lenders come from the CDR product APIs" },
}, [
  { lender: "Bendigo Bank", run: bendigo },
  { lender: "Athena Home Loans", run: athena },
  { lender: "Suncorp Bank", run: fallback("Suncorp Bank", ["https://www.suncorp.com.au/banking/home-loans.html"], "rates URL redirects to a home-loans page without a rate table; Suncorp is being migrated to ANZ") },
  { lender: "HSBC Australia", run: fallback("HSBC Australia", ["https://www.hsbc.com.au"], "HSBC says it is winding down Australian retail banking; no current offer rates") },
]);
