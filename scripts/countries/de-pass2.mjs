// DE pass 2. Standalone research module. Research only.
import { runCountry, lenderResult, renderCapture, P } from "../pass2-lib.mjs";

const ALLIANZ = "https://www.allianz.de/recht-und-eigentum/baufinanzierung/zinstabelle/";
const TARGO = "https://www.targobank.de/de/baufinanzierung/index.html";

async function allianz() {
  const r = await renderCapture(ALLIANZ, { capture: ["getKonditionen"], waitMs: 6000 });
  const feed = r.json.find(j => /getKonditionen/.test(j.url) && j.data && Array.isArray(j.data.konditionen));
  if (!feed) return lenderResult("Allianz Baufinanzierung", "still fallback", [], [ALLIANZ], "Konditionen feed not captured" + (r.blocked ? " (blocked)" : ""));
  const products = [];
  for (const k of feed.data.konditionen) {
    if (![5, 10, 15, 20, 25, 30].includes(k.laufzeit)) continue;
    products.push(P("Allianz Baufinanzierung", `Sollzinsbindung ${k.laufzeit} Jahre`, "fixed", k.sollzins, { fixedYears: k.laufzeit, effektivzins: k.effektivzins, effective: String(k.gueltigAb || "").slice(0, 10), url: feed.url }));
  }
  return lenderResult("Allianz Baufinanzierung", "calculator-feed", products, [ALLIANZ, feed.url], "Konditionen JSON used by the Allianz Zinstabelle (captured in headless Chrome). Sollzins and Effektivzins by fixed period.");
}

async function targo() {
  const r = await renderCapture(TARGO, { capture: ["vorschlaege"], waitMs: 8000 });
  const feeds = r.json.filter(j => /vorschlaege/.test(j.url) && j.data && Array.isArray(j.data.vorschlaege));
  const products = [];
  const seen = new Set();
  let date, amount, provider;
  for (const f of feeds) {
    for (const v of f.data.vorschlaege) {
      date = date || v.angebotsDatum;
      for (const b of v.finanzierungsbausteine || []) {
        const y = b.annuitaetendetails?.zinsbindungInJahren;
        if (!y || seen.has(y) || typeof b.sollZins !== "number") continue;
        seen.add(y);
        amount = amount || b.darlehensbetrag;
        provider = provider || b.produktAnbieter;
        products.push(P("TARGOBANK", `Beispielangebot Sollzinsbindung ${y} Jahre`, "fixed", b.sollZins, { fixedYears: y, effektivzins: b.effektivZins, rateKind: "example-loan", exampleLoan: `${b.darlehensbetrag} EUR (calculator default)`, effective: v.angebotsDatum, provider: b.produktAnbieter, url: TARGO }));
      }
    }
  }
  products.sort((a, b) => a.fixedYears - b.fixedYears);
  return lenderResult("TARGOBANK", "calculator-example", products, [TARGO], `Example-loan rates from the default calculator proposals loaded by the TARGOBANK Baufinanzierung page (Europace feed, offer date ${date}, loan ${amount} EUR, provider ${provider}). Labelled as example-loan rates.`, { exampleLoan: true });
}

const fallback = (lender, urls, note) => async () => lenderResult(lender, "still fallback", [], urls, note);

await runCountry("de", {
  marketEstimate: "about 1,200-1,400 institutions (Sparkassen, Volksbanken/Raiffeisenbanken, private banks); far fewer national brands",
  baseline: { lendersListed: 16, liveBefore: 5, liveBeforeBreakdown: { http: 4, headless: 1 } },
}, [
  { lender: "Allianz Baufinanzierung", run: allianz },
  { lender: "TARGOBANK", run: targo },
  { lender: "Deutsche Bank", run: fallback("Deutsche Bank", ["https://www.deutsche-bank.de/pk/kredit-und-immobilien/baufinanzierung.html"], "no public rate table; ESIS PDF has no rates") },
  { lender: "Postbank", run: fallback("Postbank", ["https://www.postbank.de/privatkunden/produkte/immobilien-finanzierung/baufinanzierung.html"], "no public rate table found") },
  { lender: "DKB", run: fallback("DKB", ["https://www.dkb.de/privatkunden/immobilienfinanzierung"], "no public rate table found") },
  { lender: "Santander Germany", run: fallback("Santander Germany", ["https://www.santander.de/privatkunden/baufinanzierung/"], "no public rate table found") },
  { lender: "HypoVereinsbank (UniCredit)", run: fallback("HypoVereinsbank (UniCredit)", ["https://www.hypovereinsbank.de/hvb/privatkunden/kredite-und-finanzierung/baufinanzierung"], "no public rate table found") },
  { lender: "DSL Bank", run: fallback("DSL Bank", ["https://www.dslbank.de/baufinanzierung"], "no public rate table found") },
  { lender: "Berliner Sparkasse", run: fallback("Berliner Sparkasse", ["https://www.berliner-sparkasse.de/de/home/privatkunden/kredite-und-finanzierungen/baufinanzierung.html"], "no public rate table found") },
  { lender: "GLS Bank", run: fallback("GLS Bank", ["https://www.gls.de/privatkunden/finanzieren/baufinanzierung/"], "no public rate table found") },
  { lender: "PSD Bank Rhein-Ruhr", run: fallback("PSD Bank Rhein-Ruhr", ["https://www.psd-rhein-ruhr.de/privatkunden/baufinanzierung.html"], "no public rate table found") },
]);
