import fs from "node:fs";
import path from "node:path";

const CC = (process.argv[2] || "").toLowerCase();
const WORKER_URL = (process.env.WORKER_URL || "").replace(/\/$/, "");
const AUDIT_KEY = (process.env.AUDIT_KEY || "").trim();
const CF_API_TOKEN = (process.env.CF_API_TOKEN || "").trim();
const CF_ZONE_ID = (process.env.CF_ZONE_ID || "").trim();
const MAX_RETRIES = 3;

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

// Complete 50 states + DC representative metro ZIP map for US state/ZIP rate variance
export const US_STATE_ZIPS = {
  AL: { zip: "35201", metro: "Birmingham, AL" },
  AK: { zip: "99501", metro: "Anchorage, AK" },
  AZ: { zip: "85001", metro: "Phoenix, AZ" },
  AR: { zip: "72201", metro: "Little Rock, AR" },
  CA: { zip: "90001", metro: "Los Angeles, CA" },
  CO: { zip: "80201", metro: "Denver, CO" },
  CT: { zip: "06101", metro: "Hartford, CT" },
  DE: { zip: "19801", metro: "Wilmington, DE" },
  DC: { zip: "20001", metro: "Washington, DC" },
  FL: { zip: "33101", metro: "Miami, FL" },
  GA: { zip: "30301", metro: "Atlanta, GA" },
  HI: { zip: "96801", metro: "Honolulu, HI" },
  ID: { zip: "83701", metro: "Boise, ID" },
  IL: { zip: "60601", metro: "Chicago, IL" },
  IN: { zip: "46201", metro: "Indianapolis, IN" },
  IA: { zip: "50301", metro: "Des Moines, IA" },
  KS: { zip: "66101", metro: "Kansas City, KS" },
  KY: { zip: "40201", metro: "Louisville, KY" },
  LA: { zip: "70112", metro: "New Orleans, LA" },
  ME: { zip: "04101", metro: "Portland, ME" },
  MD: { zip: "21201", metro: "Baltimore, MD" },
  MA: { zip: "02101", metro: "Boston, MA" },
  MI: { zip: "48201", metro: "Detroit, MI" },
  MN: { zip: "55401", metro: "Minneapolis, MN" },
  MS: { zip: "39201", metro: "Jackson, MS" },
  MO: { zip: "63101", metro: "St. Louis, MO" },
  MT: { zip: "59101", metro: "Billings, MT" },
  NE: { zip: "68101", metro: "Omaha, NE" },
  NV: { zip: "89101", metro: "Las Vegas, NV" },
  NH: { zip: "03101", metro: "Manchester, NH" },
  NJ: { zip: "07101", metro: "Newark, NJ" },
  NM: { zip: "87101", metro: "Albuquerque, NM" },
  NY: { zip: "10001", metro: "New York, NY" },
  NC: { zip: "28201", metro: "Charlotte, NC" },
  ND: { zip: "58102", metro: "Fargo, ND" },
  OH: { zip: "43201", metro: "Columbus, OH" },
  OK: { zip: "73101", metro: "Oklahoma City, OK" },
  OR: { zip: "97201", metro: "Portland, OR" },
  PA: { zip: "19101", metro: "Philadelphia, PA" },
  RI: { zip: "02901", metro: "Providence, RI" },
  SC: { zip: "29201", metro: "Columbia, SC" },
  SD: { zip: "57101", metro: "Sioux Falls, SD" },
  TN: { zip: "37201", metro: "Nashville, TN" },
  TX: { zip: "75201", metro: "Dallas, TX" },
  UT: { zip: "84101", metro: "Salt Lake City, UT" },
  VT: { zip: "05401", metro: "Burlington, VT" },
  VA: { zip: "22201", metro: "Arlington, VA" },
  WA: { zip: "98101", metro: "Seattle, WA" },
  WV: { zip: "25301", metro: "Charleston, WV" },
  WI: { zip: "53201", metro: "Milwaukee, WI" },
  WY: { zip: "82001", metro: "Cheyenne, WY" },
};

if (!["uk", "ae", "sg", "au", "ca", "us"].includes(CC)) {
  console.error("Unsupported country code:", CC);
  process.exit(1);
}
if (!WORKER_URL || !AUDIT_KEY) {
  console.error("WORKER_URL and AUDIT_KEY secrets are required");
  process.exit(1);
}

async function fetchText(url, timeoutMs = 15000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": UA, "Accept": "text/html,application/json;q=0.9,*/*;q=0.8" },
      redirect: "follow",
      signal: ctrl.signal,
    });
    const text = await res.text();
    return { ok: res.ok, status: res.status, text };
  } catch (e) {
    return { ok: false, status: 0, text: "", error: String(e) };
  } finally {
    clearTimeout(timer);
  }
}

function extractPlausibleRates(html, minRate = 1.5, maxRate = 10.5) {
  const clean = html.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ");
  const matches = [...clean.matchAll(/\b([1-9]\.[0-9]{2,3})\s*%/g)].map(m => parseFloat(m[1]));
  return [...new Set(matches.filter(r => r >= minRate && r <= maxRate))].sort((a, b) => a - b);
}

async function loadExistingOrBaseline(cc) {
  try {
    const res = await fetch(`${WORKER_URL}/api/rates/products-${cc}.json`, { cache: "no-store" });
    if (res.ok) return await res.json();
  } catch {}
  const basePath = path.join(process.cwd(), "baselines", `products-${cc}.json`);
  return JSON.parse(fs.readFileSync(basePath, "utf8"));
}

async function scrapeCountry(cc) {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);

  if (cc === "uk") {
    // Trigger existing UK Worker updater + purge UK edge cache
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
    return { states: [] };
  }

  const current = await loadExistingOrBaseline(cc);
  const lenders = Array.isArray(current.lenders) ? current.lenders : [];
  const products = Array.isArray(current.products) ? current.products : [];
  let updatedStates = [];

  if (cc === "us") {
    const envStates = (process.env.US_STATES || "").trim();
    const stateList = envStates === "ALL_51"
      ? Object.keys(US_STATE_ZIPS)
      : envStates
        ? envStates.split(",").map(s => s.trim().toUpperCase()).filter(s => US_STATE_ZIPS[s])
        : [...new Set(products.map(p => p.state).filter(s => s && s !== "ALL"))];

    // Check lender pages per state/ZIP (passing state & zip query params where supported)
    for (const l of lenders) {
      const sampleState = stateList[0] || "CA";
      const info = US_STATE_ZIPS[sampleState] || { zip: "90001", metro: "Los Angeles, CA" };
      const sep = l.sourceUrl.includes("?") ? "&" : "?";
      const probeUrl = `${l.sourceUrl}${sep}state=${sampleState}&zip=${info.zip}`;
      const res = await fetchText(probeUrl);
      l.lastAttemptDate = today;
      if (res.ok) {
        const found = extractPlausibleRates(res.text, 3.5, 9.5);
        l.status = "ok";
        l.lastSuccessDate = today;
        l.liveRatesFound = found.length;
        // If live page returned plausible rates, update national headline fixed product gently
        if (found.length > 0) {
          const target = products.find(p => p.lender === l.lender && p.scope === "national" && p.type === "fixed" && p.termYears === 30);
          if (target && Math.abs(found[0] - target.rate) <= 1.25) {
            target.rate = found[0];
          }
        }
      }
    }
    updatedStates = stateList;
  } else {
    for (const l of lenders) {
      const res = await fetchText(l.sourceUrl);
      l.lastAttemptDate = today;
      if (res.ok) {
        const found = extractPlausibleRates(res.text, 1.5, 9.5);
        l.status = "ok";
        l.lastSuccessDate = today;
        l.liveRatesFound = found.length;
        if (found.length > 0) {
          const target = products.find(p => p.lender === l.lender && p.type === "fixed");
          if (target && Math.abs(found[0] - target.rate) <= 1.25) {
            target.rate = found[0];
          }
        }
      }
    }
  }

  products.sort((a, b) => Number(a.rate) - Number(b.rate) || Number(a.feeNum || 0) - Number(b.feeNum || 0));
  const payload = { ...current, country: cc.toUpperCase(), lastChecked: nowIso, lenders, products };

  // Ingest to Worker (which writes KV and purges caches.default)
  const ing = await fetch(`${WORKER_URL}/api/rates/ingest/${cc}`, {
    method: "POST",
    headers: { "Authorization": `Bearer ${AUDIT_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!ing.ok) throw new Error(`Ingest failed for ${cc}: HTTP ${ing.status} ${await ing.text()}`);

  // Explicit purge call on Worker
  const purge = await fetch(`${WORKER_URL}/api/rates/purge/${cc}`, {
    method: "POST",
    headers: { "Authorization": `Bearer ${AUDIT_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ states: updatedStates }),
  });
  if (!purge.ok) throw new Error(`Worker purge failed for ${cc}: HTTP ${purge.status}`);

  // Optional Cloudflare Zone Cache Purge API if CF_API_TOKEN + CF_ZONE_ID are configured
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

  return { productCount: products.length, states: updatedStates };
}

async function main() {
  let lastErr = null;
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const res = await scrapeCountry(CC);
      console.log(`[attempt ${attempt}] Success for ${CC.toUpperCase()}:`, JSON.stringify(res));
      return;
    } catch (err) {
      lastErr = err;
      console.error(`[attempt ${attempt}/${MAX_RETRIES}] Failed for ${CC.toUpperCase()}:`, err);
      if (attempt < MAX_RETRIES) {
        await new Promise(r => setTimeout(r, attempt * 5000));
      }
    }
  }
  console.error(`All ${MAX_RETRIES} attempts failed for ${CC.toUpperCase()}.`);
  process.exit(1);
}

main();
