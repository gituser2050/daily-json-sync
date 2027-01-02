// AT pass 2. Standalone research module. Research only.
import { runCountry, lenderResult } from "../pass2-lib.mjs";

const fallback = (lender, urls, note) => async () => lenderResult(lender, "still fallback", [], urls, note);

await runCountry("at", {
  marketEstimate: "445 credit institutions; about 15-20 major retail brands",
  baseline: { lendersListed: 12, liveBefore: 1, liveBeforeBreakdown: { http: 1 } },
}, [
  { lender: "Erste Bank und Sparkassen", run: fallback("Erste Bank und Sparkassen", ["https://www.sparkasse.at/erstebank/privatkunden/wohnen-finanzieren"], "no public rate table, rate PDF or calculator feed; priced individually") },
  { lender: "Raiffeisen Bank Austria", run: fallback("Raiffeisen Bank Austria", ["https://www.raiffeisen.at/noew/rlb/de/privatkunden/kredit-finanzierung/wohnfinanzierung/wohnkredit.html"], "no public mortgage rate table or PDF found") },
  { lender: "Bank Austria (UniCredit)", run: fallback("Bank Austria (UniCredit)", ["https://www.bankaustria.at/privatkunden-kredite-und-finanzierung.jsp"], "recorded URL 404; calculators give affordability, not offer rates") },
  { lender: "BAWAG", run: fallback("BAWAG", ["https://www.bawag.at/bawag/privatkunden/finanzieren/wohnkredit"], "product sheet representative example is a 35,000 EUR variable consumer-style loan at 8.65%, not a mortgage offer; not counted") },
  { lender: "Volksbank Wien", run: fallback("Volksbank Wien", ["https://www.volksbankwien.at/privatkunden/wohnen-finanzieren"], "recorded URL 404; no rate source found") },
  { lender: "Oberbank", run: fallback("Oberbank", ["https://www.oberbank.at/privatkunden/finanzieren"], "recorded URL 404; no rate source found") },
  { lender: "HYPO NOE", run: fallback("HYPO NOE", ["https://www.hyponoe.at/privatkunden/finanzieren"], "recorded URL 404; no rate source found") },
  { lender: "s Bausparkasse", run: fallback("s Bausparkasse", ["https://www.sbausparkasse.at/de/finanzieren"], "no rates in plain or headless page or calculator") },
  { lender: "Wüstenrot Österreich", run: fallback("Wüstenrot Österreich", ["https://www.wuestenrot.at/de/finanzieren.html"], "only savings rates shown; no mortgage rate") },
  { lender: "Raiffeisen Bausparkasse", run: fallback("Raiffeisen Bausparkasse", ["https://www.bausparen.at/de/finanzieren.html"], "403 to automated requests; not bypassed") },
  { lender: "start:bausparkasse", run: fallback("start:bausparkasse", ["https://www.start-bausparkasse.at/start-bausparkasse/finanzieren/bauspardarlehen-20-jahre-fixzins"], "general-information PDF representative example is dated Stand 03.01.2025 and says it is not a specific advertised product; stale, not counted") },
]);
