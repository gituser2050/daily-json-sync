// Colombia (CO) residential mortgage (crédito de vivienda) rate scraper
// Plain HTTP: Bancolombia (lender page, published "desde" rates), AV Villas (official PDF rate sheet), Banco de Bogotá (official PDF rate sheet),
//             Superintendencia Financiera weekly lender-level average disbursement rates (datos.gov.co open data API)
// PDF via headless Chrome download: Davivienda tariff PDF (plain HTTP returns 403)
// Peso loans are fixed-rate (tasa fija E.A.); UVR loans are indexed to UVR (inflation) and quoted as "UVR + spread".
import { fetchHttp, fetchJson, fetchPdfBytes, fetchPdfBytesHeadless, pdfToText, num, inRange, makeCollector, safe } from "./_latam_common.mjs";
import { closeSharedBrowser } from "./_latam_browser.mjs";

const validCop = (v) => inRange(v, 5, 28);      // peso fixed E.A.
const validUvr = (v) => inRange(v, 1, 18);      // UVR spread
const SFC_API = "https://www.datos.gov.co/resource/w9zh-vetq.json";

const CO_PAGES = {
  "Bancolombia": "https://www.bancolombia.com/personas/creditos/vivienda/credito-hipotecario-para-comprar-vivienda",
  "Davivienda": "https://www.davivienda.com/personas/credito-de-vivienda-inmuebles",
  "BBVA Colombia": "https://www.bbva.com.co/personas/productos/prestamos/vivienda.html",
  "Banco de Bogotá": "https://www.bancodebogota.com/personas/creditos/portafolio-vivienda/vivienda",
  "AV Villas": "https://www.avvillas.com.co/credito-hipotecario",
  "Banco Caja Social": "https://www.bancocajasocial.com/",
  "Banco de Occidente": "https://www.bancodeoccidente.com.co/",
  "Fondo Nacional del Ahorro": "https://www.fna.gov.co/",
  "Banco Popular": "https://www.bancopopular.com.co/",
  "Scotiabank Colpatria": "https://www.scotiabankcolpatria.com/",
  "Banco Agrario": "https://www.bancoagrario.gov.co/",
  "Bancoomeva": "https://www.bancoomeva.com.co/",
  "Itaú Colombia": "https://www.itau.co/",
  "Credifamilia": "https://www.credifamilia.com/",
  "Banco Unión": "https://www.bancounion.com/",
  "La Hipotecaria": "https://www.lahipotecaria.com/colombia/",
  "Confiar": "https://www.confiar.coop/",
  "Cotrafa": "https://www.cotrafa.com.co/",
};

// Superfinanciera entity name -> display name
const SFC_MAP = {
  "AV Villas": "AV Villas", "BBVA Colombia": "BBVA Colombia", "Banagrario": "Banco Agrario", "Banco Caja Social S.A.": "Banco Caja Social",
  "Banco Davivienda": "Davivienda", "Banco Popular": "Banco Popular", "Banco Unión": "Banco Unión", "Banco de Bogotá": "Banco de Bogotá",
  "Banco de Occidente": "Banco de Occidente", "Bancolombia": "Bancolombia", "Bancoomeva": "Bancoomeva", "Confiar": "Confiar",
  "Cotrafa": "Cotrafa", "Credifamilia": "Credifamilia", "Fondo Nacional del Ahorro": "Fondo Nacional del Ahorro",
  "La Hipotecaria": "La Hipotecaria", "Lambda Bank": "Scotiabank Colpatria", "Banco Serfinanza S.A.": "Banco Serfinanza",
};

const CO_STARTER = Object.entries(CO_PAGES).map(([lender, url]) => [lender, url, [["Crédito de vivienda en pesos (tasa fija E.A.) - indicativo", "fixed", 20, 70, 15.0]]]);

function sfcUrl(where, select) {
  return SFC_API + "?" + new URLSearchParams({ "$select": select, "$where": where, "$limit": "50000" }).toString();
}

async function sfcLatest() {
  const mx = await fetchJson(sfcUrl("tipo_de_cr_dito='Vivienda'", "max(fecha_corte)"), { timeoutMs: 120000 });
  const latest = mx.ok && Array.isArray(mx.data) && mx.data[0] ? Object.values(mx.data[0])[0] : null;
  if (!latest) return { date: null, rows: [] };
  const rows = await fetchJson(sfcUrl("tipo_de_cr_dito='Vivienda' AND fecha_corte='" + latest + "'", "nombre_entidad,producto_de_cr_dito,tipo_de_tasa,tasa_efectiva_promedio,numero_de_creditos"), { timeoutMs: 180000 });
  return { date: String(latest).slice(0, 10), rows: rows.ok && Array.isArray(rows.data) ? rows.data : [] };
}

export async function scrape() {
  const C = makeCollector();

  // 1. Bancolombia published rates (plain HTTP)
  await safe(async () => {
    const url = CO_PAGES["Bancolombia"];
    const r = await fetchHttp(url, { lang: "es-CO,es;q=0.9" });
    if (!r.ok) return;
    const rows = [];
    const uvrVis = r.text.match(/\(VIS\)\s*UVR \+\s*(\d{1,2}[.,]\d{1,2})%/i);
    const uvrNoVis = r.text.match(/\(NO VIS\)\s*UVR \+\s*(\d{1,2}[.,]\d{1,2})%/i);
    const cop = r.text.match(/Tasas para vivienda en pesos[\s\S]{0,300}?\(VIS\)\s*(\d{1,2}[.,]\d{1,2})%[\s\S]{0,80}?\(NO VI\s*S\)\s*(\d{1,2}[.,]\d{1,2})%/i);
    if (cop) {
      if (validCop(num(cop[1]))) rows.push({ name: "Crédito de vivienda en pesos VIS (tasa fija E.A. desde)", type: "fixed", termYears: 20, maxLtv: 80, rate: num(cop[1]), rateBasis: "tasa efectiva anual publicada" });
      if (validCop(num(cop[2]))) rows.push({ name: "Crédito de vivienda en pesos No VIS (tasa fija E.A. desde)", type: "fixed", termYears: 20, maxLtv: 70, rate: num(cop[2]), rateBasis: "tasa efectiva anual publicada" });
    }
    if (uvrVis && validUvr(num(uvrVis[1]))) rows.push({ name: "Crédito de vivienda en UVR VIS (UVR + spread desde)", type: "inflation-indexed", index: "UVR", termYears: 20, maxLtv: 80, rate: num(uvrVis[1]), rateBasis: "spread sobre UVR, E.A." });
    if (uvrNoVis && validUvr(num(uvrNoVis[1]))) rows.push({ name: "Crédito de vivienda en UVR No VIS (UVR + spread desde)", type: "inflation-indexed", index: "UVR", termYears: 20, maxLtv: 70, rate: num(uvrNoVis[1]), rateBasis: "spread sobre UVR, E.A." });
    C.addLive("Bancolombia", url, "http", rows.map(x => ({ ...x, fee: "consulte", feeNum: 0 })));
  });

  // 2. AV Villas PDF rate sheet (plain HTTP)
  await safe(async () => {
    const pdf = "https://www.avvillas.com.co/documents/d/productos-en-oficina/tasas-activas-01-octubre-2026v2";
    const text = await pdfToText(await fetchPdfBytes(pdf));
    const rows = [];
    const uvr = text.match(/VI\s*S\s+UVR \+\s*(\d{1,2},\d{1,2})%[\s\S]{0,60}?NO VIS\s+UVR \+\s*(\d{1,2},\d{1,2})%/i);
    const cop = text.match(/PESOS \(De 5 a 20 a\S*\)[\s\S]{0,120}?VIS\s+(\d{1,2},\d{1,2})%\s*E\.A\.[\s\S]{0,80}?(\d{1,2},\d{1,2})%\s*E\.A\./i);
    if (cop) {
      if (validCop(num(cop[1]))) rows.push({ name: "Crédito hipotecario en pesos VIS (desde, hoja de tasas PDF)", type: "fixed", termYears: 20, maxLtv: 80, rate: num(cop[1]) });
      if (validCop(num(cop[2]))) rows.push({ name: "Crédito hipotecario en pesos No VIS (desde, hoja de tasas PDF)", type: "fixed", termYears: 20, maxLtv: 70, rate: num(cop[2]) });
    }
    if (uvr) {
      if (validUvr(num(uvr[1]))) rows.push({ name: "Crédito hipotecario en UVR VIS (desde, hoja de tasas PDF)", type: "inflation-indexed", index: "UVR", termYears: 20, maxLtv: 80, rate: num(uvr[1]), rateBasis: "spread sobre UVR" });
      if (validUvr(num(uvr[2]))) rows.push({ name: "Crédito hipotecario en UVR No VIS (desde, hoja de tasas PDF)", type: "inflation-indexed", index: "UVR", termYears: 20, maxLtv: 70, rate: num(uvr[2]), rateBasis: "spread sobre UVR" });
    }
    C.addLive("AV Villas", CO_PAGES["AV Villas"], "pdf", rows.map(x => ({ ...x, pdfUrl: pdf, fee: "consulte", feeNum: 0 })));
  });

  // 3. Banco de Bogotá PDF rate sheet (plain HTTP)
  await safe(async () => {
    const pdf = "https://www.bancodebogota.com/documents/d/guest/tasas-junio-2026";
    const text = await pdfToText(await fetchPdfBytes(pdf));
    const rows = [];
    const noVis = text.match(/CR[ÉE]DITO NO VIS\s+\d+\s+(\d{1,2}[.,]\d{1,2})%/i);
    const vis = text.match(/CR[ÉE]DITO VIS O VIP\s+\d+\s+(\d{1,2}[.,]\d{1,2})%/i);
    const uvrNoVis = text.match(/CR[ÉE]DITO DIRECTO UVR NO VIS\s+\d+\s+(\d{1,2}[.,]\d{1,2})%/i);
    const uvrVis = text.match(/CR[ÉE]DITO DIRECTO UVR VIS\s+\d+\s+(\d{1,2}[.,]\d{1,2})%/i);
    if (vis && validCop(num(vis[1]))) rows.push({ name: "Crédito de vivienda VIS/VIP en pesos (hoja de tasas PDF)", type: "fixed", termYears: 30, maxLtv: 80, rate: num(vis[1]) });
    if (noVis && validCop(num(noVis[1]))) rows.push({ name: "Crédito de vivienda No VIS en pesos (hoja de tasas PDF)", type: "fixed", termYears: 20, maxLtv: 70, rate: num(noVis[1]) });
    if (uvrVis && validUvr(num(uvrVis[1]))) rows.push({ name: "Crédito directo UVR VIS (hoja de tasas PDF)", type: "inflation-indexed", index: "UVR", termYears: 30, maxLtv: 80, rate: num(uvrVis[1]), rateBasis: "E.A. en UVR según hoja de tasas" });
    if (uvrNoVis && validUvr(num(uvrNoVis[1]))) rows.push({ name: "Crédito directo UVR No VIS (hoja de tasas PDF)", type: "inflation-indexed", index: "UVR", termYears: 30, maxLtv: 70, rate: num(uvrNoVis[1]), rateBasis: "E.A. en UVR según hoja de tasas" });
    C.addLive("Banco de Bogotá", CO_PAGES["Banco de Bogotá"], "pdf", rows.map(x => ({ ...x, pdfUrl: pdf, fee: "consulte", feeNum: 0 })));
  });

  // 4. Davivienda tariff PDF (plain HTTP 403 -> download through headless Chrome context)
  await safe(async () => {
    const pdf = "https://www.davivienda.com/documents/d/guest/tarifas-davivienda-vigentes-desde-marzo-2026";
    let bytes = await fetchPdfBytes(pdf);
    let method = "pdf";
    if (!bytes) { bytes = await fetchPdfBytesHeadless(pdf); method = "pdf"; }
    const text = await pdfToText(bytes);
    const rows = [];
    const vis = text.match(/FINANCIACI[ÓO]N DE VIVIENDA[\s\S]{0,400}?VIS\s+(\d{1,2},\d{1,2})%\s+\d{1,2},\d{1,2}%\s+(\d{1,2},\d{1,2})%/i);
    const noVis = text.match(/FINANCIACI[ÓO]N DE VIVIENDA[\s\S]{0,600}?NO VIS\s+(\d{1,2},\d{1,2})%\s+\d{1,2},\d{1,2}%\s+(\d{1,2},\d{1,2})%/i);
    if (vis && validCop(num(vis[1]))) rows.push({ name: "Crédito hipotecario en pesos VIS (desde, tarifario PDF)", type: "fixed", termYears: 20, maxLtv: 80, rate: num(vis[1]) });
    if (noVis && validCop(num(noVis[1]))) rows.push({ name: "Crédito hipotecario en pesos No VIS (desde, tarifario PDF)", type: "fixed", termYears: 20, maxLtv: 70, rate: num(noVis[1]) });
    if (vis && validUvr(num(vis[2]))) rows.push({ name: "Crédito hipotecario en UVR VIS (UVR + spread desde, tarifario PDF)", type: "inflation-indexed", index: "UVR", termYears: 20, maxLtv: 80, rate: num(vis[2]), rateBasis: "spread sobre UVR" });
    if (noVis && validUvr(num(noVis[2]))) rows.push({ name: "Crédito hipotecario en UVR No VIS (UVR + spread desde, tarifario PDF)", type: "inflation-indexed", index: "UVR", termYears: 20, maxLtv: 70, rate: num(noVis[2]), rateBasis: "spread sobre UVR" });
    C.addLive("Davivienda", CO_PAGES["Davivienda"], method, rows.map(x => ({ ...x, pdfUrl: pdf, fee: "consulte", feeNum: 0 })));
  });

  // 5. Superfinanciera weekly lender-level averages for lenders not live from their own pages
  const sfc = await safe(sfcLatest) || { date: null, rows: [] };
  const agg = {};
  for (const x of sfc.rows) {
    const lender = SFC_MAP[x.nombre_entidad];
    if (!lender) continue;
    const p = x.producto_de_cr_dito || "";
    if (!/^Adquisición de vivienda/i.test(p) || /empleados/i.test(p)) continue;
    const uvr = /uvr/i.test(p);
    const vis = / no vis/i.test(p) ? "No VIS" : "VIS";
    const key = lender + "|" + (uvr ? "UVR" : "COP") + "|" + vis;
    const n = Number(x.numero_de_creditos) || 0;
    const t = Number(x.tasa_efectiva_promedio);
    if (!n || !Number.isFinite(t)) continue;
    agg[key] = agg[key] || { lender, uvr, vis, n: 0, w: 0 };
    agg[key].n += n; agg[key].w += n * t;
  }
  const byLender = {};
  for (const a of Object.values(agg)) {
    const v = Number((a.w / a.n).toFixed(2));
    if (a.uvr ? !validUvr(v) : !validCop(v)) continue;
    byLender[a.lender] = byLender[a.lender] || [];
    byLender[a.lender].push({
      name: "Promedio Superfinanciera adquisición " + a.vis + (a.uvr ? " en UVR" : " en pesos") + " (semana " + sfc.date + ")",
      type: a.uvr ? "inflation-indexed" : "fixed", index: a.uvr ? "UVR (spread, sin variación UVR)" : undefined,
      termYears: 20, maxLtv: a.vis === "VIS" ? 80 : 70, rate: v,
      rateBasis: "tasa promedio ponderada de desembolsos E.A." + (a.uvr ? " (spread UVR)" : ""), loans: a.n,
      dataSource: SFC_API, fee: "consulte", feeNum: 0,
    });
  }
  for (const [lender, rows] of Object.entries(byLender)) {
    if (C.isLive(lender)) continue;
    C.addLive(lender, CO_PAGES[lender] || "https://www.superfinanciera.gov.co/", "http", rows);
  }

  for (const [lender, url, items] of CO_STARTER) {
    C.addStarter(lender, url, items.map(([name, type, termYears, maxLtv, rate]) => ({ name, type, termYears, maxLtv, rate, fee: "consulte", feeNum: 0 })));
  }
  return C.finish("CO", "COP");
}

if (import.meta.url === "file://" + process.argv[1]) {
  scrape().then(d => console.log(JSON.stringify(d, null, 2))).finally(() => closeSharedBrowser());
}
