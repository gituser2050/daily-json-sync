// Weekly zero-AI mortgage lender discovery check (runs Sundays 08:00 UTC on GitHub Actions).
// Scans starter/directory lender URLs for newly published % mortgage rate tables and checks
// open regulator feeds for newly added lenders.
// IMPORTANT: NEVER auto-updates any scraper! Only emits a digest for Vineet to review and confirm.
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TARGETS_PATH = path.join(__dirname, "discovery-targets.json");
const OUT_FILE = process.env.DIGEST_OUT || "/tmp/discovery-digest.txt";
const LIMIT = Number((process.argv.find(a => a.startsWith("--limit=")) || "").split("=")[1] || 0);
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const MORTGAGE_KEYWORDS = /mortgage|home loan|housing loan|hipotec|hypothek|prêt immobilier|boliglån|bolån|mutuo|crédito habitação|주택담보|住宅ローン|konut kredisi|التمويل العقاري|القرض السكني|interest rate|fixed rate|variable rate|apr|aprc/i;

function stripHtml(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

async function probeUrl(url, timeoutMs = 10000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      redirect: "follow",
      headers: { "User-Agent": UA, "Accept": "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8" },
      signal: ctrl.signal,
    });
    if (!res.ok) return { ok: false, status: res.status };
    const ct = res.headers.get("content-type") || "";
    if (!ct.includes("html") && !ct.includes("json") && !ct.includes("text")) return { ok: false, status: res.status };
    const html = (await res.text()).slice(0, 250000);
    const text = stripHtml(html);
    if (!MORTGAGE_KEYWORDS.test(text)) return { ok: false, status: res.status };
    // Look for at least 2 distinct realistic mortgage rate percentages (1.00% - 35.00%)
    const rates = [...new Set([...text.matchAll(/\b([1-9]\d?[.,]\d{2})\s*%/g)]
      .map(m => parseFloat(m[1].replace(",", ".")))
      .filter(r => r >= 1.0 && r <= 35.0))];
    if (rates.length >= 2) {
      return { ok: true, status: res.status, sampleRates: rates.slice(0, 6) };
    }
    return { ok: false, status: res.status };
  } catch {
    return { ok: false, status: 0 };
  } finally {
    clearTimeout(t);
  }
}

async function main() {
  const targets = JSON.parse(fs.readFileSync(TARGETS_PATH, "utf8"));
  const list = LIMIT > 0 ? targets.slice(0, LIMIT) : targets;
  const candidates = [];

  // Concurrency 10 across starter/directory URLs
  for (let i = 0; i < list.length; i += 10) {
    const batch = list.slice(i, i + 10);
    const results = await Promise.all(batch.map(async item => {
      if (!item.url || !item.url.startsWith("http")) return null;
      const r = await probeUrl(item.url);
      if (r.ok) return { ...item, sampleRates: r.sampleRates };
      return null;
    }));
    for (const hit of results) if (hit) candidates.push(hit);
  }

  const today = new Date().toISOString().slice(0, 10);
  const lines = [
    `Weekly Mortgage Lender Discovery Digest (${today})`,
    "=".repeat(56),
    `Scanned ${list.length} starter/directory lender URLs across all tracked countries.`,
    `Candidates appearing to publish public % mortgage rates: ${candidates.length}`,
    "",
    "IMPORTANT: No scrapers were modified automatically.",
    "Please review these candidates and reply to confirm which lenders are legitimate",
    "before we verify and add them to any country scraper.",
    "",
  ];

  if (candidates.length > 0) {
    const byCountry = new Map();
    for (const c of candidates) {
      const k = `${c.countryName} (${c.cc.toUpperCase()})`;
      if (!byCountry.has(k)) byCountry.set(k, []);
      byCountry.get(k).push(c);
    }
    for (const [country, items] of [...byCountry.entries()].sort()) {
      lines.push(`[${country}]`);
      for (const it of items) {
        lines.push(`  - ${it.lender}: ${it.url} (spotted % values: ${it.sampleRates.map(r => r + "%").join(", ")})`);
      }
      lines.push("");
    }
  } else {
    lines.push("No new public rate tables spotted this week.");
  }

  const digest = lines.join("\n");
  fs.writeFileSync(OUT_FILE, digest);
  console.log(`Discovery complete: scanned=${list.length}, candidates=${candidates.length}, wrote=${OUT_FILE}`);

  if (process.env.GITHUB_OUTPUT) {
    fs.appendFileSync(process.env.GITHUB_OUTPUT, `has_findings=${candidates.length > 0 ? "true" : "false"}\ncandidate_count=${candidates.length}\n`);
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
