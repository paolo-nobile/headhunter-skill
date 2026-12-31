// Dal nome di un luogo ai minuti di viaggio, con le tabelle che distanze.js scrive in distanze.json.
// Regola: se il luogo non si riconosce con certezza la risposta è null, e chi legge lo mostra sempre. Un posto non si nasconde per un dato mancante.
const { normale } = require("./comune");

// Come si chiamano le città nelle altre lingue del paese; a destra il nome ufficiale
const ALTRI_NOMI = Object.fromEntries(Object.entries({
  bern: "berna berne", zurich: "zurigo zuerich", geneve: "ginevra genf geneva", luzern: "lucerna lucerne", basel: "basilea bale", fribourg: "friburgo freiburg", solothurn: "soletta soleure",
  "biel bienne": "biel bienne", chur: "coira coire", "st gallen": "san_gallo sankt_gallen saint_gall", lausanne: "losanna", schaffhausen: "sciaffusa schaffhouse", zug: "zugo zoug", schwyz: "svitto",
  neuchatel: "neuenburg", sion: "sitten", sierre: "siders", glarus: "glarona glaris", murten: "morat", delemont: "delsberg", "brig glis": "brig briga brigue", visp: "viege", martigny: "martinach", thun: "thoune", burgdorf: "berthoud",
  "st moritz": "san_moritz saint_moritz sankt_moritz", "yverdon les bains": "yverdon", "la chaux de fonds": "chaux_de_fonds",
}).flatMap(([vero, altri]) => altri.split(" ").map((x) => [x.replace(/_/g, " "), vero])));

const LIBERO = /\b(?:remot[oei]|home ?office|telelavoro|smart ?working|t[eé]l[eé]travail|da concordare|nach vereinbarung|[aà] convenir)\b/i;
const PRIMA = /^(?:citta di|comune di|stadt|ville de|commune de|gemeinde|regione di|region|regione|raum|grossraum|zona di|zona|centro|vicino a) /;
const CANTONE = / (?:zh|be|lu|ur|sz|ow|nw|gl|zg|fr|so|bs|bl|sh|ar|ai|sg|gr|ag|tg|ti|vd|vs|ne|ge|ju)$/;

const nudo = (nome) => normale(String(nome).replace(/\s*\(.*$/, "")).replace(PRIMA, "").replace(CANTONE, "");
const PEZZI = /[,;/()|+>]|\s[-–—]\s|\s(?:e|o|ed|oppure|und|oder|et|ou|and|or)\s/i;

function cerca(testo, luoghi) {
  const n = normale(testo);
  for (const x of [n, n.replace(PRIMA, ""), n.replace(PRIMA, "").replace(CANTONE, "")]) for (const y of [x, ALTRI_NOMI[x]]) if (y && Object.hasOwn(luoghi, y)) return luoghi[y];
  return null;
}

// minuti("Lugano o Zurigo") -> i minuti del posto più vicino; minuti("", "6900") -> dal codice postale
function misuratore(distanze) {
  if (!distanze || !distanze.luoghi) return null;
  const { luoghi, cap = {} } = distanze;
  return (luogo, codice) => {
    if (codice && Object.hasOwn(cap, codice)) return cap[codice];
    const testo = String(luogo || "");
    if (!testo.trim() || LIBERO.test(testo)) return null;
    const intero = cerca(testo, luoghi);
    if (intero !== null) return intero;
    const trovati = testo.split(PEZZI).map((p) => {
      const c = /^\s*(?:CH-)?([1-9]\d{3})\s*(.*)$/.exec(p);
      return c ? (Object.hasOwn(cap, c[1]) ? cap[c[1]] : cerca(c[2], luoghi)) : cerca(p, luoghi);
    }).filter((m) => m !== null);
    return trovati.length ? Math.min(...trovati) : null;
  };
}

// "Uppsala, se", "Milano, Lombardia, Italy": un paese scritto chiaro. Le sigle maiuscole dei cantoni (BE, GE, SG...) non sono paesi
const SIGLE_CH = new Set("ZH BE LU UR SZ OW NW GL ZG FR SO BS BL SH AR AI SG GR AG TG TI VD VS NE GE JU".split(" "));
const PAESI = (() => {
  const per = new Map(), lingue = ["en", "it", "de", "fr"].map((l) => new Intl.DisplayNames([l], { type: "region", fallback: "none" }));
  for (let i = 0; i < 676; i++) { const s = String.fromCharCode(65 + Math.floor(i / 26), 65 + (i % 26)); for (const l of lingue) { const n = l.of(s); if (n) per.set(normale(n), s); } }
  for (const [n, s] of [["usa", "US"], ["uk", "GB"], ["england", "GB"], ["scotland", "GB"], ["czech republic", "CZ"], ["turkey", "TR"], ["kosovo", "XK"]]) per.set(n, s);
  return per;
})();
const TRE = Object.fromEntries("CHE:CH LIE:LI USA:US CAN:CA MEX:MX BRA:BR GBR:GB IRL:IE DEU:DE FRA:FR ITA:IT ESP:ES PRT:PT BEL:BE NLD:NL LUX:LU AUT:AT POL:PL CZE:CZ SVK:SK HUN:HU ROU:RO BGR:BG GRC:GR SWE:SE NOR:NO DNK:DK FIN:FI TUR:TR ARE:AE SAU:SA ISR:IL IND:IN BGD:BD VNM:VN THA:TH MYS:MY SGP:SG IDN:ID PHL:PH CHN:CN HKG:HK TWN:TW JPN:JP KOR:KR AUS:AU NZL:NZ ZAF:ZA".split(" ").map((x) => x.split(":")));
function paese(pezzo) {
  const p = String(pezzo).trim();
  if (/^[a-z]{2}$/.test(p) || (/^[A-Z]{2}$/.test(p) && !SIGLE_CH.has(p))) return [...PAESI.values()].includes(p.toUpperCase()) ? p.toUpperCase() : null;
  return TRE[p] || PAESI.get(normale(p)) || null;
}
// Vero solo se almeno un paese è scritto e nessuno è la Svizzera o il Liechtenstein
const estero = (luogo) => { const v = String(luogo || "").split(PEZZI).map(paese).filter(Boolean); return v.length > 0 && !v.some((s) => s === "CH" || s === "LI"); };

// Alcuni siti scrivono il posto solo nell'indirizzo: /jobs/<titolo>_<luogo>_<codice>/. Vale solo un pezzo intero che è il nome di una località
function dalLink(link, distanze) {
  let via; try { via = decodeURIComponent(new URL(link).pathname); } catch { return ""; }
  const { luoghi = {}, omonimi = {} } = distanze || {}, noto = (n) => n.length > 3 && [n, ALTRI_NOMI[n]].some((x) => x && (Object.hasOwn(luoghi, x) || Object.hasOwn(omonimi, x)));
  const p = via.split(/[/_]/).map((x) => x.replace(/[-+]/g, " ").trim()).filter((x) => noto(normale(x)));
  return p.length ? p[p.length - 1].replace(/(^|\s)\p{L}/gu, (x) => x.toUpperCase()) : "";
}

// Dalle località ufficiali, ognuna con i suoi minuti, alle tabelle per codice postale, nome e comune.
function tabelle(localita) {
  const mediana = (v) => [...v].sort((x, y) => x - y)[Math.floor((v.length - 1) / 2)], per = (chiave) => localita.reduce((m, l) => { const k = chiave(l); return m.set(k, [...(m.get(k) || []), l]); }, new Map());
  const minuti = (v) => mediana(v.map((l) => l.minuti)), cap = {}, luoghi = {}, comuni = [];
  for (const [k, v] of per((l) => l.cap)) cap[k] = minuti(v);
  // Due località con lo stesso nome in posti diversi: senza altri indizi non si può scegliere, quindi il nome non entra
  for (const [k, v] of per((l) => normale(l.nome))) { const m = v.map((l) => l.minuti); if (Math.max(...m) - Math.min(...m) <= 15) luoghi[k] = minuti(v); }
  for (const v of per((l) => l.cantone + "|" + l.comune).values()) {
    const { comune, cantone } = v[0], centro = v.filter((l) => normale(l.nome) === normale(comune)), m = minuti(centro.length ? centro : v);
    comuni.push({ nome: comune, cantone, minuti: m });
    luoghi[normale(comune)] = m;
  }
  // I nomi che restano fuori, con tutti i codici postali possibili: se sono tutti lontani, il posto è lontano comunque
  const omonimi = {};
  for (const l of localita) for (const n of new Set([nudo(l.nome), nudo(l.comune)])) if (n && !Object.hasOwn(luoghi, n)) (omonimi[n] = omonimi[n] || new Set()).add(l.cap);
  for (const n of Object.keys(omonimi)) omonimi[n] = [...omonimi[n]];
  return { cap, luoghi, omonimi, comuni: comuni.sort((x, y) => x.minuti - y.minuti || x.nome.localeCompare(y.nome)) };
}

// Come si scrive accanto al luogo: "Lugano (meno di 5 min)"
const conMinuti = (luogo, m) => (Number.isFinite(m) ? `${luogo} (${m < 5 ? "meno di 5" : m} min)` : luogo);

module.exports = { ALTRI_NOMI, LIBERO, PEZZI, conMinuti, dalLink, estero, misuratore, nudo, tabelle };
