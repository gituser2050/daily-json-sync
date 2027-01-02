
// Kenya (KE) residential mortgage rates — standalone research scraper.
// Primary source: Kenya Bankers Association "Total Cost of Credit" portal (costofcredit.co.ke/site/interest-rate),
// which publishes each bank's disclosed average mortgage rate as CBR + premium (K) or KESONIA + premium.
// Bank pages are checked first for advertised mortgage rates (e.g. KMRC affordable-housing fixed rates, NBK "CBR + 4%").
import { runCountry, main, isMain, fetchHttp, num } from "./_b3b_engine.mjs";

const COC = "https://www.costofcredit.co.ke/site/interest-rate";

function decode(s) {
  return String(s).replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#0?39;|&apos;/g, "'").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
}

// Parse the "average" tab: one block per bank, mortgages column.
export function parseCoc(html) {
  const parts = String(html).split(/id="(pills-(?:average|minimum|maximum))"/);
  let body = null;
  for (let k = 1; k < parts.length; k += 2) if (parts[k] === "pills-average") body = parts[k + 1];
  if (!body) return { banks: [], cbr: null, kesonia: null };
  const heads = [...body.matchAll(/<th[^>]*>([\s\S]*?)<\/th>/g)].map(m => decode(m[1]));
  const mi = heads.indexOf("Mortgages") >= 0 ? heads.indexOf("Mortgages") - 2 : 4;
  const banks = [];
  let cbr = null, kesonia = null;
  for (const b of body.split(/<td rowspan="6">/).slice(1)) {
    const name = decode(b.split("</td>")[0]);
    const idm = b.match(/bank-interest-rate\/(\d+)/);
    const info = {};
    for (const r of b.matchAll(/<tr>([\s\S]*?)<\/tr>/g)) {
      const cells = [...r[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(c => decode(c[1]));
      if (cells.length) info[cells[0]] = cells.slice(1);
    }
    const g = lab => { const v = info[lab] || []; return v.length > mi ? v[mi] : ""; };
    const pct = s => { const m = String(s).match(/(\d+(?:\.\d+)?)\s*%/); return m ? num(m[1]) : null; };
    const cbrTot = pct(g("Central Bank Rate (CBR) + Bank Premium (K)"));
    const kesTot = pct(g("KESONIA + Premium"));
    const c = pct(g("Central Bank Rate (CBR)")); if (c !== null && cbr === null) cbr = c;
    const ks = pct(g("KESONIA")); if (ks !== null && kesonia === null) kesonia = ks;
    banks.push({ name, id: idm ? idm[1] : null, cbrTot, kesTot, premium: pct(g("Bank Premium (K)")) });
  }
  return { banks, cbr, kesonia };
}

let cocCache = null;
async function loadCoc() {
  if (cocCache) return cocCache;
  const r = await fetchHttp(COC, { timeoutMs: 40000 });
  cocCache = r.ok ? parseCoc(r.raw) : { banks: [], cbr: null, kesonia: null };
  return cocCache;
}

const cocSource = portalName => ({
  method: "custom", label: "http",
  fn: async () => {
    const d = await loadCoc();
    const b = d.banks.find(x => x.name.toLowerCase() === portalName.toLowerCase());
    if (!b) return [];
    const rows = [];
    const url = b.id ? "https://www.costofcredit.co.ke/site/bank-interest-rate/" + b.id : COC;
    if (b.cbrTot !== null) rows.push({ name: "Mortgage – average disclosed rate (CBR " + (d.cbr ?? "") + "% + premium " + (b.premium ?? "") + "%)", type: "variable", termYears: 0, maxLtv: 90, rate: b.cbrTot, url });
    if (b.kesTot !== null) rows.push({ name: "Mortgage – average disclosed rate (KESONIA + premium)", type: "variable", termYears: 0, maxLtv: 90, rate: b.kesTot, url });
    return rows;
  },
});

const L = (lender, url, portalName, extraSources = []) => ({ lender, url, sources: [...extraSources, ...(portalName ? [cocSource(portalName)] : [])] });

const cfg = {
  country: "KE", currency: "KES", fee: "0 KES",
  defaultStarterName: "Residential Mortgage (Mkopo wa Nyumba) – rate on enquiry",
  reference: async () => {
    const d = await loadCoc();
    if (d.cbr === null) return null;
    return { name: "Central Bank Rate (CBR), Kenya; KESONIA " + (d.kesonia ?? "n/a") + "%", rate: d.cbr, sourceUrl: COC, key: "cbr", extra: { kesonia: d.kesonia } };
  },
  lenders: [
    L("KCB Bank Kenya", "https://ke.kcbgroup.com/for-you/get-a-loan/mortgages/home-loan", "KCB Bank Kenya Limited"),
    L("Equity Bank Kenya", "https://equitygroupholdings.com/ke/borrow/mortgages/", "Equity Bank Kenya Limited"),
    L("Co-operative Bank of Kenya", "https://www.co-opbank.co.ke/", "Co-operative Bank of Kenya Limited"),
    L("Absa Bank Kenya", "https://www.absabank.co.ke/", "Absa Bank Kenya Plc"),
    L("NCBA Bank Kenya", "https://ncbagroup.com/ke/affordable-housings/", "NCBA Bank Kenya PLC", [
      { method: "http", url: "https://ncbagroup.com/ke/affordable-housings/", rules: [
        { name: "KMRC Affordable Housing Mortgage (fixed, from)", type: "fixed", termYears: 25, maxLtv: 105, re: "fixed interest rates of (\\d+(?:\\.\\d+)?)% or (\\d+(?:\\.\\d+)?)%", min: 5, max: 20 },
      ] },
    ]),
    L("Stanbic Bank Kenya", "https://www.stanbicbank.co.ke/kenya/personal/products-and-services/borrow-for-your-needs/see-all-home-loans/affordable-housing", "Stanbic Bank Kenya Limited", [
      { method: "http", url: "https://www.stanbicbank.co.ke/kenya/personal/products-and-services/borrow-for-your-needs/see-all-home-loans/affordable-housing", rules: [
        { name: "KMRC Affordable Housing Loan (fixed for term)", type: "fixed", termYears: 25, maxLtv: 105, re: "Interest Rate (\\d+(?:\\.\\d+)?)% p\\.a Single digit", min: 5, max: 20 },
      ] },
    ]),
    L("Standard Chartered Bank Kenya", "https://www.sc.com/ke/loans/kmrc-mortgage-loans/", "Standard Chartered Bank (K) Limited", [
      { method: "http", url: "https://www.sc.com/ke/loans/kmrc-mortgage-loans/", rules: [
        { name: "KMRC Mortgage Loan", type: "fixed", termYears: 25, maxLtv: 105, re: "competitive interest rates of (\\d+(?:\\.\\d+)?)% p\\.a", min: 5, max: 20 },
      ] },
    ]),
    L("National Bank of Kenya", "https://www.nationalbank.co.ke/for-you/get-a-loan/mortgages/residential-mortgage", "National Bank of Kenya Limited", [
      { method: "custom", label: "http", fn: async ctx => {
        const r = await fetchHttp("https://www.nationalbank.co.ke/for-you/get-a-loan/mortgages/residential-mortgage");
        if (!r.ok) return [];
        const m = r.text.replace(/\s+/g, " ").match(/Interest Rate – CBR \+ (\d+(?:\.\d+)?)% p\.a/i);
        const cbr = ctx.refs.cbr;
        if (!m || cbr === null || cbr === undefined) return [];
        return [{ name: "Residential Mortgage (CBR + " + m[1] + "%)", type: "variable", termYears: 0, maxLtv: 90, rate: Number((cbr + num(m[1])).toFixed(3)) }];
      } },
    ]),
    L("Diamond Trust Bank Kenya", "https://dtbk.dtbafrica.com/personal-banking/loans/mortgage", "Diamond Trust Bank Kenya Limited"),
    L("I&M Bank Kenya", "https://www.imbank.com/kenya", "I&M Bank Limited"),
    L("HFCB (Housing Finance)", "https://www.hfcb.co.ke/", "HFCB"),
    L("Family Bank", "https://familybank.co.ke/", "Family Bank Limited"),
    L("SBM Bank Kenya", "https://www.sbmbank.co.ke/for-you/mortgage", "SBM Bank Kenya Limited"),
    L("Bank of Baroda (Kenya)", "https://www.bankofbaroda.co.ke/", "Bank of Baroda (K) Limited"),
    L("Bank of India (Kenya)", "https://www.boikenya.com/", "Bank of India"),
    L("Bank of Africa Kenya", "https://boakenya.com/", "Bank of Africa Limited"),
    L("Prime Bank Kenya", "https://www.primebank.co.ke/", "Prime Bank Limited"),
    L("Victoria Commercial Bank", "https://www.victoriabank.co.ke/", "Victoria Commercial Bank Plc"),
    L("Gulf African Bank", "https://www.gulfafricanbank.com/", "Gulf African Bank Limited"),
    L("DIB Bank Kenya", "https://www.dibkenya.co.ke/home-finance/", "DIB Bank Kenya Limited"),
    L("Ecobank Kenya", "https://www.ecobank.com/ke/personal-banking", "Ecobank Kenya Limited"),
    L("Consolidated Bank of Kenya", "https://www.consolidated-bank.com/mortgage-loans.php", "Consolidated Bank of Kenya Limited"),
    L("Guardian Bank", "https://www.guardian-bank.com/", "Guardian Bank Limited"),
    L("Kingdom Bank", "https://kingdombank.co.ke/", "Kingdom Bank Limited"),
    L("Guaranty Trust Bank Kenya", "https://www.gtbank.co.ke/", "Guaranty Trust Bank Limited"),
    L("ABC Bank Kenya", "https://www.abcthebank.com/", "African Banking Corporation Limited"),
    L("Development Bank of Kenya", "https://www.devbank.com/", "Development Bank of Kenya Limited"),
  ],
};

export async function scrape() { return runCountry(cfg); }

if (isMain(import.meta.url)) main(scrape);
