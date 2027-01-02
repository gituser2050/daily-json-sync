// MT pass 2. Standalone research module. Research only.
import { runCountry, lenderResult, fetchText, htmlToText, P } from "../pass2-lib.mjs";

const BNF = "https://www.bnf.bank/personal/home-loan";

async function bnf() {
  const r = await fetchText(BNF);
  if (!r.ok) return lenderResult("BNF Bank", "still fallback", [], [BNF], "HTTP " + r.status);
  const t = htmlToText(r.body).replace(/\s+/g, " ");
  const m = t.match(/(\d+) year fixed interest rate of (\d+\.\d+)% and a variable rate of (\d+\.\d+)% p\.a/);
  const products = [];
  if (m) {
    products.push(P("BNF Bank", `Home Loan ${m[1]} year fixed`, "fixed", parseFloat(m[2]), { fixedYears: +m[1], url: BNF }));
    products.push(P("BNF Bank", "Home Loan variable", "variable", parseFloat(m[3]), { url: BNF }));
  }
  return lenderResult("BNF Bank", "plain HTML", products, [BNF], "Interest rates stated on the BNF home loan page.");
}

const fallback = (lender, urls, note) => async () => lenderResult(lender, "still fallback", [], urls, note);

await runCountry("mt", {
  marketEstimate: "about 6-7 banks offering home loans",
  baseline: { lendersListed: 7, liveBefore: 2, liveBeforeBreakdown: { http: 1, headless: 1 } },
}, [
  { lender: "BNF Bank", run: bnf },
  { lender: "Bank of Valletta (BOV)", run: fallback("Bank of Valletta (BOV)", ["https://www.bov.com/personal/home-loans"], "403 / bot protection; not bypassed") },
  { lender: "MeDirect Bank Malta", run: fallback("MeDirect Bank Malta", ["https://www.medirect.com.mt/home-loans/"], "403 / Cloudflare; not bypassed") },
  { lender: "Lombard Bank Malta", run: fallback("Lombard Bank Malta", ["https://www.lombardmalta.com/en/home-loans"], "403 / bot protection; not bypassed") },
  { lender: "FCM Bank", run: fallback("FCM Bank", ["https://www.fcmbank.com.mt/"], "no retail home-loan rate published") },
]);
