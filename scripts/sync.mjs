import { scrapeUS } from "./us-scrapers.mjs";
import { scrapeGlobalCountry } from "./global-scrapers.mjs";
import { closeBrowser } from "./browser-helper.mjs";

const CC = (process.argv[2] || "").toLowerCase();
const WORKER_URL = (process.env.WORKER_URL || "").replace(/\/$/, "");
const AUDIT_KEY = (process.env.AUDIT_KEY || "").trim();
const CF_API_TOKEN = (process.env.CF_API_TOKEN || "").trim();
const CF_ZONE_ID = (process.env.CF_ZONE_ID || "").trim();
const MAX_RETRIES = 3;

if (!["uk", "ae", "sg", "au", "ca", "us", "nz", "ie", "za", "hk", "in"].includes(CC)) {
  console.error("Unsupported country code:", CC);
  process.exit(1);
}
if (!WORKER_URL || !AUDIT_KEY) {
  console.error("WORKER_URL and AUDIT_KEY secrets are required");
  process.exit(1);
}

async function runOnce(cc) {
  if (cc === "uk") {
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

  let payload;
  let updatedStates = [];
  if (cc === "us") {
    const r = await scrapeUS();
    payload = r.payload;
    updatedStates = r.updatedStates;
  } else {
    payload = await scrapeGlobalCountry(cc);
  }

  if (!payload || !Array.isArray(payload.products) || payload.products.length === 0) {
    throw new Error("Scraper produced 0 products for " + cc);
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
    liveLenders: (payload.lenders || []).filter(l => l.source === "live" && l.productCount > 0).map(l => l.lender),
    liveHttpLenders: (payload.lenders || []).filter(l => l.source === "live" && l.method === "http").map(l => l.lender),
    liveHeadlessLenders: (payload.lenders || []).filter(l => l.source === "live" && l.method === "headless").map(l => l.lender),
    productCount: payload.products.length,
    statesCount: updatedStates.length,
  };
}

async function main() {
  try {
    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
      try {
        const res = await runOnce(CC);
        console.log(`[attempt ${attempt}] Success:`, JSON.stringify(res));
        return;
      } catch (err) {
        console.error(`[attempt ${attempt}/${MAX_RETRIES}] Failed for ${CC.toUpperCase()}:`, err);
        if (attempt < MAX_RETRIES) await new Promise(r => setTimeout(r, attempt * 5000));
      }
    }
    console.error(`All ${MAX_RETRIES} attempts failed for ${CC.toUpperCase()}.`);
    process.exit(1);
  } finally {
    await closeBrowser();
  }
}

main();
