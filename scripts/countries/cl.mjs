// Chile (CL) residential mortgage (crédito hipotecario) rate scraper
// Plain HTTP: CMF Educa mortgage simulator (regulator; lender-reported standard mutuo hipotecario no endosable, UF, 25 years, 75% financing)
// Plain HTTP: Banco Bci product page (advertised subsidised rate, kept as a separate labelled product)
// Chilean mortgages are mostly denominated in UF (inflation-indexed unit); "tasa fija" = fixed rate in UF.
import { fetchHttp, cleanHtml, num, inRange, makeCollector, safe } from "./_latam_common.mjs";
import { execFile } from "child_process";

// Plain HTTP via curl, for sites that answer curl but block Node fetch (Bci)
function curlText(url) {
  return new Promise((resolve) => {
    execFile("curl", ["-s", "-L", "-m", "25", "-A", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36", "-H", "Accept-Language: es-CL,es;q=0.9", url], { maxBuffer: 20 * 1024 * 1024 }, (err, stdout) => resolve(err ? "" : String(stdout)));
  });
}
import { closeSharedBrowser } from "./_latam_browser.mjs";

const valid = (v) => inRange(v, 1.5, 12);
const CMF_BASE = "https://servicios.cmfchile.cl/simuladorhipotecario/aplicacion";
const CMF_PUBLIC = "https://www.cmfchile.cl/educa/621/w3-article-27597.html";

// CMF simulator institution id -> display name + official lender page
const CMF_IDS = [
  [12, "BancoEstado", "https://www.bancoestado.cl/content/bancoestado-public/cl/es/home/home/productos-/creditos/creditos-hipotecarios.html"],
  [37, "Santander Chile", "https://www.santander.cl/personas/creditos/credito-hipotecario"],
  [16, "Bci", "https://www.bci.cl/personas/credito-hipotecario"],
  [1, "Banco de Chile", "https://sitiospublicos.bancochile.cl/personas/creditos/credito-hipotecario"],
  [672, "Coopeuch", "https://www.coopeuch.cl/"],
  [51, "Banco Falabella", "https://www.bancofalabella.cl/creditos/credito-hipotecario"],
  [9, "Banco Internacional", "https://www.internacional.cl/"],
];

const CL_STARTER = [
  ["Scotiabank Chile", "https://www.scotiabankchile.cl/credito-hipotecario", [["Hipotecario Tasa Fija (UF) - indicativo", "fixed", 25, 80, 4.6]]],
  ["Itaú Chile", "https://www.itau.cl/personas/creditos/credito-hipotecario", [["Crédito hipotecario tasa fija (UF) - indicativo", "fixed", 25, 80, 4.7]]],
  ["Banco BICE / BICE Hipotecaria", "https://www.bicehipotecaria.cl/", [["Mutuo hipotecario tasa fija (UF) - indicativo", "fixed", 25, 80, 4.7]]],
  ["Banco Consorcio", "https://www.bancoconsorcio.cl/", [["Crédito hipotecario tasa fija (UF) - indicativo", "fixed", 25, 80, 4.8]]],
  ["Banco Security (Hipotecaria Security)", "https://www.bancosecurity.cl/", [["Mutuo hipotecario tasa fija (UF) - indicativo", "fixed", 25, 80, 4.8]]],
  ["Banco Ripley", "https://www.bancoripley.cl/", [["Crédito hipotecario tasa fija (UF) - indicativo", "fixed", 25, 80, 5.0]]],
  ["BancoEstado", "https://www.bancoestado.cl/content/bancoestado-public/cl/es/home/home/productos-/creditos/creditos-hipotecarios.html", [["Crédito hipotecario tasa fija (UF) - indicativo", "fixed", 25, 90, 4.55]]],
  ["Santander Chile", "https://www.santander.cl/personas/creditos/credito-hipotecario", [["Crédito hipotecario tasa fija (UF) - indicativo", "fixed", 25, 90, 4.5]]],
  ["Bci", "https://www.bci.cl/personas/credito-hipotecario", [["Crédito hipotecario tasa fija (UF) - indicativo", "fixed", 25, 90, 4.9]]],
  ["Banco de Chile", "https://sitiospublicos.bancochile.cl/personas/creditos/credito-hipotecario", [["Crédito hipotecario tasa fija (UF) - indicativo", "fixed", 25, 90, 4.8]]],
  ["Coopeuch", "https://www.coopeuch.cl/", [["Mutuo hipotecario tasa fija (UF) - indicativo", "fixed", 25, 80, 4.8]]],
  ["Banco Falabella", "https://www.bancofalabella.cl/creditos/credito-hipotecario", [["Crédito hipotecario tasa fija (UF) - indicativo", "fixed", 25, 80, 4.7]]],
  ["Banco Internacional", "https://www.internacional.cl/", [["Crédito hipotecario tasa fija (UF) - indicativo", "fixed", 25, 80, 4.7]]],
];

function cmfUrl(ids, tipotasa) {
  const mk = ids.map(i => "marcados=" + i).join("&");
  return CMF_BASE + "?indice=101.2.3&inst=OK&" + mk + "&maxpeso=614991200&maxuf=20000&minpeso=3074956&minuf=100&monto=860&paso=2&plazo=25&template=entidades&tipocredito=3&tipomoneda=1&tipotasa=" + tipotasa;
}

function parseCmf(html) {
  const out = [];
  const re = /<tr class="d-flex"><td class="col-3">([^<]+)<\/td><td class="col-2">([^<]+)<\/td>[\s\S]*?<td class="col-1">([^<]+)<\/td><td class="col-1">([^<]+)<\/td><td class="col-1">\s*([0-9.,]+)\s*%\s*<\/td><td class="col-1">\s*([0-9.,]+)\s*%/g;
  for (const m of html.matchAll(re)) {
    out.push({ bank: m[1].replace(/&eacute;/g, "é").trim(), product: m[2].trim(), currency: m[3].trim(), rateType: m[4].trim(), rate: num(m[5]), cae: num(m[6]) });
  }
  return out;
}

const NAME_MAP = { "Banco del Estado de Chile": "BancoEstado", "Banco Santander-Chile": "Santander Chile", "Banco de Crédito e Inversiones": "Bci", "Banco de Chile": "Banco de Chile", "Coopeuch": "Coopeuch", "Banco Falabella": "Banco Falabella", "Banco Internacional": "Banco Internacional" };

export async function scrape() {
  const C = makeCollector();
  const ids = CMF_IDS.map(x => x[0]);
  const urlOf = (lender) => (CMF_IDS.find(x => x[1] === lender) || [])[2];

  const [fixed, mixed] = await Promise.all([
    safe(() => fetchHttp(cmfUrl(ids, 1), { lang: "es-CL,es;q=0.9" })),
    safe(() => fetchHttp(cmfUrl(ids, 3), { lang: "es-CL,es;q=0.9" })),
  ]);
  const byLender = {};
  const add = (rows, kind) => {
    for (const r of rows) {
      const lender = NAME_MAP[r.bank] || r.bank;
      if (!valid(r.rate)) continue;
      byLender[lender] = byLender[lender] || [];
      byLender[lender].push({
        name: kind === "mixed" ? "Mutuo hipotecario tasa mixta (UF) - simulador CMF" : "Mutuo hipotecario no endosable tasa fija (UF) - simulador CMF, 25 años, 75% financiamiento",
        type: kind === "mixed" ? "mixed" : "fixed",
        currencyUnit: r.currency || "UF", index: "UF (unidad indexada a la inflación)",
        termYears: 25, maxLtv: 75, rate: r.rate, cae: valid(r.cae) ? r.cae : undefined,
        rateBasis: "tasa anual en UF informada por la institución a la CMF", dataSource: CMF_PUBLIC,
        fee: "gastos operacionales aparte", feeNum: 0,
      });
    }
  };
  if (fixed && fixed.ok) add(parseCmf(fixed.raw), "fixed");
  if (mixed && mixed.ok) add(parseCmf(mixed.raw), "mixed");

  // Bci advertised subsidised rate (separate product, labelled)
  const bciUrl = "https://www.bci.cl/personas/credito-hipotecario";
  const bciRaw = await safe(() => curlText(bciUrl));
  const bci = { ok: !!bciRaw, text: cleanHtml(bciRaw || "") };
  let bciSub = null;
  if (bci && bci.ok) {
    const m = bci.text.match(/beneficio de Subsidio a la Tasa[\s\S]{0,80}?Tasa\s*(\d{1,2},\d{1,2})%/i) || bci.text.match(/Tasa\s*(\d{1,2},\d{1,2})%\s*para operaciones con beneficio de Subsidio/i);
    if (m && valid(num(m[1]))) bciSub = { rate: num(m[1]), cae: m[2] ? num(m[2]) : undefined };
  }

  for (const [lender, rows] of Object.entries(byLender)) {
    if (lender === "Bci" && bciSub) rows.push({ name: "Bci subsidio a la tasa + FOGAES (vivienda nueva hasta 6.000 UF, tasa anunciada)", type: "fixed", currencyUnit: "UF", index: "UF (unidad indexada a la inflación)", termYears: 30, maxLtv: 90, rate: bciSub.rate, cae: bciSub.cae, rateBasis: "tasa subsidiada anunciada por Bci", url: bciUrl, fee: "consulte", feeNum: 0 });
    C.addLive(lender, urlOf(lender) || CMF_PUBLIC, "http", rows);
  }
  if (!C.isLive("Bci") && bciSub) {
    C.addLive("Bci", bciUrl, "http", [{ name: "Bci subsidio a la tasa + FOGAES (vivienda nueva hasta 6.000 UF, tasa anunciada)", type: "fixed", currencyUnit: "UF", termYears: 30, maxLtv: 90, rate: bciSub.rate, cae: bciSub.cae }]);
  }

  for (const [lender, url, items] of CL_STARTER) {
    C.addStarter(lender, url, items.map(([name, type, termYears, maxLtv, rate]) => ({ name, type, currencyUnit: "UF", termYears, maxLtv, rate, fee: "consulte", feeNum: 0 })));
  }
  return C.finish("CL", "CLP");
}

if (import.meta.url === "file://" + process.argv[1]) {
  scrape().then(d => console.log(JSON.stringify(d, null, 2))).finally(() => closeSharedBrowser());
}
