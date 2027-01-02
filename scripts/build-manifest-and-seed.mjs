// Builds /workspace/global-rates-site/data/countries-manifest.json and /workspace/global-rates-site/data/seed/<cc>.json
import fs from "fs";
import path from "path";
import { COUNTRIES, US_TERRITORIES, PASS2_COUNTRIES } from "./country-meta.mjs";
import { mergePass2IntoPayload, normalizePayload, mergeUsTerritories } from "./pass2-merge.mjs";

const DATA_DIR = "/workspace/global-rates-site/data";
const RESEARCH_DIR = "/workspace/global-rates-site/research";
const SEED_DIR = path.join(DATA_DIR, "seed");
fs.mkdirSync(SEED_DIR, { recursive: true });

function readJsonIfExists(p) {
  if (!fs.existsSync(p)) return null;
  return JSON.parse(fs.readFileSync(p, "utf8"));
}

// Load US territory payloads first
const territoryPayloads = {};
for (const tcc of US_TERRITORIES) {
  const tData = readJsonIfExists(path.join(RESEARCH_DIR, tcc + ".json"));
  if (!tData) throw new Error("Missing US territory research JSON: " + tcc);
  territoryPayloads[tcc] = tData;
}

const manifestEntries = [];
let totalLiveLenders = 0;
let totalLiveProducts = 0;
let pass2Count = 0;

for (const meta of COUNTRIES) {
  const { cc } = meta;
  let base = readJsonIfExists(path.join(DATA_DIR, "products-" + cc + ".json"))
          || readJsonIfExists(path.join(RESEARCH_DIR, cc + ".json"));
  if (!base) throw new Error("Missing base JSON for " + cc);

  const p2 = PASS2_COUNTRIES.includes(cc) ? readJsonIfExists(path.join(RESEARCH_DIR, cc + "-pass2.json")) : null;

  let merged;
  if (cc === "uk") {
    // UK keeps its own fixedandtracker schema; count live lenders including uk-pass2
    const ukLiveBase = Array.isArray(base.lenders) ? base.lenders.length : 18;
    const ukP2Live = p2 ? (p2.pass2Results || []).filter(r => r.live && r.products?.length > 0) : [];
    const ukP2Fallback = p2 ? (p2.pass2Results || []).filter(r => !r.live) : [];
    const ukLiveProducts = (base.products?.length || 0) + ukP2Live.reduce((a, r) => a + r.products.length, 0);
    merged = {
      ...base,
      pass2Upgraded: true,
      liveLendersCount: ukLiveBase + ukP2Live.length,
      directoryLenders: ukP2Fallback.map(r => ({ lender: r.lender, url: (r.sourceUrls && r.sourceUrls[0]) || "", note: r.note || "" })),
    };
    pass2Count++;
    totalLiveLenders += merged.liveLendersCount;
    totalLiveProducts += ukLiveProducts;
    manifestEntries.push({
      ...meta,
      liveLendersCount: merged.liveLendersCount,
      starterLendersCount: merged.directoryLenders.length,
      productsCount: ukLiveProducts,
      liveProductsCount: ukLiveProducts,
      pass2Upgraded: true,
      directoryLenders: merged.directoryLenders,
    });
    continue;
  }

  merged = mergePass2IntoPayload(base, p2, cc);
  if (cc === "us") {
    merged = mergeUsTerritories(merged, territoryPayloads);
    // Also update data/products-us.json with territories + Pass-2
    fs.writeFileSync(path.join(DATA_DIR, "products-us.json"), JSON.stringify(merged));
  }
  if (p2) pass2Count++;

  // Write seed file for every KV-backed country (not individual territories, which live inside rates:us)
  if (!meta.territoryOf) {
    fs.writeFileSync(path.join(SEED_DIR, cc + ".json"), JSON.stringify(merged));
  }

  const liveProductsCount = merged.products.filter(p => !p.directoryOnly && p.source === "live").length;
  const liveLendersCount = merged.lenderSummary.live;
  const starterLendersCount = merged.lenderSummary.starter;

  if (!meta.territoryOf) {
    totalLiveLenders += liveLendersCount;
    totalLiveProducts += liveProductsCount;
  }

  manifestEntries.push({
    ...meta,
    liveLendersCount,
    starterLendersCount,
    productsCount: merged.products.length,
    liveProductsCount,
    pass2Upgraded: Boolean(p2),
    directoryLenders: merged.directoryLenders,
  });
}

const manifest = {
  generatedAt: new Date().toISOString(),
  summary: {
    totalEntries: manifestEntries.length,
    kvCountries: manifestEntries.filter(e => !e.territoryOf).length,
    globalSiteCountries: manifestEntries.filter(e => e.site === "global").length,
    usSiteEntries: manifestEntries.filter(e => e.site === "us").length,
    ukSiteEntries: manifestEntries.filter(e => e.site === "uk").length,
    countriesWithLiveRates: manifestEntries.filter(e => !e.territoryOf && e.liveLendersCount > 0).length,
    starterOnlyCountries: manifestEntries.filter(e => !e.territoryOf && e.liveLendersCount === 0).length,
    pass2UpgradedCount: pass2Count,
    totalLiveLenders,
    totalLiveProducts,
  },
  countries: manifestEntries,
};

fs.writeFileSync(path.join(DATA_DIR, "countries-manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
console.log("Manifest built:", JSON.stringify(manifest.summary, null, 2));
console.log("Seed files written:", fs.readdirSync(SEED_DIR).length);
