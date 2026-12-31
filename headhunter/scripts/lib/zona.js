// Dentro o fuori dalla zona di ricerca? true, false, oppure null quando il luogo non si riconosce: in quel caso l'annuncio resta, da verificare.
const { normale } = require("./comune");
const { ALTRI_NOMI, LIBERO, PEZZI, estero, misuratore, nudo: nomeNudo } = require("./luoghi");

const CANTONI = Object.fromEntries(Object.entries({
  ZH: "zurich|zurigo|zuerich", BE: "bern|berna|berne", LU: "luzern|lucerna|lucerne", UR: "uri", SZ: "schwyz|svitto", OW: "obwalden|obvaldo|obwald", NW: "nidwalden|nidvaldo|nidwald", GL: "glarus|glarona|glaris", ZG: "zug|zugo|zoug", FR: "fribourg|friburgo|freiburg",
  SO: "solothurn|soletta|soleure", BS: "basel stadt|basilea citta|bale ville", BL: "basel landschaft|baselland|basilea campagna|bale campagne", SH: "schaffhausen|sciaffusa|schaffhouse", AR: "appenzell ausserrhoden|appenzello esterno", AI: "appenzell innerrhoden|appenzello interno",
  SG: "st gallen|san gallo|saint gall|sankt gallen", GR: "graubunden|grigioni|grisons|graubuenden", AG: "aargau|argovia|argovie", TG: "thurgau|turgovia|thurgovie", TI: "ticino|tessin", VD: "vaud|waadt", VS: "valais|wallis|vallese", NE: "neuchatel|neuenburg", GE: "geneve|ginevra|genf|geneva", JU: "jura|giura",
}).flatMap(([k, v]) => v.split("|").map((n) => [n, k])));
// Nomi che indicano solo il cantone e mai una città: scriverne uno nei luoghi vuol dire "tutto il cantone"
const SOLO_CANTONE = Object.fromEntries(Object.entries(CANTONI).filter(([, k]) => ["TI", "UR", "OW", "NW", "BL", "GR", "AG", "TG", "VD", "VS", "JU"].includes(k)));
// Le grandi regioni: se nessuno dei loro cantoni è nella zona, l'annuncio è fuori
const REGIONI = Object.fromEntries(Object.entries({
  "LU UR SZ OW NW ZG": "zentralschweiz|innerschweiz|svizzera centrale|suisse centrale", "SG TG AR AI GL SH GR": "ostschweiz|svizzera orientale|suisse orientale", "GE VD VS NE FR JU": "romandie|westschweiz|svizzera romanda|romandia|suisse romande",
  "BS BL AG SO": "nordwestschweiz|svizzera nordoccidentale", "BE SO FR NE JU AG": "mittelland|espace mittelland", "BE FR": "seeland",
  "ZH BE LU UR SZ OW NW GL ZG FR SO BS BL SH AR AI SG GR AG TG VS": "deutschschweiz|svizzera tedesca|suisse alemanique", VD: "nord vaudois|la cote|gros de vaud|vallee de joux|lavaux|riviera vaudoise", JU: "franches montagnes|ajoie", ZH: "zurcher oberland|zurcher unterland|zurcher weinland",
  SG: "sarganserland|rheintal|toggenburg|linthgebiet|furstenland", BE: "oberaargau|emmental|berner oberland", AG: "fricktal|freiamt", VS: "oberwallis|bas valais|valais central", SO: "gau|thal gau",
}).flatMap(([k, v]) => v.split("|").map((n) => [n, k.split(" ")])));
const LIECHTENSTEIN = /\bFL$|liechtenstein|^(?:vaduz|schaan|triesen|triesenberg|balzers|eschen|mauren|ruggell|gamprin|schellenberg|planken)$/i;
const SIGLA = /(?:^|[\s(/,·|])(ZH|BE|LU|UR|SZ|OW|NW|GL|ZG|FR|SO|BS|BL|SH|AR|AI|SG|GR|AG|TG|TI|VD|VS|NE|GE|JU)(?=$|[\s),/·|])/g;

// Un posto adatto appena oltre il limite non si butta in silenzio: decide la persona. Il margine è un quinto del limite, almeno 10 minuti
function zona(filtri, distanze, comuniCensiti = []) {
  const limite = distanze?.minuti || 45, margine = filtri.margine_minuti ?? Math.max(10, Math.round(limite * 0.2)), misura = misuratore(distanze), raggio = distanze?.km ? new Set(distanze.cap_nel_raggio) : null, luoghi = distanze?.luoghi || {}, omonimi = distanze?.omonimi || {};
  const scelti = new Set([...(filtri.luoghi || []), ...(raggio ? [] : comuniCensiti)].map((c) => normale(String(c).replace(/\s*\(.*$/, ""))).filter((c) => c.length > 2));
  for (const [altro, vero] of Object.entries(ALTRI_NOMI)) if (scelti.has(vero) || scelti.has(altro)) scelti.add(altro).add(vero);
  const nominato = (t) => { const n = ` ${normale(t)} `; for (const c of scelti) if (n.includes(` ${c} `)) return true; return false; };
  const comuni = distanze?.comuni || [], nudo = (c) => normale(c.nome.replace(/\s*\(.*$/, "")), quiVicino = new Set(comuni.filter((c) => c.minuti <= limite).map(nudo));
  // Chi scrive un cantone intero ("Ticino") sceglie tutti i suoi comuni, anche quelli oltre i minuti
  const perIntero = new Set((filtri.luoghi || []).map((n) => SOLO_CANTONE[normale(n)]).filter(Boolean));
  for (const c of comuni) if (perIntero.has(c.cantone)) scelti.add(nudo(c));
  // Un nome scelto può esistere in più cantoni (Buchs, Wald): se uno è vicino, gli omonimi lontani non contano
  const vicino = (c) => (scelti.has(nudo(c)) && (c.minuti <= limite || !quiVicino.has(nudo(c)))) || (!raggio && c.minuti <= limite);
  const cantoni = [...new Set([...(filtri.cantoni || []), ...comuni.filter(vicino).map((c) => c.cantone)])];
  // Si cerca anche nei cantoni che la zona sfiora, altrimenti i posti appena oltre il limite non arrivano mai
  const poco = raggio ? { cap: new Set((distanze.poco_oltre?.cap || []).map(String)), nomi: new Set((distanze.poco_oltre?.comuni || []).map(normale)) } : null;
  const sfiora = (c) => (poco ? poco.nomi.has(nudo(c)) : c.minuti > limite && c.minuti <= limite + margine);
  const cerca = [...new Set([...cantoni, ...comuni.filter(sfiora).map((c) => c.cantone)])];
  // Cantoni che stanno per intero nella zona: scelti per nome, o con quasi tutti i comuni vicini
  const interi = new Set([...(filtri.cantoni || []), ...perIntero]);
  for (const k of cantoni) { const suoi = comuni.filter((c) => c.cantone === k); if (suoi.length && suoi.filter(vicino).length >= suoi.length * 0.9) interi.add(k); }

  const delLuogo = (n) => { // un nome scritto nella pagina: in zona, fuori o non è un luogo
    if (scelti.has(n) || scelti.has(ALTRI_NOMI[n])) return true;
    const m = Object.hasOwn(luoghi, n) ? luoghi[n] : Object.hasOwn(luoghi, ALTRI_NOMI[n] || "") ? luoghi[ALTRI_NOMI[n]] : null;
    if (m !== null) return !raggio && m <= limite;
    return (CANTONI[n] && !cantoni.includes(CANTONI[n])) || (REGIONI[n] && !REGIONI[n].some((k) => cantoni.includes(k))) ? false : null;
  };
  // Nel testo contano solo i nomi con la maiuscola e lunghi abbastanza da non essere parole comuni. Uno solo in zona basta a tenere l'annuncio
  const nelTesto = (t, giudica = delLuogo) => {
    const voti = [], parole = String(t || "").match(/[\p{L}'’.-]+/gu) || [];
    for (let i = 0; i < parole.length; i++) for (let k = 3; k; k--) {
      const p = parole.slice(i, i + k), n = normale(p.join(" "));
      if (p.length < k || !/^\p{Lu}/u.test(p[0]) || (n.length < 5 && !ALTRI_NOMI[n] && !Object.values(ALTRI_NOMI).includes(n) && !CANTONI[n])) continue;
      const v = giudica(n); if (v !== null) { voti.push(v); break; }
    }
    if (giudica !== delLuogo) return voti.length ? Math.min(...voti) : null;
    for (const [, s] of String(t || "").matchAll(SIGLA)) if (!cantoni.includes(s)) voti.push(false);
    return voti.includes(true) ? true : voti.includes(false) ? false : null;
  };
  // "Reinach" sta in Argovia e a Basilea: se sono tutti lontani il posto è lontano, se uno solo è vicino resta da verificare
  const daOmonimi = (luogo) => {
    const voti = String(luogo).split(PEZZI).map(nomeNudo).filter((n) => Object.hasOwn(omonimi, n)).map((n) => omonimi[n].every((c) => (raggio ? !raggio.has(String(c)) : distanze.cap?.[c] > limite)));
    return voti.length && voti.every(Boolean) ? false : null;
  };
  const dentro = ({ luogo, cap, attorno, dopo }) => {
    if (/^94(?:8[5-9]|9\d)$/.test(cap || "") || LIECHTENSTEIN.test((luogo || "").trim())) return nominato(luogo || ""); // il Liechtenstein usa i codici postali svizzeri ma non è nell'elenco
    if (cap && distanze?.cap && Object.hasOwn(distanze.cap, cap)) { if (raggio) return raggio.has(String(cap)); if (distanze.cap[cap] <= limite) return true; }
    if (luogo && nominato(luogo)) return true;
    const m = misura ? misura(luogo, cap) : null;
    if (m !== null) return !raggio && m <= limite;
    if (luogo && LIBERO.test(luogo)) return null; // "Zurigo o da remoto": lo decide chi legge
    if (luogo && estero(luogo)) return false;
    if (luogo) return daOmonimi(luogo) ?? nelTesto(luogo) ?? (/\p{L}-\p{L}/u.test(luogo) ? nelTesto(luogo.replace(/-/g, " ")) : null);
    return nelTesto(dopo) ?? (nelTesto(attorno) === true ? true : null);
  };
  // Quanti minuti, se è fuori ma di poco; altrimenti null
  const minutiPoco = (m, nome, c) => (poco ? (poco.cap.has(String(c)) || poco.nomi.has(nome) || poco.nomi.has(ALTRI_NOMI[nome]) ? m ?? limite : null) : m !== null && m > limite && m <= limite + margine ? m : null);
  const oltre = ({ luogo, cap, dopo }) => {
    if (luogo || cap) return minutiPoco(misura ? misura(luogo, cap) : null, normale(luogo || ""), cap);
    return nelTesto(dopo, (n) => minutiPoco(Object.hasOwn(luoghi, n) ? luoghi[n] : null, n));
  };
  return { cantoni: cerca, dentro, interi, limite, oltre };
}
module.exports = zona;
