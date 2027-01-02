// Mexico (MX) residential mortgage (crédito hipotecario) rate scraper
// Plain HTTP: BBVA México, Banamex, HSBC México, Scotiabank México, Inbursa, Afirme, Banca Mifel, FOVISSSTE
// PDF rate sheet (plain HTTP): Banregio (official information leaflet PDF)
// Selective headless Chrome: Banorte, Santander México (plain HTTP blocked / connection closed)
// Condusef's mortgage comparator closes connections from cloud IPs, so it is used only as a cross-check, not a source.
import { fetchHttp, fetchPdfBytes, pdfToText, num, inRange, makeCollector, safe } from "./_latam_common.mjs";
import { headlessPage, closeSharedBrowser } from "./_latam_browser.mjs";

const validRate = (v) => inRange(v, 5, 25);
const validCat = (v) => inRange(v, 6, 30);

const MX_STARTER = [
  ["BanBajío", "https://www.bb.com.mx/cs/BanBajio/home/Consulta-de-Costos-y-Comisiones-de-Nuestros-Productos/credito-Hipotecario.pdf", [["CrediBajío Casa esquema tradicional (tasa fija) - indicativo", "fixed", 20, 80, 13.2, 14.9], ["Hipoteca Protegida tasa variable (TIIE + spread) - indicativo", "variable", 20, 80, 12.49, null]]],
  ["Infonavit", "https://portalmx.infonavit.org.mx/", [["Crédito Infonavit (tasa fija según nivel salarial, 3.69% a 10.45%) - indicativo", "fixed", 30, 100, 10.45, null]]],
  ["Banco Sabadell México", "https://www.sabadell.mx/", [["Crédito hipotecario tasa fija - indicativo", "fixed", 20, 85, 11.5, null]]],
  ["Banca Afirme", "https://www.afirme.com/Personas/Credito-Hipotecario/Adquisicion-Vivienda/Tabla-de-condiciones-adquisici-n.html", [["Crédito Hipotecario Afirme Adquisición tasa fija - indicativo", "fixed", 20, 90, 10.6, 13.4]]],
  ["Banregio", "https://portalbanregio.s3.amazonaws.com/assets/naranja/img/FolletoInformativo_ADQUISICIONDEVIVIENDA.pdf", [["Adquisición de vivienda tasa fija - indicativo", "fixed", 20, 90, 9.6, 12.9]]],
  ["Banorte", "https://www.banorte.com/Creditos-Hipotecarios/Adquisicion-de-Vivienda/Hipoteca-Fuerte", [["Hipoteca Fuerte tasa fija - indicativo", "fixed", 20, 90, 8.8, 12.2]]],
  ["Santander México", "https://www.santander.com.mx/personas/creditos-hipotecarios/hipoteca-free.html", [["Hipoteca Free - indicativo", "fixed", 20, 90, 11.35, 11.9]]],
  ["BBVA México", "https://www.bbva.mx/personas/productos/creditos/credito-hipotecario/hipoteca-fija.html", [["Hipoteca Fija BBVA - indicativo", "fixed", 20, 95, 9.05, 13.3]]],
  ["HSBC México", "https://www.hsbc.com.mx/hipotecario/productos/adquiere-tu-hogar/credito-hipotecario-pago-fijo/", [["Crédito Hipotecario HSBC Pago Fijo - indicativo", "fixed", 25, 97, 9.95, 12.4]]],
  ["Scotiabank México", "https://www.scotiabank.com.mx/personas/creditos/hipotecarios.aspx", [["Crédito hipotecario Scotiabank tasa fija - indicativo", "fixed", 20, 90, 9.25, 12.9]]],
  ["Banamex", "https://www.banamex.com/personas/creditos/credito-hipotecario", [["Hipoteca Perfiles Banamex (CAT promedio) - indicativo", "fixed", 20, 90, 12.2, 12.2]]],
  ["Inbursa", "https://www.inbursa.com/sites/gfi/costos-comisiones", [["Inburcasa adquisición tradicional - indicativo", "fixed", 20, 90, 10.0, 13.0]]],
  ["Banca Mifel", "https://www.mifel.com.mx/personas/creditos/credito-hipotecario", [["Crédito Hipotecario Mifel - indicativo", "fixed", 20, 90, 9.4, 12.1]]],
  ["FOVISSSTE", "https://fovissste.gob.mx/credito/credito-tradicional-fovissste/", [["Crédito Mi FOVISSSTE en pesos (8% a 11%) - indicativo", "fixed", 30, 100, 8.0, null]]],
];

function row(name, type, rate, extra = {}) {
  return { name, type, rate, termYears: extra.termYears ?? 20, maxLtv: extra.maxLtv ?? 90, ...extra };
}

export async function scrape() {
  const C = makeCollector();

  // ---------- Plain HTTP ----------
  const jobs = [];

  // BBVA México
  jobs.push(safe(async () => {
    const url = "https://www.bbva.mx/personas/productos/creditos/credito-hipotecario/hipoteca-fija.html";
    const r = await fetchHttp(url, { lang: "es-MX,es;q=0.9" });
    if (!r.ok) return;
    const m = r.text.match(/Desde:\s*(\d{1,2}\.\d{1,2})%\s*Tasa anual fija/i) || r.text.match(/Tasa Anual Fija Desde\s*(\d{1,2}\.\d{1,2})%/i);
    const c = r.text.match(/CAT\s*(?:promedio\s*(?:de\s*)?)?(\d{1,2}\.\d{1,2})%\s*sin IVA/i);
    const v = m ? num(m[1]) : null;
    if (validRate(v)) C.addLive("BBVA México", url, "http", [row("Hipoteca Fija BBVA (tasa anual fija desde)", "fixed", v, { cat: c && validCat(num(c[1])) ? num(c[1]) : undefined, maxLtv: 95, fee: "1% contratación", feeNum: 1 })]);
  }));

  // Banamex (publishes CAT promedio per product; interest rate depends on profile)
  jobs.push(safe(async () => {
    const url = "https://www.banamex.com/personas/creditos/credito-hipotecario";
    const r = await fetchHttp(url, { lang: "es-MX,es;q=0.9" });
    if (!r.ok) return;
    const rows = [];
    const m = r.text.match(/CAT PROMEDIO\s*(\d{1,2}\.\d{1,2})%\s*Sin IVA\s*Aplica para Hipoteca Perfiles Banamex\s*(\d{1,2}\.\d{1,2})%\s*Sin IVA\s*Aplica para La Hipoteca a tu Medida/i);
    if (m) {
      if (validCat(num(m[1]))) rows.push(row("Hipoteca Perfiles Banamex (tasa fija; cifra = CAT promedio sin IVA)", "fixed", num(m[1]), { cat: num(m[1]), rateBasis: "CAT promedio sin IVA" }));
      if (validCat(num(m[2]))) rows.push(row("La Hipoteca a tu Medida (tasa fija; cifra = CAT promedio sin IVA)", "fixed", num(m[2]), { cat: num(m[2]), rateBasis: "CAT promedio sin IVA" }));
    }
    C.addLive("Banamex", url, "http", rows);
  }));

  // HSBC México
  jobs.push(safe(async () => {
    const url = "https://www.hsbc.com.mx/hipotecario/productos/adquiere-tu-hogar/credito-hipotecario-pago-fijo/";
    const r = await fetchHttp(url, { lang: "es-MX,es;q=0.9" });
    if (!r.ok) return;
    const m = r.text.match(/(\d{1,2}\.\d{1,2})%\s*a\s*(\d{1,2}\.\d{1,2})%\s*Tasa de interés fija anual/i);
    const c = r.text.match(/CAT Promedio "Crédito Hipotecario HSBC Pago Fijo"\s*(\d{1,2}\.\d{1,2})%/i);
    const v = m ? num(m[1]) : null;
    const rows = [];
    if (validRate(v)) rows.push(row("Crédito Hipotecario HSBC Pago Fijo (tasa fija desde)", "fixed", v, { rateMax: num(m[2]), cat: c && validCat(num(c[1])) ? num(c[1]) : undefined, termYears: 25, maxLtv: 97 }));
    C.addLive("HSBC México", url, "http", rows);
  }));

  // Scotiabank México
  jobs.push(safe(async () => {
    const url = "https://www.scotiabank.com.mx/personas/creditos/hipotecarios.aspx";
    const r = await fetchHttp(url, { lang: "es-MX,es;q=0.9" });
    if (!r.ok) return;
    const m = r.text.match(/Tasa de interés desde\s*(\d{1,2}\.\d{1,2})%/i);
    const c = r.text.match(/CAT PROMEDIO\s*(\d{1,2}\.\d{1,2})%\s*SIN IVA/i);
    const avg = r.text.match(/tasa de interés promedio ponderado anual fija de\s*(\d{1,2}\.\d{1,2})%/i);
    const v = m ? num(m[1]) : null;
    const rows = [];
    if (validRate(v)) rows.push(row("Crédito hipotecario Scotiabank (tasa fija desde)", "fixed", v, { cat: c && validCat(num(c[1])) ? num(c[1]) : undefined, catBasisRate: avg ? num(avg[1]) : undefined }));
    C.addLive("Scotiabank México", url, "http", rows);
  }));

  // Inbursa
  jobs.push(safe(async () => {
    const url = "https://www.inbursa.com/sites/gfi/costos-comisiones";
    const r = await fetchHttp(url, { lang: "es-MX,es;q=0.9" });
    if (!r.ok) return;
    const m = r.text.match(/Adquisición tradicional\s*(\d{1,2}\.\d{1,2})%/i);
    const c = r.text.match(/Inburcasa Adquisición Vivienda Media\s*(\d{1,2}\.\d{1,2})%\s*Residencial\s*(\d{1,2}\.\d{1,2})%/i);
    const v = m ? num(m[1]) : null;
    const rows = [];
    if (validRate(v)) rows.push(row("Inburcasa adquisición tradicional (tasa anual fija)", "fixed", v, { cat: c && validCat(num(c[2])) ? num(c[2]) : undefined }));
    C.addLive("Inbursa", url, "http", rows);
  }));

  // Afirme
  jobs.push(safe(async () => {
    const url = "https://www.afirme.com/Personas/Credito-Hipotecario/Adquisicion-Vivienda/Tabla-de-condiciones-adquisici-n.html";
    const r = await fetchHttp(url, { lang: "es-MX,es;q=0.9" });
    if (!r.ok) return;
    const m = r.text.match(/Tasa de Interés Ordinaria Anual Fija \(sin Seguros Afirme o sin vinculación requerida\)\s*Desde\s*(\d{1,2}\.\d{1,2})%\s*hasta\s*(\d{1,2}\.\d{1,2})%/i);
    const c = r.text.match(/CAT promedio sin IVA \(8\) \(Tasa de interés ordinaria Anual Fija\) Pagos fijos\s*(\d{1,2}\.\d{1,2})%/i);
    const v = m ? num(m[1]) : null;
    const rows = [];
    if (validRate(v)) rows.push(row("Crédito Hipotecario Afirme Adquisición tasa fija (desde)", "fixed", v, { rateMax: num(m[2]), cat: c && validCat(num(c[1])) ? num(c[1]) : undefined }));
    C.addLive("Banca Afirme", url, "http", rows);
  }));

  // Banca Mifel
  jobs.push(safe(async () => {
    const url = "https://www.mifel.com.mx/personas/creditos/credito-hipotecario?meta.slug=credito-hipotecario-mifel";
    const r = await fetchHttp(url, { lang: "es-MX,es;q=0.9" });
    if (!r.ok) return;
    const m = r.text.match(/Tasa de interés ordinaria fija anual desde\s*(\d{1,2}\.\d{1,2})%/i);
    const c = r.text.match(/Crédito Hipotecario Mifel Tipo de Vivienda[\s\S]{0,200}?Media 80% 15 años \S+\s*(\d{1,2}\.\d{1,2})%/i);
    const v = m ? num(m[1]) : null;
    const rows = [];
    if (validRate(v)) rows.push(row("Crédito Hipotecario Mifel (tasa fija desde)", "fixed", v, { cat: c && validCat(num(c[1])) ? num(c[1]) : undefined }));
    C.addLive("Banca Mifel", url, "http", rows);
  }));

  // FOVISSSTE (state housing fund for government workers; lends directly)
  jobs.push(safe(async () => {
    const url = "https://fovissste.gob.mx/credito/credito-tradicional-fovissste/";
    const r = await fetchHttp(url, { lang: "es-MX,es;q=0.9" });
    if (!r.ok) return;
    const m = r.text.match(/Tasa de interés fija en pesos del\s*(\d{1,2}(?:\.\d{1,2})?)%\s*al\s*(\d{1,2}(?:\.\d{1,2})?)%/i);
    const u = r.text.match(/Tasa de interés en Unidad de Medida y Actualización \(UMA\) del\s*(\d{1,2}(?:\.\d{1,2})?)%\s*al\s*(\d{1,2}(?:\.\d{1,2})?)%/i);
    const rows = [];
    if (m && validRate(num(m[1]))) rows.push(row("Crédito Mi FOVISSSTE en pesos (tasa fija desde)", "fixed", num(m[1]), { rateMax: num(m[2]), termYears: 30, maxLtv: 100 }));
    if (u && inRange(num(u[1]), 0.5, 10)) rows.push(row("Crédito Mi FOVISSSTE en UMA (tasa fija desde, saldo indexado a UMA)", "inflation-indexed", num(u[1]), { rateMax: num(u[2]), index: "UMA", termYears: 30, maxLtv: 100 }));
    C.addLive("FOVISSSTE", url, "http", rows);
  }));

  // Banregio official PDF leaflet
  jobs.push(safe(async () => {
    const url = "https://portalbanregio.s3.amazonaws.com/assets/naranja/img/FolletoInformativo_ADQUISICIONDEVIVIENDA.pdf";
    const bytes = await fetchPdfBytes(url);
    const text = (await pdfToText(bytes)).replace(/\s+/g, " ");
    const m = text.match(/tasa \S{0,2}ja anual desde\s*(\d{1,2}\.\d{1,2})%/i) || text.match(/desde\s*(\d{1,2}\.\d{1,2})%/i);
    const c = text.match(/CAT Promedio\s*(\d{1,2}\.\d{1,2})%/i);
    const v = m ? num(m[1]) : null;
    const rows = [];
    if (validRate(v)) rows.push(row("Adquisición de vivienda Banregio (tasa fija desde)", "fixed", v, { cat: c && validCat(num(c[1])) ? num(c[1]) : undefined, maxLtv: 90, pdfUrl: url }));
    C.addLive("Banregio", "https://www.banregio.com/", "pdf", rows.map(x => ({ ...x, url: "https://www.banregio.com/" })));
  }));

  await Promise.all(jobs);

  // ---------- Selective headless Chrome ----------
  if (!C.isLive("Banorte")) {
    await safe(async () => {
      const url = "https://www.banorte.com/Creditos-Hipotecarios/Adquisicion-de-Vivienda/Hipoteca-Fuerte";
      const r = await headlessPage(url, { locale: "es-MX" });
      if (!r.ok) return;
      const t = r.text.replace(/\s+/g, " ");
      const m = t.match(/TASA DE INTERÉS ORDINARIA ANUAL FIJA DESDE\s*(\d{1,2}\.\d{1,2})%/i);
      const c = t.match(/CAT PROMEDIO\s*(\d{1,2}\.\d{1,2})%/i);
      const v = m ? num(m[1]) : null;
      if (validRate(v)) C.addLive("Banorte", url, "headless", [row("Hipoteca Fuerte Banorte (tasa fija desde)", "fixed", v, { cat: c && validCat(num(c[1])) ? num(c[1]) : undefined })]);
    });
  }
  if (!C.isLive("Santander México")) {
    await safe(async () => {
      const url = "https://www.santander.com.mx/personas/creditos-hipotecarios/hipoteca-free.html";
      const r = await headlessPage(url, { locale: "es-MX" });
      if (!r.ok) return;
      const t = r.text.replace(/\s+/g, " ");
      const m = t.match(/Tasa de interés\d?\s*(\d{1,2}\.\d{1,2})%\.\s*CAT promedio sin IVA\s*(\d{1,2}\.\d{1,2})%/i) || t.match(/Tasa\s*(\d{1,2}\.\d{1,2})%/i);
      const v = m ? num(m[1]) : null;
      if (validRate(v)) C.addLive("Santander México", url, "headless", [row("Hipoteca Free Santander (tasa fija los primeros 3 años, luego baja por pago puntual)", "fixed", v, { cat: m[2] && validCat(num(m[2])) ? num(m[2]) : undefined, fixedYears: 3 })]);
    });
  }

  // ---------- Starter fallback ----------
  for (const [lender, url, items] of MX_STARTER) {
    C.addStarter(lender, url, items.map(([name, type, termYears, maxLtv, rate, cat]) => ({ name, type, termYears, maxLtv, rate, ...(cat ? { cat } : {}), fee: "consulte", feeNum: 0 })));
  }

  return C.finish("MX", "MXN");
}

if (import.meta.url === "file://" + process.argv[1]) {
  scrape().then(d => console.log(JSON.stringify(d, null, 2))).finally(() => closeSharedBrowser());
}
