// Dal censimento completo toglie ciò che è chiaramente fuori, usando solo quello che il registro dice già.
// Uso: node preseleziona.js [--cartella <spazio>] [--quante 1200]
// Filtri: ricerche/dati/ricerca.json -> settori_preferiti, settori_esclusi, parole_attivita, aziende_segnalate
// Scrive  ricerche/dati/preselezione.csv, dalla più promettente, con i motivi. Non tocca censimento.csv.
//
// Il registro non dice quante persone lavorano in un'azienda, ma lascia indizi:
//   - un fondo di previdenza intitolato al personale della ditta: ha, o ha avuto, molti dipendenti
//   - più sedi iscritte con lo stesso nome
//   - decine di società allo stesso indirizzo: di solito è una fiduciaria che le domicilia, non un posto di lavoro
//   - il mestiere: uno studio medico o un salone raramente cercano il profilo di chi usa questo filtro
// ATTENZIONE: i punti danno solo un ordine di lettura e NON sono il punteggio dell'azienda (quello è in punteggi.md).
// Provato sul Ticino: diverse sedi di gruppi con centinaia di dipendenti finiscono a metà lista, perché il registro non lascia indizi.
// Quindi l'elenco va letto tutto, per settore: chi legge riconosce i nomi che il filtro non può riconoscere (territorio.md, sezione 4).
const fs = require("fs");
const path = require("path");
const { argomenti, leggiCsv, leggiJson, normale, scriviCsv } = require("./lib/comune");

const FORME = { "SA": 15, "Succursale svizzera": 15, "Succursale estera": 15, "Ente di diritto pubblico": 25, "Cooperativa": 10, "Fondazione": 8 };
const GRUPPO = /\b(?:international|group|gruppo|groupe|europe|switzerland|suisse|schweiz|svizzera|global|worldwide)\b/;
const PICCOLE = /\b(?:studio (?:medico|dentistico|legale|d architettura|di architettura|fisio\w*)|fisio\w*|farmacia|parrucch\w*|coiffeur|hair|estetic\w*|beauty|nails?|barber|bar|ristorante|osteria|pizzeria|grotto|trattoria|kebab|take away|garage|carrozzeria|autolavaggio|pittura|gessatura|idraulic\w*|sanitari|giardin(?:ier\w*|aggio)|piastrell\w*|ponteggi|immobiliare|immobiliari|immo|real estate|fiduciaria|pulizie|taxi|panetteria|macelleria|asilo nido|spitex)\b/;
const PERSONALE = /(?:previdenza|pr[eé]voyance|vorsorge|pension\w*|sociale|patronale|sussidio|welfare).*?(?:personale|dipendenti|personnel|personals?|gruppo|groupe|delle?a?|de la|der)\s+(?:della |delle |dell'|del |de |der )?(?:ditta |ditte |gruppo |societ[aà] )?(.+)$/i;

// "Rossi & Co. SA, succursale di Lugano" -> "rossi co"
const nocciolo = (nome) => normale(nome.replace(/,.*$/, "").replace(/\b(?:in liquidazione|succursale.*|zweigniederlassung.*)$/i, "")).replace(/\b(?:sa|ag|sagl|gmbh|ltd|sarl|srl|spa)\b/g, " ").replace(/\s+/g, " ").trim();

const a = argomenti();
const dati = path.join(path.resolve(a.cartella || "."), "ricerche", "dati");
const filtri = leggiJson(path.join(dati, "ricerca.json"), {});
const elenco = (x) => (x || []).map(normale).filter(Boolean);
const preferiti = elenco(filtri.settori_preferiti), esclusi = elenco(filtri.settori_esclusi), parole = elenco(filtri.parole_attivita);
const segnalate = elenco(filtri.aziende_segnalate).map(nocciolo);
const righe = leggiCsv(path.join(dati, "censimento.csv"));

const conPersonale = new Set();
for (const r of righe) {
  const m = PERSONALE.exec(r.nome);
  if (m) { const n = nocciolo(m[1].replace(/ in liquidazione$/i, "")); if (n.length > 3) conPersonale.add(n); }
}
const conta = (chiave) => righe.reduce((m, r) => { const k = chiave(r); if (k) m.set(k, (m.get(k) || 0) + 1); return m; }, new Map());
const attive = righe.filter((r) => !["in liquidazione", "uscita dal registro"].includes(r.tipo));
const sedi = conta((r) => (["in liquidazione", "uscita dal registro"].includes(r.tipo) ? null : nocciolo(r.nome)));
const indirizzo = (r) => (r.via ? normale(r.via.replace(/^c\/o[^,]*,/i, "")) + "|" + r.comune : null);
const vicini = conta(indirizzo);

const viste = new Set(), scelte = [];
let scartate = 0;
attive.sort((x, y) => y.attivita.length - x.attivita.length); // tra sedi con lo stesso nome vince la scheda più completa
for (const r of attive) {
  const n = nocciolo(r.nome), nome = normale(r.nome), testo = normale(r.attivita), motivi = [];
  const segnalata = segnalate.some((s) => s && (n === s || n.startsWith(s + " ")));
  if (r.settore === "Previdenza e fondi" || esclusi.includes(normale(r.settore))) continue;
  if (r.tipo !== "operativa" && !segnalata && !conPersonale.has(n)) continue;
  if (viste.has(n)) continue; // le sedi con lo stesso nome contano una volta
  let punti = 0;
  const piu = (p, motivo) => { punti += p; motivi.push(motivo); };
  if (segnalata) piu(60, "segnalata");
  if (conPersonale.has(n)) piu(35, "fondo di previdenza del personale");
  if (FORME[r.forma]) punti += FORME[r.forma];
  if (sedi.get(n) >= 3) piu(15, `${sedi.get(n)} sedi iscritte`); else if (sedi.get(n) === 2) piu(8, "2 sedi iscritte");
  if (preferiti.includes(normale(r.settore))) piu(20, "settore in linea");
  if (GRUPPO.test(nome)) piu(8, "nome da gruppo");
  if (/\b(?:gruppo|group|consociate|affiliate|filiali|succursali|multinazional\w*)\b/.test(testo)) piu(5, "parla di gruppo o filiali");
  const trovate = parole.filter((p) => ` ${testo}`.includes(` ${p}`));
  if (trovate.length) piu(Math.min(15, trovate.length * 5), "attività: " + trovate.slice(0, 3).join(", "));
  const indizi = motivi.length, sola = !segnalata && !conPersonale.has(n) && !(sedi.get(n) >= 2);
  // Le due sole esclusioni: i mestieri a piccola scala e le Sagl senza nemmeno un indizio
  if (sola && (PICCOLE.test(nome) || (!FORME[r.forma] && !indizi))) { viste.add(n); scartate++; continue; }
  const accanto = vicini.get(indirizzo(r)) || 0;
  if (accanto >= 40) piu(-25, `${accanto} società allo stesso indirizzo`); else if (accanto >= 15) piu(-15, `${accanto} società allo stesso indirizzo`);
  viste.add(n);
  scelte.push({ punti, nome: r.nome, comune: r.comune, forma: r.forma, settore: r.settore, motivi: motivi.join("; "), attivita: r.attivita, sito: r.sito, carriere: r.carriere, uid: r.uid });
}
scelte.sort((x, y) => y.punti - x.punti || x.nome.localeCompare(y.nome));
const fuori = scelte.slice(0, +a.quante || Infinity);
scriviCsv(path.join(dati, "preselezione.csv"), fuori, ["punti", "nome", "comune", "forma", "settore", "motivi", "attivita", "sito", "carriere", "uid"]);
console.log(`Iscritte ${righe.length}. Tolte perché di solito a piccola scala: ${scartate}. Da leggere: ${fuori.length}.`);
for (const [s, n] of [...fuori.reduce((m, r) => m.set(r.settore, (m.get(r.settore) || 0) + 1), new Map())].sort((x, y) => y[1] - x[1])) console.log(`  ${String(n).padStart(5)}  ${s}`);
const mancanti = segnalate.filter((s) => s && !scelte.some((r) => { const n = nocciolo(r.nome); return n === s || n.startsWith(s + " "); }));
if (mancanti.length) console.log(`Segnalate ma non nel registro della zona (ente pubblico, altro nome o altra sede): ${mancanti.join(", ")}`);
if (!preferiti.length) console.log("Suggerimento: compila settori_preferiti e parole_attivita in ricerca.json, altrimenti il filtro vede solo la dimensione.");
