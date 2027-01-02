// GR pass 2. Standalone research module. Research only.
import { runCountry, lenderResult, pdfLines, P } from "../pass2-lib.mjs";

const dec = s => parseFloat(String(s).replace(",", "."));
const EUROBANK = "https://www.eurobank.gr/-/media/eurobank/rates/epitokia-daneiakon-proionton-eng.pdf";
const NBG = "https://www.nbg.gr/-/jssmedia/Files/Timologio/web_portal_english_epitokia-timologio_daneiwn.pdf";

async function eurobank() {
  const pdf = await pdfLines(EUROBANK);
  if (!pdf.ok) return lenderResult("Eurobank Greece", "still fallback", [], [EUROBANK], "PDF " + pdf.error);
  const printed = (pdf.lines.join(" ").match(/Printed at ?: ?(\d{2}\/\d{2}\/\d{4})/) || [])[1];
  const products = [];
  for (const l of pdf.lines) {
    const m = l.match(/^Fixed for (\d+) years \| Fixed \| (\d+,\d+)%/);
    if (m) products.push(P("Eurobank Greece", `Fixed Rate Mortgage ${m[1]} years`, "fixed", dec(m[2]), { fixedYears: +m[1], effective: printed, url: EUROBANK }));
  }
  return lenderResult("Eurobank Greece", "PDF", products, ["https://www.eurobank.gr/en/product-interest-rates", EUROBANK], `Loan interest rates PDF, printed ${printed}. Fixed-rate mortgage loans by fixed period.`);
}

async function nbg() {
  const pdf = await pdfLines(NBG);
  if (!pdf.ok) return lenderResult("National Bank of Greece (NBG)", "still fallback", [], [NBG], "PDF " + pdf.error);
  const upd = (pdf.lines.find(l => /Updated:/.test(l)) || "").match(/\d{2}\/\d{2}\/\d{4}/)?.[0];
  const products = [];
  const start = pdf.lines.findIndex(l => /ESTIA FIXED HOME LOAN/.test(l));
  const seen = new Set();
  if (start >= 0) {
    for (const l of pdf.lines.slice(start, start + 12)) {
      const m = l.match(/fixed for (\d+) years \(\*\) \| (\d+[.,]\d+)%(?: or (\d+[.,]\d+)%)?/);
      if (!m || seen.has(m[1])) continue;
      seen.add(m[1]);
      products.push(P("National Bank of Greece (NBG)", `ESTIA Fixed Home Loan ${m[1]} years (lower rate)`, "fixed", dec(m[2]), { fixedYears: +m[1], effective: upd, url: NBG }));
      if (m[3]) products.push(P("National Bank of Greece (NBG)", `ESTIA Fixed Home Loan ${m[1]} years (higher rate)`, "fixed", dec(m[3]), { fixedYears: +m[1], effective: upd, url: NBG }));
    }
  }
  return lenderResult("National Bank of Greece (NBG)", "PDF", products, [NBG], `Loan interest rate list, updated ${upd}. ESTIA Fixed Home Loan; two rates per term reflect the bank's pricing options.`);
}

const fallback = (lender, urls, note) => async () => lenderResult(lender, "still fallback", [], urls, note);

await runCountry("gr", {
  marketEstimate: "about 8-12 banks and cooperative banks offering mortgages",
  baseline: { lendersListed: 8, liveBefore: 2, liveBeforeBreakdown: { http: 2 } },
}, [
  { lender: "Eurobank Greece", run: eurobank },
  { lender: "National Bank of Greece (NBG)", run: nbg },
  { lender: "Attica Bank", run: fallback("Attica Bank", ["https://www.atticabank.gr/"], "TLS connection closed by the site for plain HTTP and headless Chrome") },
  { lender: "Optima bank", run: fallback("Optima bank", ["https://www.optimabank.gr/"], "only bond and deposit rates published; no mortgage rate table or PDF found") },
  { lender: "CrediaBank / Pancreta", run: fallback("CrediaBank / Pancreta", ["https://www.pancretabank.gr/", "https://www.crediabank.com/"], "pancretabank.gr TLS failure; crediabank.com shows no mortgage rates") },
  { lender: "Cooperative Bank of Thessaly", run: fallback("Cooperative Bank of Thessaly", ["https://www.bankofthessaly.gr/"], "site closed the connection for plain HTTP and headless Chrome") },
]);
