// CH pass 2. Standalone research module. Research only: reads public pages, writes only ch-pass2.json.
import { runCountry, lenderResult, fetchText, htmlToText, P } from "../pass2-lib.mjs";

const SQ = "https://www.swissquote.com/en-ch/private/bank/products/mortgage";

async function swissquote() {
  const r = await fetchText(SQ);
  if (!r.ok) return lenderResult("Swissquote / Key4", "still fallback", [], [SQ], "HTTP " + r.status);
  const t = htmlToText(r.body).replace(/\s+/g, " ");
  const products = [];
  const seen = new Set();
  for (const m of t.matchAll(/(\d+) years?:\s*(\d+\.\d+)%/g)) {
    const y = +m[1];
    if (y < 2 || y > 15 || seen.has(y)) continue;
    seen.add(y);
    products.push(P("Swissquote / Key4", `Fixed ${y} years`, "fixed", parseFloat(m[2]), { fixedYears: y, url: SQ }));
  }
  const s = t.match(/SARON rates? (?:from|Starting at)\s*(\d+\.\d+)%/i);
  if (s) products.push(P("Swissquote / Key4", "SARON mortgage (from)", "variable", parseFloat(s[1]), { rateKind: "from", benchmark: "SARON", url: SQ }));
  return lenderResult("Swissquote / Key4", "plain HTML", products, [SQ], "Published fixed-rate list (2-10 years) and SARON 'from' rate on the Swissquote mortgage page.");
}

const fallback = (lender, urls, note) => async () => lenderResult(lender, "still fallback", [], urls, note);

await runCountry("ch", {
  marketEstimate: "about 100-150 institutions offering mortgages (24 cantonal banks, Raiffeisen group, big banks, insurers, online brokers)",
  baseline: { lendersListed: 14, liveBefore: 8, liveBeforeBreakdown: { http: 8 } },
}, [
  { lender: "Swissquote / Key4", run: swissquote },
  { lender: "UBS Switzerland", run: fallback("UBS Switzerland", ["https://www.ubs.com/ch/de/services/mortgages-and-financing/mortgages/interest-rates.html"], "rates page is forecast/commentary only; no current offer table, PDF or calculator feed found") },
  { lender: "Raiffeisen Switzerland", run: fallback("Raiffeisen Switzerland", ["https://www.raiffeisen.ch/rch/de/privatkunden/wohnen-und-hypotheken/hypothekarzinsen.html"], "current rates need selection of a local Raiffeisen bank (postcode); no national rate table") },
  { lender: "BCV (Banque Cantonale Vaudoise)", run: fallback("BCV (Banque Cantonale Vaudoise)", ["https://www.bcv.ch/fr/home/particuliers/financements/hypotheques.html"], "no numeric mortgage rates published on the mortgage pages") },
  { lender: "BEKB (Berner Kantonalbank)", run: fallback("BEKB (Berner Kantonalbank)", ["https://www.bekb.ch/privatkunden/hypotheken-und-kredite/hypotheken"], "only a historical rate-band PDF; BEKB states current rates cannot be generalised") },
  { lender: "Basler Kantonalbank (BKB)", run: fallback("Basler Kantonalbank (BKB)", ["https://www.bkb.ch/de/privatkunden/hypotheken"], "no mortgage rate table, PDF or calculator feed found") },
]);
