// CA pass 2. Standalone research module.
import { runCountry, lenderResult, fetchText, htmlToText, renderCapture, lines, P } from "../pass2-lib.mjs";

const DESJ = "https://www.desjardins.com/en/mortgage/mortgage-rates.html";
const EQ = "https://www.eqbank.ca/residential/mortgage-rates";
const VANCITY = "https://www.vancity.com/rates/mortgages";

async function desjardins() {
  const r = await fetchText(DESJ);
  if (!r.ok) return lenderResult("Desjardins", "still fallback", [], [DESJ], "HTTP " + r.status);
  const products = [];
  const all = lines(htmlToText(r.body));
  const c0 = all.findIndex(l => /^Closed fixed-rate mortgage$/i.test(l));
  const c1 = all.findIndex((l, i) => i > c0 && /^Open fixed-rate mortgage$/i.test(l));
  const closed = c0 >= 0 ? all.slice(c0, c1 > c0 ? c1 : c0 + 40) : all;
  for (const l of closed) {
    const m = l.match(/^(\d+ (?:months?|years?)(?: \(special rate\))?) \| ([\d.]+)%/);
    if (!m) continue;
    const t = m[1].match(/(\d+)\s*(month|year)/);
    products.push(P("Desjardins", `${m[1]} closed fixed`, "fixed", +m[2], { termMonths: +t[1] * (/year/.test(t[2]) ? 12 : 1), url: DESJ }));
  }
  const vs = all.join(" ").match(/5-year closed reduced variable rate mortgage\s*\d*\s*([\d.]+)% instead of ([\d.]+)%/);
  if (vs) products.push(P("Desjardins", "5 years closed reduced variable (special rate)", "variable", +vs[1], { termMonths: 60, standardRate: +vs[2], url: DESJ }));
  return lenderResult("Desjardins", "plain HTML", products, [DESJ], "Closed fixed-rate table including special 4-year and 5-year rates, plus the special 5-year reduced variable rate.");
}

async function eq() {
  const r = await fetchText(EQ);
  if (!r.ok) return lenderResult("EQ Bank", "still fallback", [], [EQ], "HTTP " + r.status);
  const ls = lines(htmlToText(r.body));
  const h = ls.findIndex(l => l === "Mortgage");
  const products = [];
  const headers = [];
  if (h >= 0) {
    for (let i = h; i < ls.length; i++) {
      const cell = ls[i].replace(/^\|/, "").trim();
      if (cell && cell !== "Mortgage") headers.push(cell);
      if (/Adjustable/i.test(ls[i])) break;
    }
    const s0 = ls.findIndex((l, k) => k > h && /^Standard Mortgage Rate/.test(l));
    const vals = [];
    for (let k = s0 + 1; s0 >= 0 && k < ls.length && vals.length < headers.length; k++) {
      const v = ls[k].replace(/^\|/, "").trim();
      if (/Equitable Prime/.test(ls[k])) break;
      if (v === "--" || v === "") { vals.push(null); continue; }
      const m = v.match(/^([\d.]+)%$/);
      if (m) vals.push(+m[1]);
    }
    headers.forEach((hd, k) => {
      if (vals[k] == null) return;
      const t = hd.match(/(\d+)\s*(Month|Year)/i);
      products.push(P("EQ Bank", `Standard closed ${hd}`, /adjustable/i.test(hd) ? "variable" : "fixed", vals[k], { termMonths: t ? +t[1] * (/year/i.test(t[2]) ? 12 : 1) : undefined, url: EQ }));
    });
  }
  const prime = (ls.join(" ").match(/Equitable Prime Rate \(P\)\s*\|\s*([\d.]+)%/) || [])[1];
  if (prime) products.push(P("EQ Bank", "Equitable Prime Rate", "benchmark", +prime, { url: EQ, note: "reference prime, not an offer rate" }));
  const offers = products.filter(p => p.type !== "benchmark");
  return lenderResult("EQ Bank", "plain HTML", offers.length ? products : [], [EQ], `Standard closed mortgage rates (Ontario reference rates).${prime ? " Equitable prime " + prime + "%." : ""} headers=${headers.join("/")}`);
}

async function vancity() {
  const r = await renderCapture(VANCITY, { waitMs: 4000 });
  if (r.blocked) return lenderResult("Vancity", "still fallback", [], [VANCITY], "blocked/429");
  const products = [];
  const ls = lines(r.text);
  for (let i = 0; i < ls.length; i++) {
    const l = ls[i];
    const m = l.match(/^(\d+-(?:year|month)[^%]*?(?:fixed-rate|variable rate|fixed term|open-term)[^%]*?)\s*([\d.]+)%/i);
    if (!m) continue;
    const name = m[1].replace(/\s+/g, " ").trim();
    const t = name.match(/(\d+)-(year|month)/i);
    products.push(P("Vancity", name, /variable/i.test(name) ? "variable" : "fixed", +m[2], { termMonths: t ? +t[1] * (/year/i.test(t[2]) ? 12 : 1) : undefined, url: VANCITY }));
  }
  // label on its own line, rate on next line
  for (let i = 0; i < ls.length - 1; i++) {
    if (/^\d+-(year|month)/i.test(ls[i]) && !/%/.test(ls[i]) && /^[\d.]+%/.test(ls[i + 1])) {
      const name = ls[i];
      if (products.some(p => p.name === name)) continue;
      const t = name.match(/(\d+)-(year|month)/i);
      products.push(P("Vancity", name, /variable/i.test(name) ? "variable" : "fixed", parseFloat(ls[i + 1]), { termMonths: t ? +t[1] * (/year/i.test(t[2]) ? 12 : 1) : undefined, url: VANCITY }));
    }
  }
  const clean = products.filter(p => p.rate >= 1 && p.rate <= 15 && !/homeprime rate\s*[-+]/i.test(p.name));
  products.length = 0; products.push(...clean);
  return lenderResult("Vancity", "headless", products, [VANCITY], "Plain fetch returns 429; headless Chrome renders the full rate tables (insured, special and residential fixed terms, variable).");
}

const fallback = (lender, urls, note) => async () => lenderResult(lender, "still fallback", [], urls, note);

await runCountry("ca", {
  marketEstimate: "about 23-24 lenders commonly compared",
  baseline: { lendersListed: 23, liveBefore: 13 },
}, [
  { lender: "Desjardins", run: desjardins },
  { lender: "EQ Bank", run: eq },
  { lender: "Vancity", run: vancity },
  { lender: "Meridian Credit Union", run: fallback("Meridian Credit Union", ["https://www.meridiancu.ca/personal/rates-and-fees/mortgage-and-borrowing-rates"], "bot interstitial ('Pardon Our Interruption'); skipped") },
  { lender: "MCAP", run: fallback("MCAP", ["https://mcap.com/residential-mortgages/advice/mortgage-rates-canada"], "broker lender; page publishes only MCAP prime, current mortgage rates are via brokers") },
  { lender: "RMG Mortgages", run: fallback("RMG Mortgages", ["https://www.rmgmortgages.ca/resources/resources/mortgage-rates"], "broker lender; page publishes only RMG prime, not current fixed/variable offers") },
  { lender: "Pine", run: fallback("Pine", ["https://www.pine.ca/mortgage"], "429 on plain fetch; headless page shows no rate table") },
  { lender: "QuestMortgage", run: fallback("QuestMortgage", [], "blocked earlier; headless landed on an unrelated rewards page, no mortgage rates") },
  { lender: "Laurentian Bank", run: fallback("Laurentian Bank", ["https://www.laurentianbank.ca/en/personal/rates/mortgages"], "rates URL redirects to an error page; no rate table found") },
  { lender: "Servus Credit Union", run: fallback("Servus Credit Union", [], "bot verification page; skipped") },
]);
