// Shared normalizer & Pass-2 merger used at both seed time and daily sync runtime.
// Preserves all caveats (UAE KFS, ADCB EIBOR margin, TARGOBANK example-loan, TR monthlyRate, UA/EG subsidised schemes).

function normName(s) {
  return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "");
}

export function mergePass2IntoPayload(basePayload, pass2Payload, cc) {
  if (!basePayload) return basePayload;
  const payload = JSON.parse(JSON.stringify(basePayload));
  payload.lenders = Array.isArray(payload.lenders) ? payload.lenders : [];
  payload.products = Array.isArray(payload.products) ? payload.products : [];

  if (pass2Payload && Array.isArray(pass2Payload.pass2Results)) {
    const today = (pass2Payload.generatedAt || new Date().toISOString()).slice(0, 10);
    for (const r of pass2Payload.pass2Results) {
      if (!r || !r.live || !Array.isArray(r.products) || r.products.length === 0) continue;
      const targetNorm = normName(r.lender);

      // Remove any starter/placeholder rows for this lender
      payload.products = payload.products.filter(p => {
        if (normName(p.lender) !== targetNorm) return true;
        return p.source === "live" && !p.directoryOnly;
      });

      const defaultUrl = (Array.isArray(r.sourceUrls) && r.sourceUrls[0]) || "";
      const added = r.products.map(p => {
        const row = {
          ...p,
          lender: p.lender || r.lender,
          name: p.name || "Residential Mortgage",
          type: p.type || "fixed",
          rate: typeof p.rate === "number" ? p.rate : Number(p.rate),
          url: p.url || defaultUrl,
          source: "live",
          directoryOnly: false,
          method: r.method || "pass2",
        };
        if (r.note && !row.note) row.note = r.note;
        if (cc === "us") {
          row.state = row.state || "ALL";
          row.scope = row.scope || "national";
          row.excludeTerritories = true;
        }
        return row;
      }).filter(p => Number.isFinite(p.rate));

      if (added.length === 0) continue;
      payload.products.push(...added);

      const existingIdx = payload.lenders.findIndex(l => normName(l.lender || l.name) === targetNorm);
      const lenderEntry = {
        lender: r.lender,
        status: "ok",
        source: "live",
        method: r.method || "pass2",
        lastSuccessDate: today,
        sourceUrl: defaultUrl,
        productCount: added.length,
        ...(r.note ? { note: r.note } : {}),
      };
      if (existingIdx >= 0) {
        const prev = payload.lenders[existingIdx];
        if (prev.source === "live" && prev.productCount > 0) {
          lenderEntry.productCount = prev.productCount + added.length;
        }
        payload.lenders[existingIdx] = lenderEntry;
      } else {
        payload.lenders.push(lenderEntry);
      }
    }
    payload.pass2Upgraded = true;
  }

  return normalizePayload(payload, cc);
}

export function normalizePayload(rawPayload, cc) {
  const payload = rawPayload;
  payload.country = String(cc || payload.country || "").toUpperCase();
  payload.lastChecked = payload.lastChecked || new Date().toISOString();
  payload.lenders = Array.isArray(payload.lenders) ? payload.lenders : [];
  payload.products = Array.isArray(payload.products) ? payload.products : [];

  // Normalize each product's live vs directoryOnly flag
  const liveLenderNorms = new Set();
  for (const p of payload.products) {
    const isStarter = p.source === "starter" || p.directoryOnly === true || p.rate === null || p.rate === undefined || !Number.isFinite(Number(p.rate));
    if (isStarter) {
      p.source = "starter";
      p.directoryOnly = true;
    } else {
      p.source = "live";
      p.directoryOnly = false;
      p.rate = Number(p.rate);
      liveLenderNorms.add(normName(p.lender));
    }
    // For US mainland national products, ensure they are excluded from territories unless explicitly allowed
    if (cc === "us" && (!p.state || p.state === "ALL") && !p.includesTerritories) {
      p.excludeTerritories = true;
    }
  }

  // Build directoryLenders list: every lender with NO live products
  const dirMap = new Map();
  for (const l of payload.lenders) {
    const name = l.lender || l.name;
    if (!name) continue;
    const n = normName(name);
    if (liveLenderNorms.has(n)) {
      l.source = "live";
      if (l.status === "starter") l.status = "ok";
    } else {
      l.source = "starter";
      if (!dirMap.has(n)) {
        dirMap.set(n, {
          lender: name,
          url: l.sourceUrl || l.url || "",
          ...(l.note ? { note: l.note } : {}),
        });
      }
    }
  }
  // Also catch any starter products whose lender wasn't in lenders[]
  for (const p of payload.products) {
    if (!p.directoryOnly) continue;
    const n = normName(p.lender);
    if (!liveLenderNorms.has(n) && !dirMap.has(n)) {
      dirMap.set(n, { lender: p.lender, url: p.url || "" });
    }
  }

  payload.directoryLenders = [...dirMap.values()];
  const liveLendersCount = payload.lenders.filter(l => l.source === "live").length || liveLenderNorms.size;
  const starterLendersCount = payload.directoryLenders.length;
  payload.lenderSummary = {
    total: liveLendersCount + starterLendersCount,
    live: liveLendersCount,
    starter: starterLendersCount,
  };
  return payload;
}

export function mergeUsTerritories(usPayload, territoryPayloads) {
  const payload = JSON.parse(JSON.stringify(usPayload));
  payload.products = Array.isArray(payload.products) ? payload.products : [];
  payload.lenders = Array.isArray(payload.lenders) ? payload.lenders : [];

  // Mark all existing national US products as mainland-only (excludeTerritories: true)
  const TERRS = new Set(["PR", "VI", "GU", "MP", "AS"]);
  for (const p of payload.products) {
    if (!p.state || p.state === "ALL") {
      p.excludeTerritories = true;
    }
  }
  // Remove any previously merged territory rows so re-merging is idempotent
  payload.products = payload.products.filter(p => !TERRS.has(String(p.state || "").toUpperCase()));
  payload.territories = {};

  for (const [tcc, tData] of Object.entries(territoryPayloads)) {
    const st = tcc.toUpperCase();
    const norm = normalizePayload(JSON.parse(JSON.stringify(tData)), tcc);
    for (const p of norm.products) {
      payload.products.push({
        ...p,
        state: st,
        scope: "territory",
        territory: st,
        includesTerritories: true,
        excludeTerritories: false,
      });
    }
    payload.territories[st] = {
      liveLenders: norm.lenderSummary.live,
      starterLenders: norm.lenderSummary.starter,
      liveProducts: norm.products.filter(p => !p.directoryOnly).length,
      directoryLenders: norm.directoryLenders,
    };
  }
  return normalizePayload(payload, "us");
}
