// AE pass 2. Standalone research module. Research only.
// UAE banks publish Key Facts Statements (KFS) with indicative rate ranges or representative examples.
import { runCountry, lenderResult, pdfLines, P } from "../pass2-lib.mjs";

// Bilingual KFS lines put the English text before the Arabic translation.
// Keep the left-hand English columns so Arabic fragments do not interrupt a sentence.
function englishText(pdf) {
  return pdf.lines.flatMap(l => {
    const cols = l.split(/\s*\|\s*/);
    const keep = [];
    for (const col of cols) {
      if (/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(col)) break;
      keep.push(col);
    }
    return keep;
  }).join(" ").replace(/\s+/g, " ");
}
const ENBD = "https://cdn.emiratesnbd.com/enbd/files/pdf/kfs_home_loan_fixed_and_variable_interest_rate.pdf";
const ADCB = "https://www.adcb.com/en/multimedia/kfs/mortgage-kfs.pdf";
const DIB = "https://www.dib.ae/docs/default-source/cpr/kfs/home-finance-kfs-interim-pre-product-static.pdf";
const AHB = "https://www.alhilalbank.ae/ar/Images/ahb-home-finance-key-facts-statement-bilingual_tcm51-589816.pdf";
const AJMAN = "https://www.ajmanbank.ae/site/files/483KFS_AR_EN_Home_Finance_HF.pdf";

async function enbd() {
  const pdf = await pdfLines(ENBD);
  if (!pdf.ok) return lenderResult("Emirates NBD", "still fallback", [], [ENBD], "PDF " + pdf.error);
  const t = englishText(pdf);
  const products = [];
  const f = t.match(/Fixed interest rate of (\d+\.\d+)% per/);
  if (f) products.push(P("Emirates NBD", "Home Loan fixed introductory rate (KFS example)", "fixed", parseFloat(f[1]), { rateKind: "representative", url: ENBD }));
  const et = pdf.lines.join(" ");
  const v = et.match(/(\d+\.\d+)% per annum \(i\.e\. (\d+\.\d+)% fixed[^|]*\|[^]*?margin \+ (\d+\.\d+)% 1-month EIBOR\)/) || et.match(/(\d+\.\d+)% per annum \(i\.e\. (\d+\.\d+)% fixed margin \+ (\d+\.\d+)% 1-month EIBOR\)/);
  if (v) products.push(P("Emirates NBD", "Home Loan fully variable (KFS example)", "variable", parseFloat(v[1]), { benchmark: `1M EIBOR ${v[3]}% + margin ${v[2]}%`, rateKind: "representative", url: ENBD }));
  return lenderResult("Emirates NBD", "PDF", products, [ENBD], `Key Facts Statement 'Home Loan - Fixed & Variable Interest Rate' (Feb 2026 edition, PDF modified ${pdf.lastModified}). Indicative KFS examples; advertised range starts from 3.99%.`);
}

async function adcb() {
  const pdf = await pdfLines(ADCB);
  if (!pdf.ok) return lenderResult("ADCB", "still fallback", [], [ADCB], "PDF " + pdf.error);
  const t = englishText(pdf);
  const products = [];
  const h = t.match(/hybrid rate \(interest rate is fixed for a short period[\s\S]{0,200}?Starting from (\d+\.\d+)% up to (\d+\.\d+)% per/);
  if (h) products.push(P("ADCB", "Standard Mortgage hybrid: fixed period (KFS, from)", "fixed", parseFloat(h[1]), { rateKind: "from", rateRange: `${h[1]}% to ${h[2]}%`, url: ADCB }));
  const v = t.match(/variable rate \(interest rate is variable from inception\): 1 Month\/3 Month EIBOR \+ Margin between (\d+\.\d+)% and (\d+\.\d+)%/);
  if (v) products.push(P("ADCB", "Standard Mortgage variable: margin over EIBOR (KFS range, lowest)", "variable", parseFloat(v[1]), { rateKind: "margin-range", benchmark: `1M/3M EIBOR + ${v[1]}% to ${v[2]}%`, url: ADCB }));
  return lenderResult("ADCB", "PDF", products, [ADCB], `Mortgage Key Facts Statement (PDF modified ${pdf.lastModified}). Indicative ranges; the hybrid fixed-period 'starting from' rate and the lowest variable margin are recorded. The variable figure is a margin, not an all-in rate.`);
}

async function dib() {
  const pdf = await pdfLines(DIB);
  if (!pdf.ok) return lenderResult("Dubai Islamic Bank", "still fallback", [], [DIB], "PDF " + pdf.error);
  const t = englishText(pdf);
  const m = t.match(/Rental Rate for this type of Product starts from (\d+\.\d+)% per Annum and goes up to (\d+\.\d+)%/);
  const products = [];
  if (m) products.push(P("Dubai Islamic Bank", "Home Finance rental rate (KFS, from)", "variable", parseFloat(m[1]), { rateKind: "from", rateRange: `${m[1]}% to ${m[2]}%`, url: DIB }));
  return lenderResult("Dubai Islamic Bank", "PDF", products, [DIB], `Home Finance Key Facts Statement (PDF created ${pdf.lastModified}). Indicative 'starts from' rental (profit) rate.`);
}

async function ahb() {
  const pdf = await pdfLines(AHB);
  if (!pdf.ok) return lenderResult("Al Hilal Bank", "still fallback", [], [AHB], "PDF " + pdf.error);
  const t = englishText(pdf);
  const products = [];
  const r = t.match(/Fixed Return Rate: (\d+\.\d+)% to (\d+\.\d+)% per annum/);
  if (r) products.push(P("Al Hilal Bank", "Home Finance fixed return rate (KFS range, lowest)", "fixed", parseFloat(r[1]), { rateKind: "from", rateRange: `${r[1]}% to ${r[2]}%`, url: AHB }));
  const ex = t.match(/Fixed Return Rate\s+(\d+\.\d+)% p\.a\. \(within range/);
  if (ex) products.push(P("Al Hilal Bank", "Home Finance fixed (KFS illustrative example)", "fixed", parseFloat(ex[1]), { rateKind: "representative", url: AHB }));
  return lenderResult("Al Hilal Bank", "PDF", products, [AHB], `Home Finance Key Facts Statement (PDF dated June 2026). Published fixed return range and illustrative example.`);
}

async function ajman() {
  const pdf = await pdfLines(AJMAN);
  if (!pdf.ok) return lenderResult("Ajman Bank", "still fallback", [], [AJMAN], "PDF " + pdf.error);
  const t = englishText(pdf);
  const products = [];
  const m = t.match(/Variable Profit Rate\s+1 month EIBOR \+ (\d+\.\d+)%, min of (\d+\.\d+)%/);
  const e = t.match(/Effective Profit Rate\s+(\d+\.\d+)% \((\d+\.\d+)% \+ (\d+\.\d+)%\)\s+(\d+\.\d+)%/);
  if (e) {
    products.push(P("Ajman Bank", "Home Finance variable profit rate (KFS example, lower)", "variable", parseFloat(e[1]), { benchmark: `1M EIBOR ${e[3]}% + ${e[2]}%`, rateKind: "representative", url: AJMAN }));
    products.push(P("Ajman Bank", "Home Finance variable profit rate (KFS example, higher)", "variable", parseFloat(e[4]), { rateKind: "representative", url: AJMAN }));
  } else if (m) {
    products.push(P("Ajman Bank", "Home Finance variable profit margin over 1M EIBOR", "variable", parseFloat(m[1]), { rateKind: "margin", url: AJMAN }));
  }
  return lenderResult("Ajman Bank", "PDF", products, [AJMAN], `Home Finance Key Facts Statement (PDF dated Feb 2026). Effective profit rates are KFS examples using the stated EIBOR values; margin 1M EIBOR + 2.75%, minimum 3.00%.`);
}

const fallback = (lender, urls, note) => async () => lenderResult(lender, "still fallback", [], urls, note);

await runCountry("ae", {
  marketEstimate: "about 15-20 banks offering mortgages to residents",
  baseline: { lendersListed: 15, liveBefore: 1, liveBeforeBreakdown: { http: 1 } },
}, [
  { lender: "Emirates NBD", run: enbd },
  { lender: "ADCB", run: adcb },
  { lender: "Dubai Islamic Bank", run: dib },
  { lender: "Al Hilal Bank", run: ahb },
  { lender: "Ajman Bank", run: ajman },
  { lender: "First Abu Dhabi Bank (FAB)", run: fallback("First Abu Dhabi Bank (FAB)", ["https://www.bankfab.com/en-ae/personal/mortgages"], "no mortgage rates on the page; only a mortgage + credit card bundle KFS with illustrative rates") },
  { lender: "Mashreq", run: fallback("Mashreq", ["https://www.mashreq.com/en/uae/personal/loans/home-loans/"], "Radware captcha page; not bypassed") },
  { lender: "RAKBANK", run: fallback("RAKBANK", ["https://www.rakbank.ae/en/personal/loans/mortgages"], "Cloudflare check (403) and KFS PDF 403; not bypassed") },
  { lender: "Standard Chartered UAE", run: fallback("Standard Chartered UAE", ["https://www.sc.com/ae/home-finance/"], "recorded URL 404; price guide PDF found is from Jan 2024 and lists fees, not mortgage rates") },
  { lender: "Commercial Bank of Dubai (CBD)", run: fallback("Commercial Bank of Dubai (CBD)", ["https://www.cbd.ae/personal/borrow/mortgages"], "403 on the page; KFS PDF download failed") },
  { lender: "Emirates Islamic", run: fallback("Emirates Islamic", ["https://www.emiratesislamic.ae/en/key-information/kfs-home-finance"], "KFS PDF download failed") },
  { lender: "ADIB", run: fallback("ADIB", ["https://www.adib.ae/en/personal/finance/home-finance"], "only an ADHA government-subsidised scheme KFS found; not a standard offer") },
  { lender: "Sharjah Islamic Bank", run: fallback("Sharjah Islamic Bank", ["https://www.sib.ae/en/personal-banking/finance/home-finance"], "403 to automated requests; not bypassed") },
  { lender: "National Bank of Fujairah", run: fallback("National Bank of Fujairah", ["https://nbf.ae/wp-content/uploads/2025/07/KFS_Home-Loan_-08012026.pdf"], "KFS gives only a hypothetical floor-rate example (2.89%), not an offer rate") },
]);
