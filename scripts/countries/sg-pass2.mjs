// SG pass 2. Standalone research module. Research only.
import { runCountry, lenderResult, fetchText, htmlToText, P } from "../pass2-lib.mjs";

const HLF = "https://www.hlf.com.sg/personal/loans/hdb-home-loan.php";
const HSBC = "https://www.hsbc.com.sg/loans/products/home/";
const UOB = "https://www.uob.com.sg/personal/borrow/property-loans/about-sora.page";

async function hlf() {
  const r = await fetchText(HLF);
  if (!r.ok) return lenderResult("Hong Leong Finance", "still fallback", [], [HLF], "HTTP " + r.status);
  const t = htmlToText(r.body).replace(/&percnt;/g, "%").replace(/\s+/g, " ");
  const date = (t.match(/Published rates are as of ([^.]+\d{4})/) || [])[1];
  const products = [];
  const rates = [...t.matchAll(/2-Year Fixed Rate Package Period \| Interest Rate \(% p\.a\.\) \| 1 st Year \| (\d+\.\d+) \(Fixed\) \| 2 nd Year \| \d+\.\d+ \(Fixed\) \| 3 rd Year \| (\d+\.\d+) \(HHR - ([\d.]+)%\)/g)];
  const labels = ["loan below S$200,000", "loan S$200,000 and above"];
  rates.slice(0, 2).forEach((m, i) => {
    products.push(P("Hong Leong Finance", `HDB Home Loan 2-Year Fixed Rate Package, ${labels[i]} (years 1-2)`, "fixed", parseFloat(m[1]), { fixedYears: 2, effective: date, url: HLF }));
    products.push(P("Hong Leong Finance", `HDB Home Loan 2-Year Fixed Rate Package, ${labels[i]} (year 3 onwards)`, "floating", parseFloat(m[2]), { benchmark: `HHR - ${m[3]}%`, effective: date, url: HLF }));
  });
  return lenderResult("Hong Leong Finance", "plain HTML", products, [HLF], `HDB Home Loan interest rate table, published rates as of ${date}.`);
}

async function hsbc() {
  const r = await fetchText(HSBC);
  if (!r.ok) return lenderResult("HSBC Singapore", "still fallback", [], [HSBC], "HTTP " + r.status);
  const t = htmlToText(r.body).replace(/\s+/g, " ");
  const m = t.match(/preferential interest rates as low as (\d+\.\d+)% p\.a/);
  const products = [];
  if (m) products.push(P("HSBC Singapore", "Home loan preferential rate (as low as)", "floating", parseFloat(m[1]), { rateKind: "from", url: HSBC }));
  return lenderResult("HSBC Singapore", "plain HTML", products, [HSBC], "Advertised 'as low as' preferential rate on the HSBC SG home loan page; the page footnote gives 3M Compounded SORA 1.3916% as of 1 December 2026.");
}

async function uob() {
  const r = await fetchText(UOB);
  if (!r.ok) return lenderResult("UOB", "still fallback", [], [UOB], "HTTP " + r.status);
  const t = htmlToText(r.body).replace(/\s+/g, " ");
  const products = [];
  const y1 = t.match(/Year 1 \| 3M Compounded SORA \+ (\d+\.\d+)% p\.a\./);
  const y3 = t.match(/Year 3 \| 3M Compounded SORA \+ (\d+\.\d+)% p\.a\./);
  const y4 = t.match(/Year 4 and thereafter \| 3M Compounded SORA \+ (\d+\.\d+)% p\.a\./);
  if (y1) products.push(P("UOB", "3M Compounded SORA promotional package, years 1-2 (spread)", "floating", parseFloat(y1[1]), { rateKind: "spread", benchmark: `3M Compounded SORA + ${y1[1]}%`, url: UOB }));
  if (y3) products.push(P("UOB", "3M Compounded SORA promotional package, year 3 (spread)", "floating", parseFloat(y3[1]), { rateKind: "spread", benchmark: `3M Compounded SORA + ${y3[1]}%`, url: UOB }));
  if (y4) products.push(P("UOB", "3M Compounded SORA promotional package, year 4 onwards (spread)", "floating", parseFloat(y4[1]), { rateKind: "spread", benchmark: `3M Compounded SORA + ${y4[1]}%`, url: UOB }));
  return lenderResult("UOB", "plain HTML", products, [UOB], "Promotional SORA package for new direct-to-bank customers, minimum loan S$250,000. Rates are spreads over 3M Compounded SORA, not all-in rates.");
}

const fallback = (lender, urls, note) => async () => lenderResult(lender, "still fallback", [], urls, note);

await runCountry("sg", {
  marketEstimate: "about 14-16 banks and finance companies offering home loans",
  baseline: { lendersListed: 14, liveBefore: 1, liveBeforeBreakdown: { http: 1 } },
}, [
  { lender: "Hong Leong Finance", run: hlf },
  { lender: "HSBC Singapore", run: hsbc },
  { lender: "UOB", run: uob },
  { lender: "DBS", run: fallback("DBS", ["https://www.dbs.com.sg/personal/loans/homeloans/default.page"], "recorded URLs 403 to plain HTTP and 404 in headless; no public rate table found") },
  { lender: "POSB", run: fallback("POSB", ["https://www.posb.com.sg/personal/loans/homeloans/default.page"], "recorded URLs 403/404; no public rate table found") },
  { lender: "OCBC", run: fallback("OCBC", ["https://www.ocbc.com/personal-banking/loans/home-loan"], "home loan URL returns a 404 page; no public rate table found") },
  { lender: "Maybank Singapore", run: fallback("Maybank Singapore", ["https://www.maybank2u.com.sg/en/rates/rates-lending.page"], "only board/reference rates published (SRFR 5.10%, FDMR36 1.30%), not package offer rates") },
  { lender: "CIMB Singapore", run: fallback("CIMB Singapore", ["https://www.cimb.com.sg/en/personal/banking-with-us/loans/property-loans.html"], "403 plain / 404 headless") },
  { lender: "Citibank Singapore", run: fallback("Citibank Singapore", ["https://www.citibank.com.sg/loans/home-loan/"], "404") },
  { lender: "RHB Singapore", run: fallback("RHB Singapore", ["https://rhbgroup.com.sg/rhb/personal/loans/home-loans"], "404") },
  { lender: "Bank of China Singapore", run: fallback("Bank of China Singapore", ["https://www.bankofchina.com/sg/pbservice/pb2/"], "no home loan rates on the page") },
  { lender: "SBI Singapore", run: fallback("SBI Singapore", ["https://sg.statebank/home-loan"], "404") },
  { lender: "Singapura Finance", run: fallback("Singapura Finance", ["https://www.singapurafinance.com.sg/personal/loans/housing-loan/"], "404; only deposit rates on the homepage") },
]);
