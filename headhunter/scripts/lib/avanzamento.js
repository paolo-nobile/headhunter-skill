// A che punto è la ricerca, e che cosa manca perché si possa dire finita. Un posto solo per il conto: lo usano ricerca.js e il cruscotto.
// copertura.json e trovati.json li scrive solo la lettura automatica; esiti.json solo i comandi di chi guarda gli annunci. Così si lavora insieme senza cancellarsi.
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { leggiJson, normale, scriviJson } = require("./comune");
const { giaInviata, leggiRegistro } = require("./registro");

const POCHE = 4; // sotto questo numero di famiglie di ruoli la ricerca guarda una strada sola
const NOMI_PORTALI = /^(?:jobup|jobs ch|jobscout24|jobcloud|jobagent|indeed)$/;
const titoloNudo = (t) => normale(String(t || "").replace(/\d{1,3}\s*(?:-|–|bis|a|to)?\s*\d{0,3}\s*%/g, " ").replace(/\((?:[a-z]{1,2}[\/|, *]*){1,4}\)|\b[mfwhd](?:\/[mfwhdx]){1,3}\b/gi, " "));
const aziendaNuda = (a) => { const n = normale(a).replace(/\b(?:sa|ag|sagl|gmbh|ltd|sarl|srl|spa|schweiz|suisse|svizzera|switzerland)\b/g, " ").replace(/\s+/g, " ").trim(); return NOMI_PORTALI.test(n) ? "" : n; };
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
const gemello = (a) => a.gemello || (/job(?:s|up|scout24)\.ch/.test(a.link || "") && UUID.exec(a.link)?.[0].toLowerCase()) || "";
const coppia = (a) => (aziendaNuda(a.azienda) ? `${titoloNudo(a.titolo)}|${aziendaNuda(a.azienda)}` : "");
const pulito = (u) => String(u || "").replace(/^https?:\/\/(?:www\.)?|[?#].*$|\/$/g, "").toLowerCase();
// Due annunci sono lo stesso se coincide una di queste chiavi. Il link conta con i suoi parametri: spesso il numero dell'annuncio sta lì
const chiavi = (x) => [gemello(x) && "g" + gemello(x), coppia(x) && "c" + coppia(x), x.link && "l" + pulito(x.link) + (/[?#]/.exec(x.link) ? x.link.replace(/^[^?#]*/, "") : "")].filter(Boolean);
const codice = (s) => parseInt(crypto.createHash("sha1").update(s).digest("hex").slice(0, 10), 16).toString(36).padStart(8, "0");
// Le parole lunghe valgono anche come inizio ("elettricist"), quelle corte e queste solo intere: "intern" non è "internazionale", "store" non è "storen"
const INTERE = new Set(["intern", "sales", "store", "advisor"]);
const contiene = (testo, parole) => parole.some((p) => ` ${testo} `.includes(p.length <= 4 || INTERE.has(p) ? ` ${p} ` : ` ${p}`));

const famiglie = (f) => (f.famiglie || []).filter((x) => x && x.nome && (x.cerca || []).length);
// Una parola per famiglia a giro, due per la strada principale: se la lettura si ferma prima, ogni strada ha avuto la sua parte
const paroleCerca = (f) => { const l = famiglie(f).map((x) => { const q = x.cerca.map((s) => String(s).trim()).filter(Boolean); return normale(x.peso) === "principale" ? Array.from({ length: Math.ceil(q.length / 2) }, (_, i) => q.slice(i * 2, i * 2 + 2)) : q.map((s) => [s]); }); return [...new Set(Array.from({ length: Math.max(0, ...l.map((x) => x.length)) }, (_, i) => l.map((x) => x[i] || [])).flat(2))]; };
const paroleTitolo = (f) => [...new Set([...(f.parole_ruolo || []), ...famiglie(f).flatMap((x) => [...(x.titoli || []), ...x.cerca])].map(normale).filter(Boolean))];

function carica(dati) {
  const lista = (n) => { const x = leggiJson(path.join(dati, n + ".json"), []); return Array.isArray(x) ? x : x[n] || []; };
  return {
    filtri: leggiJson(path.join(dati, "ricerca.json"), {}), copertura: leggiJson(path.join(dati, "copertura.json"), null),
    trovati: leggiJson(path.join(dati, "trovati.json"), {}), esiti: { annunci: {}, aperti: {}, aggiunti: {}, ...leggiJson(path.join(dati, "esiti.json"), {}) }, valutati: lista("annunci"),
    registro: leggiRegistro(path.join(dati, "..")),
  };
}

// Ogni annuncio trovato con il suo stato: valutato (sta in annunci.json), lasciato (con il motivo), escluso da una parola, oppure ancora da guardare
function classifica({ filtri, trovati, esiti, valutati, registro = [] }) {
  const ruoli = paroleTitolo(filtri), escluse = (filtri.parole_escluse || []).map(normale).filter(Boolean);
  const per = new Map();
  for (const v of valutati) for (const k of chiavi(v)) per.set(k, v);
  return Object.entries({ ...trovati, ...esiti.aggiunti }).map(([id, a]) => {
    const t = titoloNudo(a.titolo), inLinea = contiene(t, ruoli), v = chiavi(a).map((k) => per.get(k)).find(Boolean), via = !inLinea && escluse.find((p) => contiene(t, [p]));
    const inviata = v || esiti.annunci[id] ? null : giaInviata(a, registro);
    return { id, ...a, inLinea, ...(inviata && !inviata.certa ? { simile: `${inviata.posto}, ${inviata.stato}` } : {}), ...(v ? { stato: "valutato", v } : inviata?.certa ? { stato: "lasciato", perche: `candidatura già ${inviata.stato}` } : esiti.annunci[id] ? { stato: "lasciato", perche: esiti.annunci[id] } : via ? { stato: "escluso", perche: `parola esclusa: ${via}` } : { stato: "da guardare" }) };
  });
}
// Quelli che nessuno ha ancora guardato, dal più vicino ai ruoli cercati
function coda(tutto) {
  const l = classifica(tutto), n = (s) => l.filter((x) => x.stato === s).length;
  const da = l.filter((x) => x.stato === "da guardare").sort((x, y) => y.inLinea - x.inLinea || (y.parole || []).length - (x.parole || []).length || String(y.data || "").localeCompare(x.data || ""));
  return { da, totale: l.length, valutate: n("valutato"), scartate: n("lasciato"), parola: n("escluso") };
}
// Per il cruscotto: prima da guardare, poi valutati per punteggio, poi lasciati
function conEsito(tutto, calcolati) {
  const punti = new Map(calcolati.flatMap((x) => chiavi(x).map((k) => [k, x.punteggio]))), ordine = ["da guardare", "valutato", "lasciato", "escluso"];
  return classifica(tutto).map(({ v, testo, attorno, parole, ...x }) => { const p = v && chiavi(v).map((k) => punti.get(k)).find((n) => n !== undefined); return { ...x, fonti: x.fonti || [], p: p ?? 0, esito: x.stato === "valutato" ? `valutato: ${p ?? "–"}` : x.stato === "da guardare" ? "da guardare" : `lasciato: ${x.perche}` }; })
    .sort((x, y) => ordine.indexOf(x.stato) - ordine.indexOf(y.stato) || y.p - x.p || y.inLinea - x.inLinea || x.titolo.localeCompare(y.titolo));
}

const vale = (x, giro) => x && (x.giro === giro || x.sempre);
function stato(dati, tutto = carica(dati)) {
  const { filtri, copertura: c, esiti } = tutto;
  if (!c) return null;
  const manca = [], nonLetti = [], fam = famiglie(filtri);
  if (fam.length < POCHE && !filtri.poche_famiglie_perche) manca.push(`famiglie di ruoli: ce ne sono ${fam.length}, ne servono almeno ${POCHE} (o il motivo in "poche_famiglie_perche")`);
  // 1. Portali
  let quota = 0, fatti = 0;
  const portali = Object.entries(c.portali);
  for (const [id, p] of portali) {
    const e = esiti.aperti[id];
    if (vale(e, c.giro)) { quota++; fatti++; if (e.esito === "non letto") nonLetti.push({ nome: p.nome, perche: e.perche }); else if (e.perche) nonLetti.push({ nome: p.nome, perche: `letto in parte: ${e.perche.replace(/^in parte:\s*/i, "")}` }); continue; }
    if (p.modo === "browser") { manca.push(`${p.nome}: da aprire nel browser (${p.perche})`); continue; }
    const r = Object.values(p.ricerche), buone = r.filter((x) => x.fatto);
    quota += r.length ? r.reduce((s, x) => s + (x.fatto ? 1 : x.pagine ? Math.min(0.95, x.lette / x.pagine) : 0), 0) / r.length : 0;
    if (r.length && buone.length === r.length && !buone.some((x) => x.tronca) && r.some((x) => x.annunci)) { fatti++; if (p.parziale) nonLetti.push({ nome: p.nome, perche: p.parziale }); } else if (c.fine) {
      const male = r.filter((x) => !x.fatto), come = male[0]?.errore || (r.some((x) => x.tronca) ? "troppe pagine: servono parole più precise" : "nessun annuncio trovato, la pagina potrebbe essere cambiata");
      manca.push(`${p.nome}: ${male.length ? (r.length === 1 ? "non letto" : `${male.length} ricerche su ${r.length} non lette`) : "lettura da controllare"} (${come})`);
    }
  }
  // 2 e 3. Aziende: i siti da trovare e le pagine "lavora con noi"
  const s = c.siti || {}, k = c.carriere || {}, daAprire = (k.da_aprire || []).filter((x) => !vale(esiti.aperti[x.id], c.giro) && !vale(esiti.aperti.carriere, c.giro));
  if (c.fine && (s.totale || 0) > (s.fatte || 0)) manca.push(`siti delle aziende: ${s.totale - s.fatte} ancora da cercare`);
  if (s.limite) nonLetti.push({ nome: "Aziende", perche: `cercato il sito delle prime ${s.totale} su ${s.tutte}, per tua scelta` });
  if (s.mute) nonLetti.push({ nome: "Siti delle aziende", perche: `${s.mute} non hanno risposto nemmeno al secondo tentativo` });
  if (s.agenzie_fuori?.length) nonLetti.push({ nome: "Agenzie del personale", perche: `${s.agenzie_fuori.length} autorizzate ma assenti dal censimento, da cercare a mano: ${s.agenzie_fuori.join(", ")}` });
  if (s.agenzie_errore) nonLetti.push({ nome: "Agenzie del personale", perche: s.agenzie_errore });
  if (s.vietate) nonLetti.push({ nome: "Siti delle aziende", perche: `${s.vietate} non accettano la lettura automatica` });
  if (s.assente) nonLetti.push({ nome: "Aziende del territorio", perche: s.assente });
  if (s.manca) manca.push('aziende del territorio: manca il censimento (territorio.md), oppure il motivo in "senza_censimento_perche"');
  if (c.fine && (k.totale || 0) > (k.lette || 0)) manca.push(`pagine "lavora con noi": ${k.totale - k.lette} non ancora lette`);
  if (daAprire.length) manca.push(`pagine di aziende da aprire a mano: ${daAprire.length} (elenco: --da-aprire)`);
  for (const x of k.da_aprire || []) { const e = esiti.aperti[x.id] || esiti.aperti.carriere; if (vale(e, c.giro) && e.esito === "non letto") nonLetti.push({ nome: x.nome, perche: e.perche }); }
  for (const x of k.non_lette || []) nonLetti.push(x);
  // 4. Annunci
  if (tutto.registro?.errore) manca.push(tutto.registro.errore);
  const q = coda(tutto);
  if (q.da.length) manca.push(`annunci da guardare: ${q.da.length} su ${q.totale}`);
  if (!c.fine) manca.unshift("lettura automatica non conclusa");
  // Il peso è circa il tempo in minuti: con pesi fissi la barra diceva 92% quando mancavano due ore di siti
  const fasi = [
    { nome: "Portali", fatte: fatti, totale: portali.length, quota: portali.length ? quota / portali.length : 0, peso: 60 },
    { nome: "Siti delle aziende", fatte: s.fatte || 0, totale: s.totale || 0, peso: (s.totale || 0) / 40 },
    { nome: "Pagine \"lavora con noi\"", fatte: k.lette || 0, totale: k.totale || 0, peso: (k.totale || 0) / 20 },
    { nome: "Annunci guardati", fatte: q.totale - q.da.length, totale: q.totale, peso: 45 },
  ].filter((f) => f.totale || !c.fine).map((f) => ({ ...f, quota: f.quota ?? (f.totale ? f.fatte / f.totale : 0) }));
  const finita = !manca.length, peso = fasi.reduce((t, f) => t + f.peso, 0);
  const perc = finita ? 100 : Math.min(99, Math.floor((fasi.reduce((t, f) => t + f.quota * f.peso, 0) / (peso || 1)) * 100));
  return { giro: c.giro, aggiornato: Math.max(c.aggiornato || 0, esiti.aggiornato || 0), fine: c.fine || null, finita, perc, fasi, manca, nonLetti, valutate: q.valutate, famiglie: fam.map((f) => f.nome), adesso: c.adesso || "" };
}

const barra = (p, n = 24) => "█".repeat(Math.round((p / 100) * n)).padEnd(n, "░");
const riga = (s) => `${barra(s.perc)} ${s.perc}%  ${s.fasi.map((f) => `${f.nome} ${f.fatte}/${f.totale}`).join(" · ")}`;
// Il cruscotto è un file aperto dal disco: non può chiedere dati in rete, ma può ricaricare questo piccolo script
function pubblica(dati, s = stato(dati)) {
  if (!s) return s;
  const f = path.join(dati, "avanzamento.js"), pagina = path.join(dati, "..", "Cruscotto.html");
  if (fs.existsSync(pagina)) s.cruscotto = Math.round(fs.statSync(pagina).mtimeMs);
  fs.writeFileSync(f + ".tmp", `window.avanzamento&&window.avanzamento(${JSON.stringify(s).replace(/</g, "\\u003c")});\n`);
  try { fs.renameSync(f + ".tmp", f); } catch { /* il browser lo sta leggendo: si riprova al prossimo passo */ }
  return s;
}
const scrivi = (dati, nome, x) => scriviJson(path.join(dati, nome + ".json"), x);
// Quanto manca, detto come lo direbbe una persona
const quanto = (minuti) => { const mezze = Math.round(minuti / 30); return !(minuti > 0) ? "" : minuti < 8 ? "Mancano pochi minuti di lettura." : minuti < 55 ? `Mancano circa ${Math.round(minuti / 5) * 5} minuti di lettura.` : mezze < 4 ? `Manca circa un'ora${mezze > 2 ? " e mezza" : ""} di lettura.` : `Mancano circa ${Math.floor(mezze / 2)} ore${mezze % 2 ? " e mezza" : ""} di lettura.`; };

module.exports = { quanto, POCHE, aziendaNuda, barra, carica, chiavi, classifica, coda, codice, conEsito, contiene, coppia, famiglie, gemello, paroleCerca, paroleTitolo, pubblica, pulito, riga, scrivi, stato, titoloNudo };
