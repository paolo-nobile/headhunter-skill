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
    const trovati = testo.split(/[,;/()|+]|\s[-–—]\s|\s(?:e|o|ed|oppure|und|oder|et|ou|and|or)\s/i).map((p) => {
      const c = /^\s*(?:CH-)?([1-9]\d{3})\s*(.*)$/.exec(p);
      return c ? (Object.hasOwn(cap, c[1]) ? cap[c[1]] : cerca(c[2], luoghi)) : cerca(p, luoghi);
    }).filter((m) => m !== null);
    return trovati.length ? Math.min(...trovati) : null;
  };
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
  return { cap, luoghi, comuni: comuni.sort((x, y) => x.minuti - y.minuti || x.nome.localeCompare(y.nome)) };
}

// Come si scrive accanto al luogo: "Lugano (meno di 5 min)"
const conMinuti = (luogo, m) => (Number.isFinite(m) ? `${luogo} (${m < 5 ? "meno di 5" : m} min)` : luogo);

module.exports = { ALTRI_NOMI, conMinuti, misuratore, tabelle };
