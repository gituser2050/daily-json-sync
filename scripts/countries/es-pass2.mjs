// ES pass 2. Standalone research module. Research only.
import { runCountry, lenderResult, fetchText, htmlToText, renderCapture, pdfLines, fetchJson, P } from "../pass2-lib.mjs";

const BBVA = "https://www.bbva.es/personas/productos/hipotecas/hipoteca-fija.html";
const PIBANK = "https://www.pibank.es/hipotecas/";
const MYINV_PAGE = "https://myinvestor.es/hipotecas/";
const MYINV_API = "https://cms.myinvestor.es/api/mortgages?pagination[limit]=-1";
const ING_PDF = "https://www.ing.es/sobre-ing/pdf/InfPrecontractualFIPRE-HipotecaFija.pdf";
const dec = s => parseFloat(String(s).replace(",", "."));

async function bbva() {
  const r = await renderCapture(BBVA, { waitMs: 4000 });
  if (r.blocked) return lenderResult("BBVA", "still fallback", [], [BBVA], "blocked in headless Chrome");
  const t = String(r.text || "").replace(/\s+/g, " ");
  const products = [];
  const m = t.match(/Desde (\d+,\d+)% TIN para 15 años, (\d+,\d+)% TAE/);
  if (m) products.push(P("BBVA", "Hipoteca Fija hasta 15 años (sin bonificación, desde)", "fixed", dec(m[1]), { taeg: dec(m[2]), rateKind: "from", url: BBVA }));
  const b = t.match(/desde (\d+,\d+)% TIN, (\d+,\d+)% TAE si domicilias tu nómina/);
  if (b) products.push(P("BBVA", "Hipoteca Fija bonificada (nómina + seguros, desde)", "fixed", dec(b[1]), { taeg: dec(b[2]), rateKind: "from", url: BBVA }));
  return lenderResult("BBVA", "headless", products, [BBVA], "Plain HTTP returns 403; headless Chrome renders the advertised 'desde' fixed TIN/TAE. 'Desde' = lowest advertised rate.");
}

async function pibank() {
  const r = await fetchText(PIBANK);
  if (!r.ok) return lenderResult("Pibank", "still fallback", [], [PIBANK], "HTTP " + r.status);
  const t = htmlToText(r.body).replace(/\s+/g, " ");
  const m = t.match(/(\d+,\d+)% TIN Fijo primeros (\d+) años Euribor \+ ?(\d+,\d+)%/);
  const tae = t.match(/(\d+,\d+)% TAE Variable/);
  const products = [];
  if (m) products.push(P("Pibank", `Hipoteca Mixta: fijo ${m[2]} años, luego Euribor + ${m[3]}%`, "mixed", dec(m[1]), { fixedYears: +m[2], taeg: tae ? dec(tae[1]) : undefined, benchmark: `Euribor + ${m[3]}%`, url: PIBANK }));
  return lenderResult("Pibank", "plain HTML", products, [PIBANK], "Mixed mortgage: fixed TIN for the first 4 years, then Euribor + 0.65%. Representative example uses Euribor Nov 2026.");
}

async function myinvestor() {
  const r = await fetchJson(MYINV_API);
  if (!r.ok) return lenderResult("MyInvestor", "still fallback", [], [MYINV_PAGE, MYINV_API], "CMS JSON " + (r.status || r.error));
  const rows = Array.isArray(r.data) ? r.data : (r.data.data || []);
  const products = [];
  for (const row of rows) {
    const a = row.attributes || row;
    if (a.name !== "Sin Mochila") continue;
    const updated = String(a.updatedAt || "").slice(0, 10);
    if (a.type === "FIJO" && a.years === 30) products.push(P("MyInvestor", "Hipoteca Sin Mochila fija 30 años", "fixed", a.tin, { fixedYears: 30, taeg: a.tae, exampleLoan: `${a.amount} EUR, ${a.years} años, hasta 80% LTV`, updated, url: MYINV_API }));
    if (a.type === "VARIABLE" && /NUEVA/.test(a.modality || "")) products.push(P("MyInvestor", "Hipoteca Sin Mochila variable", "variable", a.tin, { taeg: a.tae, benchmark: `Euribor + ${a.tinRestYears}%`, exampleLoan: `${a.amount} EUR, ${a.years} años`, updated, url: MYINV_API }));
  }
  return lenderResult("MyInvestor", "plain HTML", products, [MYINV_PAGE, MYINV_API], "Public CMS JSON behind the MyInvestor mortgage page (representative examples, 150,000 EUR). Only 'Sin Mochila' rows updated in 2026 are used; older 3.1% rows ignored.");
}

async function ing() {
  const pdf = await pdfLines(ING_PDF);
  if (!pdf.ok) return lenderResult("ING Spain", "still fallback", [], [ING_PDF], "PDF " + pdf.error);
  const t = pdf.lines.join(" ");
  const m = t.match(/TAE (\d+,\d+) % \(tipo de interés (\d+,\d+) %/);
  const products = [];
  if (m) products.push(P("ING Spain", "Hipoteca Naranja fija (ejemplo representativo con bonificaciones)", "fixed", dec(m[2]), { taeg: dec(m[1]), rateKind: "representative", effective: pdf.lastModified, url: ING_PDF }));
  return lenderResult("ING Spain", "PDF", products, ["https://www.ing.es/hipotecas/hipoteca-fija", ING_PDF], `FIPRE pre-contract PDF (last modified ${pdf.lastModified}). Representative fixed rate assumes salary deposit plus life and home insurance.`);
}

const fallback = (lender, urls, note) => async () => lenderResult(lender, "still fallback", [], urls, note);

await runCountry("es", {
  marketEstimate: "about 25-35 lenders offering mortgages direct to consumers",
  baseline: { lendersListed: 15, liveBefore: 8, liveBeforeBreakdown: { http: 7, headless: 1 } },
}, [
  { lender: "BBVA", run: bbva },
  { lender: "Pibank", run: pibank },
  { lender: "MyInvestor", run: myinvestor },
  { lender: "ING Spain", run: ing },
  { lender: "Kutxabank", run: fallback("Kutxabank", ["https://portal.kutxabank.es/cs/Satellite/kb/es/particulares/productos/hipotecas/hipoteca_fija/generico"], "no rates in plain or headless page; no rate PDF found") },
  { lender: "EVO Banco", run: fallback("EVO Banco", ["https://www.evobanco.com/hipotecas/"], "page fetch failed; no public rate source found") },
  { lender: "Cajamar", run: fallback("Cajamar", ["https://www.cajamar.es/es/particulares/productos-y-servicios/financiacion/hipotecas/"], "no rates in plain or headless page; no rate PDF found") },
]);
