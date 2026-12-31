// Dal censimento completo toglie ciò che è chiaramente fuori, usando solo quello che il registro dice già.
// Uso: node preseleziona.js [--cartella <spazio>] [--quante 1200] [--mostra 40]
//      node preseleziona.js --territorio ticino --settori "Fiduciarie, legale e revisione" --parole "contabil; revision" --luoghi "Mendrisio; Chiasso" [--cartella <spazio>]
//      La seconda forma fa tutto in un colpo: carica il territorio pronto, scrive i filtri in ricerca.json e mostra le prime. Con --luoghi restano solo quei comuni.
// Filtri: ricerche/dati/ricerca.json -> settori_preferiti, settori_esclusi, parole_attivita, luoghi, solo_luoghi, aziende_segnalate.
//         Vengono dall'assessment della persona (territorio.md, sezione 3): senza, l'ordine guarda solo la dimensione ed è uguale per tutti.
// Scrive  ricerche/dati/preselezione.csv, dalla più promettente, con i motivi. Non tocca censimento.csv.
//
// Il registro non dice quante persone lavorano in un'azienda, ma lascia indizi:
//   - un fondo di previdenza intitolato al personale della ditta: ha, o ha avuto, molti dipendenti
//   - più sedi iscritte con lo stesso nome
//   - decine di società allo stesso indirizzo: di solito è una fiduciaria che le domicilia, non un posto di lavoro
//   - il mestiere: studi medici, saloni e bar escono, salvo che la persona cerchi proprio lì (il loro settore o una loro parola è nei filtri)
// ATTENZIONE: i punti danno solo un ordine di lettura e NON sono il punteggio dell'azienda (quello è in punteggi.md).
// Provato sul Ticino: diverse sedi di gruppi con centinaia di dipendenti finiscono a metà lista, perché il registro non lascia indizi.
// Quindi l'elenco va letto tutto, per settore: chi legge riconosce i nomi che il filtro non può riconoscere (territorio.md, sezione 4).
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const { argomenti, leggiCsv, leggiJson, nocciolo, normale, scriviCsv, scriviJson } = require("./lib/comune");

const FORME = { "SA": 15, "Succursale svizzera": 15, "Succursale estera": 15, "Ente di diritto pubblico": 25, "Cooperativa": 10, "Fondazione": 8 };
const GRUPPO = /\b(?:international|group|gruppo|groupe|europe|switzerland|suisse|schweiz|svizzera|global|worldwide)\b/;
const PICCOLE = /\b(?:studio (?:medico|dentistico|legale|d architettura|di architettura|fisio\w*)|fisio\w*|farmacia|parrucch\w*|coiffeur|hair|estetic\w*|beauty|nails?|barber|bar|ristorante|osteria|pizzeria|grotto|trattoria|kebab|take away|garage|carrozzeria|autolavaggio|pittura|gessatura|idraulic\w*|sanitari|giardin(?:ier\w*|aggio)|piastrell\w*|ponteggi|immobiliare|immobiliari|immo|real estate|fiduciaria|pulizie|taxi|panetteria|macelleria|asilo nido|spitex)\b/;
// Una fondazione che dà soltanto aiuti in denaro non ha posti da offrire, anche se il settore è giusto
// Un'agenzia di collocamento pubblica gli annunci di altre aziende: serve a chiunque cerchi, qualunque sia il settore. Chi presta personale di cura è un'altra cosa.
const AGENZIA = /\b(?:collocamento (?:privat|temporane|fisso|a tempo|professional|e (?:il |al |la )?(?:prestito|fornitura|selezione))|agenzia (?:privata )?(?:di collocamento|per il lavoro)|(?:prestito|fornitura|ricerca|selezione|collocamento|reclutamento|messa a disposizione)(?: \w+){0,3} (?:di|del|dei) (?:personale|quadri|dirigenti|manodopera)|personale (?:a|in) prestito|personalvermittl|personalverleih|arbeitsvermittl|placement (?:de|du) personnel|location de services)/, NOME_AGENZIA = /^(?:manpower|adecco|randstad|gi group|ok ?job|careerplus|hays|robert half|michael page|page personnel|kelly services|interiman|synergie (?:suisse|sa|ag)|experis|flexsis|yellowshark|universal job|academic work|work selection|coople|rocken|nemensis)\b/, NON_AGENZIE = ["Sanità e sociale", "Servizi alla persona", "Alimentare e bevande"];
const AIUTI = /\b(?:erogazion\w*|erogare|elargi\w*|aiut\w* (?:finanziar|economic)\w*|finanziariamente|sussidi\w*|bors[ae] di studio|beneficenza|assegnazione)\b/, GESTISCE = /\b(?:gesti\w*|condu(?:zione|rre)|eserci\w*|amministra\w*|cur[ae] (?:a domicilio|infermier\w*|medic\w*))\b/;
const PERSONALE = /(?:previdenza|pr[eé]voyance|vorsorge|pension\w*|sociale|patronale|sussidio|welfare).*?(?:personale|dipendenti|personnel|personals?|gruppo|groupe|delle?a?|de la|der)\s+(?:della |delle |dell'|del |de |der )?(?:ditta |ditte |gruppo |societ[aà] )?(.+)$/i;

const a = argomenti();
const dati = path.join(path.resolve(a.cartella || "."), "ricerche", "dati");
const filtri = leggiJson(path.join(dati, "ricerca.json"), {});
const detti = Object.entries({ settori: "settori_preferiti", parole: "parole_attivita", luoghi: "luoghi" }).filter(([k]) => typeof a[k] === "string");
for (const [k, campo] of detti) filtri[campo] = a[k].split(";").map((s) => s.trim()).filter(Boolean);
if (typeof a.luoghi === "string") filtri.solo_luoghi = true;
if (detti.length) { fs.mkdirSync(dati, { recursive: true }); scriviJson(path.join(dati, "ricerca.json"), filtri); }
if (a.territorio && !fs.existsSync(path.join(dati, "censimento.csv"))) {
  const r = spawnSync(process.execPath, [path.join(__dirname, "territorio_pronto.js"), String(a.territorio), "--cartella", path.resolve(a.cartella || ".")], { encoding: "utf8" });
  if (r.status !== 0) { console.error(r.stderr || r.stdout); process.exit(1); }
}
const elenco = (x) => (x || []).map(normale).filter(Boolean);
const preferiti = elenco(filtri.settori_preferiti), esclusi = elenco(filtri.settori_esclusi), parole = elenco(filtri.parole_attivita), luoghi = elenco(filtri.luoghi);
// Un nome con la virgola ("Fondazione patrizia, Casa anziani, Losone") si cerca intero, gli altri anche senza forma giuridica
const segnalate = (filtri.aziende_segnalate || []).filter((x) => normale(x)).map((x) => ({ detto: x, intero: normale(x), corto: x.includes(",") ? "" : nocciolo(x) }));
const eSegnalata = (r) => { const n = nocciolo(r.nome), tutto = normale(r.nome); return segnalate.some((s) => tutto === s.intero || (s.corto && (n === s.corto || n.startsWith(s.corto + " ")))); };
const file = path.join(dati, "censimento.csv");
if (!fs.existsSync(file)) { console.error("Manca ricerche/dati/censimento.csv: aggiungi --territorio ticino, o crealo con censimento.js per le altre regioni."); process.exit(1); }
const righe = leggiCsv(file);

const AGENZIE = path.join(dati, "agenzie.csv"), autorizzate = new Set((fs.existsSync(AGENZIE) ? leggiCsv(AGENZIE) : []).map((x) => nocciolo(x.nome).replace(/ /g, "")));
const conPersonale = new Set();
for (const r of righe) {
  const m = PERSONALE.exec(r.nome);
  if (m) { const n = nocciolo(m[1].replace(/ in liquidazione$/i, "")); if (n.length > 3) conPersonale.add(n); }
}
const conta = (chiave) => righe.reduce((m, r) => { const k = chiave(r); if (k) m.set(k, (m.get(k) || 0) + 1); return m; }, new Map());
const attive = righe.filter((r) => !["in liquidazione", "uscita dal registro"].includes(r.tipo));
// Anche le parole dei ruoli dicono dove cercare: un'agenzia che dichiara "contenuti creativi" non deve restare fuori perché il settore è sbagliato.
// Quelle che stanno in più di un'azienda su cento ("progettazione") non distinguono niente e non contano.
const testi = attive.map((r) => ` ${normale(r.nome)} ${normale(r.attivita)}`), deiRuoli = [...new Set((filtri.famiglie || []).flatMap((f) => [...(f.titoli || []), ...(f.cerca || [])]).map(normale))].filter((p) => p.length >= 5);
for (const p of deiRuoli) { if ([...parole, ...deiRuoli].some((q) => p.startsWith(q) && (q !== p || parole.includes(q)))) continue; const n = testi.reduce((s, t) => s + t.includes(` ${p}`), 0); if (n && n <= attive.length / 100) parole.push(p); }
const guidato = preferiti.length + parole.length + segnalate.length > 0;
const sedi = conta((r) => (["in liquidazione", "uscita dal registro"].includes(r.tipo) ? null : nocciolo(r.nome)));
const indirizzo = (r) => (r.via ? normale(r.via.replace(/^c\/o[^,]*,/i, "")) + "|" + r.comune : null);
const vicini = conta(indirizzo);
// Un territorio già pronto non ha tutto il registro: quanto serve è stato contato prima e sta nella colonna "indizi"
const dagliIndizi = (r, re) => +(re.exec(r.indizi || "") || [0, 0])[1];

const viste = new Set(), scelte = [];
let scartate = 0, lontane = 0;
const inZona = (r) => luoghi.includes(normale(r.comune));
attive.sort((x, y) => inZona(y) - inZona(x) || y.attivita.length - x.attivita.length); // tra sedi con lo stesso nome vince quella in zona, poi la scheda più completa
for (const r of attive) {
  const n = nocciolo(r.nome), nome = normale(r.nome), testo = normale(r.attivita), motivi = [];
  const segnalata = eSegnalata(r);
  if (r.settore === "Previdenza e fondi" || (!segnalata && esclusi.includes(normale(r.settore)))) continue;
  const personale = conPersonale.has(n) || /fondo di previdenza/.test(r.indizi || "");
  const dichiara = AGENZIA.test(testo) || NOME_AGENZIA.test(nome), agenzia = !NON_AGENZIE.includes(r.settore) && (dichiara || autorizzate.has(n.replace(/ /g, ""))); // molte hanno solo un recapito, ma gli annunci ci sono lo stesso
  if (r.tipo !== "operativa" && !segnalata && !personale && !agenzia) continue;
  if (filtri.solo_luoghi && !segnalata && !inZona(r)) { lontane++; continue; }
  if (viste.has(n)) continue; // le sedi con lo stesso nome contano una volta
  const nSedi = Math.max(sedi.get(n) || 0, dagliIndizi(r, /(\d+) sedi iscritte/));
  let punti = 0, dimensione = 0;
  const piu = (p, motivo) => { punti += p; motivi.push(motivo); };
  const grande = (p, motivo) => { dimensione += p; if (motivo) motivi.push(motivo); };
  // Prima ciò che dice l'assessment. Gli indizi di dimensione valgono metà per chi non c'entra: una banca con molti
  // dipendenti non deve stare davanti alla casa anziani che cerca proprio un cuoco.
  const inSettore = preferiti.includes(normale(r.settore)), trovate = parole.filter((p) => ` ${nome} ${testo}`.includes(` ${p}`));
  if (segnalata) piu(60, "segnalata");
  if (inSettore) piu(45, "settore in linea");
  if (trovate.length) piu(Math.min(50, 20 + trovate.length * 10), "attività: " + trovate.slice(0, 3).join(", "));
  if (agenzia) piu(25, dichiara ? "agenzia: annunci di altre aziende" : "agenzia: autorizzata dalla Confederazione");
  const affine = segnalata || inSettore || trovate.length > 0 || agenzia;
  if (affine && inZona(r)) piu(10, "nella zona");
  if (affine && r.carriere) piu(10, "ha una pagina lavora con noi");
  if (r.forma === "Fondazione" && AIUTI.test(testo) && !GESTISCE.test(testo)) piu(-40, "sembra dare solo aiuti in denaro");
  if (personale) grande(35, "fondo di previdenza del personale");
  if (FORME[r.forma]) grande(FORME[r.forma]);
  if (nSedi >= 3) grande(15, `${nSedi} sedi iscritte`); else if (nSedi === 2) grande(8, "2 sedi iscritte");
  if (GRUPPO.test(nome)) grande(8, "nome da gruppo");
  if (/\b(?:gruppo|group|consociate|affiliate|filiali|succursali|multinazional\w*)\b/.test(testo)) grande(5, "parla di gruppo o filiali");
  punti += affine || !guidato ? dimensione : Math.floor(dimensione / 2);
  const indizi = motivi.length, sola = !affine && !personale && nSedi < 2;
  // Le due sole esclusioni: i mestieri a piccola scala fuori dalla ricerca e le Sagl senza nemmeno un indizio
  if (sola && (PICCOLE.test(nome) || (!FORME[r.forma] && !indizi))) { viste.add(n); scartate++; continue; }
  const accanto = Math.max(vicini.get(indirizzo(r)) || 0, dagliIndizi(r, /(\d+) società allo stesso indirizzo/));
  if (accanto >= 40) piu(-25, `${accanto} società allo stesso indirizzo`); else if (accanto >= 15) piu(-15, `${accanto} società allo stesso indirizzo`);
  viste.add(n);
  scelte.push({ punti, nome: r.nome, comune: r.comune, forma: r.forma, settore: r.settore, motivi: motivi.join("; "), attivita: r.attivita, sito: r.sito, carriere: r.carriere, uid: r.uid });
}
scelte.sort((x, y) => y.punti - x.punti || x.nome.localeCompare(y.nome));
const fuori = scelte.slice(0, +a.quante || Infinity);
scriviCsv(path.join(dati, "preselezione.csv"), fuori, ["punti", "nome", "comune", "forma", "settore", "motivi", "attivita", "sito", "carriere", "uid"]);
console.log(`Iscritte ${righe.length}. Tolte perché di solito a piccola scala: ${scartate}. ${filtri.solo_luoghi ? `Fuori dai comuni scelti: ${lontane}. ` : ""}Da leggere: ${fuori.length}.`);
for (const [s, n] of [...fuori.reduce((m, r) => m.set(r.settore, (m.get(r.settore) || 0) + 1), new Map())].sort((x, y) => y[1] - x[1])) console.log(`  ${String(n).padStart(5)}  ${s}`);
const cerca = (settore, re) => preferiti.includes(settore) || parole.some((p) => re.test(p));
const buchi = [
  cerca("sanita e sociale", /anzian|ospedal|clinic|infermier|spitex/) && !righe.some((r) => /albo cantonale/.test(r.attivita)) && "la sanità", // in Ticino gli albi sono già nei dati
  cerca("istruzione e ricerca", /scuol|insegn|docent/) && "la scuola",
  cerca("enti pubblici", /amministrazione (?:comunale|cantonale)/) && "gli enti pubblici",
].filter(Boolean);
if (buchi.length) console.log(`INCOMPLETO per ${buchi.join(" e ")}: qui mancano associazioni, enti comunali e strutture di gruppi con sede altrove. Prima di consigliare o valutare, chiedi alla persona chi manca e confronta con l'elenco ufficiale del cantone (svizzera.md, sezione 5).`);
// Un nome scritto male non deve sparire in silenzio
const nomiSettori = [...new Set(righe.map((r) => r.settore))].filter(Boolean).sort(), comuni = new Set(righe.map((r) => normale(r.comune)));
const mancanti = segnalate.filter((s) => !scelte.some((r) => { const n = nocciolo(r.nome); return normale(r.nome) === s.intero || (s.corto && (n === s.corto || n.startsWith(s.corto + " "))); })).map((s) => s.detto);
if (mancanti.length) console.log(`Segnalate ma non nell'elenco (ente pubblico, altro nome o altra sede). Aggiungile a mano in aziende.json: ${mancanti.join(", ")}`);
const settoriIgnoti = [...(filtri.settori_preferiti || []), ...(filtri.settori_esclusi || [])].filter((s) => normale(s) && !nomiSettori.some((x) => normale(x) === normale(s)));
if (settoriIgnoti.length) console.log(`ATTENZIONE, settori che non esistono: ${settoriIgnoti.join(", ")}. Quelli validi: ${nomiSettori.join(" | ")}`);
const comuniIgnoti = (filtri.luoghi || []).filter((l) => normale(l) && !comuni.has(normale(l)));
if (comuniIgnoti.length) console.log(`Non sono comuni dell'elenco (le frazioni stanno sotto il loro comune): ${comuniIgnoti.join(", ")}`);
if (!preferiti.length && !parole.length) console.log("Suggerimento: compila settori_preferiti e parole_attivita in ricerca.json, con ciò che è emerso dall'assessment: senza, il filtro vede solo la dimensione.");
const mostra = fuori.slice(0, a.mostra === undefined ? 40 : +a.mostra || 0);
if (mostra.length) console.log("Sono ordinate per leggerle, NON sono punteggi: controlla cosa fa ognuna prima di proporla. Le prime:");
for (const r of mostra) console.log(`  ${r.nome} | ${r.comune} | ${r.motivi} | ${r.attivita.slice(0, 90)}${r.carriere ? " | " + r.carriere : ""}`);
if (fuori.length > mostra.length) console.log(`Le altre ${fuori.length - mostra.length} sono in ricerche/dati/preselezione.csv.`);
