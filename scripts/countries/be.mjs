// Belgium (BE) residential mortgage rate scraper
// Plain HTTP: Belfius, Beobank (zero headless needed)
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function cleanHtml(html) {
  return String(html || "").replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/gi, " ").replace(/\s+/g, " ").trim();
}
async function fetchHttp(url, timeoutMs = 12000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers: { "User-Agent": UA, "Accept-Language": "nl-BE,nl;q=0.9,fr-BE;q=0.8" }, redirect: "follow", signal: ctrl.signal });
    if (!res.ok) return { ok: false, text: "" };
    return { ok: true, text: cleanHtml(await res.text()) };
  } catch { return { ok: false, text: "" }; } finally { clearTimeout(t); }
}
function parseNum(s) { const v = parseFloat(String(s || "").replace(",", ".")); return Number.isFinite(v) ? Number(v.toFixed(2)) : null; }
function validRate(v, min = 2.0, max = 7.5) { return v !== null && v >= min && v <= max; }

const BE_STARTER = [
  ["KBC / CBC", "https://www.kbc.be/particulieren/nl/product/lenen/woning.html", [["20yr Fixed Woninglening", "fixed", 20, 80, 3.45, 3.85]]],
  ["BNP Paribas Fortis", "https://www.bnpparibasfortis.be/nl/public/particulieren/lenen/woonkrediet/hypothecair-krediet", [["20yr Fixed Hypothecair Krediet", "fixed", 20, 80, 3.55, 3.95]]],
  ["Belfius", "https://www.belfius.be/retail/nl/producten/lenen/woning/woonlening/index.aspx", [["20yr Fixed Woonlening", "fixed", 20, 80, 4.29, 4.65]]],
  ["ING Belgium", "https://www.ing.be/nl/particulieren/lenen", [["20yr Fixed Hypothecair Krediet", "fixed", 20, 80, 3.50, 3.90]]],
  ["Argenta BE", "https://www.argenta.be/nl/lenen.html", [["20yr Fixed Woonkrediet", "fixed", 20, 80, 3.40, 3.80]]],
  ["Keytrade Bank", "https://www.keytradebank.be/nl/keyhome/", [["20yr Fixed Keyhome", "fixed", 20, 80, 3.42, 3.78]]],
  ["Crelan", "https://www.crelan.be/nl/particulieren/product/woonkrediet", [["20yr Fixed Woonkrediet", "fixed", 20, 80, 3.55, 3.95]]],
  ["Beobank", "https://www.beobank.be/nl/lenen/leningen-woning/woonlening.html", [["20yr Fixed Woonlening", "fixed", 20, 80, 4.66, 5.27]]],
  ["vdk bank", "https://www.vdk.be/nl/woonkrediet", [["20yr Fixed Woonkrediet", "fixed", 20, 80, 3.50, 3.90]]],
  ["Hello bank! Belgium", "https://www.hellobank.be/nl/woonlening/", [["20yr Fixed Woonlening", "fixed", 20, 80, 3.55, 3.95]]],
  ["Fintro", "https://www.fintro.be/nl/public/particulieren/lenen/woonkrediet", [["20yr Fixed Woonkrediet", "fixed", 20, 80, 3.55, 3.95]]],
  ["Triodos Bank BE", "https://www.triodos.be/nl/particulieren", [["20yr Fixed Green Woonkrediet", "fixed", 20, 80, 3.48, 3.88]]],
];

export async function scrape() {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const lenders = [];
  const products = [];
  const liveSet = new Set();

  const uBel = "https://www.belfius.be/retail/nl/producten/lenen/woning/woonlening/index.aspx";
  const uBeo = "https://www.beobank.be/nl/lenen/leningen-woning/woonlening.html";
  const [bel, beo] = await Promise.all([fetchHttp(uBel), fetchHttp(uBeo)]);

  if (bel.ok) {
    const m = bel.text.match(/rente\s+van\s+(\d[.,]\d{2})%/i);
    if (m && validRate(parseNum(m[1]))) {
      liveSet.add("Belfius");
      const rows = [{ lender: "Belfius", name: "20yr Fixed Woonlening", type: "fixed", termYears: 20, fixedYears: 20, rate: parseNum(m[1]), fee: "€350", feeNum: 350, maxLtv: 80, url: uBel, source: "live" }];
      products.push(...rows);
      lenders.push({ lender: "Belfius", status: "ok", source: "live", scrapeMethod: "http", lastSuccessDate: today, sourceUrl: uBel, productCount: 1 });
    }
  }

  if (beo.ok) {
    const m = beo.text.match(/Debetrente:\s*(\d[.,]\d{2})%[\s\S]{0,60}?JKP:\s*(\d[.,]\d{2})%/i);
    if (m && validRate(parseNum(m[1]))) {
      liveSet.add("Beobank");
      const rows = [{ lender: "Beobank", name: "20yr Fixed Woonlening", type: "fixed", termYears: 20, fixedYears: 20, rate: parseNum(m[1]), apr: parseNum(m[2]), fee: "€350", feeNum: 350, maxLtv: 80, url: uBeo, source: "live" }];
      products.push(...rows);
      lenders.push({ lender: "Beobank", status: "ok", source: "live", scrapeMethod: "http", lastSuccessDate: today, sourceUrl: uBeo, productCount: 1 });
    }
  }

  for (const [lender, url, items] of BE_STARTER) {
    if (liveSet.has(lender)) continue;
    const rows = items.map(([name, type, termYears, maxLtv, rate, apr]) => ({ lender, name, type, termYears, fixedYears: termYears, rate, apr, fee: "€350", feeNum: 350, maxLtv, url, source: "starter" }));
    products.push(...rows);
    lenders.push({ lender, status: "starter", source: "starter", scrapeMethod: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.lender.localeCompare(b.lender));
  return {
    country: "BE", currency: "EUR", lastChecked: nowIso,
    lenderSummary: { total: lenders.length, live: lenders.filter(l => l.source === "live").length, starter: lenders.filter(l => l.source === "starter").length },
    lenders, products,
  };
}
if (import.meta.url === `file://${process.argv[1]}`) { scrape().then(d => console.log(JSON.stringify(d, null, 2))); }
