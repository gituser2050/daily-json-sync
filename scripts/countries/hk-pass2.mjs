// HK pass 2. Standalone research module.
import { runCountry, lenderResult, fetchText, htmlToText, pdfLines, P } from "../pass2-lib.mjs";

const BOCHK = "https://www.bochk.com/en/mortgage/promotions/primehibor.html";
const HASE = "https://www.hangseng.com/content/dam/wpb/hase/rwd/personal/mortgages/frm/frm_kfs.pdf";
const DAHSING = "https://www.dahsing.com/pdf/loan/mort_rml_kfs_en.pdf";
const CITI = "https://www.citibank.com.hk/chinese/loans/mortgages/key-facts-statement.pdf";
const BEA = "https://www.hkbea.com/pdf/tc/Master_Res_NonRes.pdf";
const SCHK = "https://av.sc.com/hk/content/docs/kfs-residential-mortgage-loan.pdf";

const clean = s => s.replace(/\s+/g, " ");

async function bochk() {
  const r = await fetchText(BOCHK);
  if (!r.ok) return lenderResult("Bank of China (HK)", "still fallback", [], [BOCHK], "HTTP " + r.status);
  const t = clean(htmlToText(r.body));
  const products = [];
  const p = t.match(/Preferential P Plan Mortgage Rate:\s*P\s*-\s*([\d.]+)%/i);
  if (p) products.push(P("Bank of China (HK)", "Preferential P Plan", "prime-linked", null, { spread: "-" + p[1] + "%", benchmark: "Prime (P)", display: "P - " + p[1] + "%", url: BOCHK }));
  const h = t.match(/H\s*\+\s*([\d.]+)%\s*\(?(?:Cap|cap)[^)]*?P\s*-\s*([\d.]+)%/i) || t.match(/H \+ ?([\d.]+)%/);
  if (h) products.push(P("Bank of China (HK)", "H Plan (after preferential period)", "hibor-linked", null, { spread: "+" + h[1] + "%", benchmark: "1-month HIBOR (H)", cap: h[2] ? "P - " + h[2] + "%" : undefined, display: "H + " + h[1] + "%", url: BOCHK }));
  return lenderResult("Bank of China (HK)", "plain HTML", products, [BOCHK], "Prime and HIBOR plans are quoted as spreads over P or H, not all-in rates.");
}

function spreadProducts(lender, text, url, opts = {}) {
  const t = clean(text).replace(/(\d)\.\s+(\d)/g, "$1.$2").replace(/([+-])\s+(?=\d)/g, "$1");
  const products = [];
  const fixed = t.match(/Fixed at ([\d.\s]+?)\s*% for the first (\d+) years/i);
  if (fixed) products.push(P(lender, `Fixed ${fixed[2]} years`, "fixed", parseFloat(fixed[1].replace(/\s+/g, "")), { fixedYears: +fixed[2], url }));
  const pRange = t.match(/BLR\s*-\s*([\d.]+)\s*%\s*to\s*BLR/i);
  const p = pRange ? null : (t.match(/\(\s*[“"]?\s*P\s*[”"]?\s*\)\s*-\s*([\d.]+)\s*%/) || t.match(/BLR\s*-\s*([\d.]+)\s*%/i));
  if (pRange) products.push(P(lender, "Prime / BLR plan", "prime-linked", null, { spread: "-" + pRange[1] + "% to 0%", benchmark: "Prime / BLR", display: "BLR - " + pRange[1] + "% to BLR", url }));
  if (p) products.push(P(lender, "Prime / BLR plan", "prime-linked", null, { spread: "-" + p[1] + "%", benchmark: "Prime / BLR", display: "P - " + p[1] + "%", url }));
  const h = t.match(/H\s*[”"]?\s*\)?\s*\+\s*([\d.]+)\s*%/) || t.match(/HIBOR\s*\+\s*([\d.]+)\s*%/i);
  if (h) {
    const range = t.match(/HIBOR\s*\+\s*([\d.]+)\s*%\s*to\s*(?:HIBOR\s*\+\s*)?([\d.]+)\s*%/i);
    products.push(P(lender, "HIBOR plan", "hibor-linked", null, { spread: range ? "+" + range[1] + "% to +" + range[2] + "%" : "+" + h[1] + "%", benchmark: "1-month HIBOR (H)", display: range ? `H + ${range[1]}% to H + ${range[2]}%` : "H + " + h[1] + "%", url }));
  }
  return products;
}

async function pdfLender(lender, url, note) {
  const pdf = await pdfLines(url);
  if (!pdf.ok) return lenderResult(lender, "still fallback", [], [url], "PDF " + pdf.error);
  const products = spreadProducts(lender, pdf.text, url);
  return lenderResult(lender, "PDF", products, [url], note);
}

const fallback = (lender, urls, note) => async () => lenderResult(lender, "still fallback", [], urls, note);

await runCountry("hk", {
  marketEstimate: "about 18-22 banks offer residential mortgages",
  baseline: { lendersListed: 12, liveBefore: 1, liveBeforeBreakdown: { plain: 1 } },
}, [
  { lender: "Bank of China (HK)", run: bochk },
  { lender: "Hang Seng Bank", run: () => pdfLender("Hang Seng Bank", HASE, "Fixed Rate Mortgage Plan KFS: fixed rate for first 3 years, then H + 1.3% capped at BLR - 1.75%.") },
  { lender: "Dah Sing Bank", run: () => pdfLender("Dah Sing Bank", DAHSING, "Residential mortgage KFS: P - 2.0% and 1-month HIBOR + 1.3%.") },
  { lender: "Citibank HK", run: () => pdfLender("Citibank HK", CITI, "Mortgage KFS (updated 26 Dec 2026): BLR - 2% and 1-month HIBOR + 1.5%, capped at BLR - 2%.") },
  { lender: "Bank of East Asia (BEA)", run: () => pdfLender("Bank of East Asia (BEA)", BEA, "Residential mortgage KFS (Dec 2026): BLR - 2% and H + 1.3% capped at BLR - 2%.") },
  { lender: "Standard Chartered HK", run: () => pdfLender("Standard Chartered HK", SCHK, "KFS gives a HIBOR spread range (H + 1.3% to H + 3.3%), so it is indicative rather than a single offer.") },
  { lender: "DBS HK", run: fallback("DBS HK", ["https://www.dbs.com.hk/iwov-resources/pdf/appforms/loans/mortgage-kfs.pdf"], "mortgage KFS PDF returns 403; stored page URL invalid") },
  { lender: "ICBC (Asia)", run: fallback("ICBC (Asia)", [], "pages show deposit rates and notices, no mortgage spread found") },
  { lender: "China Construction Bank (Asia)", run: fallback("China Construction Bank (Asia)", [], "pages show deposit promotions and prime-rate notices, no mortgage spread found") },
  { lender: "OCBC HK", run: fallback("OCBC HK", ["https://www.ocbc.com.hk/personal-banking/loans/residential-property-mortgage-loan.page"], "no numeric mortgage spread found") },
  { lender: "Chong Hing Bank", run: fallback("Chong Hing Bank", ["https://www.chbank.com/data/media/document/20250409-154607013.pdf"], "KFS gives ranges only (BLR - 1% to - 2%, H + 1.3% to + 2.5%) and is dated April 2025") },
]);
