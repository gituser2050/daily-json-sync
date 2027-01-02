// FR pass 2. Standalone research module. Research only.
import { runCountry, lenderResult, fetchText, htmlToText, pdfLines, P } from "../pass2-lib.mjs";

const dec = s => parseFloat(String(s).replace(",", "."));
const CM = "https://www.creditmutuel.fr/telechargements/guides-et-informations-reglementaires/CM_credit-immobilier-informations-generales.pdf";
const CIC = "https://www.cic.fr/telechargements/guides-et-informations-reglementaires/CIC_credit-immobilier-informations-generales.pdf";
const CCF = "https://ccf.fr/content/dam/assets-elabores/documentation-commerciale/fiches/emprunter/ccf-informations-generales-prets-immobiliers.pdf";
const FORT = "https://www.fortuneo.fr/credit-immobilier/informations-generales-emprunteur";

function pdfExample(lender, url, label) {
  return async () => {
    const pdf = await pdfLines(url);
    if (!pdf.ok) return lenderResult(lender, "still fallback", [], [url], "PDF " + pdf.error);
    const t = pdf.lines.join(" ");
    const m = t.match(/montant (?:total )?de (\d[\d.,\s ]{2,8}\d) ?(?:€|euros) et d’une durée (?:totale )?de (\d+) mois,? au taux débiteur fixe de (\d+,\d+) ?%/) || t.match(/d’un montant (?:total )?de (\d[\d.,\s ]{2,8}\d) ?€[^|]{0,80}?durée (?:totale )?de (\d+) mois,? au taux débiteur fixe de (\d+,\d+) ?%/);
    const cond = (t.match(/(?:Conditions (?:en vigueur )?(?:en date du |au )?|vigueur en date du )((?:\d{1,2}(?:er)? )?[A-Za-zéû]+ 20\d\d)/) || [])[1];
    const taeg = t.match(/TAEG\) fixe de (\d+,\d+) ?%/);
    const products = [];
    if (m) products.push(P(lender, `Prêt immobilier taux fixe (exemple représentatif${cond ? ", conditions " + cond.trim() : ""})`, "fixed", dec(m[3]), { taeg: taeg ? dec(taeg[1]) : undefined, rateKind: "representative", exampleLoan: `${m[1].replace(/[^\d]/g, "")} EUR, ${m[2]} mois`, effective: cond ? cond.trim() : undefined, url }));
    return lenderResult(lender, "PDF", products, [url], `${label}. Representative example rate published in the regulatory information sheet${cond ? " (conditions " + cond.trim() + ")" : ""}; PDF last modified ${pdf.lastModified}.`);
  };
}

async function fortuneo() {
  const r = await fetchText(FORT);
  if (!r.ok) return lenderResult("Fortuneo", "still fallback", [], [FORT], "HTTP " + r.status);
  const t = htmlToText(r.body).replace(/\s+/g, " ");
  const m = t.match(/TAEG fixe de (\d+,\d+) ?% \(hors frais de notaire\), taux débiteur fixe de (\d+,\d+) ?%/);
  const amt = t.match(/montant de ([\d ]+) € sur (\d+) ans/);
  const products = [];
  if (m) products.push(P("Fortuneo", "Crédit immobilier taux fixe (exemple représentatif)", "fixed", dec(m[2]), { taeg: dec(m[1]), rateKind: "representative", exampleLoan: amt ? `${amt[1].replace(/\s/g, "")} EUR, ${amt[2]} ans` : undefined, url: FORT }));
  return lenderResult("Fortuneo", "plain HTML", products, [FORT], "Representative example on the regulatory 'informations générales emprunteur' page. The page shows no date for the example.");
}

const fallback = (lender, urls, note) => async () => lenderResult(lender, "still fallback", [], urls, note);

await runCountry("fr", {
  marketEstimate: "about 20-25 banking networks and online banks offering home loans direct",
  baseline: { lendersListed: 15, liveBefore: 2, liveBeforeBreakdown: { http: 2 } },
}, [
  { lender: "Crédit Mutuel", run: pdfExample("Crédit Mutuel", CM, "Crédit Mutuel informations générales crédit immobilier") },
  { lender: "CIC", run: pdfExample("CIC", CIC, "CIC informations générales crédit immobilier") },
  { lender: "Fortuneo", run: fortuneo },
  { lender: "CCF (ex-HSBC France)", run: pdfExample("CCF (ex-HSBC France)", CCF, "CCF informations générales prêts immobiliers; the example is dated 1 January 2026 although the PDF was re-issued 17 Nov 2026") },
  { lender: "Crédit Agricole", run: fallback("Crédit Agricole", ["https://www.credit-agricole.fr/particulier/emprunter/credit-immobilier.html"], "national page redirects to the homepage; rates are set by regional caisses and shown only in simulators that need personal details") },
  { lender: "Société Générale (SG)", run: fallback("Société Générale (SG)", [], "regulatory PDF example is dated 'conditions en vigueur au 01/05/2025'; stale, not counted") },
  { lender: "Caisse d'Épargne", run: fallback("Caisse d'Épargne", [], "representative example is explicitly 'pédagogique... ne reflète pas les conditions en vigueur'; not counted") },
  { lender: "Banque Populaire", run: fallback("Banque Populaire", [], "representative example is explicitly 'pédagogique... ne reflète pas les conditions en vigueur'; not counted") },
  { lender: "La Banque Postale", run: fallback("La Banque Postale", ["https://www.labanquepostale.fr/particulier/emprunter.html"], "403 / no current representative rate found") },
  { lender: "LCL", run: fallback("LCL", [], "regulatory example is 'en vigueur au 01/10/2016'; stale, not counted") },
  { lender: "Hello bank!", run: fallback("Hello bank!", ["https://www.hellobank.fr/fr/offre/credits/"], "credits page 404; no current representative rate found") },
  { lender: "AXA Banque", run: fallback("AXA Banque", ["https://www.axa.fr/banque.html"], "redirects to axa.fr homepage; no current representative rate found") },
  { lender: "BforBank", run: fallback("BforBank", ["https://www.bforbank.com/"], "no home-loan rate published on the checked pages") },
]);
