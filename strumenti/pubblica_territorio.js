// Per chi mantiene il repository: da un censimento locale crea i dati pubblici e neutri di un territorio.
// Uso: node strumenti/pubblica_territorio.js --territorio ticino --nome "Canton Ticino" --cartella <spazio con ricerche/dati/censimento.csv>
// Legge  <spazio>/ricerche/dati/censimento.csv
//        dati/<territorio>/descrizioni.csv   poche righe curate a mano: cosa fa, sito, carriere
//        dati/<territorio>/correzioni.csv    per nome: settore giusto, sito "giusto" o "sbagliato" (abbinato a un'azienda omonima)
// Scrive dati/<territorio>/aziende.csv (tutte) e dati/<territorio>/README.md (quelle con una pagina "lavora con noi", per settore)
//
// Esce solo ciò che è uguale per tutti. Si pubblicano le colonne elencate qui sotto e nient'altro: niente voti, note,
// indirizzi, ditte personali, associazioni, società in liquidazione o con il solo recapito presso terzi.
const fs = require("fs");
const path = require("path");
const { argomenti, leggiCensimento, leggiCsv, normale, oggi, scriviCsv } = require("../headhunter/scripts/lib/comune");
const { SETTORI, settore } = require("../headhunter/scripts/lib/settori");
const { FALSO } = require("../headhunter/scripts/lib/carriere");

const COLONNE = ["uid", "nome", "forma", "comune", "settore", "attivita", "indizi", "sito", "stato_sito", "carriere", "stato_carriere", "controllato_il"];
const PERSONALE = /(?:previdenza|pr[eé]voyance|vorsorge|pension\w*|sociale|patronale|sussidio|welfare).*?(?:personale|dipendenti|personnel|personals?|gruppo|groupe|delle?a?|de la|der)\s+(?:della |delle |dell'|del |de |der )?(?:ditta |ditte |gruppo |societ[aà] )?(.+)$/i;
const PERSONE = /\b(?:sigg?\.|signor[aei]?\s+[A-Z]|dott?\.|dr\.|prof\.|avv\.\s+[A-Z]|defunt[oa]|nat[oa] il|scompars[oa]|fu [A-Z]|proprietà d[ei]i? signor|coniugi)/;
const nocciolo = (nome) => normale(nome.replace(/,.*$/, "").replace(/\b(?:in liquidazione|succursale.*|zweigniederlassung.*)$/i, "")).replace(/\b(?:sa|ag|sagl|gmbh|ltd|sarl|srl|spa)\b/g, " ").replace(/\s+/g, " ").trim();
const taglia = (s, n) => (s.length <= n ? s : s.slice(0, n).replace(/\s+\S*$/, "").replace(/[\s,;:(.-]+$/, "") + "…");
const giorno = (g) => g.split("-").reverse().join(".");

const a = argomenti(), territorio = a.territorio, cartella = path.join(__dirname, "..", "dati", String(territorio));
if (!territorio || !a.cartella || !a.nome) { console.error('Uso: node strumenti/pubblica_territorio.js --territorio ticino --nome "Canton Ticino" --cartella <spazio>'); process.exit(1); }
const { righe, completo } = leggiCensimento(path.join(path.resolve(a.cartella), "ricerche", "dati"));
if (!completo) { console.error("Serve il censimento completo (censimento.csv)."); process.exit(1); }
// Il censimento taglia lo scopo a 400 caratteri, quindi il settore non si ricalcola per tutte: solo case anziani, disabilità e cure,
// che le regole di prima mettevano spesso altrove, e chi produce contenuti, film o eventi, che finiva nell'industria
const CREATIVI = ["Marketing, comunicazione e pubblicità", "Media, editoria e audiovisivo", "Eventi, cultura e sport"];
for (const r of righe) if (r.settore !== "Previdenza e fondi" && settore(r.nome, r.attivita) === "Sanità e sociale") r.settore = "Sanità e sociale"; else if (r.settore === "Industria e macchine" && CREATIVI.includes(settore(r.nome, r.attivita))) r.settore = settore(r.nome, r.attivita);
const attive = righe.filter((r) => !["in liquidazione", "uscita dal registro"].includes(r.tipo));

// Gli indizi di dimensione si contano su tutto il registro, prima di togliere le righe che non si pubblicano
const conta = (k) => attive.reduce((m, r) => { const x = k(r); return x ? m.set(x, (m.get(x) || 0) + 1) : m; }, new Map());
const indirizzo = (r) => (r.via ? normale(r.via.replace(/^c\/o[^,]*,/i, "")) + "|" + r.comune : null);
const sedi = conta((r) => nocciolo(r.nome)), vicini = conta(indirizzo), personale = new Set();
for (const r of righe) { const m = PERSONALE.exec(r.nome); if (m) { const n = nocciolo(m[1].replace(/ in liquidazione$/i, "")); if (n.length > 3) personale.add(n); } }

const curate = fs.existsSync(path.join(cartella, "descrizioni.csv")) ? leggiCsv(path.join(cartella, "descrizioni.csv")) : [];
for (const c of curate) if (!SETTORI.includes(c.settore)) throw new Error(`descrizioni.csv: settore sconosciuto "${c.settore}" (${c.nome})`);
const perUid = new Map(curate.filter((c) => c.uid).map((c) => [c.uid, c]));
// Le correzioni valgono per tutte le sedi con lo stesso nome
const correzioni = new Map((fs.existsSync(path.join(cartella, "correzioni.csv")) ? leggiCsv(path.join(cartella, "correzioni.csv")) : []).map((c) => [nocciolo(c.nome), c]));
for (const c of correzioni.values()) if (c.settore && ![...SETTORI, "Immobiliare"].includes(c.settore)) throw new Error(`correzioni.csv: settore sconosciuto "${c.settore}" (${c.nome})`);
// Il registro spesso non descrive le succursali: prendono settore e attività dalla sede con lo stesso nome
const sede = new Map();
for (const r of attive) if (r.attivita && r.attivita !== "null") { const n = nocciolo(r.nome), s = sede.get(n); if (!s || r.attivita.length > s.attivita.length) sede.set(n, r); }
for (const r of attive) {
  const s = sede.get(nocciolo(r.nome));
  if (!r.attivita || r.attivita === "null") { r.attivita = s ? s.attivita : ""; if (r.settore === "Altro" && s) r.settore = s.settore; }
}
let senzaAttivita = 0;
const fuori = [];
for (const r of attive) {
  const c = perUid.get(r.uid), n = nocciolo(r.nome);
  if (!c && (r.tipo !== "operativa" || r.settore === "Previdenza e fondi" || PERSONALE.test(r.nome))) continue;
  const indizi = [personale.has(n) && "fondo di previdenza del personale", sedi.get(n) > 1 && `${sedi.get(n)} sedi iscritte`, vicini.get(indirizzo(r)) >= 15 && `${vicini.get(indirizzo(r))} società allo stesso indirizzo`].filter(Boolean).join("; ");
  // Nello scopo di qualche fondazione o società compaiono nomi di persone: lì l'attività resta vuota
  const conPersone = PERSONE.test(r.attivita);
  if (conPersone) senzaAttivita++;
  // "Probabile" vuol dire che il sito non nomina il comune: metà delle volte è un'altra azienda. Esce solo se è stato rivisto
  const giusta = correzioni.get(n) || {};
  const buono = giusta.sito !== "sbagliato" && (r.stato_sito === "confermato" || (r.stato_sito === "probabile" && giusta.sito === "giusto")), link = buono && r.carriere && !FALSO.test(r.carriere) ? r.carriere : "";
  const riga = { uid: r.uid, nome: r.nome, forma: r.forma, comune: r.comune, settore: giusta.settore || r.settore.replace("Veicolo o immobiliare", "Immobiliare"), attivita: conPersone ? "" : taglia(r.attivita, 180), indizi, sito: buono ? r.sito : "", stato_sito: buono ? "confermato" : "", carriere: link, stato_carriere: link ? "trovata" : "", controllato_il: r.controllato_il };
  if (c) curata(riga, c);
  fuori.push(riga);
}
function curata(riga, c) {
  Object.assign(riga, { nome: c.nome, comune: c.comune, settore: c.settore, attivita: c.cosa_fa, controllato_il: c.controllato_il });
  if (c.sito) Object.assign(riga, { sito: c.sito, stato_sito: "confermato" });
  if (c.carriere) Object.assign(riga, { carriere: c.carriere, stato_carriere: "aggiunta a mano", stato_sito: riga.stato_sito || "confermato" });
}
const presenti = new Set(fuori.map((r) => r.uid));
for (const c of curate) if (!c.uid || !presenti.has(c.uid)) { const riga = { uid: c.uid, forma: "", indizi: "" }; curata(riga, c); fuori.push(riga); } // enti e sedi che il registro non ha
fuori.sort((x, y) => x.comune.localeCompare(y.comune) || x.nome.localeCompare(y.nome));
scriviCsv(path.join(cartella, "aziende.csv"), fuori, COLONNE);

// ---------- la pagina leggibile ----------
const g = (s) => String(s || "").replace(/\|/g, "/").replace(/\s+/g, " ").trim();
const viste = new Set(), con = [...fuori].sort((x, y) => (y.stato_carriere === "aggiunta a mano") - (x.stato_carriere === "aggiunta a mano")).filter((r) => r.carriere && !viste.has(r.carriere) && viste.add(r.carriere));
const settori = [...new Set(con.map((r) => r.settore))].sort((x, y) => x.localeCompare(y));
const ancora = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, "").replace(/\s/g, "-");
const n = (f) => String(fuori.filter(f).length).replace(/\B(?=(\d{3})+(?!\d))/g, "'");
fs.writeFileSync(path.join(cartella, "README.md"), `# Aziende del ${a.nome}

**${n(() => true)} aziende e enti** con comune, settore e attività; **${n((r) => r.sito)}** con il sito e **${con.length} pagine "lavora con noi"** diverse, elencate qui sotto. Tutto l'elenco è in [\`aziende.csv\`](aziende.csv), che si apre con Excel.

I dati sono uguali per tutti: non c'è nessun voto e nessuna classifica. Quanto un'azienda faccia per te dipende dal tuo profilo, e lo calcola la skill partendo dal **tuo** assessment.

## Come usarlo

- **Senza AI:** scegli il settore qui sotto e apri le pagine. Molte aziende medie pubblicano i posti solo lì.
- **Con la skill (Claude, ChatGPT desktop, Codex):** \`node territorio_pronto.js ${territorio}\` carica l'elenco nel tuo spazio di lavoro. Poi l'ordine delle aziende segue i settori, i ruoli e la zona emersi dal tuo assessment.
- **Con ChatGPT nel browser:** carica \`aziende.csv\` nel progetto, come spiegato in [\`chatgpt/\`](../../chatgpt/README.md).

## Da sapere

- **Fonte:** Ufficio federale di giustizia, Indice centrale delle ditte (Zefix), dati aperti su [LINDAS](https://ld.admin.ch/), stato al ${giorno(a.data || oggi())}. Uso libero con indicazione della fonte. Fa fede solo il registro di commercio.
- **Settore, sito e pagina "lavora con noi" sono stati trovati in automatico** e possono essere sbagliati. I siti pubblicati nominano l'azienda e il suo comune; quelli incerti sono stati lasciati fuori. In un controllo a campione su 55 siti, 2 o 3 sembravano di un'altra azienda con un nome simile. Vuoto vuol dire "non controllato o non trovato", non "non esiste".
- **Una pagina trovata non significa posti aperti.** Una non trovata non significa che l'azienda non assuma.
${curate.some((c) => /albo cantonale/.test(c.cosa_fa)) ? "- **Case per anziani e cure a domicilio** che il registro non ha vengono dagli [albi dell'Ufficio di sanità](https://www.ti.ch/ufficiosanita) del Cantone (11.06.2025 e 17.11.2026).\n" : ""}- **Non ci sono** ditte individuali, altre associazioni, società in liquidazione, società con il solo recapito presso terzi, holding e gran parte delle immobiliari. Non ci sono indirizzi né nomi di persone, salvo quando fanno parte della ragione sociale.
- **Vuoi correggere o togliere una riga?** [Apri una segnalazione](https://github.com/paolo-nobile/headhunter-skill/issues).
- Questo progetto non è legato a nessuna delle aziende elencate.

## Pagine "lavora con noi", per settore

${settori.map((s) => `- [${s}](#${ancora(s)}) (${con.filter((r) => r.settore === s).length})`).join("\n")}

${settori.map((s) => `### ${s}\n\n| Azienda | Comune | Cosa fa | Pagina |\n|---|---|---|---|\n${con.filter((r) => r.settore === s).sort((x, y) => x.nome.localeCompare(y.nome)).map((r) => `| ${r.sito ? `[${g(r.nome)}](${r.sito})` : g(r.nome)} | ${g(r.comune)} | ${g(taglia(r.attivita, 110))} | [lavora con noi](${r.carriere.replace(/\|/g, "%7C").replace(/\)/g, "%29")}) |`).join("\n")}\n`).join("\n")}`);
console.log(`${fuori.length} aziende, ${fuori.filter((r) => r.sito).length} con sito, ${con.length} pagine "lavora con noi". Attività tolta a ${senzaAttivita} righe con nomi di persone. ${(fs.statSync(path.join(cartella, "aziende.csv")).size / 1e6).toFixed(1)} MB.`);
