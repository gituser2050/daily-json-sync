// CY pass 2. Standalone research module. Research only.
import { runCountry, lenderResult } from "../pass2-lib.mjs";

const fallback = (lender, urls, note) => async () => lenderResult(lender, "still fallback", [], urls, note);

await runCountry("cy", {
  marketEstimate: "about 7-8 active retail mortgage lenders",
  baseline: { lendersListed: 7, liveBefore: 1, liveBeforeBreakdown: { http: 1 } },
}, [
  { lender: "Housing Finance Corporation (HFC)", run: fallback("Housing Finance Corporation (HFC)", ["https://www.hfc.com.cy/"], "pricing PDF (base rate 1.20% from 15/12/2026; main-residence variable 3.40%/3.60%/3.80% by borrower contribution) was readable earlier in this pass, but hfc.com.cy now returns 403 to plain HTTP and headless Chrome, so it is not counted as live") },
  { lender: "Bank of Cyprus", run: fallback("Bank of Cyprus", ["https://www.bankofcyprus.com/en-gb/Personal/loans/housing-loans/"], "TLS handshake fails for plain HTTP and headless Chrome") },
  { lender: "Hellenic Bank (Eurobank Group)", run: fallback("Hellenic Bank (Eurobank Group)", ["https://www.hellenicbank.com/en/personal/loans/housing-loans"], "redirects to eurobank.cy and returns 404") },
  { lender: "Eurobank Cyprus", run: fallback("Eurobank Cyprus", ["https://www.eurobank.com.cy/en-us/retail/loans/housing-loans"], "403 to automated requests; not bypassed") },
  { lender: "Alpha Bank Cyprus", run: fallback("Alpha Bank Cyprus", ["https://www.alphabank.com.cy/en/individuals/loans/housing-loans"], "403 to automated requests; not bypassed") },
  { lender: "AstroBank", run: fallback("AstroBank", ["https://www.astrobank.com/personal/loans/housing-loans/"], "TLS handshake fails") },
]);
