// Algeria (DZ) residential mortgage rate scraper (DZD)
import { closeBrowser } from "../browser-helper.mjs";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function cleanHtml(html) {
  return String(html || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&gt;/gi, ">")
    .replace(/&lt;/gi, "<")
    .replace(/&amp;/gi, "&")
    .replace(/&#43;/g, "+").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&euml;/gi, "ë")
    .replace(/&ccedil;/gi, "ç")
    .replace(/\s+/g, " ")
    .trim();
}

async function fetchHttp(url, timeoutMs = 13000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": UA, "Accept-Language": "fr-DZ,fr;q=0.9,ar;q=0.8,en;q=0.7" },
      redirect: "follow",
      signal: ctrl.signal,
    });
    if (!res.ok) return { ok: false, text: "" };
    return { ok: true, text: cleanHtml(await res.text()) };
  } catch {
    return { ok: false, text: "" };
  } finally {
    clearTimeout(t);
  }
}

function parseNum(s) {
  const v = parseFloat(String(s || "").replace(",", "."));
  return Number.isFinite(v) ? v : null;
}

function validRate(v, min = 1, max = 10) {
  return v !== null && v >= min && v <= max;
}

function extractRate(text, pattern, min = 1, max = 10) {
  const m = text.match(pattern);
  if (!m) return null;
  const v = parseNum(m[1]);
  return validRate(v, min, max) ? v : null;
}

const STARTER = [
  [
    "CNEP-Banque",
    "https://www.cnepbanque.dz/web/particuliers/credits/",
    [
      [
        "Standard Home Loan (DZD)",
        "fixed",
        25,
        80,
        6
      ],
      [
        "State-Subsidised Home Loan (Bonifié, DZD)",
        "fixed",
        25,
        80,
        1
      ]
    ]
  ],
  [
    "BNA (Banque Nationale d'Algérie)",
    "https://www.bna.dz/fr/particulier-credit-immobilier/",
    [
      [
        "Standard Home Loan (DZD)",
        "fixed",
        25,
        80,
        6.25
      ]
    ]
  ],
  [
    "CPA (Crédit Populaire d'Algérie)",
    "https://www.cpa-bank.dz/index.php/fr/nos-produits/credits/immobiliers/le-credit-immobilier-a-taux-d-interet-bonifie",
    [
      [
        "Standard Home Loan (DZD)",
        "fixed",
        25,
        80,
        6.25
      ],
      [
        "State-Subsidised Home Loan (Bonifié, DZD)",
        "fixed",
        25,
        80,
        3
      ]
    ]
  ],
  [
    "BDL (Banque de Développement Local)",
    "https://www.bdl.dz/credit-immobilier/",
    [
      [
        "Standard Home Loan (DZD)",
        "fixed",
        25,
        80,
        6.25
      ]
    ]
  ],
  [
    "BEA (Banque Extérieure d'Algérie)",
    "https://www.bea.dz/",
    [
      [
        "Standard Home Loan (DZD)",
        "fixed",
        25,
        80,
        6.25
      ]
    ]
  ],
  [
    "Société Générale Algérie",
    "https://particuliers.societegenerale.dz/fr/emprunter/prets-immobiliers/pret-immobilier-acquisition-construction-taux-classique/",
    [
      [
        "Classic Home Acquisition Loan (DZD)",
        "fixed",
        25,
        80,
        6
      ]
    ]
  ],
  [
    "BNP Paribas El Djazaïr",
    "https://www.bnpparibas.dz/particuliers/credits/devenir-proprietaire/credit-immo-bonifie/",
    [
      [
        "Standard Home Loan (DZD)",
        "fixed",
        25,
        80,
        6.5
      ]
    ]
  ],
  [
    "Al Salam Bank Algeria (Islamic)",
    "https://www.alsalamalgeria.com/",
    [
      [
        "Islamic Home Finance (Murabaha, DZD)",
        "fixed",
        25,
        80,
        6.75
      ]
    ]
  ],
  [
    "Banque Al Baraka d'Algérie (Islamic)",
    "https://www.albaraka-bank.dz/",
    [
      [
        "Islamic Home Finance (Murabaha, DZD)",
        "fixed",
        25,
        80,
        6.75
      ]
    ]
  ]
];

const HTTP_SPECS = [
  {
    lender: "BNA (Banque Nationale d'Algérie)",
    url: "https://www.bna.dz/fr/particulier-credit-immobilier/",
    method: "http",
    rules: [
      { name: "Standard Home Loan (Non-Savers, DZD)", type: "fixed", termYears: 25, maxLtv: 80, fee: "0 DZD", re: /sans\s+bonification\s*:\s*(\d[.,]\d{1,2})\s*%/i },
      { name: "Housing Saver Home Loan (DZD)", type: "fixed", termYears: 25, maxLtv: 80, fee: "0 DZD", re: /non\s+épargnants,\s*(\d[.,]\d{1,2})\s*%\s+pour\s+les\s+clients\s+épargnants/i },
      { name: "Youth Home Loan (Under 35, DZD)", type: "fixed", termYears: 25, maxLtv: 80, fee: "0 DZD", re: /(\d[.,]\d{1,2})\s*%\s+pour\s+les\s+crédits\s+destinés\s+aux\s+emprunteurs\s+âgés/i }
    ],
  },
  {
    lender: "Société Générale Algérie",
    url: "https://particuliers.societegenerale.dz/fr/emprunter/prets-immobiliers/pret-immobilier-acquisition-construction-taux-classique/",
    method: "http",
    rules: [
      { name: "Classic Home Acquisition Loan (from, DZD)", type: "fixed", termYears: 25, maxLtv: 80, fee: "0 DZD", re: /taux\s+préférentiel\s+entre\s+(\d[.,]\d{1,2})\s*%/i }
    ],
  }
];

function applyRules(lender, url, text, rules) {
  const rows = [];
  const seen = new Set();
  for (const rule of rules) {
    const r = extractRate(text, rule.re);
    if (r !== null && !seen.has(rule.name)) {
      seen.add(rule.name);
      rows.push({ lender, name: rule.name, type: rule.type, termYears: rule.termYears, fixedYears: rule.termYears, rate: r, fee: rule.fee, feeNum: 0, maxLtv: rule.maxLtv, url, source: "live" });
    }
  }
  return rows;
}

export async function scrape() {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const lenders = [];
  const products = [];
  const liveSet = new Set();

  const addLive = (lender, url, method, rows) => {
    if (!rows.length) return;
    liveSet.add(lender);
    products.push(...rows);
    lenders.push({ lender, status: "ok", source: "live", scrapeMethod: method, lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
  };

  if (HTTP_SPECS.length) {
    const resList = await Promise.all(HTTP_SPECS.map(s => fetchHttp(s.url)));
    for (let i = 0; i < HTTP_SPECS.length; i++) {
      const s = HTTP_SPECS[i];
      const res = resList[i];
      if (!res.ok) continue;
      addLive(s.lender, s.url, s.method, applyRules(s.lender, s.url, res.text, s.rules));
    }
  }

  for (const [lender, url, items] of STARTER) {
    if (liveSet.has(lender)) continue;
    const rows = items.map(([name, type, termYears, maxLtv, rate]) => ({
      lender, name, type, termYears, fixedYears: termYears, rate, fee: "0 DZD", feeNum: 0, maxLtv, url, source: "starter",
    }));
    products.push(...rows);
    lenders.push({ lender, status: "starter", source: "starter", scrapeMethod: "starter", lastSuccessDate: today, sourceUrl: url, productCount: rows.length });
  }

  products.sort((a, b) => a.rate - b.rate || a.lender.localeCompare(b.lender));
  return {
    country: "DZ",
    currency: "DZD",
    lastChecked: nowIso,
    lenderSummary: { total: lenders.length, live: lenders.filter(l => l.source === "live").length, starter: lenders.filter(l => l.source === "starter").length },
    lenders,
    products,
  };
}

if (import.meta.url === "file://" + process.argv[1]) {
  scrape().then(d => console.log(JSON.stringify(d, null, 2))).finally(() => closeBrowser());
}
