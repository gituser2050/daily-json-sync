import { scrapeUS } from "./us-scrapers.mjs";
import { scrapeGlobalCountry } from "./global-scrapers.mjs";
import { closeBrowser } from "./browser-helper.mjs";
import { COUNTRY_BY_CC, LEGACY_GLOBAL_COUNTRIES, PASS2_COUNTRIES, US_TERRITORIES } from "./country-meta.mjs";
import { mergePass2IntoPayload, normalizePayload, mergeUsTerritories } from "./pass2-merge.mjs";

const CC = (process.argv[2] || "").toLowerCase();
const DRY_RUN = process.argv.includes("--dry-run");
const WORKER_URL = (process.env.WORKER_URL || "").replace(/\/$/, "");
const AUDIT_KEY = (process.env.AUDIT_KEY || "").trim();
const CF_API_TOKEN = (process.env.CF_API_TOKEN || "").trim();
const CF_ZONE_ID = (process.env.CF_ZONE_ID || "").trim();
const MAX_RETRIES = 3;

const meta = COUNTRY_BY_CC[CC];
if (!meta || meta.territoryOf) {
  console.error("Unsupported country code:", CC);
  process.exit(1);
}
if (!DRY_RUN && (!WORKER_URL || !AUDIT_KEY)) {
  console.error("WORKER_URL and AUDIT_KEY secrets are required");
  process.exit(1);
}

async function runPass2Module(cc) {
  if (!PASS2_COUNTRIES.includes(cc) || cc === "uk") return null;
  process.env.PASS2_NO_WRITE = "1";
  try {
    await import(`./countries/${cc}-pass2.mjs?t=${Date.now()}`);
    const lib = await import("./pass2-lib.mjs");
    return lib.lastPass2Payload || null;
  } catch (err) {
    console.warn(`[pass2] non-fatal error for ${cc}:`, err.message);
    return null;
  }
}

async function scrapeAnyCountry(cc) {
  if (cc === "us") {
    const r = await scrapeUS();
    let payload = r.payload;
    const updatedStates = [...(r.updatedStates || [])];
    const p2 = await runPass2Module("us");
    payload = mergePass2IntoPayload(payload, p2, "us");

    // Scrape all 5 US territories and attach as territory-only state codes
    const territoryPayloads = {};
    for (const tcc of US_TERRITORIES) {
      try {
        const mod = await import(`./countries/${tcc}.mjs`);
        territoryPayloads[tcc] = await mod.scrape();
        const st = tcc.toUpperCase();
        if (!updatedStates.includes(st)) updatedStates.push(st);
      } catch (err) {
        console.warn(`[us-territory] ${tcc} scrape failed:`, err.message);
      }
    }
    if (Object.keys(territoryPayloads).length > 0) {
      payload = mergeUsTerritories(payload, territoryPayloads);
    }
    return { payload, updatedStates };
  }

  let payload;
  if (LEGACY_GLOBAL_COUNTRIES.includes(cc)) {
    payload = await scrapeGlobalCountry(cc);
  } else {
    const mod = await import(`./countries/${cc}.mjs`);
    if (typeof mod.scrape !== "function") throw new Error("Country module missing scrape(): " + cc);
    payload = await mod.scrape();
  }

  const p2 = await runPass2Module(cc);
  payload = mergePass2IntoPayload(payload, p2, cc);
  return { payload: normalizePayload(payload, cc), updatedStates: [] };
}

async function runOnce(cc) {
  if (cc === "uk") {
    if (DRY_RUN) return { country: "UK", dryRun: true };
    const ref = await fetch(`${WORKER_URL}/api/refresh`, {
      method: "POST",
      headers: { "Authorization": `Bearer ${AUDIT_KEY}` },
    });
    if (!ref.ok) throw new Error("UK /api/refresh failed: HTTP " + ref.status);
    const purge = await fetch(`${WORKER_URL}/api/rates/purge/uk`, {
      method: "POST",
      headers: { "Authorization": `Bearer ${AUDIT_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    if (!purge.ok) throw new Error("UK /api/rates/purge/uk failed: HTTP " + purge.status);
    return { country: "UK", refreshed: true };
  }

  const { payload, updatedStates } = await scrapeAnyCountry(cc);
  if (!payload || !Array.isArray(payload.products)) {
    throw new Error("Scraper produced invalid payload for " + cc);
  }
  // Allow starter-only countries (0 live products) as long as directoryLenders or products exist
  if (payload.products.length === 0 && (!payload.directoryLenders || payload.directoryLenders.length === 0)) {
    throw new Error("Scraper produced 0 products and 0 directory lenders for " + cc);
  }

  if (DRY_RUN) {
    return {
      country: cc.toUpperCase(),
      dryRun: true,
      lenders: payload.lenderSummary,
      liveProducts: payload.products.filter(p => !p.directoryOnly).length,
      directoryLenders: (payload.directoryLenders || []).length,
      statesCount: updatedStates.length,
    };
  }

  const ing = await fetch(`${WORKER_URL}/api/rates/ingest/${cc}`, {
    method: "POST",
    headers: { "Authorization": `Bearer ${AUDIT_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!ing.ok) throw new Error(`Ingest failed for ${cc}: HTTP ${ing.status} ${await ing.text()}`);

  const batches = updatedStates.length ? [] : [[]];
  for (let i = 0; i < updatedStates.length; i += 15) batches.push(updatedStates.slice(i, i + 15));
  for (const batch of batches) {
    const purge = await fetch(`${WORKER_URL}/api/rates/purge/${cc}`, {
      method: "POST",
      headers: { "Authorization": `Bearer ${AUDIT_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ states: batch }),
    });
    if (!purge.ok) throw new Error(`Worker purge failed for ${cc}: HTTP ${purge.status}`);
  }

  if (CF_API_TOKEN && CF_ZONE_ID) {
    const files = [`${WORKER_URL}/api/rates/products-${cc}.json`];
    if (cc === "us") {
      for (const st of updatedStates) {
        files.push(`${WORKER_URL}/api/rates/products-us.json?state=${st}`);
        files.push(`${WORKER_URL}/api/rates/products-us-${st.toLowerCase()}.json`);
      }
    }
    for (let i = 0; i < files.length; i += 30) {
      const chunk = files.slice(i, i + 30);
      const cfRes = await fetch(`https://api.cloudflare.com/client/v4/zones/${CF_ZONE_ID}/purge_cache`, {
        method: "POST",
        headers: { "Authorization": `Bearer ${CF_API_TOKEN}`, "Content-Type": "application/json" },
        body: JSON.stringify({ files: chunk }),
      });
      if (!cfRes.ok) throw new Error(`Cloudflare zone purge failed: HTTP ${cfRes.status}`);
    }
  }

  return {
    country: cc.toUpperCase(),
    lenders: payload.lenderSummary,
    liveProducts: payload.products.filter(p => !p.directoryOnly).length,
    directoryLenders: (payload.directoryLenders || []).length,
    productCount: payload.products.length,
    statesCount: updatedStates.length,
  };
}

let lastErr = null;
try {
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const summary = await runOnce(CC);
      console.log(JSON.stringify({ ok: true, attempt, ...summary }));
      await closeBrowser().catch(() => {});
      process.exit(0);
    } catch (err) {
      lastErr = err;
      console.error(`Attempt ${attempt}/${MAX_RETRIES} failed for ${CC}:`, err.message);
      if (attempt < MAX_RETRIES) await new Promise(r => setTimeout(r, 3000 * attempt));
    }
  }
  console.error("Final failure:", lastErr?.message || lastErr);
  await closeBrowser().catch(() => {});
  process.exit(1);
} finally {
  await closeBrowser().catch(() => {});
}
