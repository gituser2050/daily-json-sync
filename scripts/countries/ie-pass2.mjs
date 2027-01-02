// IE pass 2. Standalone research module.
import { runCountry, lenderResult, fetchText, fetchJson, htmlToText, renderCapture, lines, pcts, P } from "../pass2-lib.mjs";

const ICS = "https://www.icsmortgages.ie/mortgages/owner-occupier-rates";
const MOCO = "https://www.moco.ie/moco/our-rates";
const NUA = "https://backend.nuamoney.com/v1/dictionaries/products";
const NUA_SVR = "https://backend.nuamoney.com/v1/dictionaries/svr/current";
const HAVEN = "https://www.havenmortgages.ie/mortgage-centre/mortgage-rates";

async function ics() {
  const r = await fetchText(ICS);
  if (!r.ok) return lenderResult("ICS Mortgages", "still fallback", [], [ICS], "HTTP " + r.status);
  const text = htmlToText(r.body).replace(/\s+/g, " ");
  const products = [];
  const re = /(≤\s*\d+%|>\s*\d+%\s*≤\s*\d+%)\s*\|\s*Rate - ([\d.]+)%\s*APRC - ([\d.]+)%\s*\|\s*Rate - ([\d.]+)%\s*APRC - ([\d.]+)%\s*\|\s*Rate - ([\d.]+)%\s*APRC - ([\d.]+)%/g;
  const seen = new Set();
  for (const m of text.matchAll(re)) {
    const ltv = m[1].replace(/\s+/g, "");
    if (seen.has(ltv)) continue;
    seen.add(ltv);
    products.push(P("ICS Mortgages", `Variable LTV ${ltv}`, "variable", +m[2], { aprc: +m[3], ltv, url: ICS }));
    products.push(P("ICS Mortgages", `3 Year Fixed LTV ${ltv}`, "fixed", +m[4], { aprc: +m[5], ltv, fixedYears: 3, url: ICS }));
    products.push(P("ICS Mortgages", `5 Year Fixed LTV ${ltv}`, "fixed", +m[6], { aprc: +m[7], ltv, fixedYears: 5, url: ICS }));
  }
  return lenderResult("ICS Mortgages", "plain HTML", products, [ICS], "Owner-occupier new customer rates by LTV band: variable, 3 year fixed, 5 year fixed.");
}

async function moco() {
  const r = await fetchText(MOCO);
  if (!r.ok) return lenderResult("MoCo", "still fallback", [], [MOCO], "HTTP " + r.status);
  const products = [];
  for (const l of lines(htmlToText(r.body))) {
    const m = l.match(/^(\d+) Years? \|\s*(.+?)\s*\|\s*([\d.]+)\s*%\s*\|\s*([\d.]+)\s*%/);
    if (!m) continue;
    products.push(P("MoCo", `${m[1]} Year Fixed LTV ${m[2].replace(/\s+/g, " ")}`, "fixed", +m[3], { apr: +m[4], fixedYears: +m[1], ltv: m[2], url: MOCO }));
  }
  return lenderResult("MoCo", "plain HTML", products, [MOCO], "Fixed rates by term and LTV band, with APR.");
}

async function nua() {
  const r = await fetchJson(NUA);
  if (!r.ok || !Array.isArray(r.data)) return lenderResult("Nua Money", "still fallback", [], [NUA], "API " + (r.status || r.error));
  const products = r.data.filter(x => x.fixedRate).map(x => P("Nua Money", x.name, "fixed", +x.fixedRate, { fixedYears: x.fixedRateTerm ? x.fixedRateTerm / 12 : undefined, maxLtv: x.ltvMax, borrowerType: x.borrowerType, channel: x.channelType, url: "https://www.nuamoney.com" }));
  const svr = await fetchJson(NUA_SVR);
  if (svr.ok && svr.data && svr.data.rate) products.push(P("Nua Money", "Standard variable rate", "variable", +(svr.data.rate * 100).toFixed(3), { effectiveFrom: String(svr.data.validFrom || "").slice(0, 10), url: "https://www.nuamoney.com" }));
  return lenderResult("Nua Money", "plain HTML", products, [NUA, NUA_SVR], "Public JSON used by the Nua website (no login). Includes broker-and-direct products.");
}

async function haven() {
  const r = await renderCapture(HAVEN, { waitMs: 3000, clickTabs: ["Fixed Rate - New & Existing", "Variable Rate - New"], tabWaitMs: 2000 });
  if (r.blocked) return lenderResult("Haven", "still fallback", [], [HAVEN], "blocked");
  const products = [];
  const fixed = r.texts["Fixed Rate - New & Existing"] || "";
  const fl = lines(fixed);
  const effIdx = fl.findIndex(l => /^Effective/i.test(l));
  const eff = effIdx >= 0 ? fl[effIdx] : "";
  // After clicking, the fixed table follows its own Effective line; take lines with a term and a percentage after the tab labels.
  const start = fl.findIndex(l => /Fixed Rate - New & Existing/.test(l));
  for (let i = Math.max(start, 0); i < fl.length; i++) {
    const m = fl[i].match(/^(Haven Green )?(\d+) Years?\s+(?:\|\s*)?([\d.]+)%\s+(?:\|\s*)?([\d.]+)%/i);
    if (m) products.push(P("Haven", `${m[1] ? "Haven Green " : ""}${m[2]} Year Fixed`, "fixed", +m[3], { aprc: +m[4], fixedYears: +m[2], effective: eff, url: HAVEN }));
    if (/^Important to Know/i.test(fl[i]) && products.length) break;
  }
  const variable = r.texts["Variable Rate - New"] || "";
  const vl = lines(variable);
  const vs = vl.findIndex(l => /Variable Rate - New/.test(l));
  for (let i = Math.max(vs, 0); i < vl.length; i++) {
    const m = vl[i].match(/^(<=?\s*\d+%|>\s*\d+%\s*<=?\s*\d+%|>\s*\d+%)\s+(?:\|\s*)?([\d.]+)%\s+(?:\|\s*)?([\d.]+)%/);
    if (m) products.push(P("Haven", `Variable LTV ${m[1].replace(/\s+/g, "")}`, "variable", +m[2], { aprc: +m[3], ltv: m[1], url: HAVEN }));
    if (/^Important to Know/i.test(vl[i]) && products.some(p => p.type === "variable")) break;
  }
  return lenderResult("Haven", "headless", products, [HAVEN], `Plain fetch 403; headless Chrome, clicking the rate tabs. Fixed tab ${eff || "effective date not shown"}.`);
}

const fallback = (lender, urls, note) => async () => lenderResult(lender, "still fallback", [], urls, note);

await runCountry("ie", {
  marketEstimate: "about 9-10 residential mortgage lenders",
  baseline: { lendersListed: 10, liveBefore: 4, liveBeforeBreakdown: { plain: 1, headless: 3 } },
}, [
  { lender: "ICS Mortgages", run: ics },
  { lender: "MoCo", run: moco },
  { lender: "Nua Money", run: nua },
  { lender: "Haven", run: haven },
  { lender: "PTSB", run: fallback("PTSB", ["https://www.ptsb.ie/mortgages/mortgage-interest-rates/"], "Akamai Access Denied on pages and PDFs, including headless; skipped") },
  { lender: "Finance Ireland", run: fallback("Finance Ireland", ["https://www.financeireland.ie/products/residential-mortgages/mortgage-rates/"], "rates page returns 410/404; Finance Ireland appears closed to new residential business") },
]);
