// Brazil (BR) residential mortgage (financiamento imobiliário) rate scraper
// Plain HTTP: Banco do Brasil (lender page), Banco Central do Brasil monthly lender-level average rates (Olinda API)
// Selective headless Chrome: Itaú, Santander Brasil (lender pages block plain HTTP)
// BCB rows are the average rates actually contracted in the reference month, per institution (not advertised "from" rates).
import { fetchHttp, fetchJson, cleanHtml, num, inRange, makeCollector, safe } from "./_latam_common.mjs";
import { execFile } from "child_process";

// Plain HTTP via curl (BB blocks Node fetch with 403 but serves curl)
function curlText(url) {
  return new Promise((resolve) => {
    execFile("curl", ["-s", "-L", "-m", "25", "-A", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36", "-H", "Accept-Language: pt-BR,pt;q=0.9", url], { maxBuffer: 20 * 1024 * 1024 }, (err, stdout) => resolve(err ? "" : String(stdout)));
  });
}
import { headlessPage, closeSharedBrowser } from "./_latam_browser.mjs";

const BCB_URL = "https://olinda.bcb.gov.br/olinda/servico/taxaJuros/versao/v2/odata/TaxasJurosMensalPorMes";
const valid = (v) => inRange(v, 3, 25);

// BCB institution name -> display name + official lender page
const BR_LENDERS = [
  ["CAIXA ECONOMICA FEDERAL", "Caixa Econômica Federal", "https://www.caixa.gov.br/voce/habitacao/Paginas/default.aspx"],
  ["BCO DO BRASIL S.A.", "Banco do Brasil", "https://www.bb.com.br/site/pra-voce/financiamentos/financiamento-imobiliario/"],
  ["ITAÚ UNIBANCO S.A.", "Itaú", "https://www.itau.com.br/emprestimos-financiamentos/credito-imobiliario/"],
  ["BCO BRADESCO S.A.", "Bradesco", "https://banco.bradesco/html/classic/produtos-servicos/emprestimo-e-financiamento/imoveis/index.shtm"],
  ["BCO SANTANDER (BRASIL) S.A.", "Santander Brasil", "https://www.santander.com.br/hotsite/credito-financiamento-imobiliario"],
  ["BANCO INTER", "Banco Inter", "https://inter.co/credito-imobiliario/"],
  ["BANCO COOPERATIVO SICREDI", "Sicredi", "https://www.sicredi.com.br/site/credito/para-voce/credito-imobiliario/"],
  ["BANCO SICOOB S.A.", "Sicoob", "https://www.sicoob.com.br/web/sicoob/credito-imobiliario"],
  ["BCO DO ESTADO DO RS S.A.", "Banrisul", "https://www.banrisul.com.br/bob/site/link/condicoes-imobiliario.html"],
  ["BCO BANESTES S.A.", "Banestes", "https://www.banestes.com.br/credito/credito-imobiliario.html"],
  ["APE POUPEX", "Poupex", "https://www.poupex.com.br/credito-imobiliario/"],
  ["BCO DO EST. DE SE S.A.", "Banese", "https://www.banese.com.br/"],
  ["BCO DO EST. DO PA S.A.", "Banpará", "https://www.banpara.b.br/"],
  ["BCO XP S.A.", "Banco XP", "https://www.xpi.com.br/"],
  ["BRB - BCO DE BRASILIA S.A.", "BRB Banco de Brasília", "https://www.brb.com.br/"],
  ["BCO DAYCOVAL S.A", "Banco Daycoval", "https://www.daycoval.com.br/"],
];

const BR_STARTER = [
  ["Caixa Econômica Federal", "https://www.caixa.gov.br/voce/habitacao/Paginas/default.aspx", [["Financiamento imobiliário SBPE (TR) - indicativo", "variable", 35, 80, 11.5]]],
  ["Bradesco", "https://banco.bradesco/html/classic/produtos-servicos/emprestimo-e-financiamento/imoveis/index.shtm", [["Crédito imobiliário residencial (TR) - indicativo", "variable", 35, 80, 12.5]]],
];

function modalityInfo(m) {
  const regulated = /taxas reguladas/i.test(m);
  let type = "variable", index = "TR", label = "TR";
  if (/Prefixado/i.test(m)) { type = "fixed"; index = "Prefixado"; label = "prefixado"; }
  else if (/IPCA/i.test(m)) { type = "inflation-indexed"; index = "IPCA"; label = "IPCA + spread"; }
  return { regulated, type, index, label };
}

async function bcbMonth(anoMes) {
  const url = BCB_URL + "?" + new URLSearchParams({ "$format": "json", "$filter": "anoMes eq '" + anoMes + "'", "$top": "5000" }).toString().replace(/\+/g, "%20");
  const r = await fetchJson(url, { timeoutMs: 60000 });
  if (!r.ok || !r.data || !Array.isArray(r.data.value)) return [];
  return r.data.value.filter(x => /imobili/i.test(x.Modalidade || ""));
}

async function bcbLatest() {
  const now = new Date();
  for (let back = 1; back <= 4; back++) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1));
    const key = d.toISOString().slice(0, 7);
    const rows = await bcbMonth(key);
    if (rows.length) return { key, rows };
  }
  return { key: null, rows: [] };
}

export async function scrape() {
  const C = makeCollector();

  // 1. Banco do Brasil advertised rates. Node fetch gets 403 from BB, so plain curl first, then headless Chrome.
  const bbUrl = "https://www.bb.com.br/site/pra-voce/financiamentos/financiamento-imobiliario/";
  await safe(async () => {
    let raw = await curlText(bbUrl);
    let method = "http";
    if (!/Taxa de juros/i.test(raw)) {
      const h = await headlessPage(bbUrl, { locale: "pt-BR" });
      raw = h && h.ok ? h.html : "";
      method = "headless";
    }
    if (!raw) return;
    const t = cleanHtml(raw);
    const rows = [];
    const rules = [
      [/renda bruta familiar até R\$ 9\.600,00[\s\S]{0,200}?taxa de juros a partir de\s*(\d{1,2}(?:,\d{1,2})?)%\s*a\.a\./i, "Financiamento imobiliário Minha Casa Minha Vida (subsidiado)", 90],
      [/titular de conta vinculada do FGTS[\s\S]{0,200}?Taxa de juros efetiva de\s*(\d{1,2}(?:,\d{1,2})?)%\s*a\.a\./i, "Financiamento imobiliário Pró-Cotista (FGTS)", 80],
      [/sem limite de renda e com possibilidade de uso de FGTS\.\s*Taxa de juros efetiva a partir de\s*(\d{1,2}(?:,\d{1,2})?)%\s*a\.a\./i, "Financiamento imobiliário SFH", 80],
      [/Valor máximo financiado de R\$ 5 milhões[\s\S]{0,200}?Taxa de juros efetiva a partir de\s*(\d{1,2}(?:,\d{1,2})?)%\s*a\.a\./i, "Financiamento imobiliário SBPE (SFI)", 70],
      [/renda bruta familiar até R\$ 13\.000,00[\s\S]{0,200}?Taxa de juros de\s*(\d{1,2}(?:,\d{1,2})?)%\s*a\.a\./i, "Financiamento imobiliário Classe Média", 80],
    ];
    for (const [re, name, maxLtv] of rules) {
      const m = t.match(re);
      const v = m ? num(m[1]) : null;
      if (valid(v)) rows.push({ name: name + " (taxa anunciada)", type: "variable", index: "TR", termYears: 35, maxLtv, rate: v, rateBasis: "advertised", fee: "consulte", feeNum: 0 });
    }
    C.addLive("Banco do Brasil", bbUrl, method, rows);
  });

  // 2. Itaú and Santander Brasil via headless Chrome (plain HTTP returns 403)
  const itauUrl = "https://www.itau.com.br/emprestimos-financiamentos/credito-imobiliario/";
  const santUrl = "https://www.santander.com.br/hotsite/credito-financiamento-imobiliario";
  const [itau, sant] = await Promise.all([
    safe(() => headlessPage(itauUrl, { locale: "pt-BR" })),
    safe(() => headlessPage(santUrl, { locale: "pt-BR" })),
  ]);
  if (itau && itau.ok) {
    const m = itau.text.match(/Taxa para correntistas a partir de\s*(\d{1,2},\d{1,2})%\s*a\.a\.\s*\+\s*TR/i) || itau.text.match(/a partir de\s*(\d{1,2},\d{1,2})%\s*a\.a\.\s*\+\s*TR/i);
    const v = m ? num(m[1]) : null;
    if (valid(v)) C.addLive("Itaú", itauUrl, "headless", [{ name: "Crédito imobiliário (taxa fixa + TR), correntistas a partir de", type: "variable", index: "TR", termYears: 35, maxLtv: 80, rate: v, rateBasis: "advertised", fee: "consulte", feeNum: 0 }]);
  }
  if (sant && sant.ok) {
    const src = sant.html || sant.text;
    const m = src.match(/taxa de juros do cr[ée]dito imobili[áa]rio Santander [ée] a partir de\s*(\d{1,2},\d{1,2})%\s*ao ano\s*\+\s*TR/i);
    const v = m ? num(m[1]) : null;
    if (valid(v)) C.addLive("Santander Brasil", santUrl, "headless", [{ name: "Crédito imobiliário (taxa fixa + TR) a partir de", type: "variable", index: "TR", termYears: 35, maxLtv: 80, rate: v, rateBasis: "advertised", fee: "consulte", feeNum: 0 }]);
  }

  // 3. Banco Central do Brasil monthly lender-level averages (plain API) for lenders not live from their own page
  const bcb = await safe(bcbLatest) || { key: null, rows: [] };
  // Lenders absent from the latest BCB month: look back up to 3 more months
  const older = [];
  if (bcb.key) {
    const [y, m] = bcb.key.split("-").map(Number);
    for (let back = 1; back <= 3; back++) {
      const d = new Date(Date.UTC(y, m - 1 - back, 1));
      const key = d.toISOString().slice(0, 7);
      older.push({ key, rows: await safe(() => bcbMonth(key)) || [] });
    }
  }
  for (const [bcbName, lender, url] of BR_LENDERS) {
    if (C.isLive(lender)) continue;
    let src = bcb;
    if (!bcb.rows.some(x => x.InstituicaoFinanceira === bcbName)) {
      const prev = older.find(o => o.rows.some(x => x.InstituicaoFinanceira === bcbName));
      if (prev) src = prev;
    }
    const rows = [];
    for (const x of src.rows.filter(x => x.InstituicaoFinanceira === bcbName)) {
      const v = Number(x.TaxaJurosAoAno);
      if (!valid(v)) continue;
      const mi = modalityInfo(x.Modalidade);
      rows.push({
        name: "Média BCB " + (mi.regulated ? "taxas reguladas (SFH/poupança)" : "taxas de mercado") + " - " + mi.label + " (" + src.key + ")",
        type: mi.type, index: mi.index, termYears: 35, maxLtv: 80,
        rate: Number(v.toFixed(2)), rateBasis: "BCB average contracted rate, % a.a." + (mi.index === "Prefixado" ? "" : " excl. " + mi.index + " correction"),
        referenceMonth: src.key, dataSource: BCB_URL, fee: "consulte", feeNum: 0,
      });
    }
    C.addLive(lender, url, "http", rows);
  }

  // 4. Starter fallback
  for (const [lender, url, items] of BR_STARTER) {
    C.addStarter(lender, url, items.map(([name, type, termYears, maxLtv, rate]) => ({ name, type, termYears, maxLtv, rate, fee: "consulte", feeNum: 0 })));
  }
  for (const [, lender, url] of BR_LENDERS) {
    C.addStarter(lender, url, [{ name: "Financiamento imobiliário - indicativo", type: "variable", index: "TR", termYears: 35, maxLtv: 80, rate: 12.0, fee: "consulte", feeNum: 0 }]);
  }

  return C.finish("BR", "BRL");
}

if (import.meta.url === "file://" + process.argv[1]) {
  scrape().then(d => console.log(JSON.stringify(d, null, 2))).finally(() => closeSharedBrowser());
}
