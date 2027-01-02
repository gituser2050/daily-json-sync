// PT pass 2. Standalone research module. Research only.
// Portuguese price lists (preçários / FINE) publish representative TANs in their notes for a standard loan.
import { runCountry, lenderResult, pdfLines, P } from "../pass2-lib.mjs";

const dec = s => parseFloat(String(s).replace(",", "."));

const BCP = "https://ind.millenniumbcp.pt/pt/Articles/Documents/precario/SECCAO_18.pdf";
const BPI = "https://www.bancobpi.pt/contentservice/getContent?documentName=PR_WCS01_UCM01004994";
const NOVO = "https://www.novobanco.pt/content/dam/novobancopublicsites/docs/pdfs/precario/particulares/P_FTJ_opera%C3%A7oes_credito.pdf.coredownload.inline.pdf";
const ABANCA = "https://www.abanca.pt/files/documents/folheto-taxa-juro-precario-711aabef.pdf";
const UCI = "https://uci.pt/-/media/Files/Portugal/precario/PRE-FT-202612.pdf";
const CA = "https://www.creditoagricola.pt/-/media/21ef4de90f174b86975655697df3ec9d.pdf";

function effective(pdf) {
  const l = pdf.lines.find(x => /entrada em vigor/i.test(x)) || "";
  return (l.match(/\d{1,2}[- ]\w+[- ]\d{4}/) || [])[0];
}

async function bcp() {
  const pdf = await pdfLines(BCP);
  if (!pdf.ok) return lenderResult("Millennium bcp", "still fallback", [], [BCP], "PDF " + pdf.error);
  const t = pdf.lines.join(" ");
  const eff = effective(pdf);
  const products = [];
  const v = t.match(/Nota \(1\) \| TAEG calculada com base numa TAN de (\d+,\d+)% \((Euribor \d+ meses) de (\w+ de \d{4}) de (\d+,\d+)% e spread base de (\d+,\d+)%/);
  if (v) products.push(P("Millennium bcp", "Crédito Habitação taxa variável (TAN representativa)", "variable", dec(v[1]), { benchmark: `${v[2]} ${v[4]}% + spread ${v[5]}%`, rateKind: "representative", exampleLoan: "150.000 EUR, 30 anos, 80% LTV", effective: eff, url: BCP }));
  const m = t.match(/Nota \(7\) \| TAEG calculada com base numa TAN Fixa de (\d+,\d+)%[^|]*?nos primeiros (\d+) meses/);
  if (m) products.push(P("Millennium bcp", `Crédito Habitação taxa mista: fixa ${+m[2] / 12} anos (TAN representativa)`, "mixed", dec(m[1]), { fixedYears: +m[2] / 12, rateKind: "representative", effective: eff, url: BCP }));
  const fixedNotes = { 11: 5, 12: 10, 13: 15, 14: 20, 15: 25 };
  for (const [n, years] of Object.entries(fixedNotes)) {
    const f = t.match(new RegExp("Nota \\(" + n + "\\) \\| TAEG calculada com base numa TAN Fixa de (\\d+,\\d+)%"));
    if (f) products.push(P("Millennium bcp", `Crédito Habitação taxa fixa ${years} anos (TAN representativa)`, "fixed", dec(f[1]), { fixedYears: years, rateKind: "representative", effective: eff, url: BCP }));
  }
  return lenderResult("Millennium bcp", "PDF", products, [BCP], `Preçário secção 18, entrada em vigor ${eff}. Representative TANs from the notes for the standard loan.`);
}

async function bpi() {
  const pdf = await pdfLines(BPI);
  if (!pdf.ok) return lenderResult("Banco BPI", "still fallback", [], [BPI], "PDF " + pdf.error);
  const t = pdf.lines.join(" ");
  const date = (t.match(/Valores calculados em (\w+ de \d{4})/) || [])[1];
  const products = [];
  const f = t.match(/TAN Contratada fixa de (\d+,\d+)%/);
  if (f) products.push(P("Banco BPI", "Taxa fixa (TAN contratada, exemplo FINE)", "fixed", dec(f[1]), { rateKind: "representative", effective: date, url: BPI }));
  const m = t.match(/TAN Contratada fixa de (\d+,\d+)%, durante os primeiros (\d+) anos/);
  if (m) products.push(P("Banco BPI", `Taxa mista: fixa ${m[2]} anos (TAN contratada, exemplo FINE)`, "mixed", dec(m[1]), { fixedYears: +m[2], rateKind: "representative", effective: date, url: BPI }));
  const v = t.match(/TAN Contratada variável de (\d+,\d+)%/);
  if (v) products.push(P("Banco BPI", "Taxa variável (TAN contratada, exemplo FINE)", "variable", dec(v[1]), { rateKind: "representative", effective: date, url: BPI }));
  return lenderResult("Banco BPI", "PDF", products, [BPI], `FINE examples, valores calculados em ${date}. 'Contratada' = rate with the bank's standard conditions.`);
}

async function novo() {
  const pdf = await pdfLines(NOVO);
  if (!pdf.ok) return lenderResult("Novobanco", "still fallback", [], [NOVO], "PDF " + pdf.error);
  const t = pdf.lines.join(" ");
  const eff = effective(pdf);
  const products = [];
  const v = t.match(/Nota \(1\) \| TAEG calculada com base numa TAN de (\d+,\d+)% \((Euribor \d+ m) de (\d+,\d+)% (?:e )?spread de (\d+,\d+)%/);
  if (v) products.push(P("Novobanco", "Crédito Habitação taxa variável (TAN representativa)", "variable", dec(v[1]), { benchmark: `${v[2]} ${v[3]}% + spread ${v[4]}%`, rateKind: "representative", exampleLoan: "150.000 EUR, 30 anos, 80% LTV", effective: eff, url: NOVO }));
  return lenderResult("Novobanco", "PDF", products, [NOVO], `Preçário operações de crédito, entrada em vigor ${eff}. Representative variable TAN from note (1).`);
}

async function abanca() {
  const pdf = await pdfLines(ABANCA);
  if (!pdf.ok) return lenderResult("ABANCA Portugal", "still fallback", [], [ABANCA], "PDF " + pdf.error);
  const t = pdf.lines.join(" ");
  const eff = (pdf.lines.join(" ").match(/entrada em vigor: ?(\d{1,2}-\w+-\d{4})/i) || [])[1];
  const products = [];
  const m = t.match(/Nota 1b \| TAEG calculada com base numa TAN (\d+,\d+)% no 1º ano[\s\S]{0,200}?e de (\d+,\d+)% no restante prazo variável \((Euribor a \d+ meses)[\s\S]{0,80}?(\d+,\d+)% e spread base de (\d+,\d+)%/);
  if (m) {
    products.push(P("ABANCA Portugal", "Crédito Habitação: TAN promocional 1º ano", "variable", dec(m[1]), { rateKind: "promotional", effective: eff, url: ABANCA }));
    products.push(P("ABANCA Portugal", "Crédito Habitação taxa variável após 1º ano (TAN representativa)", "variable", dec(m[2]), { benchmark: `${m[3]} ${m[4]}% + spread ${m[5]}%`, rateKind: "representative", exampleLoan: "150.000 EUR, 30 anos, 80% LTV", effective: eff, url: ABANCA }));
  }
  const x = t.match(/Nota 1f \| TAEG calculada com base numa TAN fixa de (\d+,\d+)% nos primeiros (\d+) meses/);
  if (x) products.push(P("ABANCA Portugal", `Crédito Habitação taxa mista: fixa ${+x[2] / 12} anos`, "mixed", dec(x[1]), { fixedYears: +x[2] / 12, rateKind: "representative", effective: eff, url: ABANCA }));
  return lenderResult("ABANCA Portugal", "PDF", products, [ABANCA], `Folheto de taxas de juro, entrada em vigor ${eff}. EuroBic is now ABANCA Portugal (eurobic.pt redirects to abanca.pt), so both roster entries are this one bank.`);
}

async function uci() {
  const pdf = await pdfLines(UCI);
  if (!pdf.ok) return lenderResult("UCI Portugal", "still fallback", [], [UCI], "PDF " + pdf.error);
  const t = pdf.lines.join(" ");
  const eff = (pdf.lines.join(" ").match(/entrada em vigor: ?(\d{1,2}-\w+-\d{4})/i) || [])[1];
  const products = [];
  const v = t.match(/Nota \(1\) \| TAEG calculada com base numa TAN de (\d+,\d+)% \((Euribor \d+ meses), de (\w+ de \d{4}) de (\d+,\d+)% e spread de (\d+,\d+)%/);
  if (v) products.push(P("UCI Portugal", "Crédito Taxa Variável (TAN representativa, spread máximo)", "variable", dec(v[1]), { benchmark: `${v[2]} ${v[4]}% + spread ${v[5]}%`, rateKind: "representative", effective: eff, url: UCI }));
  const m = t.match(/Nota \(2\) TAEG calculada com base numa TAN de (\d+,\d+)%, para um empréstimo padrão de 100.000 Euros a 30 anos/);
  if (m) products.push(P("UCI Portugal", "Crédito taxa mista (TAN representativa)", "mixed", dec(m[1]), { rateKind: "representative", exampleLoan: "100.000 EUR, 30 anos", effective: eff, url: UCI }));
  return lenderResult("UCI Portugal", "PDF", products, [UCI], `Preçário, entrada em vigor ${eff}. Representative TAN uses the top of the published spread range.`);
}

async function ca() {
  const pdf = await pdfLines(CA);
  if (!pdf.ok) return lenderResult("Crédito Agrícola", "still fallback", [], [CA], "PDF " + pdf.error);
  const t = pdf.lines.join(" ");
  const eff = effective(pdf);
  const products = [];
  const v = t.match(/Nota \(1a\) TAEG calculada com base numa TAN de (\d+,\d+)% indexada à (Euribor a \d+ meses)\s*\|?\s*\((\d+,\d+) (\w+ \d{4})\)\s*\|?\s*e spread de\s*(\d+,\d+)%/);
  if (v) products.push(P("Crédito Agrícola", "Crédito Habitação taxa variável (TAN representativa)", "variable", dec(v[1]), { benchmark: `${v[2]} ${v[3]}% (${v[4]}) + spread ${v[5]}%`, rateKind: "representative", effective: eff, url: CA }));
  return lenderResult("Crédito Agrícola", "PDF", products, [CA], `Preçário, entrada em vigor ${eff}. Representative variable TAN from note (1a). Fixed-rate columns show base rates before spread, so they are not used.`);
}

const fallback = (lender, urls, note, extra) => async () => lenderResult(lender, "still fallback", [], urls, note, extra);

await runCountry("pt", {
  marketEstimate: "about 15-20 lenders offering home loans direct to consumers",
  baseline: { lendersListed: 12, liveBefore: 4, liveBeforeBreakdown: { http: 3, headless: 1 } },
}, [
  { lender: "Millennium bcp", run: bcp },
  { lender: "Banco BPI", run: bpi },
  { lender: "Novobanco", run: novo },
  { lender: "Crédito Agrícola", run: ca },
  { lender: "ABANCA Portugal", run: abanca },
  { lender: "UCI Portugal", run: uci },
  { lender: "EuroBic Abanca", run: fallback("EuroBic Abanca", ["https://www.eurobic.pt/particulares/credito/credito-habitacao"], "eurobic.pt now redirects to abanca.pt; same bank as ABANCA Portugal, covered by the ABANCA folheto", { duplicateOf: "ABANCA Portugal" }) },
  { lender: "Caixa Geral de Depósitos (CGD)", run: fallback("Caixa Geral de Depósitos (CGD)", ["https://www.cgd.pt/Particulares/Credito/Habitacao/Pages/Credito-Habitacao.aspx"], "site and preçário PDF return 403 Access Denied to plain HTTP and headless Chrome; not bypassed") },
]);
