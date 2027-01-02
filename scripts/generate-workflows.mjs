import fs from "fs";
import path from "path";
import { KV_COUNTRIES } from "./country-meta.mjs";

const manifest = JSON.parse(fs.readFileSync("/workspace/global-rates-site/data/countries-manifest.json", "utf8"));
const wfDir = "/workspace/daily-json-sync/.github/workflows";
fs.mkdirSync(wfDir, { recursive: true });

// 1. Write scripts/discovery-targets.json
const targets = [];
for (const c of manifest.countries) {
  for (const d of (c.directoryLenders || [])) {
    if (d.url && d.url.startsWith("http")) {
      targets.push({ cc: c.cc, countryName: c.name, lender: d.lender, url: d.url });
    }
  }
}
fs.writeFileSync("/workspace/daily-json-sync/scripts/discovery-targets.json", JSON.stringify(targets, null, 2) + "\n");
console.log("Wrote discovery-targets.json:", targets.length, "starter/directory URLs");

// 2. Remove old individual sync-<cc>.yml workflows
for (const f of fs.readdirSync(wfDir)) {
  if (/^sync-[a-z]{2}\.yml$/.test(f)) fs.unlinkSync(path.join(wfDir, f));
}

// 3. Group KV countries by syncUtcHour
const byHour = new Map();
for (const c of KV_COUNTRIES) {
  const h = c.syncUtcHour;
  if (!byHour.has(h)) byHour.set(h, []);
  byHour.get(h).push(c);
}

const S = (expr) => "${{ " + expr + " }}";
for (const [hour, list] of [...byHour.entries()].sort((a, b) => a[0] - b[0])) {
  const hh = String(hour).padStart(2, "0");
  const ccs = list.map(c => c.cc).sort();
  const yml = [
    "name: sync-utc-" + hh,
    "",
    "on:",
    "  schedule:",
    "    - cron: \"0 " + hour + " * * *\"",
    "  workflow_dispatch:",
    "    inputs:",
    "      country:",
    "        description: \"Optional single ISO-2 code to run (blank runs all in UTC " + hh + ":00 group)\"",
    "        required: false",
    "        default: \"\"",
    "",
    "jobs:",
    "  sync:",
    "    runs-on: ubuntu-latest",
    "    timeout-minutes: 45",
    "    steps:",
    "      - uses: actions/checkout@v4",
    "      - uses: actions/setup-node@v4",
    "        with:",
    "          node-version: \"20\"",
    "      - name: Install system PDF tools (poppler-utils)",
    "        run: |",
    "          sudo apt-get update -qq",
    "          sudo apt-get install -y -qq poppler-utils",
    "      - name: Install Node dependencies",
    "        run: npm ci --omit=dev",
    "      - name: Run daily rate sync for UTC " + hh + ":00 countries (" + ccs.length + ")",
    "        id: run_sync",
    "        env:",
    "          WORKER_URL: " + S("secrets.WORKER_URL"),
    "          AUDIT_KEY: " + S("secrets.AUDIT_KEY"),
    "          CF_API_TOKEN: " + S("secrets.CF_API_TOKEN"),
    "          CF_ZONE_ID_GLOBAL: " + S("secrets.CF_ZONE_ID_GLOBAL"),
    "          CF_ZONE_ID_US: " + S("secrets.CF_ZONE_ID_US"),
    "          CF_ZONE_ID_UK: " + S("secrets.CF_ZONE_ID_UK"),
    "          INPUT_COUNTRY: " + S("github.event.inputs.country"),
    "        run: |",
    "          if [ -n \"$INPUT_COUNTRY\" ]; then",
    "            TARGETS=\"$INPUT_COUNTRY\"",
    "          else",
    "            TARGETS=\"" + ccs.join(" ") + "\"",
    "          fi",
    "          FAILED=\"\"",
    "          for cc in $TARGETS; do",
    "            echo \"=== Syncing $cc ===\"",
    "            if [ \"$cc\" = \"us\" ]; then",
    "              export CF_ZONE_ID=\"$CF_ZONE_ID_US\"",
    "            elif [ \"$cc\" = \"uk\" ]; then",
    "              export CF_ZONE_ID=\"$CF_ZONE_ID_UK\"",
    "            else",
    "              export CF_ZONE_ID=\"$CF_ZONE_ID_GLOBAL\"",
    "            fi",
    "            if ! node scripts/sync.mjs \"$cc\"; then",
    "              FAILED=\"$FAILED $cc\"",
    "            fi",
    "          done",
    "          if [ -n \"$FAILED\" ]; then",
    "            echo \"failed_countries=$FAILED\" >> \"$GITHUB_OUTPUT\"",
    "            echo \"Failed countries:$FAILED\"",
    "            exit 1",
    "          fi",
    "      - name: Alert on failure",
    "        if: failure()",
    "        uses: dawidd6/action-send-mail@v3",
    "        with:",
    "          server_address: " + S("secrets.SMTP_SERVER"),
    "          server_port: " + S("secrets.SMTP_PORT"),
    "          username: " + S("secrets.SMTP_USERNAME"),
    "          password: " + S("secrets.SMTP_PASSWORD"),
    "          subject: \"Daily rate sync failed (UTC " + hh + ":00): " + S("steps.run_sync.outputs.failed_countries") + "\"",
    "          to: deeban.marketing@gmail.com",
    "          from: " + S("secrets.SMTP_FROM"),
    "          body: |",
    "            One or more daily mortgage rate syncs failed in sync-utc-" + hh + ":",
    "            Failed: " + S("steps.run_sync.outputs.failed_countries"),
    "            Workflow: " + S("github.workflow"),
    "            Run: " + S("github.server_url") + "/" + S("github.repository") + "/actions/runs/" + S("github.run_id"),
  ].join("\n") + "\n";
  fs.writeFileSync(path.join(wfDir, "sync-utc-" + hh + ".yml"), yml);
}
console.log("Generated UTC-grouped workflows:", byHour.size, "covering", KV_COUNTRIES.length, "countries");

// 4. Write weekly-discovery.yml (Sundays 08:00 UTC, zero AI, never auto-updates scrapers)
const weeklyYml = [
  "name: weekly-discovery",
  "",
  "on:",
  "  schedule:",
  "    - cron: \"0 8 * * 0\"",
  "  workflow_dispatch:",
  "",
  "jobs:",
  "  discover:",
  "    runs-on: ubuntu-latest",
  "    timeout-minutes: 30",
  "    steps:",
  "      - uses: actions/checkout@v4",
  "      - uses: actions/setup-node@v4",
  "        with:",
  "          node-version: \"20\"",
  "      - name: Scan starter/directory lender URLs for newly published public rates",
  "        id: scan",
  "        env:",
  "          DIGEST_OUT: /tmp/discovery-digest.txt",
  "        run: node scripts/weekly-discovery.mjs",
  "      - name: Email weekly discovery digest to Vineet (never auto-updates scrapers)",
  "        if: always() && steps.scan.outputs.has_findings == 'true'",
  "        uses: dawidd6/action-send-mail@v3",
  "        with:",
  "          server_address: " + S("secrets.SMTP_SERVER"),
  "          server_port: " + S("secrets.SMTP_PORT"),
  "          username: " + S("secrets.SMTP_USERNAME"),
  "          password: " + S("secrets.SMTP_PASSWORD"),
  "          subject: \"Weekly Mortgage Lender Discovery Digest (" + S("steps.scan.outputs.candidate_count") + " candidates to verify)\"",
  "          to: deeban.marketing@gmail.com",
  "          from: " + S("secrets.SMTP_FROM"),
  "          body: file:///tmp/discovery-digest.txt",
].join("\n") + "\n";
fs.writeFileSync(path.join(wfDir, "weekly-discovery.yml"), weeklyYml);
console.log("Wrote weekly-discovery.yml");
