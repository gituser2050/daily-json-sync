// IT pass 2. Standalone research module. Research only.
import { runCountry, lenderResult, fetchText, htmlToText, pdfLines, P } from "../pass2-lib.mjs";

const dec = s => parseFloat(String(s).replace(",", "."));
const INTESA = "https://www.intesasanpaolo.com/content/dam/vetrina/documenti/prodotti/mutui/xme-mutuo-acquisto/volantino-xme-mutuo-acquisto.pdf";
const BPM = "https://www.bancobpm.it/DWN/trasparenza/Documenti/65255.pdf";
const ING = "https://www.ing.it/mutuo-arancio/mutuo-on-line.html";
const BPER = "https://www.bper.it/privati/mutui/mutuo-tasso-variabile-tasso-fisso";
const CAIT = "https://www.credit-agricole.it/privati/mutui/acquisto";

async function intesa() {
  const pdf = await pdfLines(INTESA);
  if (!pdf.ok) return lenderResult("Intesa Sanpaolo", "still fallback", [], [INTESA], "PDF " + pdf.error);
  const t = pdf.lines.join(" ");
  const date = (t.match(/Esempio calcolato al \|? ?(\d{2}\/\d{2}\/\d{4})/) || [])[1];
  const tan = t.match(/Tasso \(TAN\) fisso \|? ?(\d+,\d+)%/);
  const taeg = t.match(/TAEG \|? ?(\d+,\d+)%/);
  const products = [];
  if (tan) products.push(P("Intesa Sanpaolo", "XME Mutuo Acquisto tasso fisso (esempio)", "fixed", dec(tan[1]), { taeg: taeg ? dec(taeg[1]) : undefined, rateKind: "representative", exampleLoan: "150.000 EUR, LTV 70%, 25 anni", effective: date, url: INTESA }));
  return lenderResult("Intesa Sanpaolo", "PDF", products, [INTESA], `Product leaflet, esempio calcolato al ${date}.`);
}

async function bpm() {
  const pdf = await pdfLines(BPM);
  if (!pdf.ok) return lenderResult("Banco BPM", "still fallback", [], [BPM], "PDF " + pdf.error);
  const t = pdf.lines.join(" ");
  const date = (t.match(/Aggiornato al (\d{2}\/\d{2}\/\d{4})/) || [])[1];
  const tan = t.match(/Tasso Annuo Nominale \(TAN\) \|? ?(\d+,\d+) ?%/);
  const taeg = t.match(/Tasso Annuo Effettivo Globale \( ?TAEG ?\) \|? ?(\d+,\d+) ?%/);
  const products = [];
  if (tan) products.push(P("Banco BPM", "Mutuo Casa tasso fisso Last Minute Green (esempio)", "fixed", dec(tan[1]), { taeg: taeg ? dec(taeg[1]) : undefined, rateKind: "representative", effective: date, url: BPM }));
  return lenderResult("Banco BPM", "PDF", products, [BPM], `Foglio informativo aggiornato al ${date}. Green fixed-rate offer example.`);
}

async function ing() {
  const r = await fetchText(ING);
  if (!r.ok) return lenderResult("ING Italia", "still fallback", [], [ING], "HTTP " + r.status);
  const t = htmlToText(r.body).replace(/\s+/g, " ");
  const products = [];
  const f = t.match(/Tasso fisso [\d.]+€ al mese, TAN (\d+,\d+)%, TAEG (\d+,\d+)%/);
  if (f) products.push(P("ING Italia", "Mutuo Arancio tasso fisso", "fixed", dec(f[1]), { taeg: dec(f[2]), url: ING }));
  const fr = t.match(/Tasso fisso rinegoziabile [\d.]+€ al mese, TAN (\d+,\d+)%, TAEG (\d+,\d+)%/);
  if (fr) products.push(P("ING Italia", "Mutuo Arancio tasso fisso rinegoziabile", "fixed", dec(fr[1]), { taeg: dec(fr[2]), url: ING }));
  const v = t.match(/Tasso variabile [\d.]+€ al mese, TAN (\d+,\d+)%, TAEG (\d+,\d+)%/);
  if (v) products.push(P("ING Italia", "Mutuo Arancio tasso variabile", "variable", dec(v[1]), { taeg: dec(v[2]), url: ING }));
  for (const p of products) p.exampleLoan = "100.000 EUR, 50% LTV, 30 anni";
  return lenderResult("ING Italia", "plain HTML", products, [ING], "Rates shown on the Mutuo Arancio page for the standard example (100.000 EUR, 50% LTV, 30 years).");
}

async function bper() {
  const r = await fetchText(BPER);
  if (!r.ok) return lenderResult("BPER Banca", "still fallback", [], [BPER], "HTTP " + r.status);
  const t = htmlToText(r.body).replace(/\s+/g, " ");
  const m = t.match(/Promo Mutuo Tasso Fisso: Tasso fisso del (\d+,\d+)%/);
  const taeg = t.match(/TAEG rappresentativo (\d+,\d+)%/);
  const products = [];
  if (m) products.push(P("BPER Banca", "Mutuo tasso fisso (promo, 20-30 anni)", "fixed", dec(m[1]), { taeg: taeg ? dec(taeg[1]) : undefined, rateKind: "promotional", url: BPER }));
  return lenderResult("BPER Banca", "plain HTML", products, [BPER], "Promotional fixed rate published on the BPER mortgage page.");
}

async function cait() {
  const r = await fetchText(CAIT);
  if (!r.ok) return lenderResult("Crédit Agricole Italia", "still fallback", [], [CAIT], "HTTP " + r.status);
  const t = htmlToText(r.body).replace(/\s+/g, " ");
  const m = t.match(/Esempio rappresentativo per mutuo da canale online con finalit(?:à|&agrave;) acquisto a Tasso Fisso: TAEG (\d+,\d+)% per mutuo di ([\d.]+)&euro; in (\d+) anni[\s\S]{0,120}?TAN (\d+,\d+)%/);
  const products = [];
  if (m) products.push(P("Crédit Agricole Italia", "Mutuo acquisto tasso fisso online (esempio rappresentativo)", "fixed", dec(m[4]), { taeg: dec(m[1]), rateKind: "representative", exampleLoan: `${m[2]} EUR, ${m[3]} anni, immobile classe A/B`, url: CAIT }));
  return lenderResult("Crédit Agricole Italia", "plain HTML", products, [CAIT], "Representative example for the online fixed-rate purchase mortgage, energy class A/B.");
}

const fallback = (lender, urls, note) => async () => lenderResult(lender, "still fallback", [], urls, note);

await runCountry("it", {
  marketEstimate: "about 20-30 major retail mortgage lenders",
  baseline: { lendersListed: 15, liveBefore: 1, liveBeforeBreakdown: { http: 1 } },
}, [
  { lender: "Intesa Sanpaolo", run: intesa },
  { lender: "Banco BPM", run: bpm },
  { lender: "ING Italia", run: ing },
  { lender: "BPER Banca", run: bper },
  { lender: "Crédit Agricole Italia", run: cait },
  { lender: "UniCredit", run: fallback("UniCredit", ["https://www.unicredit.it/it/privati/mutui.html"], "403 to automated requests; not bypassed") },
  { lender: "Banca Mediolanum", run: fallback("Banca Mediolanum", ["https://www.bancamediolanum.it/"], "403 to automated requests; not bypassed") },
  { lender: "Webank", run: fallback("Webank", ["https://www.webank.it/webankpub/wb/mutuo-casa.html"], "mortgage page redirects to the homepage; no rate table found") },
  { lender: "Credem", run: fallback("Credem", ["https://www.credem.it/content/credem/it/privati-e-famiglie/mutui.html"], "404 on the recorded URL; no rate source found") },
  { lender: "Banca MPS", run: fallback("Banca MPS", ["https://www.mps.it/persone/mutui.html"], "404 on the recorded URL; no rate source found") },
  { lender: "Banca Sella", run: fallback("Banca Sella", ["https://www.sella.it/banca-on-line/privati/mutui"], "404 on the recorded URL; no rate source found") },
  { lender: "Banco di Desio", run: fallback("Banco di Desio", ["https://www.bancodesio.it/it/privati"], "no mortgage rate table found") },
  { lender: "Mediobanca Premier (CheBanca!)", run: fallback("Mediobanca Premier (CheBanca!)", ["https://www.mediobancapremier.com/public/prodotti/mutui"], "no mortgage rate table found") },
  { lender: "Widiba", run: fallback("Widiba", ["https://www.widiba.it/banca/online/it/prodotti/mutui"], "recorded URL redirects to an image; no rate source found") },
]);
