// BE pass 2. Belgian lenders publish official tariff sheets (tarievenkaart) as PDFs. Standalone research module.
import { runCountry, lenderResult, pdfLines, P } from "../pass2-lib.mjs";

const SRC = {
  "Crelan": "https://www.crelan.be/sites/default/files/documents/Tarieven_Woonkrediet.pdf",
  "KBC / CBC": "https://multimediafiles.kbcgroup.eu/ng/published/KBC/PDF/WONEN/kbc-woningkrediet-tarievenkaart.pdf",
  "Argenta BE": "https://www.argenta.be/content/dam/argenta/documenten/leningen/hypothecaire-lening/Tarievenkaart%20Hypothecaire%20kredieten.pdf",
  "Triodos Bank BE": "https://www.triodos.be/nl/downloads/tarieflijst-hypothecaire-woonkredieten-geldig-vanaf-1-november?id=18b9fa3c8fdc",
  "Fintro": "https://www.fintro.be/rsc/contrib/document/1-Website/5-Docserver/Fintro/K01181N.pdf",
};

const dec = s => parseFloat(String(s).replace(/\s+/g, "").replace(",", "."));
const validFrom = lines => {
  for (const l of lines) {
    const m = l.match(/(?:geldig vanaf|Geldig vanaf)\s*:?\s*(\d{1,2}\s*\/\s*\d{1,2}\s*\/\s*\d{4})/i);
    if (m) return m[1].replace(/\s+/g, "");
  }
  return undefined;
};

async function crelan() {
  const url = SRC["Crelan"];
  const pdf = await pdfLines(url);
  if (!pdf.ok) return lenderResult("Crelan", "still fallback", [], [url], "PDF " + pdf.error);
  const products = [];
  let mode = null, formula = "";
  for (const l of pdf.lines) {
    if (/^Vaste rentevoeten/i.test(l)) { mode = "fixed"; formula = "Vaste rentevoet"; }
    else if (/variabiliteit/i.test(l)) { mode = "variable"; formula = (l.match(/((?:Jaarlijkse )?variabiliteit [\d/]+)/i) || [])[1] || formula; }
    const m = l.match(/≤\s*(\d+) jaar\s*\|\s*([\d,]+)%\s*\|\s*[\d,]+%\s*\|\s*([\d,]+)%/);
    if (!m || !mode) continue;
    products.push(P("Crelan", `${formula}, looptijd ≤ ${m[1]} jaar (basistarief)`, mode, dec(m[2]), { maxTermYears: +m[1], discountedRate: dec(m[3]), rateKind: "basistarief", url }));
  }
  const vf = validFrom(pdf.lines);
  return lenderResult("Crelan", "PDF", products, [url], `Tarievenblad Woningkrediet${vf ? ", geldig vanaf " + vf : ""}. Base rate plus discounted rate (voordeeltarief) stored separately.`);
}

async function kbc() {
  const url = SRC["KBC / CBC"];
  const pdf = await pdfLines(url);
  if (!pdf.ok) return lenderResult("KBC / CBC", "still fallback", [], [url], "PDF " + pdf.error);
  const products = [];
  let section = "";
  for (const l of pdf.lines) {
    const h = l.match(/^[a-e]\.\s+(.+(?:renteherziening|rentevoet).*)$/i);
    if (h) section = h[1].trim();
    if (/vaste rentevoet/i.test(l) && /^[a-e]\./.test(l)) section = l.replace(/^[a-e]\.\s+/, "");
    // rows can contain two side-by-side tables; take each "≤ N j | rate %"
    for (const m of l.matchAll(/(?:≤\s*(\d+)\s*j|>\s*\d+\s*en\s*≤\s*(\d+)\s*jaar)\s*\|\s*(\d+[,.]\d+)\s*%/g)) {
      const term = m[1] || m[2];
      const rate = m[3];
      const type = /vast/i.test(section) ? "fixed" : "variable";
      products.push(P("KBC / CBC", `${section || "Woningkrediet"}, looptijd ≤ ${term} jaar`, type, dec(rate), { maxTermYears: +term, url }));
    }
  }
  const vf = validFrom(pdf.lines);
  return lenderResult("KBC / CBC", "PDF", products, [url], `Tarievenkaart KBC-Woningkrediet${vf ? ", geldig vanaf " + vf : ""}.`);
}

async function argenta() {
  const url = SRC["Argenta BE"];
  const pdf = await pdfLines(url);
  if (!pdf.ok) return lenderResult("Argenta BE", "still fallback", [], [url], "PDF " + pdf.error);
  const products = [];
  let formula = "";
  for (const l of pdf.lines) {
    const f = l.match(/^(\d+\/\d+\/\d+(?:\s*CAP\d+)?|Vast[e]?[^|]*)/i);
    if (f && /%|CAP|jaar/i.test(l) === false || (f && /^\d/.test(l))) formula = f[1].trim();
    if (/^VASTE RENTEVOETEN/i.test(l)) formula = "Vaste rentevoet";
    const m = l.match(/<\s*(\d+) jaar[^|]*\|\s*([\d,]+)%\s*\|\s*[\d,]+%/);
    if (!m) continue;
    const type = /vast/i.test(formula) ? "fixed" : "variable";
    products.push(P("Argenta BE", `${formula || "Hypothecair krediet"}, looptijd < ${m[1]} jaar (basistarief)`, type, dec(m[2]), { maxTermYears: +m[1], url }));
  }
  const vf = validFrom(pdf.lines);
  return lenderResult("Argenta BE", "PDF", products, [url], `Tarievenkaart hypothecaire kredieten${vf ? ", geldig vanaf " + vf : ""}.`);
}

async function triodos() {
  const url = SRC["Triodos Bank BE"];
  const pdf = await pdfLines(url);
  if (!pdf.ok) return lenderResult("Triodos Bank BE", "still fallback", [], [url], "PDF " + pdf.error);
  const products = [];
  let mode = "variable";
  const text = pdf.lines.join("\n").replace(/(\d)\s+,/g, "$1,").replace(/,\s+(\d)/g, ",$1").replace(/(\d)\s+(\d)(?=\s*%|,)/g, "$1$2");
  let pending = "";
  for (const raw of text.split("\n")) {
    const l = raw.trim();
    if (/^b\.\s*Vaste rente/i.test(l)) mode = "fixed";
    if (/^a\.\s*Variabele rente/i.test(l)) mode = "variable";
    if (/^\d+\+\d+ jaar/.test(l)) pending = l;
    const rates = [...l.matchAll(/(\d+,\d+)\s*%/g)].map(m => dec(m[1])).filter(v => v > 2);
    if (!rates.length) continue;
    const label = (/^(\d+ jaar)/.exec(l)?.[1] || pending || "").split("|")[0].trim();
    if (!label) continue;
    products.push(P("Triodos Bank BE", `${mode === "fixed" ? "Vaste rente" : "Variabele rente"} ${label}, quotiteit ≤ 80%`, mode, rates[0], { ltv: "<=80%", url }));
    pending = "";
  }
  const vf = validFrom(pdf.lines);
  return lenderResult("Triodos Bank BE", "PDF", products, [url], `Tarieflijst hypothecaire woonkredieten${vf ? ", geldig vanaf " + vf : ""}. Base rates before discounts.`);
}

async function fintro() {
  const url = SRC["Fintro"];
  const pdf = await pdfLines(url);
  if (!pdf.ok) return lenderResult("Fintro", "still fallback", [], [url], "PDF " + pdf.error);
  const products = [];
  let mode = "variable";
  for (const l of pdf.lines) {
    if (/Formules met VASTE RENTEVOET/i.test(l)) { mode = "fixed"; continue; }
    if (/Formules met VARIABELE RENTEVOET/i.test(l)) { mode = "variable"; continue; }
    if (/^Representatief voorbeeld/i.test(l)) mode = null;
    if (!mode) continue;
    if (mode === "fixed") {
      const f = l.match(/^(Duur [^|]+?)\s*\|\s*[\d,]+%\s*\|\s*([\d,]+)%/);
      if (f) products.push(P("Fintro", "Vaste rentevoet, " + f[1].trim(), "fixed", dec(f[2]), { url }));
      continue;
    }
    const m = l.match(/^(\d+\/\d+[^|]*?)\s*\|\s*[\d,]+%\s*\|\s*([\d,]+)%/);
    if (!m) continue;
    products.push(P("Fintro", "Variabele rentevoet " + m[1].trim(), "variable", dec(m[2]), { url }));
  }
  const vf = validFrom(pdf.lines);
  return lenderResult("Fintro", "PDF", products, [url], `Tarief woonkredieten${vf ? ", geldig vanaf " + vf : ""}.`);
}

const fallback = (lender, urls, note) => async () => lenderResult(lender, "still fallback", [], urls, note);

await runCountry("be", {
  marketEstimate: "about 25-35 mortgage lenders",
  baseline: { lendersListed: 12, liveBefore: 2 },
}, [
  { lender: "Crelan", run: crelan },
  { lender: "KBC / CBC", run: kbc },
  { lender: "Argenta BE", run: argenta },
  { lender: "Triodos Bank BE", run: triodos },
  { lender: "Fintro", run: fintro },
  { lender: "BNP Paribas Fortis", run: fallback("BNP Paribas Fortis", [], "brochure found is a prospectus, not a current tariff sheet; site unavailable in headless") },
  { lender: "ING Belgium", run: fallback("ING Belgium", [], "tariff sheet found is consumer credit, not mortgage") },
  { lender: "Keytrade Bank", run: fallback("Keytrade Bank", [], "no mortgage tariff sheet found") },
  { lender: "vdk bank", run: fallback("vdk bank", [], "tariff URL 404") },
  { lender: "Hello bank! Belgium", run: fallback("Hello bank! Belgium", [], "page 404; brochure not a current rate sheet") },
]);
